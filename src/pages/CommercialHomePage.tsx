import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BadgePercent,
  Building2,
  Car,
  Factory,
  ChevronLeft,
  Eye,
  Globe,
  HeartHandshake,
  LayoutGrid,
  MapPin,
  Megaphone,
  Menu,
  Navigation,
  Phone,
  Search,
  ShoppingBag,
  Smartphone,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  TrendingUp,
  Truck,
  Utensils,
  Wrench,
  X,
  Zap, GraduationCap, School, Hospital } from 'lucide-react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { MarketSponsorSlot } from '../components/ads/MarketSponsorSlot';
import { AdBanner } from '../components/common/AdBanner';
import { MarketListingCard } from '../components/market/MarketListingCard';
import {
  fetchCommercialHomeData,
  formatMarketPrice,
  type CommercialBusinessCard,
  type CommercialHomeData,
} from '../services/commercialHomeService';
import { fetchMarketDepartments, getEffectivePrice } from '../services/marketplaceService';
import type { MarketDepartment } from '../types/marketplace';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  isCommunityVisible,
  isSectionVisible,
  SECTIONS_UPDATED_EVENT,
  type CommunitySection,
} from '../services/sectionsService';

export const CommercialHomePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<CommercialHomeData | null>(null);
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const [slot1HasAd, setSlot1HasAd] = useState<boolean>(false);
  const [slot2HasAd, setSlot2HasAd] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;
    fetchCommunitySections().then((list) => {
      if (alive) setSections(list);
    });
    const onSecUpdate = () => setSections(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);

    fetchMarketDepartments(false)
      .then((depts) => {
        if (alive) setDepartments(depts.filter((d) => !d.parent_id).slice(0, 8));
      })
      .catch(() => {});

    fetchCommercialHomeData()
      .then((res) => {
        if (alive) setData(res);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      window.removeEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);
    };
  }, []);

  const communityEnabled = useMemo(() => isCommunityVisible(sections), [sections]);
  const marketVisible = useMemo(() => isSectionVisible('market', sections), [sections]);
  const factoriesVisible = useMemo(() => isSectionVisible('factories', sections), [sections]);
  const workshopsVisible = useMemo(() => isSectionVisible('workshops', sections), [sections]);
  const transportVisible = useMemo(() => isSectionVisible('transport', sections), [sections]);
  const restaurantsVisible = useMemo(() => isSectionVisible('restaurants', sections), [sections]);
  const universitiesVisible = useMemo(() => isSectionVisible('universities', sections), [sections]);
  const schoolsVisible = useMemo(() => isSectionVisible('schools', sections), [sections]);
  const hospitalsVisible = useMemo(() => isSectionVisible('hospitals', sections), [sections]);
  const phonesVisible = useMemo(() => isSectionVisible('phones', sections), [sections]);
  const carsVisible = useMemo(() => isSectionVisible('cars', sections), [sections]);
  const energyVisible = useMemo(() => isSectionVisible('energy', sections), [sections]);
  const offersVisible = useMemo(() => isSectionVisible('offers', sections), [sections]);
  const weddingVisible = useMemo(() => isSectionVisible('wedding_guide', sections), [sections]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      navigate('/market');
      return;
    }
    navigate(`/market?q=${encodeURIComponent(q)}`);
  };

  const openBizMap = (e: React.MouseEvent, biz: CommercialBusinessCard) => {
    e.stopPropagation();
    const url =
      biz.mapUrl && String(biz.mapUrl).trim()
        ? biz.mapUrl
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${biz.name} ${biz.address || ''} ${biz.city || 'اليمن'}`)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const renderBusinessCard = (biz: CommercialBusinessCard, fullWidth = false) => {
    const hasRating = biz.reviewCount > 0 && biz.rating > 0;
    const hasCover = Boolean(biz.coverUrl);
    const img = biz.coverUrl || biz.logoUrl;
    const viewsCount = Number(biz.viewsCount || 0);

    return (
      <article
        key={biz.id}
        onClick={() => navigate(`/business-page/${biz.id}`)}
        className={`${
          fullWidth ? 'w-full' : 'w-[47vw] sm:w-[210px] shrink-0'
        } rounded-2xl overflow-hidden bg-[#FFFFFF] shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_16px_rgba(224,25,35,0.10)] transition cursor-pointer flex flex-col justify-between`}
      >
        <div className="relative h-24 sm:h-28 w-full bg-[#FFFFFF] border-b border-[#F2F3F5] overflow-hidden flex items-center justify-center">
          {img ? (
            <img
              src={img}
              alt={biz.name}
              loading="lazy"
              decoding="async"
              className={hasCover ? 'w-full h-full object-cover' : 'w-full h-full object-contain p-2.5 bg-white'}
            />
          ) : (
            <span className="text-[#E01923] font-black text-xl">{biz.name[0] || 'ي'}</span>
          )}
          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#E01923] text-white text-[9px] font-black flex items-center gap-0.5 shadow-xs">
            <Star size={8.5} className="fill-white text-white" />
            مميز
          </span>
        </div>

        <div className="p-2 space-y-2 bg-[#FFFFFF] flex-1 flex flex-col justify-between">
          <div className="flex items-start gap-2">
            <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#ECEEF2] overflow-hidden shrink-0 flex items-center justify-center">
              {biz.logoUrl ? (
                <img src={biz.logoUrl} alt={biz.name} loading="lazy" className="w-full h-full object-contain p-0.5" />
              ) : (
                <span className="text-xs font-black text-[#E01923]">{biz.name[0] || 'ي'}</span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1 min-w-0">
                <h3 className="text-[11px] font-black text-[#111827] truncate">{biz.name}</h3>
                {biz.isVerified && (
                  <VerifiedBadge type={biz.badgeType === 'none' ? 'blue' : biz.badgeType} size={10.5} />
                )}
              </div>

              <div className="flex items-center gap-1 text-[8.5px] text-[#6B7280]">
                <div className="flex items-center gap-[1px] shrink-0">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      size={8}
                      className={n <= Math.round(biz.rating) ? 'fill-[#E01923] text-[#E01923]' : 'text-[#E5E7EB]'}
                    />
                  ))}
                </div>
                <span className="font-bold text-[#111827]">{hasRating ? biz.rating.toFixed(1) : 'جديد'}</span>
                <span>({biz.reviewCount})</span>
              </div>

              <div className="flex items-center justify-between gap-1 text-[9px] text-[#6B7280]">
                <span className="inline-flex items-center gap-0.5 truncate min-w-0">
                  <MapPin size={9} className="text-[#E01923] shrink-0" />
                  <span className="truncate">{biz.city}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 shrink-0 font-mono" dir="ltr">
                  <Eye size={10} className="shrink-0" />
                  <span>{viewsCount.toLocaleString('en-US')}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/business-page/${biz.id}`);
              }}
              className="w-full py-1.5 px-2 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[10px] font-black flex items-center justify-center gap-0.5 transition"
            >
              <ChevronLeft size={11} />
              <span>تفاصيل المحل</span>
            </button>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={(e) => openBizMap(e, biz)}
                className="py-1 px-1.5 rounded-full bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#111827] text-[9.5px] font-bold flex items-center justify-center gap-0.5 transition"
              >
                <Navigation size={9.5} className="text-[#E01923]" />
                <span>الموقع</span>
              </button>

              {biz.phone ? (
                <a
                  href={`tel:${biz.phone}`}
                  onClick={(e) => e.stopPropagation()}
                  className="py-1 px-1.5 rounded-full bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#111827] text-[9.5px] font-bold flex items-center justify-center gap-0.5 transition"
                >
                  <Phone size={9.5} className="text-[#E01923]" />
                  <span>اتصل</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/business-page/${biz.id}`);
                  }}
                  className="py-1 px-1.5 rounded-full bg-[#F2F3F5] text-[#6B7280] text-[9.5px] font-bold"
                >
                  تواصل
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  const featuredMarketItems = useMemo(() => {
    if (!data) return [];
    return [...data.featuredProducts, ...data.featuredServices].slice(0, 9);
  }, [data]);

  const quickEntrances = useMemo(() => {
    return [
      { id: 'businesses', title: 'دليل المنشآت', route: '/businesses', Icon: Building2 },
      ...(marketVisible ? [{ id: 'market', title: 'السوق المركزي', route: '/market', Icon: ShoppingBag }] : []),
      ...(offersVisible ? [{ id: 'offers', title: 'العروض', route: '/offers', Icon: Tag }] : []),
      ...(factoriesVisible ? [{ id: 'factories', title: 'دليل المصانع', route: '/factories', Icon: Factory }] : []),
      ...(workshopsVisible ? [{ id: 'workshops', title: 'دليل الورش', route: '/workshops', Icon: Wrench }] : []),
      ...(transportVisible ? [{ id: 'transport', title: 'دليل النقل', route: '/transport', Icon: Truck }] : []),
      ...(restaurantsVisible ? [{ id: 'restaurants', title: 'دليل المطاعم', route: '/restaurants', Icon: Utensils }] : []),
      ...(universitiesVisible ? [{ id: 'universities', title: 'دليل الجامعات', route: '/universities', Icon: GraduationCap }] : []),
      ...(schoolsVisible ? [{ id: 'schools', title: 'دليل المدارس', route: '/schools', Icon: School }] : []),
      ...(hospitalsVisible ? [{ id: 'hospitals', title: 'دليل المستشفيات', route: '/hospitals', Icon: Hospital }] : []),
      ...(weddingVisible ? [{ id: 'wedding', title: 'دليل الأعراس', route: '/wedding-guide', Icon: HeartHandshake }] : []),
      ...(phonesVisible ? [{ id: 'phones', title: 'سوق الهاتف', route: '/phones', Icon: Smartphone }] : []),
      ...(carsVisible ? [{ id: 'cars', title: 'سوق السيارات', route: '/cars', Icon: Car }] : []),
      ...(energyVisible ? [{ id: 'energy', title: 'سوق الطاقة', route: '/energy', Icon: Zap }] : []),
    ];
  }, [marketVisible, offersVisible, factoriesVisible, workshopsVisible, transportVisible, restaurantsVisible, universitiesVisible, schoolsVisible, hospitalsVisible, weddingVisible, phonesVisible, carsVisible, energyVisible]);

  return (
    <div className="yr-commercial-light min-h-screen bg-[#F2F3F5] text-[#111827] pb-24 font-['Cairo',sans-serif]" dir="rtl">
      {/* الترويسة البيضاء النظيفة مع أيقونة القائمة الحمراء */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E5E7EB] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 max-w-5xl mx-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('yr-open-side-drawer'))}
              aria-label="القائمة"
              className="w-9 h-9 rounded-xl bg-[#F2F3F5] hover:bg-[#E5E7EB] flex items-center justify-center text-[#E01923] shrink-0 transition"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] sm:text-base font-black text-[#111827] truncate leading-tight">
                يمن ريتنج <span className="text-[#E01923]">التجاري</span>
              </h1>
              <p className="text-[10px] text-[#6B7280] truncate">الدليل الوطني والسوق التجاري الموحد</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {communityEnabled && (
              <button
                type="button"
                onClick={() => navigate('/community')}
                aria-label="المجتمع"
                className="w-9 h-9 rounded-full bg-[#F2F3F5] hover:bg-[#E5E7EB] text-[#111827] flex items-center justify-center transition"
              >
                <Globe size={17} />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/market')}
              aria-label="السوق المركزي"
              className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white flex items-center justify-center shadow-xs transition"
            >
              <ShoppingBag size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto space-y-3.5 pt-2.5">
        {/* صف البحث الدائري الأبيض فوق الخلفية الثلجية مثل التصميم المرسوم */}
        <section className="px-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/market')}
              aria-label="المتاجر"
              className="w-9 h-9 rounded-xl bg-[#FFFFFF] shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex items-center justify-center text-[#111827] shrink-0"
            >
              <ShoppingBag size={17} />
            </button>

            <div className="flex-1 flex items-center h-10 bg-[#FFFFFF] border border-[#E5E7EB] focus-within:border-[#E01923] rounded-full px-3 gap-2 shadow-[0_1px_4px_rgba(0,0,0,0.04)] transition">
              <Search size={16} className="text-[#E01923] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن منتج، عرض، أو منشأة..."
                className="flex-1 min-w-0 h-full bg-transparent text-[12px] text-[#111827] placeholder-[#6B7280] caret-[#E01923] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح"
                  className="text-[#6B7280] hover:text-[#111827]"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="submit"
              aria-label="تصفية وبحث"
              className="w-9 h-9 rounded-xl bg-[#FFFFFF] shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex items-center justify-center text-[#111827] shrink-0"
            >
              <SlidersHorizontal size={16} />
            </button>
          </form>
        </section>

        {/* 1. البانر الرئيسي المدمج */}
        <section className="px-3 space-y-2">
          <MarketSponsorSlot section="home" />
          <AdBanner
            section="home"
            slot="slot_1"
            onAdResolved={(id) => setSlot1HasAd(Boolean(id))}
            className="rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.05)] bg-[#FFFFFF] max-h-28 sm:max-h-36"
          />
          {!slot1HasAd && (
            <div
              onClick={() => navigate('/offers')}
              className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-[#C4141D] to-[#E01923] p-4 text-white flex items-center justify-between gap-3 cursor-pointer shadow-sm"
            >
              <div className="space-y-1 z-10">
                <span className="inline-block px-2 py-0.5 rounded-full bg-white/20 text-white text-[9.5px] font-bold">
                  أقوى العروض الحصرية
                </span>
                <h2 className="text-base sm:text-lg font-black leading-tight">عروض الموسم في اليمن</h2>
                <div className="pt-1 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFFFFF] text-[#E01923] text-[11px] font-extrabold">
                    <span>تسوق الآن</span>
                    <ChevronLeft size={13} />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate('/subscriptions');
                    }}
                    className="px-3 py-1 rounded-full bg-white/20 text-white text-[10.5px] font-bold"
                  >
                    احجز البانر
                  </button>
                </div>
              </div>
              <div className="w-16 h-16 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <BadgePercent size={32} className="text-white" />
              </div>
            </div>
          )}
        </section>

        {/* 2. المداخل الـ 4 الرئيسية بأيقونات حمراء في مربعات بيضاء ناصعة */}
        <section className="px-3">
          <div className="grid grid-cols-4 gap-2">
            {quickEntrances.map(({ id, title, route, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigate(route)}
                className="py-3 px-1.5 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_8px_rgba(15,23,42,0.05)] hover:shadow-[0_4px_12px_rgba(224,25,35,0.10)] flex flex-col items-center text-center gap-1.5 transition active:scale-[0.98]"
              >
                <Icon size={20} className="text-[#E01923]" />
                <span className="text-[10px] sm:text-[11px] font-bold text-[#111827] leading-tight line-clamp-1">
                  {title}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 3. شريط أقسام السوق بمربعات بيضاء ناصعة */}
        {departments.length > 0 && (
          <section className="px-3">
            <div className="flex items-start gap-2.5 overflow-x-auto hide-scrollbar pb-1">
              <button
                type="button"
                onClick={() => navigate('/market')}
                className="flex flex-col items-center gap-1.5 shrink-0"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#E01923] text-white shadow-xs flex items-center justify-center">
                  <LayoutGrid size={20} />
                </div>
                <span className="text-[10.5px] font-extrabold text-[#E01923]">الكل</span>
              </button>

              {departments.map((dept) => (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => navigate(`/market?dept=${encodeURIComponent(dept.id)}`)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_8px_rgba(15,23,42,0.05)] text-[#E01923] flex items-center justify-center transition">
                    <Tag size={18} />
                  </div>
                  <span className="text-[10.5px] font-semibold text-[#111827] max-w-[66px] truncate">
                    {dept.name_ar}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {loading ? (
          <div className="px-3 space-y-3">
            <div className="h-32 rounded-2xl bg-[#FFFFFF] animate-pulse" />
            <div className="grid grid-cols-3 gap-2">
              <div className="h-36 rounded-2xl bg-[#FFFFFF] animate-pulse" />
              <div className="h-36 rounded-2xl bg-[#FFFFFF] animate-pulse" />
              <div className="h-36 rounded-2xl bg-[#FFFFFF] animate-pulse" />
            </div>
          </div>
        ) : (
          <>
            {/* 4. منشآت مميزة بنفس بطاقة دليل الأعراس الصغيرة المتكاملة */}
            {data && data.featuredBusinesses.length > 0 && (
              <section className="space-y-2">
                <div className="px-3 flex items-center justify-between">
                  <h2 className="text-[14px] sm:text-base font-black text-[#111827]">منشآت مميزة</h2>
                  <button
                    type="button"
                    onClick={() => navigate('/businesses')}
                    className="text-[11.5px] font-bold text-[#E01923] flex items-center gap-0.5"
                  >
                    <span>عرض الكل</span>
                    <ChevronLeft size={14} />
                  </button>
                </div>

                {data.featuredBusinesses.length === 1 ? (
                  <div className="px-3">{renderBusinessCard(data.featuredBusinesses[0], true)}</div>
                ) : (
                  <div className="flex gap-2 overflow-x-auto hide-scrollbar px-3 pb-1">
                    {data.featuredBusinesses.map((biz) => renderBusinessCard(biz, false))}
                  </div>
                )}
              </section>
            )}

            {/* 5. عروض مميزة */}
            {data && data.featuredOffers.length > 0 && (
              <section className="space-y-2">
                <div className="px-3 flex items-center justify-between">
                  <h2 className="text-[14px] sm:text-base font-black text-[#111827]">عروض مميزة</h2>
                  <button
                    type="button"
                    onClick={() => navigate('/offers')}
                    className="text-[11.5px] font-bold text-[#E01923] flex items-center gap-0.5"
                  >
                    <span>عرض الكل</span>
                    <ChevronLeft size={14} />
                  </button>
                </div>

                {data.featuredOffers.length === 1 ? (() => {
                  const off = data.featuredOffers[0];
                  const img =
                    off.listing?.thumbnail_urls?.[0] ||
                    off.listing?.images?.[0] ||
                    off.listing?.catalog_product?.images?.[0] ||
                    '';
                  const targetPath = off.listing?.catalog_product_id
                    ? `/market/product/${off.listing.catalog_product_id}`
                    : off.listing_id
                    ? `/market/listing/${off.listing_id}`
                    : '/offers';
                  const rating = Number(off.business?.rating || 0);
                  const revCount = Number(off.business?.review_count || 0);

                  return (
                    <div className="px-3">
                      <article
                        onClick={() => navigate(targetPath)}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(15,23,42,0.05)] cursor-pointer transition active:scale-[0.99]"
                      >
                        <div className="relative w-24 h-24 shrink-0 rounded-xl bg-[#F2F3F5] overflow-hidden flex items-center justify-center">
                          {img ? (
                            <img src={img} alt={off.title} className="w-full h-full object-cover" />
                          ) : (
                            <Store size={22} className="text-[#9CA3AF]" />
                          )}
                          {off.discount_percent > 0 && (
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[9px] font-extrabold shadow-xs">
                              -{off.discount_percent}%
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[9.5px] font-extrabold">
                              عرض مميز
                            </span>
                            {revCount > 0 && rating > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#111827]">
                                <span className="inline-flex items-center gap-[1px]">
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <Star key={n} size={8.5} className={n <= Math.round(rating) ? "fill-[#E01923] text-[#E01923]" : "text-[#D1D5DB]"} />
                                  ))}
                                </span>
                                {rating.toFixed(1)}
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-extrabold text-[#111827] line-clamp-2 leading-snug">{off.title}</h3>
                          {off.offer_price !== null && (
                            <div className="flex items-baseline gap-2">
                              <span className="text-base font-black text-[#E01923] tabular-nums">
                                {formatMarketPrice(off.offer_price, off.currency)}
                              </span>
                              {off.previous_price !== null && (
                                <span className="text-xs text-[#9CA3AF] line-through tabular-nums">
                                  {formatMarketPrice(off.previous_price, off.currency)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    </div>
                  );
                })() : (
                  <div
                    className={`grid gap-2 px-3 ${
                      data.featuredOffers.length === 2 ? 'grid-cols-2' : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5'
                    }`}
                  >
                    {data.featuredOffers.slice(0, 6).map((off) => {
                      const img =
                        off.listing?.thumbnail_urls?.[0] ||
                        off.listing?.images?.[0] ||
                        off.listing?.catalog_product?.images?.[0] ||
                        '';
                      const targetPath = off.listing?.catalog_product_id
                        ? `/market/product/${off.listing.catalog_product_id}`
                        : off.listing_id
                        ? `/market/listing/${off.listing_id}`
                        : '/offers';
                      const rating = Number(off.business?.rating || 0);
                      const revCount = Number(off.business?.review_count || 0);

                      return (
                        <article
                          key={off.id}
                          onClick={() => navigate(targetPath)}
                          className="bg-[#FFFFFF] rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.05)] overflow-hidden cursor-pointer flex flex-col transition"
                        >
                          <div className="relative aspect-square bg-[#FFFFFF] border-b border-[#F2F3F5] overflow-hidden flex items-center justify-center">
                            {img ? (
                              <img src={img} alt={off.title} loading="lazy" className="w-full h-full object-cover" />
                            ) : (
                              <Store size={18} className="text-[#9CA3AF]" />
                            )}
                            {off.discount_percent > 0 && (
                              <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[9px] font-extrabold shadow-xs">
                                -{off.discount_percent}%
                              </span>
                            )}
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-[#E01923] text-white text-[8px] font-bold">
                              مميز
                            </span>
                          </div>
                          <div className="p-2 flex flex-col flex-1 gap-1 bg-[#FFFFFF]">
                            <h3 className="text-[11px] font-bold text-[#111827] line-clamp-2 leading-tight min-h-[28px]">
                              {off.title}
                            </h3>
                            <div className="flex items-center gap-1">
                              <div className="flex items-center gap-[1px] shrink-0">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <Star
                                    key={n}
                                    size={8}
                                    className={
                                      revCount > 0 && n <= Math.round(rating)
                                        ? "fill-[#E01923] text-[#E01923]"
                                        : "text-[#D1D5DB]"
                                    }
                                  />
                                ))}
                              </div>
                              <span className="text-[8.5px] font-bold text-[#111827] tabular-nums">
                                {revCount > 0 && rating > 0 ? rating.toFixed(1) : "جديد"}
                              </span>
                            </div>
                            <div className="mt-auto">
                              {off.offer_price !== null && (
                                <div className="flex items-baseline gap-1 flex-wrap">
                                  <span className="text-[11.5px] font-extrabold text-[#E01923] leading-tight tabular-nums">
                                    {formatMarketPrice(off.offer_price, off.currency)}
                                  </span>
                                  {off.previous_price !== null && (
                                    <span className="text-[9px] text-[#9CA3AF] line-through leading-tight tabular-nums">
                                      {formatMarketPrice(off.previous_price, off.currency)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* 6. منتجات مميزة */}
            {featuredMarketItems.length > 0 && (
              <section className="space-y-2">
                <div className="px-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp size={15} className="text-[#E01923]" />
                    <h2 className="text-[14px] sm:text-base font-black text-[#111827]">منتجات مميزة</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/market')}
                    className="text-[11.5px] font-bold text-[#E01923] flex items-center gap-0.5"
                  >
                    <span>عرض الكل</span>
                    <ChevronLeft size={14} />
                  </button>
                </div>

                {featuredMarketItems.length === 1 ? (() => {
                  const item = featuredMarketItems[0];
                  const eff = getEffectivePrice(item);
                  const img =
                    item.thumbnail_urls?.[0] ||
                    item.images?.[0] ||
                    item.catalog_product?.images?.[0] ||
                    '';
                  const targetPath =
                    item.listing_kind === 'product' && item.catalog_product_id
                      ? `/market/product/${item.catalog_product_id}`
                      : `/market/listing/${item.id}`;
                  const rating = Number(item.business?.rating || 0);
                  const revCount = Number(item.business?.review_count || 0);
                  const city = item.governorate || item.business?.city || '';

                  return (
                    <div className="px-3">
                      <article
                        onClick={() => navigate(targetPath)}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(15,23,42,0.05)] cursor-pointer transition active:scale-[0.99]"
                      >
                        <div className="relative w-24 h-24 shrink-0 rounded-xl bg-[#F2F3F5] overflow-hidden flex items-center justify-center">
                          {img ? (
                            <img src={img} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <Store size={22} className="text-[#9CA3AF]" />
                          )}
                          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-[#E01923] text-white text-[8.5px] font-bold">
                            VIP
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-[10.5px] text-[#6B7280] truncate">{item.business?.name || 'منشأة تجارية'}</p>
                          <h3 className="text-sm font-extrabold text-[#111827] line-clamp-2 leading-snug">{item.title}</h3>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-base font-black text-[#E01923] tabular-nums">
                                {item.allow_quote_request && !eff.price
                                  ? 'عرض سعر'
                                  : formatMarketPrice(eff.price, item.currency)}
                              </span>
                              {eff.hasActiveOffer && eff.previousPrice !== null && (
                                <span className="text-xs text-[#9CA3AF] line-through tabular-nums">
                                  {formatMarketPrice(eff.previousPrice, item.currency)}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] text-[#6B7280]">
                              {revCount > 0 && rating > 0 && (
                                <span className="inline-flex items-center gap-0.5 font-bold text-[#111827]">
                                  <Star size={10} className="fill-[#E01923] text-[#E01923]" />
                                  {rating.toFixed(1)}
                                </span>
                              )}
                              {city && <span>{city}</span>}
                            </div>
                          </div>
                        </div>
                      </article>
                    </div>
                  );
                })() : (
                  <div
                    className={`grid gap-2 px-3 ${
                      featuredMarketItems.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5'
                    }`}
                  >
                    {featuredMarketItems.map((item) => (
                      <MarketListingCard key={item.id} listing={item} />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 7. البانر الإعلاني الثاني */}
            <section className="px-3">
              <AdBanner
                section="home"
                slot="slot_2"
                onAdResolved={(id) => setSlot2HasAd(Boolean(id))}
                className="rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.05)] bg-[#FFFFFF]"
              />
              {!slot2HasAd && (
                <div className="p-3.5 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(15,23,42,0.05)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#111827] truncate">مساحة إعلانية مدفوعة</p>
                    <p className="text-[10.5px] text-[#6B7280] truncate">مساحة رعاية تجارية مستقلة قابلة للإدارة</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/subscriptions')}
                    className="px-3.5 py-1.5 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[11px] font-bold shrink-0 transition"
                  >
                    احجز مساحتك
                  </button>
                </div>
              )}
            </section>

            {/* 8. بطاقة الترويج للتجار */}
            <section className="px-3">
              <div className="p-4 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(15,23,42,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[#E01923] text-xs font-black">
                    <Megaphone size={15} />
                    <span>روّج لمنشأتك ومنتجاتك في Yemen Rating</span>
                  </div>
                  <p className="text-[11px] text-[#6B7280]">
                    اختر باقة الظهور المناسبة لمنشأتك في الصفحة الرئيسية أو السوق المركزي.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/subscriptions')}
                  className="px-4 py-2 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-xs font-bold shrink-0 transition shadow-xs"
                >
                  باقات الظهور والاشتراك
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      <MobileBottomNav variant="light" />
    </div>
  );
};
