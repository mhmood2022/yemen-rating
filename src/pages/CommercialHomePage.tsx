import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BadgePercent, Building2, Car, ChevronLeft, Eye, Factory, HeartHandshake,
  Landmark, MapPin, Megaphone, Menu, PlaySquare, Search, ShoppingBag,
  ShoppingCart, Smartphone, Star, Store, Tag, Truck, Utensils, X, Zap,
  Hospital, GraduationCap, Wrench
} from 'lucide-react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { MarketSponsorSlot } from '../components/ads/MarketSponsorSlot';
import { AdBanner } from '../components/common/AdBanner';
import {
  fetchCommercialHomeData,
  formatMarketPrice,
  type CommercialBusinessCard,
  type CommercialHomeData,
} from '../services/commercialHomeService';
import { fetchMyCartItems, getEffectivePrice, isListingPromotionActive } from '../services/marketplaceService';
import { runGlobalSearch, type GlobalSearchResult } from '../services/globalSearchService';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import type { MarketListing, MarketOffer } from '../types/marketplace';
import type { HomeLayoutSection } from '../types/commercePhase2';

export const CommercialHomePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchGov, setSearchGov] = useState('all');
  const [govPickerOpen, setGovPickerOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<GlobalSearchResult | null>(null);
  const [liveSearching, setLiveSearching] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CommercialHomeData | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [slot1HasAd, setSlot1HasAd] = useState(false);
  const [slot2HasAd, setSlot2HasAd] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchCommercialHomeData()
      .then((res) => { if (alive) setData(res); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });

    fetchMyCartItems()
      .then((items) => { if (alive) setCartCount(items?.length || 0); })
      .catch(() => {});

    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setLiveResults(null);
      setLiveSearching(false);
      return;
    }
    let alive = true;
    setLiveSearching(true);
    const t = setTimeout(() => {
      runGlobalSearch({ query: q, governorate: searchGov, scope: 'all', limitPerGroup: 6 })
        .then((res) => { if (alive) setLiveResults(res); })
        .catch(() => {})
        .finally(() => { if (alive) setLiveSearching(false); });
    }, 220);
    return () => { alive = false; clearTimeout(t); };
  }, [searchQuery, searchGov]);

  const openFullSearch = (customQ?: string) => {
    const q = (customQ ?? searchQuery).trim();
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (searchGov !== 'all') sp.set('gov', searchGov);
    setSearchFocused(false);
    navigate(`/search?${sp.toString()}`);
  };

  // بوابات الدخول السريعة بنمط Mercado Libre الدائري
  const quickShortcuts = [
    { id: 'offers', title: 'عروض اليوم', route: '/offers', Icon: Tag, pill: 'خصم', pillCls: 'bg-[#00A650] text-white' },
    { id: 'market', title: 'السوق المركزي', route: '/market', Icon: ShoppingBag },
    { id: 'clips', title: 'كليبس', route: '/clips', Icon: PlaySquare, pill: 'جديد', pillCls: 'bg-[#3483FA] text-white' },
    { id: 'phones', title: 'الهواتف', route: '/phones', Icon: Smartphone },
    { id: 'energy', title: 'الطاقة الشمسية', route: '/energy', Icon: Zap },
    { id: 'cars', title: 'السيارات', route: '/cars', Icon: Car },
    { id: 'properties', title: 'العقارات', route: '/properties', Icon: Building2 },
    { id: 'stores', title: 'المتاجر الرسمية', route: '/stores', Icon: Store },
    { id: 'factories', title: 'المصانع', route: '/factories', Icon: Factory },
    { id: 'transport', title: 'النقل والشحن', route: '/transport', Icon: Truck },
    { id: 'wedding', title: 'الأعراس', route: '/wedding-guide', Icon: HeartHandshake },
    { id: 'banks', title: 'البنوك والصرافة', route: '/banks', Icon: Landmark },
    { id: 'hospitals', title: 'المستشفيات', route: '/hospitals', Icon: Hospital },
    { id: 'education', title: 'التعليم', route: '/education', Icon: GraduationCap },
    { id: 'restaurants', title: 'المطاعم', route: '/restaurants', Icon: Utensils },
    { id: 'workshops', title: 'الورش', route: '/workshops', Icon: Wrench },
  ];

  // بطاقة منتج مطابقة لأبعاد وهوية Mercado Libre (صورة بيضاء مربعة + عنوان + سعر + خصم أخضر + توصيل أخضر)
  const renderMlProductCard = (item: MarketListing, isSponsored = false) => {
    const eff = getEffectivePrice(item);
    const img = item.thumbnail_urls?.[0] || item.images?.[0] || item.catalog_product?.images?.[0] || '';
    const targetPath =
      item.listing_kind === 'product' && item.catalog_product_id
        ? `/market/product/${item.catalog_product_id}`
        : `/market/listing/${item.id}`;
    const discountPct =
      eff.hasActiveOffer && eff.previousPrice && eff.price && eff.previousPrice > eff.price
        ? Math.round(((eff.previousPrice - eff.price) / eff.previousPrice) * 100)
        : 0;

    return (
      <article
        key={item.id}
        onClick={() => navigate(targetPath)}
        className="w-[158px] sm:w-[216px] shrink-0 bg-white rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.12)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition cursor-pointer overflow-hidden flex flex-col"
      >
        <div className="relative aspect-square w-full bg-white border-b border-[#F0F0F0] flex items-center justify-center overflow-hidden p-2">
          {img ? (
            <img src={img} alt={item.title} loading="lazy" className="w-full h-full object-contain" />
          ) : (
            <Store size={28} className="text-[#CCCCCC]" />
          )}
          {isSponsored && (
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#E3EDFB] text-[#3483FA] text-[9px] font-bold">
              مموّل
            </span>
          )}
        </div>
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
          <h3 className="text-[12px] sm:text-[13px] font-normal text-[#333333] line-clamp-2 leading-[1.35] min-h-[34px]">
            {item.title}
          </h3>
          <div className="space-y-0.5">
            {eff.hasActiveOffer && eff.previousPrice !== null && (
              <p className="text-[11px] text-[#999999] line-through tabular-nums">
                {formatMarketPrice(eff.previousPrice, item.currency)}
              </p>
            )}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[16px] sm:text-[18px] font-semibold text-[#333333] tabular-nums leading-none">
                {item.allow_quote_request && !eff.price
                  ? 'عرض سعر'
                  : formatMarketPrice(eff.price, item.currency)}
              </span>
              {discountPct > 0 && (
                <span className="text-[11px] sm:text-[12px] font-semibold text-[#00A650]">
                  {discountPct}% OFF
                </span>
              )}
            </div>
            {item.delivery_available && (
              <p className="text-[11px] font-semibold text-[#00A650]">توصيل متاح</p>
            )}
            {(item.governorate || item.business?.city) && (
              <p className="text-[10px] text-[#999999] truncate">
                {item.governorate || item.business?.city}
              </p>
            )}
          </div>

          {/* الشريط الأخضر للتوصيل المطابق لصورة Mercado Libre 4 */}
          <div className="max-w-[1200px] mx-auto px-3 pt-1">
            <button
              type="button"
              onClick={() => navigate('/market')}
              className="w-full py-2 px-3 rounded-[6px] bg-[#00A650] hover:bg-[#009446] text-white text-xs font-bold flex items-center justify-between shadow-xs transition"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Truck size={15} className="shrink-0" />
                <span className="truncate">توصيل متوفر في المحافظات اليمنية عبر شركائنا والتجار</span>
              </span>
              <ChevronLeft size={15} className="shrink-0" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  // بطاقة عرض يومي / خاطف بنمط Mercado Libre
  const renderMlOfferCard = (off: MarketOffer) => {
    const img =
      off.listing?.thumbnail_urls?.[0] ||
      off.listing?.images?.[0] ||
      off.listing?.catalog_product?.images?.[0] ||
      (off as any)?.images?.[0] ||
      off.business?.logo_url ||
      '';
    const targetPath = off.listing?.catalog_product_id
      ? `/market/product/${off.listing.catalog_product_id}`
      : off.listing_id
      ? `/market/listing/${off.listing_id}`
      : off.business_id
      ? `/business-page/${off.business_id}`
      : '/offers';

    return (
      <article
        key={off.id}
        onClick={() => navigate(targetPath)}
        className="w-[158px] sm:w-[216px] shrink-0 bg-white rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.12)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition cursor-pointer overflow-hidden flex flex-col"
      >
        <div className="relative aspect-square w-full bg-white border-b border-[#F0F0F0] flex items-center justify-center overflow-hidden p-2">
          {img ? (
            <img src={img} alt={off.title} loading="lazy" className="w-full h-full object-contain" />
          ) : (
            <BadgePercent size={28} className="text-[#CCCCCC]" />
          )}
          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-[#3483FA] text-white text-[9.5px] font-bold">
            عرض اليوم
          </span>
        </div>
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
          <h3 className="text-[12px] sm:text-[13px] text-[#333333] line-clamp-2 leading-[1.35] min-h-[34px]">
            {off.title}
          </h3>
          <div className="space-y-0.5">
            {off.previous_price !== null && (
              <p className="text-[11px] text-[#999999] line-through tabular-nums">
                {formatMarketPrice(off.previous_price, off.currency)}
              </p>
            )}
            <div className="flex items-center gap-1.5 flex-wrap">
              {off.offer_price !== null && (
                <span className="text-[16px] sm:text-[18px] font-semibold text-[#333333] tabular-nums leading-none">
                  {formatMarketPrice(off.offer_price, off.currency)}
                </span>
              )}
              {off.discount_percent > 0 && (
                <span className="text-[11px] font-semibold text-[#00A650]">
                  -{off.discount_percent}%
                </span>
              )}
            </div>
            {off.business?.name && (
              <p className="text-[10.5px] text-[#666666] truncate">{off.business.name}</p>
            )}
          </div>
        </div>
      </article>
    );
  };

  // بطاقة متجر رسمي / منشأة / مصنع بنمط Mercado Libre Official Stores
  const renderMlBusinessCard = (biz: CommercialBusinessCard, badgeLabel?: string) => {
    const hasRating = biz.reviewCount > 0 && biz.rating > 0;
    return (
      <article
        key={biz.id}
        onClick={() => navigate(`/business-page/${biz.id}`)}
        className="w-[164px] sm:w-[224px] shrink-0 bg-white rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.12)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition cursor-pointer overflow-hidden flex flex-col"
      >
        <div className="relative h-20 sm:h-24 w-full bg-[#F5F5F5] overflow-hidden">
          {biz.coverUrl ? (
            <img src={biz.coverUrl} alt={biz.name} loading="lazy" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-l from-[#3483FA]/15 to-[#FFE600]/30" />
          )}
          {badgeLabel && (
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-white/95 text-[#3483FA] text-[9px] font-bold shadow-xs">
              {badgeLabel}
            </span>
          )}
        </div>
        <div className="px-3 pb-3 -mt-6 relative flex-1 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-md bg-white border border-[#E6E6E6] shadow-xs overflow-hidden flex items-center justify-center mb-1.5">
            {biz.logoUrl ? (
              <img src={biz.logoUrl} alt={biz.name} loading="lazy" className="w-full h-full object-contain p-1" />
            ) : (
              <span className="text-base font-black text-[#3483FA]">{biz.name[0] || 'ي'}</span>
            )}
          </div>
          <div className="flex items-center justify-center gap-1 w-full">
            <h3 className="text-[12.5px] font-bold text-[#333333] truncate">{biz.name}</h3>
            {biz.isVerified && (
              <VerifiedBadge type={biz.badgeType === 'none' ? 'blue' : biz.badgeType} size={11} />
            )}
          </div>
          <p className="text-[10.5px] text-[#666666] truncate w-full mt-0.5">
            {biz.categoryName} • {biz.city}
          </p>
          <div className="mt-1.5 flex items-center justify-center gap-2 text-[10.5px] text-[#666666]">
            {hasRating ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#333333]">
                <Star size={11} className="fill-[#3483FA] text-[#3483FA]" />
                {biz.rating.toFixed(1)} ({biz.reviewCount})
              </span>
            ) : (
              <span>منشأة مسجلة</span>
            )}
            <span className="inline-flex items-center gap-0.5">
              <Eye size={10} /> {biz.viewsCount || 0}
            </span>
          </div>
        </div>
      </article>
    );
  };

  const orderedSections = useMemo<HomeLayoutSection[]>(() => {
    const raw = data?.layoutSections || [];
    if (raw.length > 0) return raw.filter((s) => s.is_enabled);
    return [
      { id: '1', section_key: 'hero_ad_main', title_ar: 'حملات مميزة', subtitle_ar: '', section_type: 'ad_slot', max_items: 3, sort_order: 1, is_enabled: true, hide_when_empty: false, config: {} },
      { id: '2', section_key: 'promoted_offers', title_ar: 'عروض اليوم', subtitle_ar: '', section_type: 'promoted_offers', max_items: 8, sort_order: 2, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '3', section_key: 'promoted_products', title_ar: 'منتجات قد تهمك', subtitle_ar: '', section_type: 'promoted_products', max_items: 10, sort_order: 3, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '4', section_key: 'promoted_businesses', title_ar: 'المتاجر الرسمية والمنشآت', subtitle_ar: '', section_type: 'promoted_businesses', max_items: 8, sort_order: 4, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '5', section_key: 'directory_factories', title_ar: 'دليل المصانع والشركات', subtitle_ar: '', section_type: 'directory_factories', max_items: 6, sort_order: 5, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '6', section_key: 'directory_transport', title_ar: 'دليل النقل والشحن', subtitle_ar: '', section_type: 'directory_transport', max_items: 6, sort_order: 6, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '7', section_key: 'directory_wedding', title_ar: 'دليل الأعراس', subtitle_ar: '', section_type: 'directory_wedding', max_items: 6, sort_order: 7, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '8', section_key: 'top_rated', title_ar: 'الأعلى تقييماً', subtitle_ar: '', section_type: 'top_rated', max_items: 8, sort_order: 8, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '9', section_key: 'advertiser_cta', title_ar: 'روّج وبِع على Yemen Rating', subtitle_ar: '', section_type: 'advertiser_cta', max_items: 1, sort_order: 9, is_enabled: true, hide_when_empty: false, config: {} },
    ];
  }, [data?.layoutSections]);

  const selectedGovLabel = useMemo(() => {
    if (searchGov === 'all') return 'كل المحافظات اليمنية';
    return YEMEN_GOV_FILTER_OPTIONS.find((o) => o.value === searchGov)?.label || searchGov;
  }, [searchGov]);

  const renderSectionBlock = (sec: HomeLayoutSection) => {
    if (!data) return null;

    switch (sec.section_type) {
      case 'ad_slot':
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto px-3">
            {sec.section_key === 'hero_ad_main' ? (
              <>
                <AdBanner
                  section="home"
                  slot="slot_1"
                  onAdResolved={(id) => setSlot1HasAd(Boolean(id))}
                  className="rounded-md overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.12)] bg-white max-h-40 sm:max-h-60"
                />
                {!slot1HasAd && (
                  <div
                    onClick={() => navigate('/offers')}
                    className="rounded-md bg-gradient-to-l from-[#2D3277] via-[#3483FA] to-[#1D4ED8] text-white p-4 sm:p-6 flex items-center justify-between gap-4 cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.14)]"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block px-2 py-0.5 rounded bg-[#FFE600] text-[#333333] text-[10px] font-black">
                        عروض وتجارة اليمن
                      </span>
                      <h2 className="text-base sm:text-2xl font-black leading-tight">
                        تسوق المنتجات، قارن البائعين، وتواصل مع المصانع والخدمات
                      </h2>
                      <div className="pt-1 flex items-center gap-2">
                        <span className="px-3.5 py-1.5 rounded bg-white text-[#3483FA] text-xs font-bold">
                          تصفح العروض
                        </span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); navigate('/subscriptions'); }}
                          className="px-3.5 py-1.5 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
                        >
                          احجز هذه المساحة
                        </button>
                      </div>
                    </div>
                    <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                      <BadgePercent className="w-9 h-9 sm:w-12 sm:h-12 text-[#FFE600]" />
                    </div>
                  </div>
                )}
              </>
            ) : (
              <AdBanner
                section="home"
                slot="slot_2"
                onAdResolved={(id) => setSlot2HasAd(Boolean(id))}
                className="rounded-md overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.12)] bg-white"
              />
            )}
          </section>
        );

      case 'promoted_offers': {
        const list = (data.featuredOffers.length > 0 ? data.featuredOffers : data.latestOffers).slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        const flashList = list.slice(0, 3);
        const gridOffers = list.slice(0, 6);
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto px-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/offers')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>عرض الكل</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {/* بطاقة عروض خاطفة ذات الإطار الأصفر والعداد المطابقة لصورة 1 */}
              {flashList.length > 0 && (
                <div
                  onClick={() => navigate('/offers')}
                  className="bg-white rounded-[8px] border-2 border-[#FFE600] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.10)] cursor-pointer flex flex-col"
                >
                  <div className="bg-[#FFE600] px-2.5 py-2 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black text-[#333333] leading-tight">عروض خاطفة</span>
                    <span className="bg-white px-1.5 py-0.5 rounded text-[10px] font-bold text-[#333333] tabular-nums">
                      02:30:00
                    </span>
                  </div>
                  <div className="p-2 divide-y divide-[#F0F0F0] flex-1 flex flex-col justify-between">
                    {flashList.map((f) => {
                      const fImg = f.listing?.thumbnail_urls?.[0] || f.listing?.images?.[0] || f.listing?.catalog_product?.images?.[0] || f.business?.logo_url || '';
                      return (
                        <div key={f.id} className="py-1.5 flex items-center gap-2">
                          <div className="w-12 h-12 rounded bg-[#F8F8F8] shrink-0 overflow-hidden flex items-center justify-center p-0.5">
                            {fImg ? <img src={fImg} alt={f.title} className="w-full h-full object-contain" /> : <BadgePercent size={16} className="text-[#CCCCCC]" />}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            {f.discount_percent > 0 && (
                              <span className="inline-block px-1.5 py-[1px] rounded bg-[#FFE600]/75 text-[#333333] text-[9px] font-bold">
                                {f.discount_percent}% OFF
                              </span>
                            )}
                            {f.previous_price !== null && (
                              <p className="text-[9.5px] text-[#999999] line-through leading-none tabular-nums">
                                {formatMarketPrice(f.previous_price, f.currency)}
                              </p>
                            )}
                            {f.offer_price !== null && (
                              <p className="text-[12px] font-bold text-[#333333] leading-none tabular-nums">
                                {formatMarketPrice(f.offer_price, f.currency)}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {gridOffers.map((off) => {
                const img = off.listing?.thumbnail_urls?.[0] || off.listing?.images?.[0] || off.listing?.catalog_product?.images?.[0] || (off as any)?.images?.[0] || off.business?.logo_url || '';
                const targetPath = off.listing?.catalog_product_id ? `/market/product/${off.listing.catalog_product_id}` : off.listing_id ? `/market/listing/${off.listing_id}` : off.business_id ? `/business-page/${off.business_id}` : '/offers';
                return (
                  <article
                    key={off.id}
                    onClick={() => navigate(targetPath)}
                    className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] overflow-hidden cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square bg-white p-2 flex items-center justify-center border-b border-[#F5F5F5]">
                      {img ? <img src={img} alt={off.title} className="w-full h-full object-contain" /> : <BadgePercent size={24} className="text-[#CCCCCC]" />}
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[4px] bg-[#3483FA] text-white text-[9.5px] font-bold">
                        عرض اليوم
                      </span>
                    </div>
                    <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                      <h3 className="text-[12.5px] text-[#333333] line-clamp-2 leading-[1.3]">{off.title}</h3>
                      <div className="space-y-0.5">
                        {off.previous_price !== null && <p className="text-[10.5px] text-[#999999] line-through tabular-nums">{formatMarketPrice(off.previous_price, off.currency)}</p>}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {off.offer_price !== null && <span className="text-[16px] font-normal text-[#333333] tabular-nums">{formatMarketPrice(off.offer_price, off.currency)}</span>}
                          {off.discount_percent > 0 && <span className="px-1.5 py-0.5 rounded bg-[#00A650] text-white text-[10px] font-bold">{off.discount_percent}% OFF</span>}
                        </div>
                        <p className="text-[10.5px] text-[#00A650] font-bold">توصيل متاح</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      }

      case 'promoted_products': {
        const paidIds = new Set(data.featuredProducts.map((p) => p.id));
        const combined = [...data.featuredProducts, ...data.latestProducts.filter((p) => !paidIds.has(p.id))].slice(0, sec.max_items);
        if (combined.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/market')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>السوق المركزي</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 px-3">
              {combined.map((item) => (
                <div key={item.id} className="[&>article]:w-full">
                  {renderMlProductCard(item, paidIds.has(item.id) || isListingPromotionActive(item))}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'promoted_businesses': {
        const list = (data.featuredBusinesses.length > 0 ? data.featuredBusinesses : data.latestBusinesses).slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/businesses')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>كافة المنشآت</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b, b.isPaidSubscriber ? 'مروّج' : b.isVerified ? 'متجر رسمي' : undefined))}
            </div>
          </section>
        );
      }

      case 'market_sponsors':
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto px-3">
            <MarketSponsorSlot section="home" />
          </section>
        );

      case 'directory_factories': {
        const list = data.factoriesBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/factories')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>دليل المصانع</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b, 'مصنع'))}
            </div>
          </section>
        );
      }

      case 'directory_transport': {
        const list = data.transportBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/transport')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>دليل النقل</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b, 'نقل وشحن'))}
            </div>
          </section>
        );
      }

      case 'directory_wedding': {
        const list = data.weddingBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/wedding-guide')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>دليل الأعراس</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b))}
            </div>
          </section>
        );
      }

      case 'top_rated': {
        const list = data.topRatedBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/businesses')} className="text-[12px] sm:text-[13px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>الترتيب الطبيعي</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b))}
            </div>
          </section>
        );
      }

      case 'most_visited': {
        const list = data.mostVisitedBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[20px] font-semibold text-[#333333]">{sec.title_ar}</h2>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b))}
            </div>
          </section>
        );
      }

      case 'advertiser_cta':
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto px-3">
            {!slot2HasAd && (
              <div className="mb-3 rounded-md overflow-hidden">
                <AdBanner section="home" slot="slot_2" onAdResolved={(id) => setSlot2HasAd(Boolean(id))} />
              </div>
            )}
            <div className="bg-white rounded-md shadow-[0_1px_2px_rgba(0,0,0,0.12)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[#3483FA] text-xs font-bold">
                  <Megaphone size={15} />
                  <span>بِع وروّج منتجاتك ومنشأتك على Yemen Rating</span>
                </div>
                <p className="text-xs text-[#666666]">
                  مساحات ظهور مدفوعة في الرئيسية والأسواق، أو انشر إعلانك المبوب كفرد أو تاجر أو مصنع.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/subscriptions')}
                  className="px-4 py-2 rounded-md bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-semibold transition"
                >
                  باقات الظهور والإعلان
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/owner')}
                  className="px-4 py-2 rounded-md bg-[#E3EDFB] hover:bg-[#D2E3FA] text-[#3483FA] text-xs font-semibold transition"
                >
                  مركز البائعين
                </button>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#333333] pb-20 font-['Cairo',sans-serif]" dir="rtl">
      {/* شريط Mercado Libre الأصفر العلوي الثابت */}
      <header className="sticky top-0 z-40 bg-[#FFE600] shadow-[0_1px_2px_rgba(0,0,0,0.10)]">
        <div className="max-w-[1200px] mx-auto px-3 pt-2.5 pb-2 space-y-1.5" ref={searchBoxRef}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('yr-open-side-drawer'))}
              aria-label="القائمة"
              className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333] shrink-0"
            >
              <Menu size={21} />
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="hidden sm:flex items-center gap-1.5 shrink-0 px-1"
            >
              <span className="text-sm font-black tracking-tight text-[#2D3277]">Yemen Rating</span>
            </button>

            {/* حقل البحث الدائري الأبيض المطابق لـ Mercado Libre */}
            <form
              onSubmit={(e) => { e.preventDefault(); openFullSearch(); }}
              className="flex-1 flex items-center h-9 sm:h-10 bg-white rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.15)] px-3.5 gap-2"
            >
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchFocused(true); }}
                placeholder="ابحث عن منتجات، ماركات، متاجر أو خدمات..."
                className="flex-1 min-w-0 h-full bg-transparent text-[13px] text-[#333333] placeholder-[#999999] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setLiveResults(null); }}
                  className="text-[#999999] hover:text-[#333333]"
                >
                  <X size={15} />
                </button>
              )}
              <button type="submit" aria-label="بحث" className="text-[#666666] hover:text-[#333333] shrink-0">
                <Search size={17} />
              </button>
            </form>

            <button
              type="button"
              onClick={() => navigate('/cart')}
              aria-label="سلة المشتريات"
              className="relative w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333] shrink-0"
            >
              <ShoppingCart size={20} />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] rounded-full bg-[#3483FA] text-white text-[9.5px] font-bold flex items-center justify-center px-1">
                  {cartCount}
                </span>
              )}
            </button>
          </div>

          {/* شريط المحافظة + روابط التنقل السريعة */}
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#333333]">
            <button
              type="button"
              onClick={() => setGovPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1 hover:opacity-80 font-medium truncate"
            >
              <MapPin size={13} className="shrink-0" />
              <span className="truncate">التصفح في: <b>{selectedGovLabel}</b></span>
            </button>

            <nav className="hidden md:flex items-center gap-4 text-[12px] font-medium">
              <button onClick={() => navigate('/market')} className="hover:text-black">الأقسام</button>
              <button onClick={() => navigate('/offers')} className="hover:text-black">العروض</button>
              <button onClick={() => navigate('/clips')} className="hover:text-black">كليبس</button>
              <button onClick={() => navigate('/cars')} className="hover:text-black">السيارات</button>
              <button onClick={() => navigate('/properties')} className="hover:text-black">العقارات</button>
              <button onClick={() => navigate('/factories')} className="hover:text-black">المصانع</button>
              <button onClick={() => navigate('/owner')} className="hover:text-black">بِع معنا</button>
            </nav>
          </div>

          {/* محدد المحافظة */}
          {govPickerOpen && (
            <div className="bg-white rounded-md shadow-lg border border-[#E6E6E6] p-2.5 flex flex-wrap gap-1.5">
              {YEMEN_GOV_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => { setSearchGov(opt.value); setGovPickerOpen(false); }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                    searchGov === opt.value
                      ? 'bg-[#3483FA] text-white'
                      : 'bg-[#F5F5F5] text-[#333333] hover:bg-[#E6E6E6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* نتائج البحث الفوري */}
          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="bg-white rounded-md shadow-xl border border-[#E6E6E6] max-h-80 overflow-y-auto divide-y divide-[#F0F0F0]">
              {liveSearching ? (
                <div className="p-3 text-xs text-[#666666]">جارٍ البحث...</div>
              ) : !liveResults || (liveResults.businesses.length === 0 && liveResults.products.length === 0) ? (
                <div className="p-3 text-xs text-[#666666]">لا توجد نتائج مطابقة لـ "{searchQuery}"</div>
              ) : (
                <>
                  {liveResults.products.slice(0, 5).map((l: any) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setSearchFocused(false);
                        navigate(l.catalog_product_id ? `/market/product/${l.catalog_product_id}` : `/market/listing/${l.id}`);
                      }}
                      className="w-full px-3 py-2 text-right hover:bg-[#F5F5F5] flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[#333333] truncate">{l.title}</span>
                      <span className="text-[#3483FA] font-semibold shrink-0">{formatMarketPrice(l.price, l.currency)}</span>
                    </button>
                  ))}
                  {liveResults.businesses.slice(0, 4).map((b: any) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => { setSearchFocused(false); navigate(`/business-page/${b.id}`); }}
                      className="w-full px-3 py-2 text-right hover:bg-[#F5F5F5] flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[#333333] truncate">{b.name}</span>
                      <span className="text-[11px] text-[#666666] shrink-0">{b.city}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => openFullSearch()}
                    className="w-full py-2.5 text-center text-xs font-bold text-[#3483FA] hover:bg-[#F5F5F5]"
                  >
                    عرض كل نتائج البحث ←
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="space-y-5">
        {/* تدرج Mercado Libre المميز من الأصفر أعلى الصفحة إلى الخلفية الرمادية */}
        <div className="bg-gradient-to-b from-[#FFE600] via-[#FFE600]/45 to-[#EBEBEB] pt-2 pb-3 space-y-4">
          {/* أول مساحة إعلانية (البانر الرئيسي) */}
          {orderedSections
            .filter((s) => s.section_key === 'hero_ad_main')
            .map(renderSectionBlock)}

          {/* صف الاختصارات الدائرية المطابق لتطبيق Mercado Libre */}
          <div className="max-w-[1200px] mx-auto">
            <div className="flex gap-3 sm:gap-4 overflow-x-auto hide-scrollbar px-3 py-1">
              {quickShortcuts.map(({ id, title, route, Icon, pill, pillCls }: any) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(route)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] sm:w-[74px] group relative"
                >
                  <div className="relative w-[54px] h-[54px] sm:w-[58px] sm:h-[58px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.14)] group-hover:shadow-md flex items-center justify-center text-[#333333] group-hover:text-[#3483FA] transition">
                    <Icon size={22} strokeWidth={1.6} />
                    {pill && (
                      <span className={`absolute -top-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[8.5px] font-bold shadow-xs ${pillCls}`}>
                        {pill}
                      </span>
                    )}
                  </div>
                  <span className="text-[10.5px] sm:text-[11px] font-medium text-[#333333] text-center leading-tight line-clamp-2">
                    {title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="max-w-[1200px] mx-auto px-3 space-y-4">
            <div className="h-44 rounded-md bg-white animate-pulse" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="h-52 rounded-md bg-white animate-pulse" />
              <div className="h-52 rounded-md bg-white animate-pulse" />
              <div className="h-52 rounded-md bg-white animate-pulse hidden sm:block" />
              <div className="h-52 rounded-md bg-white animate-pulse hidden sm:block" />
            </div>
          </div>
        ) : (
          orderedSections
            .filter((s) => s.section_key !== 'hero_ad_main' && s.section_type !== 'hero_search' && s.section_type !== 'market_gateways' && s.section_type !== 'footer')
            .map(renderSectionBlock)
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
