import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, Search, ShieldCheck, Star, Store } from 'lucide-react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { fetchCommercialHomeData, type CommercialBusinessCard } from '../services/commercialHomeService';

export const OfficialStoresPage: React.FC = () => {
  const navigate = useNavigate();
  const [stores, setStores] = useState<CommercialBusinessCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('all');

  useEffect(() => {
    fetchCommercialHomeData()
      .then((res) => {
        const list = res.officialStores.length > 0 ? res.officialStores : res.latestBusinesses;
        setStores(list);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const cities = useMemo(() => {
    const s = new Set<string>();
    stores.forEach((b) => { if (b.city) s.add(b.city); });
    return Array.from(s);
  }, [stores]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stores.filter((b) => {
      if (cityFilter !== 'all' && b.city !== cityFilter) return false;
      if (!q) return true;
      return `${b.name} ${b.categoryName} ${b.city}`.toLowerCase().includes(q);
    });
  }, [stores, query, cityFilter]);

  return (
    <div className="min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      <header className="sticky top-0 z-40 bg-[#FFE600] shadow-xs px-3 py-2.5">
        <div className="max-w-[1200px] mx-auto space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center">
                <ArrowRight size={18} />
              </button>
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={18} className="text-[#3483FA]" />
                <h1 className="text-sm sm:text-base font-black text-[#333333]">المتاجر والعلامات الرسمية</h1>
              </div>
            </div>
            <button
              onClick={() => navigate('/subscriptions')}
              className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
            >
              وثّق متجرك
            </button>
          </div>

          <div className="flex gap-2">
            <div className="flex-1 flex items-center h-9 bg-white rounded-full px-3 gap-2 shadow-2xs">
              <Search size={15} className="text-[#999999]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن متجر أو علامة تجارية..."
                className="flex-1 bg-transparent text-xs outline-none"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="h-9 px-2.5 rounded-full bg-white text-xs font-semibold outline-none shadow-2xs"
            >
              <option value="all">كل المدن</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-3 pt-4">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-52 rounded-[8px] bg-white animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-[8px] p-8 text-center space-y-2 shadow-2xs">
            <Store size={36} className="mx-auto text-[#CCCCCC]" />
            <p className="text-sm font-bold">لا توجد متاجر مطابقة لبحثك</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {filtered.map((biz) => (
              <article
                key={biz.id}
                onClick={() => navigate(`/business-page/${biz.id}`)}
                className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:shadow-md transition cursor-pointer overflow-hidden flex flex-col"
              >
                <div className="relative h-24 w-full bg-[#F5F5F5]">
                  {biz.coverUrl ? (
                    <img src={biz.coverUrl} alt={biz.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-l from-[#3483FA]/15 to-[#FFE600]/30" />
                  )}
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-white/95 text-[#3483FA] text-[9px] font-bold">
                    {biz.isVerified ? 'متجر رسمي' : 'متجر'}
                  </span>
                </div>
                <div className="px-3 pb-3 -mt-6 relative flex-1 flex flex-col items-center text-center">
                  <div className="w-12 h-12 rounded-[8px] bg-white border border-[#E6E6E6] shadow-xs overflow-hidden flex items-center justify-center mb-1.5">
                    {biz.logoUrl ? (
                      <img src={biz.logoUrl} alt={biz.name} className="w-full h-full object-contain p-1" />
                    ) : (
                      <span className="text-base font-black text-[#3483FA]">{biz.name[0] || 'م'}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-1 w-full">
                    <h2 className="text-[12.5px] font-bold text-[#333333] truncate">{biz.name}</h2>
                    {biz.isVerified && <VerifiedBadge type={biz.badgeType === 'none' ? 'blue' : biz.badgeType} size={11} />}
                  </div>
                  <p className="text-[10.5px] text-[#666666] truncate w-full mt-0.5">{biz.categoryName} · {biz.city}</p>
                  <div className="mt-2 flex items-center justify-center gap-2 text-[10.5px] text-[#666666]">
                    {biz.reviewCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#333333]">
                        <Star size={11} className="fill-[#3483FA] text-[#3483FA]" />
                        {biz.rating.toFixed(1)} ({biz.reviewCount})
                      </span>
                    ) : (
                      <span>كتالوج المنتجات</span>
                    )}
                    <span className="inline-flex items-center gap-0.5">
                      <Eye size={10} /> {biz.viewsCount || 0}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
