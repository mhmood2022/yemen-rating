import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, Heart, MoreHorizontal, Pause, Play, Plus, Share2,
  ShoppingCart, Store, UploadCloud, Volume2, VolumeX, X, Zap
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
  listing?: { id: string; title: string; price?: number | null; currency?: string; images?: string[]; catalog_product_id?: string | null; delivery_available?: boolean } | null;
  business?: { id: string; name: string; logo_url?: string | null } | null;
}

export const ClipsPage: React.FC = () => {
  const navigate = useNavigate();
  const [clips, setClips] = useState<CommercialClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [uploadOpen, setUploadOpen] = useState(false);

  const [caption, setCaption] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [myListings, setMyListings] = useState<any[]>([]);
  const [selectedListingId, setSelectedListingId] = useState('');
  const [uploading, setUploading] = useState(false);

  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadClips = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('posts')
        .select(`
          id, user_id, content, video_url, likes_count, views_count, is_sponsored,
          linked_listing_id, linked_offer_id, linked_business_id,
          listing:market_listings(id, title, price, currency, images, catalog_product_id, delivery_available),
          business:businesses(id, name, logo_url)
        `)
        .eq('is_commercial_clip', true)
        .eq('clip_status', 'approved')
        .not('video_url', 'is', null)
        .order('is_sponsored', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(30);

      if (!error && data) {
        setClips((data as any[]) as CommercialClip[]);
      } else {
        // Fallback إذا لم تُربط العلاقات بعد: جلب المنشورات التي تحوي فيديو
        const { data: fallback } = await supabase
          .from('posts')
          .select('id, user_id, content, video_url, likes_count, views_count')
          .not('video_url', 'is', null)
          .order('created_at', { ascending: false })
          .limit(20);
        setClips(((fallback || []) as any[]) as CommercialClip[]);
      }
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

  // تشغيل الفيديو الظاهر وإيقاف البقية تلقائياً عبر IntersectionObserver
  useEffect(() => {
    if (clips.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const clipId = entry.target.getAttribute('data-clip-id');
          if (!clipId) return;
          const vid = videoRefs.current[clipId];
          if (!vid) return;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            vid.play().catch(() => {
              // المتصفح قد يمنع الصوت التلقائي قبل نقر المستخدم، فنشغله صامتاً
              vid.muted = true;
              setMuted(true);
              vid.play().catch(() => {});
            });
            setPausedMap((prev) => ({ ...prev, [clipId]: false }));
          } else {
            vid.pause();
          }
        });
      },
      { threshold: [0.2, 0.65] }
    );

    clips.forEach((c) => {
      const el = slideRefs.current[c.id];
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [clips]);

  const togglePlay = (clipId: string) => {
    const vid = videoRefs.current[clipId];
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setPausedMap((prev) => ({ ...prev, [clipId]: false }));
    } else {
      vid.pause();
      setPausedMap((prev) => ({ ...prev, [clipId]: true }));
    }
  };

  const handleToggleLike = (clipId: string) => {
    setLikedIds((prev) => ({ ...prev, [clipId]: !prev[clipId] }));
  };

  const handleShare = async (clip: CommercialClip) => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: clip.listing?.title || 'فيديو Yemen Rating', text: clip.content, url });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('تم نسخ رابط الفيديو');
    } catch {
      toast.info('يمكنك مشاركة رابط الصفحة مباشرة');
    }
  };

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
      setSelectedListingId('');
      setUploadOpen(false);
      await loadClips();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر رفع الفيديو (تأكد من تشغيل SQL الترحيل 20261229)');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white pb-14" dir="rtl">
      <header className="fixed top-0 left-0 right-0 z-40 px-3 py-3 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center">
            <ArrowRight size={20} />
          </button>
          <span className="text-sm font-bold drop-shadow">فيديو كليبس</span>
        </div>
        <div className="flex items-center gap-2 pointer-events-auto">
          <button onClick={() => setMuted((m) => !m)} className="w-9 h-9 rounded-full bg-black/45 flex items-center justify-center">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            onClick={() => setUploadOpen(true)}
            className="px-3 py-1.5 rounded-full bg-[#3483FA] text-white text-xs font-bold flex items-center gap-1 shadow"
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
          <Play size={42} className="text-[#FFE600]" />
          <p className="text-sm font-bold">لا توجد فيديوهات تجارية منشورة بعد</p>
          <p className="text-xs text-zinc-400 max-w-xs">
            ارفع فيديو لمنتجك أو متجرك وسيظهر هنا مع زر الشراء السريع مثل Mercado Libre Clips.
          </p>
          <button
            onClick={() => setUploadOpen(true)}
            className="px-5 py-2.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
          >
            أضف أول فيديو تجاري
          </button>
        </div>
      ) : (
        <div className="h-[calc(100dvh-56px)] overflow-y-scroll snap-y snap-mandatory hide-scrollbar">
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
            const isPaused = Boolean(pausedMap[clip.id]);
            const liked = Boolean(likedIds[clip.id]);

            return (
              <div
                key={clip.id}
                ref={(el) => { slideRefs.current[clip.id] = el; }}
                data-clip-id={clip.id}
                onClick={() => togglePlay(clip.id)}
                className="relative h-[calc(100dvh-56px)] w-full snap-start bg-black flex items-center justify-center cursor-pointer overflow-hidden"
              >
                <video
                  ref={(el) => { videoRefs.current[clip.id] = el; }}
                  src={clip.video_url}
                  className="h-full w-full object-contain"
                  playsInline
                  loop
                  muted={muted}
                  preload="auto"
                />

                {isPaused && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-16 h-16 rounded-full bg-black/55 flex items-center justify-center">
                      <Play size={30} className="fill-white text-white ml-0.5" />
                    </div>
                  </div>
                )}

                {/* شريط التفاعل العمودي الجانبي المطابق لصورة Mercado Libre 2 */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-3 bottom-36 z-20 flex flex-col items-center gap-4"
                >
                  <button
                    type="button"
                    onClick={() => clip.business?.id && navigate(`/business-page/${clip.business.id}`)}
                    className="relative w-11 h-11 rounded-full bg-white border-2 border-white flex items-center justify-center overflow-visible shadow"
                  >
                    {clip.business?.logo_url ? (
                      <img src={clip.business.logo_url} alt={clip.business.name} className="w-full h-full rounded-full object-cover" />
                    ) : (
                      <Store size={18} className="text-[#3483FA]" />
                    )}
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#3483FA] text-white flex items-center justify-center text-xs font-bold shadow">
                      +
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleLike(clip.id)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <Heart size={26} className={liked ? 'fill-[#F23D4F] text-[#F23D4F]' : 'text-white drop-shadow'} />
                    <span className="text-[10.5px] font-semibold drop-shadow">
                      {(clip.likes_count || 0) + (liked ? 1 : 0)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShare(clip)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <Share2 size={24} className="text-white drop-shadow" />
                    <span className="text-[10.5px] font-semibold drop-shadow">مشاركة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toast.info('تم تسجيل مراجعة الفيديو')}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/90"
                  >
                    <MoreHorizontal size={22} />
                  </button>
                </div>

                {/* معلومات المشاهدة واسم المتجر والبطاقة البيضاء العائمة المطابقة لصورة 2 */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-3 left-3 right-3 z-20 space-y-2.5"
                >
                  <div className="pl-14 space-y-0.5">
                    {clip.is_sponsored && (
                      <span className="inline-block px-2 py-0.5 rounded bg-[#FFE600] text-[#333333] text-[10px] font-bold mb-1">
                        فيديو مروج
                      </span>
                    )}
                    <p className="text-[11px] text-white/85 drop-shadow">
                      {(clip.views_count || 0).toLocaleString('en-US')} مشاهدة
                    </p>
                    {clip.business?.name && (
                      <button
                        onClick={() => navigate(`/business-page/${clip.business!.id}`)}
                        className="text-sm font-extrabold text-white block hover:underline drop-shadow"
                      >
                        {clip.business.name}
                      </button>
                    )}
                    <p className="text-xs text-white/95 line-clamp-2 drop-shadow">{clip.content}</p>
                  </div>

                  {l && (
                    <div
                      onClick={() => navigate(targetUrl)}
                      className="bg-white text-[#333333] rounded-[10px] p-2.5 shadow-xl flex items-center gap-2.5 cursor-pointer"
                    >
                      <div className="w-16 h-16 rounded-[8px] bg-[#F5F5F5] shrink-0 overflow-hidden flex items-center justify-center p-1">
                        {thumb ? <img src={thumb} alt={l.title} className="w-full h-full object-contain" /> : <Store size={20} className="text-[#999999]" />}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-medium text-[#333333] truncate">{l.title}</p>
                        {l.price !== null && l.price !== undefined && (
                          <p className="text-[15px] font-bold text-[#333333] leading-none">
                            {formatMarketPrice(l.price, l.currency)}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#00A650]">
                          <span>توصيل متاح</span>
                          <span className="inline-flex items-center italic font-black">
                            <Zap size={10} className="fill-[#00A650]" /> سريع
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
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
                            className="w-9 h-8 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] flex items-center justify-center shrink-0"
                          >
                            <ShoppingCart size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(targetUrl);
                            }}
                            className="flex-1 h-8 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-bold"
                          >
                            اشترِ الآن
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* نافذة الرفع z-[80] وفوق الشريط السفلي مع هامش آمن */}
      {uploadOpen && (
        <div className="fixed inset-0 z-[80] bg-black/80 flex items-end sm:items-center justify-center p-3 pb-6 sm:pb-3">
          <form
            onSubmit={handleUploadClip}
            className="bg-white text-[#333333] rounded-xl w-full max-w-md max-h-[85dvh] overflow-y-auto p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">نشر فيديو تجاري (Clip)</h3>
              <button type="button" onClick={() => setUploadOpen(false)} className="p-1 rounded-full hover:bg-gray-100">
                <X size={18} />
              </button>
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
              className="w-full py-3 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-bold"
            >
              {uploading ? 'جارٍ الرفع...' : 'نشر الفيديو'}
            </button>
          </form>
        </div>
      )}

      {!uploadOpen && <MobileBottomNav variant="dark" />}
    </div>
  );
};
