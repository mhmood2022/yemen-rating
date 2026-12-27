import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, Heart, Play, Plus, ShoppingCart, Store, UploadCloud, Volume2, VolumeX, X
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { addToMarketCart, formatMarketPrice } from '../services/marketplaceService';

interface CommercialClip {
  id: string;
  user_id: string;
  content: string;
  video_url: string;
  likes_count: number;
  views_count: number;
  is_sponsored?: boolean;
  linked_listing_id?: string | null;
  linked_offer_id?: string | null;
  linked_business_id?: string | null;
  listing?: { id: string; title: string; price?: number | null; currency?: string; images?: string[]; catalog_product_id?: string | null } | null;
  business?: { id: string; name: string; logo_url?: string | null } | null;
}

export const ClipsPage: React.FC = () => {
  const navigate = useNavigate();
  const [clips, setClips] = useState<CommercialClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);

  const [caption, setCaption] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [myListings, setMyListings] = useState<any[]>([]);
  const [selectedListingId, setSelectedListingId] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadClips = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from('posts')
        .select(`
          id, user_id, content, video_url, likes_count, views_count, is_sponsored,
          linked_listing_id, linked_offer_id, linked_business_id,
          listing:market_listings(id, title, price, currency, images, catalog_product_id),
          business:businesses(id, name, logo_url)
        `)
        .eq('is_commercial_clip', true)
        .eq('clip_status', 'approved')
        .not('video_url', 'is', null)
        .order('is_sponsored', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(30);
      setClips(((data || []) as any[]) as CommercialClip[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClips();
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data?.user?.id;
      if (!uid) return;
      const { data: biz } = await supabase.from('businesses').select('id').eq('owner_id', uid).maybeSingle();
      let q = supabase.from('market_listings').select('id, title, business_id').eq('publish_status', 'published').limit(40);
      if (biz?.id) q = q.or(`seller_user_id.eq.${uid},business_id.eq.${biz.id}`);
      else q = q.eq('seller_user_id', uid);
      const { data: list } = await q;
      setMyListings(list || []);
    });
  }, []);

  const handleUploadClip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoFile) {
      toast.error('اختر ملف فيديو أولاً');
      return;
    }
    setUploading(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const uid = authData?.user?.id;
      if (!uid) throw new Error('يجب تسجيل الدخول لرفع فيديو تجاري');

      const ext = (videoFile.name.split('.').pop() || 'mp4').replace(/[^a-zA-Z0-9]/g, '');
      const path = `clips/${uid}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('social-media').upload(path, videoFile, {
        contentType: videoFile.type || 'video/mp4',
      });
      if (upErr) throw new Error(upErr.message);

      const { data: pub } = supabase.storage.from('social-media').getPublicUrl(path);
      const matchedListing = myListings.find((l) => l.id === selectedListingId);

      const { error: insErr } = await supabase.from('posts').insert({
        user_id: uid,
        business_id: matchedListing?.business_id || null,
        linked_business_id: matchedListing?.business_id || null,
        linked_listing_id: selectedListingId || null,
        content: caption.trim() || matchedListing?.title || 'فيديو تجاري',
        video_url: pub.publicUrl,
        is_commercial_clip: true,
        clip_status: 'approved',
      });
      if (insErr) throw new Error(insErr.message);

      toast.success('تم نشر الفيديو التجاري بنجاح');
      setCaption('');
      setVideoFile(null);
      setUploadOpen(false);
      await loadClips();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر رفع الفيديو');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white pb-14 font-['Cairo',sans-serif]" dir="rtl">
      <header className="fixed top-0 left-0 right-0 z-40 px-3 py-2.5 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full bg-black/40 flex items-center justify-center">
            <ArrowRight size={19} />
          </button>
          <span className="text-sm font-bold">فيديو كليبس</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMuted((m) => !m)} className="w-9 h-9 rounded-full bg-black/40 flex items-center justify-center">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            onClick={() => setUploadOpen(true)}
            className="px-3 py-1.5 rounded-full bg-[#3483FA] text-white text-xs font-bold flex items-center gap-1"
          >
            <Plus size={14} />
            <span>نشر فيديو</span>
          </button>
        </div>
      </header>

      {loading ? (
        <div className="h-[calc(100dvh-56px)] flex items-center justify-center text-xs text-zinc-400">
          جارٍ تحميل الفيديوهات التجارية...
        </div>
      ) : clips.length === 0 ? (
        <div className="h-[calc(100dvh-56px)] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <Play size={40} className="text-[#FFE600]" />
          <p className="text-sm font-bold">لا توجد فيديوهات تجارية منشورة بعد</p>
          <p className="text-xs text-zinc-400 max-w-xs">
            يمكن للتجار والمصانع والمطاعم رفع فيديوهات قصيرة وربطها مباشرة بالمنتجات والعروض.
          </p>
          <button
            onClick={() => setUploadOpen(true)}
            className="px-5 py-2.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
          >
            أضف أول فيديو تجاري
          </button>
        </div>
      ) : (
        <div className="h-[calc(100dvh-56px)] overflow-y-scroll snap-y snap-mandatory">
          {clips.map((clip) => {
            const l = clip.listing;
            const thumb = Array.isArray(l?.images) ? l?.images?.[0] : '';
            const targetUrl = l?.catalog_product_id
              ? `/market/product/${l.catalog_product_id}`
              : l?.id
              ? `/market/listing/${l.id}`
              : clip.linked_business_id
              ? `/business-page/${clip.linked_business_id}`
              : '/market';

            return (
              <div key={clip.id} className="relative h-[calc(100dvh-56px)] w-full snap-start bg-black flex items-center justify-center">
                <video
                  src={clip.video_url}
                  className="h-full w-full object-contain"
                  controls={false}
                  autoPlay
                  loop
                  muted={muted}
                  playsInline
                />

                {/* بطاقة المنتج العائمة أسفل الفيديو المطابقة لـ Mercado Libre Clips */}
                <div className="absolute bottom-4 left-3 right-3 z-20 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs space-y-1 max-w-[80%]">
                      {clip.is_sponsored && (
                        <span className="inline-block px-2 py-0.5 rounded bg-[#FFE600] text-[#333333] text-[10px] font-bold">
                          فيديو مروج
                        </span>
                      )}
                      {clip.business?.name && (
                        <button
                          onClick={() => navigate(`/business-page/${clip.business!.id}`)}
                          className="font-bold text-white block hover:underline"
                        >
                          {clip.business.name}
                        </button>
                      )}
                      <p className="text-white/90 line-clamp-2">{clip.content}</p>
                    </div>
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <span className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
                        <Heart size={18} />
                      </span>
                      <span className="text-[10px]">{clip.likes_count || 0}</span>
                    </div>
                  </div>

                  {l && (
                    <div
                      onClick={() => navigate(targetUrl)}
                      className="bg-white text-[#333333] rounded-[8px] p-2.5 shadow-lg flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-12 h-12 rounded bg-[#F5F5F5] shrink-0 overflow-hidden flex items-center justify-center">
                          {thumb ? <img src={thumb} alt={l.title} className="w-full h-full object-contain" /> : <Store size={18} className="text-[#999999]" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{l.title}</p>
                          {l.price !== null && l.price !== undefined && (
                            <p className="text-sm font-bold text-[#00A650]">{formatMarketPrice(l.price, l.currency)}</p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            await addToMarketCart(l.id, 1);
                            window.dispatchEvent(new Event('yr-cart-updated'));
                            toast.success('تمت الإضافة للسلة');
                          } catch (err: any) {
                            toast.error(err?.message || 'سجّل الدخول أولاً');
                          }
                        }}
                        className="px-3 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold shrink-0 flex items-center gap-1"
                      >
                        <ShoppingCart size={13} />
                        <span>للسلة</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {uploadOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-3">
          <form onSubmit={handleUploadClip} className="bg-white text-[#333333] rounded-xl w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">نشر فيديو تجاري (Clip)</h3>
              <button type="button" onClick={() => setUploadOpen(false)}><X size={18} /></button>
            </div>
            <label className="block p-4 rounded-lg border-2 border-dashed border-[#CCCCCC] text-center text-xs font-bold cursor-pointer">
              <UploadCloud className="w-6 h-6 mx-auto text-[#3483FA] mb-1" />
              <span>{videoFile ? videoFile.name : 'اختر فيديو MP4 قصير'}</span>
              <input type="file" accept="video/*" className="hidden" onChange={(e) => setVideoFile(e.target.files?.[0] || null)} />
            </label>
            <select
              value={selectedListingId}
              onChange={(e) => setSelectedListingId(e.target.value)}
              className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC] bg-white text-xs"
            >
              <option value="">-- ربط الفيديو بمنتج أو إعلان (اختياري) --</option>
              {myListings.map((l) => (
                <option key={l.id} value={l.id}>{l.title}</option>
              ))}
            </select>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={2}
              placeholder="وصف قصير للفيديو..."
              className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs"
            />
            <button
              type="submit"
              disabled={uploading}
              className="w-full py-2.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
            >
              {uploading ? 'جارٍ الرفع...' : 'نشر الفيديو'}
            </button>
          </form>
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
};
