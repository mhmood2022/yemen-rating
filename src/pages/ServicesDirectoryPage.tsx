import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Phone, Search, ShieldCheck, Star, Wrench } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { formatMarketPrice } from '../services/marketplaceService';
import { QuoteModal } from '../components/business/QuoteModal';

interface ServiceItem {
  id: string;
  business_id: string;
  name_ar: string;
  description?: string | null;
  price?: number | null;
  currency?: string | null;
  business?: {
    id: string;
    name: string;
    city?: string | null;
    phone?: string | null;
    is_verified?: boolean;
    rating?: number | null;
    review_count?: number | null;
    logo_url?: string | null;
    is_hidden?: boolean;
  } | null;
}

export const ServicesDirectoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'services' | 'providers'>('services');
  const [query, setQuery] = useState('');
  const [gov, setGov] = useState('all');
  const [quoteBiz, setQuoteBiz] = useState<any | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const [svcRes, catRes] = await Promise.all([
          supabase
            .from('business_services')
            .select('id, business_id, name_ar, description, price, currency, businesses(id, name, city, phone, is_verified, rating, review_count, logo_url, is_hidden)')
            .eq('is_enabled', true)
            .order('created_at', { ascending: false })
            .limit(80),
          supabase
            .from('categories')
            .select('id, slug, name')
            .or('slug.like.workshops%,slug.in.(transport,solar-energy,electronics,cleaning-companies,auto-services)'),
        ]);

        if (!alive) return;
        const cleanSvcs = ((svcRes.data || []) as any[])
          .map((s) => ({ ...s, business: s.businesses || null }))
          .filter((s) => s.business && !s.business.is_hidden);
        setServices(cleanSvcs);

        const catIds = (catRes.data || []).map((c: any) => c.id);
        if (catIds.length > 0) {
          const { data: bData } = await supabase
            .from('businesses')
            .select('id, name, city, phone, logo_url, is_verified, rating, review_count, sub_category')
            .in('category_id', catIds)
            .eq('is_hidden', false)
            .order('rating', { ascending: false })
            .limit(40);
          if (alive) setProviders(bData || []);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => { alive = false; };
  }, []);

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (gov !== 'all' && !String(s.business?.city || '').includes(gov)) return false;
      if (!q) return true;
      return `${s.name_ar} ${s.description || ''} ${s.business?.name || ''} ${s.business?.city || ''}`.toLowerCase().includes(q);
    });
  }, [services, query, gov]);

  const filteredProviders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return providers.filter((p) => {
      if (gov !== 'all' && !String(p.city || '').includes(gov)) return false;
      if (!q) return true;
      return `${p.name} ${p.sub_category || ''} ${p.city || ''}`.toLowerCase().includes(q);
    });
  }, [providers, query, gov]);

  return (
    <div className="min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      <header className="sticky top-0 z-40 bg-[#FFE600] px-3 py-2.5 shadow-xs space-y-2">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center">
              <ArrowRight size={18} />
            </button>
            <div className="flex items-center gap-1.5">
              <Wrench size={18} />
              <h1 className="text-sm sm:text-base font-black">الخدمات والورش والمقاولات</h1>
            </div>
          </div>
          <button
            onClick={() => navigate('/workshops')}
            className="px-3 py-1.5 rounded-[6px] bg-white text-[#3483FA] text-xs font-bold"
          >
            دليل الورش
          </button>
        </div>

        <div className="max-w-[1200px] mx-auto flex gap-1.5">
          <button
            onClick={() => setTab('services')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold ${tab === 'services' ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'}`}
          >
            الخدمات المتاحة ({services.length})
          </button>
          <button
            onClick={() => setTab('providers')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold ${tab === 'providers' ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'}`}
          >
            مقدمو الخدمات ({providers.length})
          </button>
        </div>

        <div className="max-w-[1200px] mx-auto flex gap-2">
          <div className="flex-1 flex items-center h-9 bg-white rounded-full px-3 gap-2 shadow-2xs">
            <Search size={14} className="text-[#999999]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن خدمة صيانة، نقل، تركيب، مقاولات..."
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <select value={gov} onChange={(e) => setGov(e.target.value)} className="h-9 px-2.5 rounded-full bg-white text-xs font-semibold outline-none">
            {YEMEN_GOV_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-3 pt-4">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-36 rounded-[8px] bg-white animate-pulse" />)}
          </div>
        ) : tab === 'services' ? (
          filteredServices.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">لا توجد خدمات مطابقة حالياً</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredServices.map((svc) => (
                <article key={svc.id} className="bg-white rounded-[8px] p-3.5 shadow-xs flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#333333]">{svc.name_ar}</h2>
                      {svc.price !== null && svc.price !== undefined && (
                        <span className="text-xs font-black text-[#00A650] shrink-0">
                          يبدأ من {formatMarketPrice(svc.price, (svc.currency as any) || 'YER')}
                        </span>
                      )}
                    </div>
                    {svc.description && <p className="text-xs text-[#666666] line-clamp-2">{svc.description}</p>}
                    {svc.business && (
                      <button
                        type="button"
                        onClick={() => navigate(`/business-page/${svc.business!.id}`)}
                        className="text-xs font-semibold text-[#3483FA] flex items-center gap-1 pt-1"
                      >
                        <span>{svc.business.name}</span>
                        {svc.business.is_verified && <ShieldCheck size={12} />}
                        <span className="text-[#666666] font-normal">· {svc.business.city || 'اليمن'}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-[#F0F0F0]">
                    <button
                      type="button"
                      onClick={() => svc.business && setQuoteBiz(svc.business)}
                      className="flex-1 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
                    >
                      طلب الخدمة / تسعير
                    </button>
                    {svc.business?.phone && (
                      <a
                        href={`tel:${svc.business.phone}`}
                        className="px-3 py-2 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] text-xs font-bold flex items-center gap-1"
                      >
                        <Phone size={13} /> اتصال
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {filteredProviders.map((p) => (
              <article
                key={p.id}
                onClick={() => navigate(`/business-page/${p.id}`)}
                className="bg-white rounded-[8px] p-3.5 shadow-xs cursor-pointer flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-[8px] bg-[#F5F5F5] shrink-0 overflow-hidden flex items-center justify-center">
                  {p.logo_url ? <img src={p.logo_url} alt={p.name} className="w-full h-full object-contain" /> : <Wrench size={20} className="text-[#3483FA]" />}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 className="text-xs font-bold truncate flex items-center gap-1">
                    <span>{p.name}</span>
                    {p.is_verified && <ShieldCheck size={12} className="text-[#3483FA]" />}
                  </h3>
                  <p className="text-[11px] text-[#666666] truncate">{p.sub_category || 'مقدم خدمات'}</p>
                  <div className="flex items-center gap-2 text-[10.5px] text-[#666666]">
                    <span className="inline-flex items-center gap-0.5"><MapPin size={10} /> {p.city || 'اليمن'}</span>
                    {Number(p.review_count || 0) > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#333333]">
                        <Star size={10} className="fill-[#3483FA] text-[#3483FA]" /> {Number(p.rating || 0).toFixed(1)}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {quoteBiz && <QuoteModal business={quoteBiz} isOpen={Boolean(quoteBiz)} onClose={() => setQuoteBiz(null)} />}
      <MobileBottomNav />
    </div>
  );
};
