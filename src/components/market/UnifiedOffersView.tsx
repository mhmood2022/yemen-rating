import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BadgePercent, Clock, Copy, Sparkles, Star, Store, Tag, Ticket, Zap } from 'lucide-react';
import {
  fetchActiveCoupons,
  fetchPublicActiveOffersV2,
  type MarketCouponRecord,
} from '../../services/offersV2Service';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { XSearchFilterBar, XToast, XToastState, toArabicMarketError } from '../common/XMarketUI';
import {
  fetchMarketDepartments,
  formatMarketPrice,
  isListingPromotionActive,
} from '../../services/marketplaceService';
import type { MarketDepartment } from '../../types/marketplace';

interface Props {
  embedded?: boolean;
  onBackToMarket?: () => void;
}

export const UnifiedOffersView: React.FC<Props> = ({ embedded = false, onBackToMarket }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'coupons' ? 'coupons' : searchParams.get('tab') === 'flash' ? 'flash' : 'all';

  const [activeTab, setActiveTab] = useState<'all' | 'flash' | 'coupons'>(initialTab);
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('all');
  const [selectedGov, setSelectedGov] = useState('all');
  const [query, setQuery] = useState('');
  const [offers, setOffers] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<MarketCouponRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<XToastState | null>(null);
  const [tick, setTick] = useState(0);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetchMarketDepartments(false)
      .then((d) => setDepartments(d.filter((x) => !x.parent_id)))
      .catch(() => {});
    fetchActiveCoupons().then(setCoupons).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchPublicActiveOffersV2({ departmentId: selectedDeptId, query });
      setOffers(data);
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر تحميل العروض الحالية'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedDeptId, query]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 220);
    return () => clearTimeout(t);
  }, [load]);

  const availableGovs = useMemo(() => {
    const set = new Set<string>();
    offers.forEach((o) => {
      const g = o.listing?.governorate || o.business?.city;
      if (g) set.add(g);
    });
    return Array.from(set);
  }, [offers]);

  const sortedOffers = useMemo(() => {
    let filtered =
      selectedGov === 'all'
        ? offers
        : offers.filter((o) => (o.listing?.governorate || o.business?.city) === selectedGov);

    if (activeTab === 'flash') {
      const flashOnly = filtered.filter((o) => o.is_flash_deal || (o.discount_percent || 0) >= 10);
      filtered = flashOnly.length > 0 ? flashOnly : filtered;
    }

    return [...filtered].sort((a, b) => {
      const spA = Boolean(a.is_sponsored || (a.listing && isListingPromotionActive(a.listing)));
      const spB = Boolean(b.is_sponsored || (b.listing && isListingPromotionActive(b.listing)));
      if (spA !== spB) return spA ? -1 : 1;
      return (b.discount_percent || 0) - (a.discount_percent || 0);
    });
  }, [offers, selectedGov, activeTab]);

  const formatCountdown = (endsAt?: string) => {
    void tick;
    if (!endsAt) return '23:59:59';
    const rawDiff = Math.max(0, Math.floor((new Date(endsAt).getTime() - Date.now()) / 1000));
    if (Number.isNaN(rawDiff) || rawDiff <= 0) return '00:00:00';
    const diff = rawDiff > 86400 ? (rawDiff % 86400 || 86399) : rawDiff;
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const renderOfferCard = (offer: any) => {
    const listing = offer.listing;
    const bundleItems = Array.isArray(offer.bundle_items) ? offer.bundle_items : [];
    const bundleImgs: string[] = bundleItems.map((it: any) => it?.thumb_url || it?.image).filter(Boolean).slice(0, 4);
    const singleImg =
      listing?.thumbnail_urls?.[0] ||
      listing?.images?.[0] ||
      listing?.catalog_product?.images?.[0] ||
      offer?.images?.[0] ||
      offer?.business?.logo_url ||
      '';
    const isSponsored = Boolean(offer.is_sponsored || (listing && isListingPromotionActive(listing)));
    const rating = Number(offer.business?.rating || listing?.business?.rating || 0);
    const revCount = Number(offer.business?.review_count || listing?.business?.review_count || 0);

    const openTarget = () => {
      if (listing) {
        if (listing.listing_kind === 'product' && listing.catalog_product_id) {
          navigate(`/market/product/${listing.catalog_product_id}`);
        } else {
          navigate(`/market/listing/${listing.id}`);
        }
        return;
      }
      if (offer.business?.slug || offer.business_id) {
        navigate(`/business-page/${offer.business?.slug || offer.business_id}`);
      }
    };

    return (
      <article
        key={offer.id}
        onClick={openTarget}
        className="group bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:shadow-md overflow-hidden flex flex-col transition cursor-pointer"
      >
        <div className="relative aspect-square bg-white border-b border-[#F2F2F2] overflow-hidden p-2 flex items-center justify-center">
          {bundleImgs.length >= 2 ? (
            <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[1px] bg-[#E5E7EB]">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="bg-white overflow-hidden">
                  {bundleImgs[idx] ? (
                    <img src={bundleImgs[idx]} alt="" loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#D1D5DB]"><Store size={14} /></div>
                  )}
                </div>
              ))}
            </div>
          ) : singleImg ? (
            <img
              src={singleImg}
              alt={offer.title || listing?.title || 'عرض'}
              loading="lazy"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              className="w-full h-full object-contain group-hover:scale-[1.03] transition duration-300"
            />
          ) : (
            <Store size={24} className="text-[#CCCCCC]" />
          )}

          {offer.discount_percent > 0 && (
            <span className="absolute bottom-2 right-2 px-2 py-0.5 bg-[#00A650] text-white text-[9.5px] font-bold rounded-[4px] shadow-xs">
              {offer.discount_percent}% OFF
            </span>
          )}

          {isSponsored && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#E3EDFB] text-[#3483FA] text-[9px] font-bold flex items-center gap-0.5 rounded">
              <Sparkles size={9} /> مموّل
            </span>
          )}

          <span dir="ltr" className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#FFE600] text-[#333333] text-[9.5px] font-bold tabular-nums flex items-center gap-1">
            <Clock size={9} />
            {formatCountdown(offer.ends_at)}
          </span>
        </div>

        <div className="p-2.5 flex flex-col flex-1 gap-1 bg-white">
          <h3 className="text-[12px] font-normal text-[#333333] line-clamp-2 leading-[1.35] min-h-[32px]">
            {offer.title || listing?.title}
          </h3>

          <div className="flex items-center gap-1">
            <div className="flex items-center gap-[1px] shrink-0">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  size={9}
                  className={revCount > 0 && n <= Math.round(rating) ? 'fill-[#3483FA] text-[#3483FA]' : 'text-[#D1D5DB]'}
                />
              ))}
            </div>
            <span className="text-[9.5px] text-[#666666] truncate">{offer.business?.name || 'بائع معتمد'}</span>
          </div>

          <div className="mt-auto pt-1">
            {offer.offer_price !== null ? (
              <div className="space-y-0.5">
                {offer.previous_price !== null && (
                  <p className="text-[10px] text-[#999999] line-through tabular-nums">
                    {formatMarketPrice(offer.previous_price, offer.currency)}
                  </p>
                )}
                <p className="text-[15px] font-semibold text-[#333333] tabular-nums leading-none">
                  {formatMarketPrice(offer.offer_price, offer.currency)}
                </p>
              </div>
            ) : (
              <span className="text-[11px] font-bold text-[#3483FA] line-clamp-1">
                {offer.terms || 'عرض خاص'}
              </span>
            )}
            <p className="text-[10.5px] font-bold text-[#00A650] flex items-center gap-1 pt-1">
              <span>توصيل متاح</span>
              <Zap size={10} className="fill-[#00A650]" />
            </p>
          </div>
        </div>
      </article>
    );
  };

  const activeFiltersCount = (selectedDeptId !== 'all' ? 1 : 0) + (selectedGov !== 'all' ? 1 : 0);

  return (
    <div className="yr-commercial-light bg-[#EBEBEB] text-[#333333] min-h-screen pb-16" dir="rtl">
      <XToast toast={toast} />

      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFE600] shadow-xs px-3 py-2.5 space-y-2">
          <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
                aria-label="رجوع"
                className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center text-[#333333] shrink-0"
              >
                <ArrowRight size={18} />
              </button>
              <h1 className="text-sm sm:text-base font-black text-[#333333] truncate">العروض والكوبونات</h1>
            </div>
            <button
              type="button"
              onClick={() => (onBackToMarket ? onBackToMarket() : navigate('/market'))}
              className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-bold transition"
            >
              السوق المركزي
            </button>
          </div>

          <div className="max-w-[1200px] mx-auto flex gap-1.5">
            {[
              { id: 'all', label: 'كل العروض', Icon: BadgePercent },
              { id: 'flash', label: 'عروض خاطفة', Icon: Zap },
              { id: 'coupons', label: `الكوبونات (${coupons.length})`, Icon: Ticket },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id as any);
                  setSearchParams(id === 'all' ? {} : { tab: id });
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 transition ${
                  activeTab === id ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </header>
      )}

      <MarketSponsorSlot section="offers" />

      {activeTab === 'coupons' ? (
        <div className="max-w-[1200px] mx-auto px-3 pt-4 space-y-3">
          {coupons.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center space-y-2 shadow-xs">
              <Ticket size={34} className="mx-auto text-[#3483FA]" />
              <p className="text-sm font-bold">لا توجد كوبونات خصم نشطة حالياً</p>
              <p className="text-xs text-[#666666]">يمكن للتجار والإدارة تفعيل كوبونات الخصم من لوحة التحكم لتظهر هنا.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {coupons.map((c) => (
                <div key={c.id} className="bg-white rounded-[8px] p-4 shadow-xs border-r-4 border-[#3483FA] flex items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#E6F7EE] text-[#00A650] text-xs font-black">
                      خصم {c.discount_type === 'percent' ? `${c.discount_value}%` : formatMarketPrice(c.discount_value, c.currency)}
                    </span>
                    <p className="text-xs font-bold text-[#333333] truncate">{c.business?.name || 'كوبون عام على المنصة'}</p>
                    <p className="text-[11px] text-[#666666]">الكود: <b className="text-[#3483FA]">{c.code}</b></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(c.code);
                      notify(`تم نسخ الكوبون ${c.code}`);
                    }}
                    className="px-3 py-2 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Copy size={13} />
                    <span>نسخ</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="px-3 pt-2.5 pb-2.5 border-b border-[#E5E5E5] bg-white space-y-2.5">
            <div className="max-w-[1200px] mx-auto space-y-2">
              <XSearchFilterBar
                theme="light"
                searchQuery={query}
                onSearchChange={setQuery}
                placeholder="ابحث في العروض باسم المنتج، العلامة، أو القسم..."
                activeFiltersCount={activeFiltersCount}
                onOpenFilter={() => {
                  setSelectedDeptId('all');
                  setSelectedGov('all');
                }}
                sectionIcon={<BadgePercent size={18} className="text-[#3483FA]" />}
                trackingSection="offers"
                trackingResultsCount={sortedOffers.length}
              />

              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pt-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedDeptId('all')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                    selectedDeptId === 'all' ? 'bg-[#3483FA] text-white' : 'bg-[#F5F5F5] text-[#333333]'
                  }`}
                >
                  كل العروض
                </button>
                {departments.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDeptId(d.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                      selectedDeptId === d.id ? 'bg-[#3483FA] text-white' : 'bg-[#F5F5F5] text-[#333333]'
                    }`}
                  >
                    {d.name_ar}
                  </button>
                ))}
              </div>

              {availableGovs.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedGov('all')}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap transition ${
                      selectedGov === 'all' ? 'bg-[#3483FA] text-white' : 'bg-[#F5F5F5] text-[#666666]'
                    }`}
                  >
                    كل المحافظات
                  </button>
                  {availableGovs.map((gov) => (
                    <button
                      key={gov}
                      type="button"
                      onClick={() => setSelectedGov(gov)}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap transition ${
                        selectedGov === gov ? 'bg-[#3483FA] text-white' : 'bg-[#F5F5F5] text-[#666666]'
                      }`}
                    >
                      {gov}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <AdBanner section="offers" slot="slot_1" className="border-b border-[#E5E5E5]" />

          <div className="max-w-[1200px] mx-auto px-3 pt-3">
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="aspect-[3/4] rounded-[8px] bg-white animate-pulse" />
                ))}
              </div>
            ) : sortedOffers.length === 0 ? (
              <div className="py-12 text-center px-4 space-y-2 bg-white rounded-[8px] shadow-xs">
                <Tag size={28} className="mx-auto text-[#3483FA]" />
                <p className="text-sm font-bold text-[#333333]">لا توجد عروض نشطة حالياً</p>
                <p className="text-xs text-[#666666]">تظهر هنا العروض السارية فقط وتختفي تلقائياً عند انتهاء مدتها.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                {sortedOffers.map((o) => renderOfferCard(o))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
