import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BadgePercent, Sparkles, Star, Store, Tag } from 'lucide-react';
import { fetchPublicActiveOffersV2 } from '../../services/offersV2Service';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { XSearchFilterBar, XToast, XToastState, toArabicMarketError } from '../common/XMarketUI';
import {
  fetchActiveOffers,
  fetchMarketDepartments,
  formatMarketPrice,
  isListingPromotionActive,
} from '../../services/marketplaceService';
import type { MarketDepartment, MarketOffer } from '../../types/marketplace';

interface Props {
  embedded?: boolean;
  onBackToMarket?: () => void;
}

export const UnifiedOffersView: React.FC<Props> = ({ embedded = false, onBackToMarket }) => {
  const navigate = useNavigate();
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('all');
  const [selectedGov, setSelectedGov] = useState('all');
  const [query, setQuery] = useState('');
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<XToastState | null>(null);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    fetchMarketDepartments(false)
      .then((d) => setDepartments(d.filter((x) => !x.parent_id)))
      .catch(() => {});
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
    const filtered =
      selectedGov === 'all'
        ? offers
        : offers.filter((o) => (o.listing?.governorate || o.business?.city) === selectedGov);

    return [...filtered].sort((a, b) => {
      const spA = Boolean(a.is_sponsored || (a.listing && isListingPromotionActive(a.listing)));
      const spB = Boolean(b.is_sponsored || (b.listing && isListingPromotionActive(b.listing)));
      if (spA !== spB) return spA ? -1 : 1;
      return (b.discount_percent || 0) - (a.discount_percent || 0);
    });
  }, [offers, selectedGov]);

  const formatRemainingTime = (endsAt?: string) => {
    if (!endsAt) return "";
    const diffMs = new Date(endsAt).getTime() - Date.now();
    if (Number.isNaN(diffMs) || diffMs <= 0) return "ينتهي قريباً";
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (days <= 1) return "ينتهي اليوم";
    if (days <= 10) return `باقي ${days} أيام`;
    return `باقي ${days} يوماً`;
  };

  const renderOfferCard = (offer: any) => {
    const listing = offer.listing;
    const bundleItems = Array.isArray((offer as any).bundle_items) ? (offer as any).bundle_items : [];
    const bundleImgs: string[] = bundleItems
      .map((it: any) => it?.thumb_url || it?.image)
      .filter(Boolean)
      .slice(0, 4);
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
    const bizName = offer.business?.name || listing?.business?.name || "";
    const remainingText = formatRemainingTime(offer.ends_at);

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
        className="group bg-[#FFFFFF] rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col transition active:scale-[0.98] cursor-pointer"
      >
        <div className="relative aspect-square bg-[#FFFFFF] border-b border-[#F4F5F7] overflow-hidden">
          {bundleImgs.length >= 2 ? (
            <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[1px] bg-[#E5E7EB]">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="bg-[#FFFFFF] overflow-hidden">
                  {bundleImgs[idx] ? (
                    <img
                      src={bundleImgs[idx]}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#D1D5DB]">
                      <Store size={14} />
                    </div>
                  )}
                </div>
              ))}
              {bundleItems.length > 4 && (
                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 bg-[#111827]/85 text-white text-[8.5px] font-bold rounded-full">
                  +{bundleItems.length - 4} أصناف
                </span>
              )}
            </div>
          ) : singleImg ? (
            <img
              src={singleImg}
              alt={offer.title || listing?.title || 'عرض'}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#9CA3AF]">
              <Store size={20} strokeWidth={1.5} />
            </div>
          )}

          {offer.discount_percent > 0 && (
            <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 bg-[#00A650] text-white text-[#3483FA] text-[9px] font-extrabold rounded-full shadow-xs">
              -{offer.discount_percent}%
            </span>
          )}

          {isSponsored && (
            <span className="absolute top-1.5 right-1.5 px-2 py-0.5 bg-[#00A650] text-white text-[#3483FA] text-[8.5px] font-extrabold flex items-center gap-0.5 rounded-full shadow-xs">
              <Sparkles size={8} />
              مميز
            </span>
          )}
        </div>

        <div className="p-2 flex flex-col flex-1 gap-1 bg-[#FFFFFF]">
          <h3 className="text-[11px] font-bold text-[#111827] line-clamp-2 leading-[1.3] min-h-[28px] break-words">
            {offer.title || listing?.title}
          </h3>

          <div className="flex items-center gap-1 pt-0.5">
            <div className="flex items-center gap-[1px] shrink-0">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  size={8.5}
                  className={
                    revCount > 0 && n <= Math.round(rating)
                      ? "fill-[#3483FA] text-[#3483FA]"
                      : "text-[#D1D5DB]"
                  }
                />
              ))}
            </div>
            <span className="text-[9px] font-bold text-[#111827] tabular-nums">
              {revCount > 0 && rating > 0 ? rating.toFixed(1) : "جديد"}
            </span>
          </div>

          <div className="mt-auto pt-0.5">
            {offer.offer_price !== null ? (
              <div className="flex items-baseline gap-1 flex-wrap min-w-0">
                <span className="text-[11.5px] sm:text-[12.5px] font-extrabold text-[#3483FA] leading-tight tabular-nums">
                  {formatMarketPrice(offer.offer_price, offer.currency)}
                </span>
                {offer.previous_price !== null && (
                  <span className="text-[9px] text-[#9CA3AF] line-through leading-tight tabular-nums">
                    {formatMarketPrice(offer.previous_price, offer.currency)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[10px] font-bold text-[#3483FA] line-clamp-1">
                {offer.terms || 'عرض خاص'}
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  const activeFiltersCount = (selectedDeptId !== 'all' ? 1 : 0) + (selectedGov !== 'all' ? 1 : 0);

  return (
    <div className="yr-commercial-light bg-[#EBEBEB] text-[#111827] min-h-[75vh] pb-12 font-['Cairo',sans-serif]" dir="rtl">
      <XToast toast={toast} />

      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFE600] shadow-[0_1px_2px_rgba(0,0,0,0.10)] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              aria-label="رجوع"
              className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333] shrink-0 transition shadow-xs"
            >
              <ArrowRight size={18} />
            </button>
            <h1 className="text-sm sm:text-base font-black text-[#111827] truncate">العروض والتخفيضات</h1>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => (onBackToMarket ? onBackToMarket() : navigate('/market'))}
              className="px-3 py-1.5 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[11px] font-bold transition"
            >
              السوق المركزي
            </button>
            <div className="w-9 h-9 rounded-full bg-[#EBEBEB] flex items-center justify-center text-[#3483FA]">
              <BadgePercent size={20} />
            </div>
          </div>
        </header>
      )}

      <MarketSponsorSlot section="offers" />

      <div className="px-3 pt-2.5 pb-2.5 border-b border-[#F2F3F5] bg-[#FFFFFF] space-y-2.5">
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
            className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
              selectedDeptId === 'all'
                ? 'bg-[#3483FA] text-white'
                : 'bg-[#F4F5F7] text-[#4B5563]'
            }`}
          >
            كل العروض
          </button>
          {departments.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedDeptId(d.id)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                selectedDeptId === d.id
                  ? 'bg-[#3483FA] text-white'
                  : 'bg-[#F4F5F7] text-[#4B5563]'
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
                selectedGov === 'all'
                  ? 'bg-[#3483FA] text-white'
                  : 'bg-[#F4F5F7] text-[#6B7280]'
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
                  selectedGov === gov
                    ? 'bg-[#3483FA] text-white'
                    : 'bg-[#F4F5F7] text-[#6B7280]'
                }`}
              >
                {gov}
              </button>
            ))}
          </div>
        )}
      </div>

      <AdBanner section="offers" slot="slot_1" className="border-b border-[#F2F3F5]" />

      <div className="px-3 pt-3">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-2xl bg-[#FFFFFF] animate-pulse" />
            ))}
          </div>
        ) : sortedOffers.length === 0 ? (
          <div className="py-12 text-center px-4 space-y-2 bg-[#FFFFFF] rounded-2xl">
            <Tag size={28} className="mx-auto text-[#3483FA]" />
            <p className="text-sm font-bold text-[#111827]">لا توجد عروض نشطة حالياً</p>
            <p className="text-xs text-[#6B7280]">تظهر هنا العروض السارية فقط وتختفي تلقائياً عند انتهاء مدتها.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {sortedOffers.map((o) => renderOfferCard(o))}
          </div>
        )}
      </div>
    </div>
  );
};
