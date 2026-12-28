import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BadgePercent, MapPin, Search, ShieldCheck, ShoppingCart, Star, Store, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { addToMarketCart, formatMarketPrice, getEffectivePrice } from '../services/marketplaceService';

export const RestaurantsMarketPage: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'meals' | 'restaurants' | 'offers'>('meals');
  const [query, setQuery] = useState('');
  const [gov, setGov] = useState('all');

  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [meals, setMeals] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const { data: cats } = await supabase
          .from('categories')
          .select('id, slug')
          .in('slug', ['restaurants', 'cafes', 'buffets', 'bakeries', 'sweets-shops']);

        const catIds = (cats || []).map((c: any) => c.id);
        let bizIds: string[] = [];

        if (catIds.length > 0) {
          const { data: biz } = await supabase
            .from('businesses')
            .select('id, name, city, address, logo_url, cover_url, is_verified, rating, review_count, sub_category')
            .in('category_id', catIds)
            .eq('is_hidden', false)
            .order('rating', { ascending: false })
            .limit(60);

          if (!alive) return;
          setRestaurants(biz || []);
          bizIds = (biz || []).map((b: any) => b.id);
        }

        if (bizIds.length > 0) {
          const nowIso = new Date().toISOString();
          const [mealsRes, offRes] = await Promise.all([
            supabase
              .from('market_listings')
              .select('*, businesses(id, name, city, is_verified)')
              .in('business_id', bizIds)
              .eq('publish_status', 'published')
              .eq('is_banned', false)
              .order('created_at', { ascending: false })
              .limit(60),
            supabase
              .from('market_offers')
              .select('*, businesses(id, name, city, logo_url)')
              .in('business_id', bizIds)
              .eq('status', 'active')
              .gt('ends_at', nowIso)
              .order('created_at', { ascending: false })
              .limit(30),
          ]);
          if (alive) {
            setMeals(mealsRes.data || []);
            setOffers(offRes.data || []);
          }
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => { alive = false; };
  }, []);

  const filteredMeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return meals.filter((m) => {
      if (gov !== 'all' && !String(m.governorate || m.businesses?.city || '').includes(gov)) return false;
      if (!q) return true;
      return `${m.title} ${m.description || ''} ${m.businesses?.name || ''}`.toLowerCase().includes(q);
    });
  }, [meals, query, gov]);

  const filteredRestaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (gov !== 'all' && !String(r.city || '').includes(gov)) return false;
      if (!q) return true;
      return `${r.name} ${r.sub_category || ''} ${r.city || ''}`.toLowerCase().includes(q);
    });
  }, [restaurants, query, gov]);

  const handleAddMeal = async (e: React.MouseEvent, meal: any) => {
    e.stopPropagation();
    try {
      await addToMarketCart(meal.id, 1);
      window.dispatchEvent(new Event('yr-cart-updated'));
      toast.success(`تمت إضافة ${meal.title} للسلة`);
    } catch (err: any) {
      toast.error(err?.message || 'سجّل الدخول لإضافة الوجبة للسلة');
    }
  };

  return (
    <div className="min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      <header className="sticky top-0 z-40 bg-[#FFE600] px-3 py-2.5 shadow-xs space-y-2">
        <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center">
              <ArrowRight size={18} />
            </button>
            <div className="flex items-center gap-1.5">
              <Utensils size={18} />
              <h1 className="text-sm sm:text-base font-black">المطاعم والوجبات</h1>
            </div>
          </div>
          <button onClick={() => navigate('/cart')} className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold flex items-center gap-1">
            <ShoppingCart size={13} />
            <span>السلة</span>
          </button>
        </div>

        <div className="max-w-[1200px] mx-auto flex gap-1.5 overflow-x-auto hide-scrollbar">
          {[
            { id: 'meals', label: `الوجبات وقوائم الطعام (${meals.length})`, Icon: Utensils },
            { id: 'restaurants', label: `المطاعم والكافيهات (${restaurants.length})`, Icon: Store },
            { id: 'offers', label: `عروض الطعام (${offers.length})`, Icon: BadgePercent },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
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

        <div className="max-w-[1200px] mx-auto flex gap-2">
          <div className="flex-1 flex items-center h-9 bg-white rounded-full px-3 gap-2 shadow-2xs">
            <Search size={14} className="text-[#999999]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم مطعم أو وجبة..."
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
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-48 rounded-[8px] bg-white animate-pulse" />)}
          </div>
        ) : tab === 'meals' ? (
          filteredMeals.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center space-y-2">
              <Utensils size={32} className="mx-auto text-[#EA580C]" />
              <p className="text-sm font-bold">لا توجد وجبات مضافة بعد — تصفح المطاعم</p>
              <button onClick={() => setTab('restaurants')} className="px-4 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold">
                عرض قائمة المطاعم ({restaurants.length})
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredMeals.map((m) => {
                const eff = getEffectivePrice(m);
                const img = Array.isArray(m.images) ? m.images[0] : '';
                return (
                  <article
                    key={m.id}
                    onClick={() => navigate(`/market/listing/${m.id}`)}
                    className="bg-white rounded-[8px] shadow-xs overflow-hidden cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square bg-[#F5F5F5] flex items-center justify-center">
                      {img ? <img src={img} alt={m.title} className="w-full h-full object-cover" /> : <Utensils size={24} className="text-[#CCCCCC]" />}
                      <button
                        type="button"
                        onClick={(e) => handleAddMeal(e, m)}
                        className="absolute bottom-2 left-2 w-8 h-8 rounded-full bg-white shadow text-[#3483FA] flex items-center justify-center"
                      >
                        <ShoppingCart size={15} />
                      </button>
                    </div>
                    <div className="p-2.5 space-y-1">
                      <h3 className="text-xs font-bold text-[#333333] line-clamp-2">{m.title}</h3>
                      <p className="text-sm font-black text-[#00A650]">
                        {eff.price ? formatMarketPrice(eff.price, m.currency) : 'حسب القائمة'}
                      </p>
                      <p className="text-[10.5px] text-[#666666] truncate">{m.businesses?.name}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : tab === 'restaurants' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {filteredRestaurants.map((r) => (
              <article
                key={r.id}
                onClick={() => navigate(`/business-page/${r.id}`)}
                className="bg-white rounded-[8px] shadow-xs overflow-hidden cursor-pointer flex flex-col"
              >
                <div className="h-24 bg-[#F5F5F5] relative">
                  {r.cover_url ? <img src={r.cover_url} alt={r.name} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-gradient-to-l from-orange-100 to-yellow-100" />}
                </div>
                <div className="p-3 -mt-6 flex items-end gap-2.5">
                  <div className="w-12 h-12 rounded-[8px] bg-white border border-[#E5E5E5] overflow-hidden flex items-center justify-center shrink-0">
                    {r.logo_url ? <img src={r.logo_url} alt={r.name} className="w-full h-full object-contain" /> : <Utensils size={18} className="text-[#EA580C]" />}
                  </div>
                  <div className="min-w-0 flex-1 pt-5">
                    <h3 className="text-xs font-bold truncate flex items-center gap-1">
                      <span>{r.name}</span>
                      {r.is_verified && <ShieldCheck size={12} className="text-[#3483FA]" />}
                    </h3>
                    <div className="flex items-center gap-2 text-[10.5px] text-[#666666]">
                      <span className="inline-flex items-center gap-0.5"><MapPin size={10} /> {r.city || 'اليمن'}</span>
                      {Number(r.review_count || 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-bold text-[#333333]">
                          <Star size={10} className="fill-[#3483FA] text-[#3483FA]" /> {Number(r.rating || 0).toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {offers.length === 0 ? (
              <div className="col-span-full bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">لا توجد عروض مطاعم نشطة حالياً</div>
            ) : (
              offers.map((o) => (
                <div key={o.id} onClick={() => navigate(`/business-page/${o.business_id}`)} className="bg-white rounded-[8px] p-3.5 shadow-xs cursor-pointer space-y-1">
                  <span className="px-2 py-0.5 rounded bg-[#E6F7EE] text-[#00A650] text-[10px] font-bold">-{o.discount_percent}%</span>
                  <h3 className="text-xs font-bold">{o.title}</h3>
                  <p className="text-[11px] text-[#666666]">{o.businesses?.name}</p>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
