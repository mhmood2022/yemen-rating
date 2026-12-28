import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Car, MapPin, Phone, Plus, Search, ShieldCheck, Store, Wrench } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { MarketListingCard } from '../components/market/MarketListingCard';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { fetchClassifiedListings, type ClassifiedListingRecord } from '../services/classifiedsAndQaService';
import { formatMarketPrice } from '../services/marketplaceService';
import type { MarketListing } from '../types/marketplace';

function isVehicleTitleOrRow(row: any): boolean {
  if (row.listing_format === 'vehicle') return true;
  const t = `${row.title || ''} ${row.description || ''}`.toLowerCase();
  const isPart = /قطعة|قطع غيار|فلتر|بطارية|إطار|اطار|كفر|زيت|فرامل|شمعات|رديتر|دينمو|سلف/.test(t);
  const isCar = /سيارة|سيارات|صالون|لاندكروزر|هايلوكس|شاص|نيسان|هوندا|تويوتا|هيونداي|كيا|مرسيدس|شاحنة|باص|دراجة/.test(t);
  return isCar && !isPart;
}

export const CarsMarketPage: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'vehicles' | 'parts' | 'showrooms'>('vehicles');
  const [query, setQuery] = useState('');
  const [gov, setGov] = useState('all');
  const [condition, setCondition] = useState('all');

  const [vehicles, setVehicles] = useState<ClassifiedListingRecord[]>([]);
  const [parts, setParts] = useState<MarketListing[]>([]);
  const [showrooms, setShowrooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [vList, deptRes, catRes] = await Promise.all([
          fetchClassifiedListings({ format: 'vehicle' }),
          supabase.from('market_departments').select('id').in('slug', ['auto_spare_parts', 'cars']),
          supabase.from('categories').select('id').in('slug', ['car-dealerships', 'motorcycle-dealerships']),
        ]);

        if (!alive) return;
        const mapById = new Map<string, ClassifiedListingRecord>();
        vList.forEach((v) => mapById.set(v.id, v));

        // جلب إعلانات السيارات المنشورة مسبقاً في قسم السيارات أو بأي مسمى سيارة
        const { data: allPub } = await supabase
          .from('market_listings')
          .select('*, businesses(id, name, city, is_verified)')
          .eq('publish_status', 'published')
          .eq('is_banned', false)
          .order('created_at', { ascending: false })
          .limit(100);

        const deptIds = new Set((deptRes.data || []).map((d: any) => d.id));
        const spareParts: MarketListing[] = [];

        (allPub || []).forEach((row: any) => {
          if (isVehicleTitleOrRow(row)) {
            if (!mapById.has(row.id)) {
              mapById.set(row.id, {
                ...row,
                images: Array.isArray(row.images) ? row.images : [],
                governorate: row.governorate || row.businesses?.city || 'اليمن',
                business: row.businesses || null,
              } as ClassifiedListingRecord);
            }
          } else if (deptIds.has(row.department_id) && row.listing_format !== 'vehicle') {
            spareParts.push({ ...row, business: row.businesses || null } as MarketListing);
          }
        });

        setVehicles(Array.from(mapById.values()));
        setParts(spareParts);

        const catIds = (catRes.data || []).map((c: any) => c.id);
        if (catIds.length > 0) {
          const { data: sData } = await supabase
            .from('businesses')
            .select('id, name, city, logo_url, cover_url, is_verified, rating, review_count')
            .in('category_id', catIds)
            .eq('is_hidden', false)
            .limit(30);
          if (alive) setShowrooms(sData || []);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void loadAll();
    return () => { alive = false; };
  }, []);

  const filteredVehicles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (gov !== 'all' && !String(v.governorate || v.business?.city || '').includes(gov)) return false;
      if (condition !== 'all' && v.condition !== condition) return false;
      if (!q) return true;
      return `${v.title} ${v.description || ''} ${v.vehicle_specs?.brand || ''} ${v.vehicle_specs?.model || ''} ${v.vehicle_specs?.year || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [vehicles, query, gov, condition]);

  const filteredParts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts.filter((p) => {
      if (gov !== 'all' && !String(p.governorate || p.business?.city || '').includes(gov)) return false;
      if (!q) return true;
      return `${p.title} ${p.business?.name || ''}`.toLowerCase().includes(q);
    });
  }, [parts, query, gov]);

  return (
    <div className="min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      <header className="sticky top-0 z-40 bg-[#FFE600] px-3 py-2.5 shadow-xs space-y-2">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center">
              <ArrowRight size={18} />
            </button>
            <div className="flex items-center gap-1.5">
              <Car size={18} />
              <h1 className="text-sm sm:text-base font-black">السيارات والدراجات</h1>
            </div>
          </div>
          <button
            onClick={() => navigate('/sell?tab=publish&format=vehicle')}
            className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold flex items-center gap-1"
          >
            <Plus size={14} />
            <span>أضف سيارة</span>
          </button>
        </div>

        <div className="max-w-[1200px] mx-auto flex gap-1.5 overflow-x-auto hide-scrollbar">
          {[
            { id: 'vehicles', label: `سيارات للبيع (${vehicles.length})`, Icon: Car },
            { id: 'parts', label: `قطع الغيار (${parts.length})`, Icon: Wrench },
            { id: 'showrooms', label: `معارض السيارات (${showrooms.length})`, Icon: Store },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as any)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 whitespace-nowrap ${
                tab === id ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="max-w-[1200px] mx-auto flex flex-wrap gap-2">
          <div className="flex-1 min-w-[180px] flex items-center h-9 bg-white rounded-full px-3 gap-2 shadow-2xs">
            <Search size={14} className="text-[#999999]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالماركة، الموديل، السنة، أو القطعة..."
              className="flex-1 bg-transparent text-xs outline-none"
            />
          </div>
          <select value={gov} onChange={(e) => setGov(e.target.value)} className="h-9 px-2.5 rounded-full bg-white text-xs font-semibold outline-none">
            {YEMEN_GOV_FILTER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {tab === 'vehicles' && (
            <select value={condition} onChange={(e) => setCondition(e.target.value)} className="h-9 px-2.5 rounded-full bg-white text-xs font-semibold outline-none">
              <option value="all">جديد ومستعمل</option>
              <option value="new">جديد</option>
              <option value="used">مستعمل</option>
            </select>
          )}
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-3 pt-4">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-56 rounded-[8px] bg-white animate-pulse" />)}
          </div>
        ) : tab === 'vehicles' ? (
          filteredVehicles.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center space-y-2 shadow-xs">
              <Car size={34} className="mx-auto text-[#3483FA]" />
              <p className="text-sm font-bold">لا توجد سيارات مطابقة للبحث</p>
              <button
                onClick={() => navigate('/sell?tab=publish&format=vehicle')}
                className="px-4 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold"
              >
                أضف إعلان سيارة
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredVehicles.map((v) => (
                <article
                  key={v.id}
                  onClick={() => navigate(`/market/listing/${v.id}`)}
                  className="bg-white rounded-[8px] shadow-xs overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[#F5F5F5] flex items-center justify-center overflow-hidden">
                    {v.images?.[0] ? (
                      <img src={v.images[0]} alt={v.title} className="w-full h-full object-cover" />
                    ) : (
                      <Car size={30} className="text-[#CCCCCC]" />
                    )}
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-white/95 text-[#333333] text-[9.5px] font-bold">
                      {v.condition === 'new' ? 'جديدة' : 'مستعملة'}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                    <h2 className="text-xs font-bold text-[#333333] line-clamp-2">{v.title}</h2>
                    <div className="flex flex-wrap gap-1 text-[10px] text-[#666666]">
                      {v.vehicle_specs?.year && <span>{v.vehicle_specs.year}</span>}
                      {v.vehicle_specs?.transmission && <span>· {v.vehicle_specs.transmission}</span>}
                      {v.vehicle_specs?.fuel_type && <span>· {v.vehicle_specs.fuel_type}</span>}
                    </div>
                    <p className="text-sm font-black text-[#333333] pt-1">
                      {v.price ? formatMarketPrice(v.price, v.currency) : 'عرض سعر'}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[#666666] pt-1 border-t border-[#F5F5F5]">
                      <span className="inline-flex items-center gap-0.5"><MapPin size={10} /> {v.governorate || 'اليمن'}</span>
                      {v.contact_phone && (
                        <a
                          href={`tel:${v.contact_phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-[#3483FA] font-bold inline-flex items-center gap-0.5"
                        >
                          <Phone size={10} /> معاينة
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : tab === 'parts' ? (
          filteredParts.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">لا توجد قطع غيار مطابقة</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredParts.map((item) => <MarketListingCard key={item.id} listing={item} />)}
            </div>
          )
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {showrooms.length === 0 ? (
              <div className="col-span-full bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">لا توجد معارض مسجلة حالياً</div>
            ) : (
              showrooms.map((b) => (
                <article
                  key={b.id}
                  onClick={() => navigate(`/business-page/${b.id}`)}
                  className="bg-white rounded-[8px] p-3 shadow-xs cursor-pointer flex items-center gap-2.5"
                >
                  <div className="w-11 h-11 rounded-[8px] bg-[#F5F5F5] shrink-0 overflow-hidden flex items-center justify-center">
                    {b.logo_url ? <img src={b.logo_url} alt={b.name} className="w-full h-full object-contain" /> : <Store size={18} className="text-[#3483FA]" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold truncate flex items-center gap-1">
                      <span>{b.name}</span>
                      {b.is_verified && <ShieldCheck size={12} className="text-[#3483FA]" />}
                    </h3>
                    <p className="text-[10.5px] text-[#666666]">{b.city || 'اليمن'}</p>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
