import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchHeroSlides, type HeroSlide } from '../services/heroSlidesService';
import { useNavigate } from 'react-router-dom';
import {
  BadgePercent, Bell, Building2, Car, ChevronLeft, Clock, Eye, Factory,
  Heart, HeartHandshake, Landmark, MapPin, Megaphone, Menu, Play, PlaySquare,
  PlusCircle, Search, ShieldCheck, ShoppingBag, ShoppingCart, Smartphone,
  Star, Store, Tag, Truck, User, Utensils, X, Zap, Hospital, GraduationCap, Wrench
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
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
import {
  addToMarketCart,
  fetchMyCartItems,
  getEffectivePrice,
  isListingPromotionActive,
} from '../services/marketplaceService';
import { runGlobalSearch, type GlobalSearchResult } from '../services/globalSearchService';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import type { MarketListing, MarketOffer } from '../types/marketplace';
import type { HomeLayoutSection } from '../types/commercePhase2';

const HERO_SLIDES = [
  {
    id: 'slide-offers',
    badge: 'عروض لا تُفوّت',
    title: 'تخفيضات اليوم تصل حتى 45%',
    sub: 'عروض موثقة من التجار والمصانع والمتاجر الرسمية',
    cta: 'تصفح العروض',
    route: '/offers',
    bgCls: 'bg-gradient-to-b from-[#E5E7EB] via-[#EFEFEF] to-[#D1D5DB] text-[#222222]',
    pillCls: 'bg-[#FFE600] text-[#333333]',
    ctaCls: 'bg-[#333333] text-white',
    dotActive: 'bg-[#3483FA]',
    dotInactive: 'bg-[#9CA3AF]',
  },
  {
    id: 'slide-classifieds',
    badge: 'إعلانات مبوبة مجانية',
    title: 'بع واشترِ سيارتك أو منتجك بسهولة',
    sub: 'انشر إعلانك كفرد أو معرض أو تاجر خلال دقيقة',
    cta: 'أضف إعلانك الآن',
    route: '/sell',
    bgCls: 'bg-gradient-to-b from-[#DCEAFE] via-[#EEF5FF] to-[#DBEAFE] text-[#1E293B]',
    pillCls: 'bg-[#3483FA] text-white',
    ctaCls: 'bg-[#3483FA] text-white',
    dotActive: 'bg-[#3483FA]',
    dotInactive: 'bg-[#94A3B8]',
  },
  {
    id: 'slide-clips',
    badge: 'فيديوهات كليبس',
    title: 'شاهد المنتجات بالفيديو قبل الشراء',
    sub: 'عروض حية من المتاجر والمطاعم والمصانع',
    cta: 'افتح كليبس',
    route: '/clips',
    bgCls: 'bg-gradient-to-b from-[#FFF3CD] via-[#FFF9E6] to-[#FFE69C] text-[#333333]',
    pillCls: 'bg-[#333333] text-[#FFE600]',
    ctaCls: 'bg-[#333333] text-white',
    dotActive: 'bg-[#3483FA]',
    dotInactive: 'bg-[#B45309]/40',
  },
];

function useLiveCountdown(targetIso?: string | null) {
  const [parts, setParts] = useState({ h: '02', m: '45', s: '00' });

  useEffect(() => {
    const compute = () => {
      const now = Date.now();
      let endMs = targetIso ? new Date(targetIso).getTime() : 0;
      if (!endMs || Number.isNaN(endMs) || endMs <= now) {
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        endMs = endOfDay.getTime();
      }
      const rawDiff = Math.max(0, Math.floor((endMs - now) / 1000));
      const diff = rawDiff > 86400 ? (rawDiff % 86400 || 86399) : rawDiff;
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      setParts({ h, m, s });
    };
    compute();
    const timer = setInterval(compute, 1000);
    return () => clearInterval(timer);
  }, [targetIso]);

  return parts;
}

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
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(true);
  const [promoDismissed, setPromoDismissed] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data: u }) => { if (alive) setIsLoggedIn(Boolean(u?.user)); }).catch(() => {});
    fetchCommercialHomeData()
      .then((res) => { if (alive) setData(res); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });

    const refreshCart = () => {
      fetchMyCartItems()
        .then((items) => { if (alive) setCartCount(items?.length || 0); })
        .catch(() => {});
    };
    refreshCart();
    window.addEventListener('yr-cart-updated', refreshCart);
    return () => {
      alive = false;
      window.removeEventListener('yr-cart-updated', refreshCart);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchHeroSlides()
      .then((slides) => { if (alive) setHeroSlides(slides); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % Math.max(heroSlides.length, 1));
    }, 4500);
    return () => clearInterval(t);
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

  const quickShortcuts = [
    { id: 'offers', title: 'عروض اليوم', route: '/offers', Icon: Tag, iconColor: 'text-[#FF7733]', circleBg: 'bg-[#FFF5EE]', pill: 'خصم', pillCls: 'bg-[#00A650] text-white' },
    { id: 'coupons', title: 'كوبونات', route: '/coupons', Icon: BadgePercent, iconColor: 'text-[#3483FA]', circleBg: 'bg-[#EEF5FF]' },
    { id: 'stores', title: 'المتاجر الرسمية', route: '/stores', Icon: Store, iconColor: 'text-[#3483FA]', circleBg: 'bg-white' },
    { id: 'clips', title: 'كليبس', route: '/clips', Icon: PlaySquare, iconColor: 'text-[#E11D48]', circleBg: 'bg-[#FFF1F2]', pill: 'جديد', pillCls: 'bg-[#3483FA] text-white' },
    { id: 'sell', title: 'أضف إعلانك', route: '/sell', Icon: PlusCircle, iconColor: 'text-[#00A650]', circleBg: 'bg-[#E6F7EE]', pill: 'مبوبة', pillCls: 'bg-[#3483FA] text-white' },
    { id: 'market', title: 'السوق المركزي', route: '/market', Icon: ShoppingBag, iconColor: 'text-[#333333]', circleBg: 'bg-white' },
    { id: 'classifieds', title: 'المبوبة', route: '/classifieds', Icon: Car, iconColor: 'text-[#333333]', circleBg: 'bg-white' },
    { id: 'categories', title: 'كل الأقسام', route: '/categories', Icon: Menu, iconColor: 'text-[#3483FA]', circleBg: 'bg-white' },
  ];

  const handleQuickCart = async (e: React.MouseEvent, listing: MarketListing) => {
    e.stopPropagation();
    if (addingId) return;
    setAddingId(listing.id);
    try {
      await addToMarketCart(listing.id, listing.min_order_qty || 1);
      window.dispatchEvent(new Event('yr-cart-updated'));
      toast.success('تمت الإضافة إلى السلة');
    } catch (err: any) {
      toast.error(err?.message || 'سجّل الدخول لإضافة المنتج للسلة');
    } finally {
      setAddingId(null);
    }
  };

  // بطاقة منتج مطابقة لبطاقة Mercado Libre في الصورة المرجعية (نظيفة، دون أي شريط أخضر متمدد)
  const renderMlProductCard = (item: MarketListing, isSponsored = false, bestSeller = false) => {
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
    const hasPrice = eff.price !== null && eff.price !== undefined && Number(eff.price) > 0;

    return (
      <article
        key={item.id}
        onClick={() => navigate(targetPath)}
        className="w-full bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.14)] transition cursor-pointer overflow-hidden flex flex-col"
      >
        <div className="relative aspect-square w-full bg-white border-b border-[#F2F2F2] flex items-center justify-center overflow-hidden p-2.5">
          {img ? (
            <img src={img} alt={item.title} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} className="w-full h-full object-contain" />
          ) : (
            <Store size={28} className="text-[#CCCCCC]" />
          )}

          {isSponsored && (
            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#E3EDFB] text-[#3483FA] text-[9px] font-bold">
              مموّل
            </span>
          )}

          {bestSeller ? (
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[4px] bg-[#FF7733] text-white text-[9.5px] font-bold shadow-xs">
              الأكثر مبيعاً
            </span>
          ) : eff.hasActiveOffer ? (
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[4px] bg-[#3483FA] text-white text-[9.5px] font-bold shadow-xs">
              عرض اليوم
            </span>
          ) : null}

          {item.listing_kind === 'product' && (item as any).listing_format !== 'vehicle' && (item as any).listing_format !== 'classified' && (
            <button
              type="button"
              aria-label="أضف للسلة"
              disabled={addingId === item.id}
              onClick={(e) => handleQuickCart(e, item)}
              className="absolute bottom-2 left-2 w-8 h-8 rounded-full bg-white shadow-[0_1px_5px_rgba(0,0,0,0.18)] hover:bg-[#E3EDFB] flex items-center justify-center text-[#3483FA] transition active:scale-95"
            >
              <ShoppingCart size={15} strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="p-2.5 flex flex-col justify-between gap-1.5 flex-1">
          <h3 className="text-[12.5px] font-normal text-[#333333] line-clamp-2 leading-[1.35] min-h-[34px]">
            {item.title}
          </h3>

          <div className="space-y-0.5">
            {eff.hasActiveOffer && eff.previousPrice !== null && (
              <p className="text-[10.5px] text-[#999999] line-through tabular-nums leading-none">
                {formatMarketPrice(eff.previousPrice, item.currency)}
              </p>
            )}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[17px] sm:text-[18px] font-normal text-[#333333] tabular-nums leading-none">
                {!hasPrice ? 'عرض سعر' : formatMarketPrice(eff.price, item.currency)}
              </span>
              {discountPct > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#E6F7EE] text-[#00A650] text-[10px] font-bold leading-none">
                  {discountPct}% OFF
                </span>
              )}
            </div>
            {item.delivery_available && (
              <p className="text-[11px] font-bold text-[#00A650] flex items-center gap-1 pt-0.5">
                <span>توصيل متاح</span>
                <span className="inline-flex items-center italic font-black text-[10px]">
                  <Zap size={10} className="fill-[#00A650]" /> سريع
                </span>
              </p>
            )}
            {(item.governorate || item.business?.city) && (
              <p className="text-[10px] text-[#888888] truncate">
                {item.business?.name ? `${item.business.name} · ` : ''}{item.governorate || item.business?.city}
              </p>
            )}
          </div>
        </div>
      </article>
    );
  };

  // بطاقة العروض الخاطفة الصفراء بعداد تنازلي حقيقي مطابق للصورة المرجعية
  const flashSourceOffers = useMemo(() => {
    const raw = (data?.featuredOffers?.length ? data.featuredOffers : data?.latestOffers) || [];
    return raw.slice(0, 3);
  }, [data]);
  const countdown = useLiveCountdown(flashSourceOffers[0]?.ends_at);

  const renderFlashDealsCard = () => {
    const items = flashSourceOffers;
    return (
      <div
        onClick={() => navigate('/offers')}
        className="w-full bg-white rounded-[8px] border-2 border-[#FFE600] overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.10)] cursor-pointer flex flex-col"
      >
        <div className="bg-[#FFE600] px-2.5 py-2 flex items-center justify-between gap-1">
          <span className="text-[11px] sm:text-[12px] font-black text-[#333333] leading-tight">
            عروض خاطفة
          </span>
          <div className="flex items-center gap-0.5 text-[10px] font-bold text-[#333333] tabular-nums" dir="ltr">
            <span className="bg-white px-1 py-0.5 rounded-[3px] shadow-2xs">{countdown.h}</span>
            <span>:</span>
            <span className="bg-white px-1 py-0.5 rounded-[3px] shadow-2xs">{countdown.m}</span>
            <span>:</span>
            <span className="bg-white px-1 py-0.5 rounded-[3px] shadow-2xs">{countdown.s}</span>
          </div>
        </div>

        {items.length > 0 ? (
          <div className="p-2 divide-y divide-[#F0F0F0]">
            {items.map((f) => {
              const fImg =
                f.listing?.thumbnail_urls?.[0] ||
                f.listing?.images?.[0] ||
                f.listing?.catalog_product?.images?.[0] ||
                f.business?.logo_url ||
                '';
              return (
                <div key={f.id} className="py-2 flex items-center gap-2">
                  <div className="w-12 h-12 rounded bg-[#F8F8F8] shrink-0 overflow-hidden flex items-center justify-center p-0.5">
                    {fImg ? (
                      <img src={fImg} alt={f.title} className="w-full h-full object-contain" />
                    ) : (
                      <BadgePercent size={16} className="text-[#CCCCCC]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    {f.discount_percent > 0 && (
                      <span className="inline-block px-1.5 py-[1px] rounded bg-[#FFE600] text-[#333333] text-[9px] font-black">
                        {f.discount_percent}% OFF
                      </span>
                    )}
                    <p className="text-[11px] text-[#333333] truncate">{f.title}</p>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {f.offer_price !== null && (
                        <span className="text-[12.5px] font-bold text-[#333333] tabular-nums">
                          {formatMarketPrice(f.offer_price, f.currency)}
                        </span>
                      )}
                      {f.previous_price !== null && (
                        <span className="text-[9.5px] text-[#999999] line-through tabular-nums">
                          {formatMarketPrice(f.previous_price, f.currency)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-3 text-center space-y-1.5">
            <Clock size={22} className="mx-auto text-[#3483FA]" />
            <p className="text-[11.5px] font-bold text-[#333333]">عروض يومية متجددة</p>
            <p className="text-[10px] text-[#666666]">اضغط لتصفح جميع العروض والكوبونات النشطة</p>
          </div>
        )}
      </div>
    );
  };

  // بطاقة الحملة الطويلة (تطابق البطاقة العمودية اليسرى في صورة Mercado Libre)
  const renderTallCampaignCard = () => {
    const slide = heroSlides[heroSlideIdx];
    if (!slide) return null;
    return (
      <div className="w-full rounded-[8px] overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.10)] bg-white">
        <div
          onClick={() => navigate(slide.route)}
          style={{ backgroundColor: slide.bgColor, color: slide.textColor }}
          className="relative min-h-[268px] sm:min-h-[300px] p-4 flex flex-col justify-between cursor-pointer text-center"
        >
          <div className="space-y-2 pt-2">
            <span style={{ backgroundColor: slide.pillBg, color: slide.pillText }} className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black">
              {slide.badge}
            </span>
            <h2 className="text-[18px] sm:text-[20px] font-black leading-snug">{slide.title}</h2>
            <p className="text-[11px] opacity-80 leading-relaxed">{slide.sub}</p>
          </div>
          <div className="space-y-3 pt-4">
            <div style={{ backgroundColor: slide.ctaBg, color: slide.ctaTextColor }} className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold shadow-2xs">
              <span>{slide.cta}</span>
              <ChevronLeft size={14} />
            </div>
            <div className="flex items-center justify-center gap-1.5">
              {heroSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={s.title}
                  onClick={(e) => { e.stopPropagation(); setHeroSlideIdx(idx); }}
                  className={`h-1.5 rounded-full transition-all ${idx === heroSlideIdx ? "w-3.5 bg-[#3483FA]" : "w-1.5 bg-[#9CA3AF]"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderMlBusinessCard = (biz: CommercialBusinessCard, badgeLabel?: string) => {
    const hasRating = biz.reviewCount > 0 && biz.rating > 0;
    return (
      <article
        key={biz.id}
        onClick={() => navigate(`/business-page/${biz.id}`)}
        className="w-[162px] sm:w-[216px] shrink-0 bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.14)] transition cursor-pointer overflow-hidden flex flex-col"
      >
        <div className="relative h-20 sm:h-24 w-full bg-[#F5F5F5] overflow-hidden">
          {biz.coverUrl ? (
            <img src={biz.coverUrl} alt={biz.name} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-l from-[#3483FA]/15 to-[#FFE600]/35" />
          )}
          {badgeLabel && (
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-white/95 text-[#3483FA] text-[9px] font-bold shadow-2xs">
              {badgeLabel}
            </span>
          )}
        </div>
        <div className="px-3 pb-3 -mt-6 relative flex-1 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-[8px] bg-white border border-[#E6E6E6] shadow-xs overflow-hidden flex items-center justify-center mb-1.5">
            {biz.logoUrl ? (
              <img src={biz.logoUrl} alt={biz.name} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} className="w-full h-full object-contain p-1" />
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
            {biz.categoryName} · {biz.city}
          </p>
          <div className="mt-1.5 flex items-center justify-center gap-2 text-[10.5px] text-[#666666]">
            {hasRating ? (
              <span className="inline-flex items-center gap-0.5 font-semibold text-[#333333]">
                <Star size={11} className="fill-[#3483FA] text-[#3483FA]" />
                {biz.rating.toFixed(1)} ({biz.reviewCount})
              </span>
            ) : (
              <span>متجر مسجل</span>
            )}
            <span className="inline-flex items-center gap-0.5">
              <Eye size={10} /> {biz.viewsCount || 0}
            </span>
          </div>
        </div>
      </article>
    );
  };

  // تقسيم المنتجات المجمعة في الرئيسية على عمودين متدرجين (Staggered Masonry) مثل الصورة
  const discoveryProducts = useMemo(() => {
    if (!data) return [];
    const paidIds = new Set(data.featuredProducts.map((p) => p.id));
    return [...data.featuredProducts, ...data.latestProducts.filter((p) => !paidIds.has(p.id))].slice(0, 12);
  }, [data]);

  const paidProductSet = useMemo(
    () => new Set((data?.featuredProducts || []).map((p) => p.id)),
    [data?.featuredProducts]
  );

  const selectedGovLabel = useMemo(() => {
    if (searchGov === 'all') return 'كل المحافظات اليمنية';
    return YEMEN_GOV_FILTER_OPTIONS.find((o) => o.value === searchGov)?.label || searchGov;
  }, [searchGov]);

  const orderedSections = useMemo<HomeLayoutSection[]>(() => {
    const raw = data?.layoutSections || [];
    if (raw.length > 0) return raw.filter((s) => s.is_enabled);
    return [
      { id: '1', section_key: 'promoted_businesses', title_ar: 'المتاجر الرسمية والعلامات', subtitle_ar: '', section_type: 'promoted_businesses', max_items: 10, sort_order: 1, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '2', section_key: 'directory_factories', title_ar: 'دليل المصانع والشركات', subtitle_ar: '', section_type: 'directory_factories', max_items: 8, sort_order: 2, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '3', section_key: 'directory_transport', title_ar: 'دليل النقل والشحن', subtitle_ar: '', section_type: 'directory_transport', max_items: 8, sort_order: 3, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '4', section_key: 'directory_wedding', title_ar: 'دليل الأعراس', subtitle_ar: '', section_type: 'directory_wedding', max_items: 8, sort_order: 4, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '5', section_key: 'top_rated', title_ar: 'الأعلى تقييماً', subtitle_ar: '', section_type: 'top_rated', max_items: 8, sort_order: 5, is_enabled: true, hide_when_empty: true, config: {} },
      { id: '6', section_key: 'advertiser_cta', title_ar: 'بِع وروّج على Yemen Rating', subtitle_ar: '', section_type: 'advertiser_cta', max_items: 1, sort_order: 6, is_enabled: true, hide_when_empty: false, config: {} },
    ];
  }, [data?.layoutSections]);

  const renderSectionBlock = (sec: HomeLayoutSection) => {
    if (!data) return null;
    if (
      sec.section_key === 'hero_ad_main' ||
      sec.section_key === 'flash_deals' ||
      sec.section_type === 'promoted_products' ||
      sec.section_type === 'promoted_offers' ||
      sec.section_type === 'hero_search' ||
      sec.section_type === 'market_gateways' ||
      sec.section_type === 'footer' ||
      sec.section_type === 'most_visited' ||
      sec.section_type === 'directory_wedding'
    ) {
      return null; // تُعرض في كتلة الاكتشاف المتدرجة أعلى الصفحة مطابقة للمرجع
    }

    switch (sec.section_type) {
      case 'promoted_businesses': {
        const list = (data.officialStores.length > 0 ? data.officialStores : data.latestBusinesses).slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={18} className="text-[#3483FA]" />
                <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              </div>
              <button onClick={() => navigate('/stores')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>كل المتاجر</span>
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
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/factories')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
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
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/transport')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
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

      case 'top_rated': {
        const list = data.topRatedBusinesses.slice(0, sec.max_items);
        if (list.length === 0 && sec.hide_when_empty) return null;
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">{sec.title_ar}</h2>
              <button onClick={() => navigate('/businesses')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>الكل</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {list.map((b) => renderMlBusinessCard(b))}
            </div>
          </section>
        );
      }

      case 'advertiser_cta':
        return (
          <section key={sec.id} className="max-w-[1200px] mx-auto px-3 space-y-3">
            <div className="rounded-[8px] overflow-hidden">
              <AdBanner section="home" slot="slot_2" onAdResolved={(id) => setSlot2HasAd(Boolean(id))} />
            </div>
            <div className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[#3483FA] text-xs font-bold">
                  <Megaphone size={15} />
                  <span>بِع وروّج منتجاتك ومنشأتك على Yemen Rating</span>
                </div>
                <p className="text-xs text-[#666666]">
                  انشر إعلانك المبوب مجاناً، أو احجز باقة متجر رسمي أو حملة ترويج مدفوعة.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/sell')}
                  className="px-4 py-2 rounded-[6px] bg-[#00A650] hover:bg-[#009446] text-white text-xs font-bold transition"
                >
                  انشر إعلاناً مبوباً
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/subscriptions')}
                  className="px-4 py-2 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-bold transition"
                >
                  باقات الظهور والإعلان
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/owner')}
                  className="px-4 py-2 rounded-[6px] bg-[#E3EDFB] hover:bg-[#D2E3FA] text-[#3483FA] text-xs font-bold transition"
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

  // توزيع ذكي للعمودين المتدرجين على الجوال (والأعمدة الأربعة على سطح المكتب)
  const colRightItems = discoveryProducts.filter((_, idx) => idx % 2 === 0);
  const colLeftItems = discoveryProducts.filter((_, idx) => idx % 2 === 1);

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      {/* 1) الهيدر الأصفر المطابق تماماً لـ Mercado Libre */}
      <header className="sticky top-0 z-40 bg-[#FFE600]">
        <div className="max-w-[1200px] mx-auto px-3 pt-2.5 pb-2 space-y-2" ref={searchBoxRef}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('yr-open-side-drawer'))}
              aria-label="حسابي والقائمة"
              className="w-9 h-9 rounded-full bg-white/90 shadow-2xs flex items-center justify-center text-[#333333] shrink-0"
            >
              <User size={18} strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="hidden sm:flex items-center gap-1 shrink-0 px-1"
            >
              <span className="text-sm font-black tracking-tight text-[#2D3277]">Yemen Rating</span>
            </button>

            <form
              onSubmit={(e) => { e.preventDefault(); openFullSearch(); }}
              className="flex-1 flex items-center h-9 sm:h-10 bg-white rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.14)] px-3.5 gap-2"
            >
              <Search size={16} className="text-[#999999] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchFocused(true); }}
                placeholder="ابحث في يمن ريتنج..."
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
            </form>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="الإشعارات"
              className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333] shrink-0"
            >
              <Bell size={20} strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => navigate('/cart')}
              aria-label="السلة"
              className="hidden sm:flex relative w-9 h-9 rounded-full hover:bg-black/5 items-center justify-center text-[#333333] shrink-0"
            >
              <ShoppingCart size={20} strokeWidth={1.8} />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] rounded-full bg-[#3483FA] text-white text-[9.5px] font-bold flex items-center justify-center px-1">
                  {cartCount}
                </span>
              )}
            </button>
          </div>

          {/* شريط المحافظة وروابط التنقل */}
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#333333]">
            <button
              type="button"
              onClick={() => setGovPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1 hover:opacity-80 font-medium truncate"
            >
              <MapPin size={13} className="shrink-0" />
              <span className="truncate">التصفح في: <b>{selectedGovLabel}</b></span>
            </button>

            <nav className="hidden md:flex items-center gap-3.5 text-[11.5px] font-semibold">
              <button onClick={() => navigate('/categories')} className="hover:text-black">تصنيفات</button>
              <button onClick={() => navigate('/market')} className="hover:text-black">السوق</button>
              <button onClick={() => navigate('/offers')} className="hover:text-black">العروض</button>
              <button onClick={() => navigate('/cars')} className="hover:text-black">السيارات والدراجات</button>
              <button onClick={() => navigate('/properties')} className="hover:text-black">العقارات</button>
              <button onClick={() => navigate('/services')} className="hover:text-black">الخدمات</button>
              <button onClick={() => navigate('/restaurants')} className="hover:text-black">المطاعم والوجبات</button>
              <button onClick={() => navigate('/businesses')} className="hover:text-black">الدليل</button>
              <button onClick={() => navigate('/clips')} className="hover:text-black">فيديوهات Clips</button>
            </nav>
          </div>

          {govPickerOpen && (
            <div className="bg-white rounded-[8px] shadow-lg border border-[#E6E6E6] p-2.5 flex flex-wrap gap-1.5">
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

          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="bg-white rounded-[8px] shadow-xl border border-[#E6E6E6] max-h-80 overflow-y-auto divide-y divide-[#F0F0F0]">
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

      <main className="space-y-4">
        {/* 2) التدرج الأصفر إلى الرمادي: الأيقونات الدائرية + الشريط الأخضر الواحد (مطابق لصورة 1) */}
        <div className="bg-gradient-to-b from-[#FFE600] via-[#FFE600]/55 to-[#EBEBEB] pt-2 pb-2 space-y-3">
          <div className="max-w-[1200px] mx-auto">
            <div className="flex gap-3 sm:gap-4 overflow-x-auto hide-scrollbar px-3 py-1">
              {quickShortcuts.map(({ id, title, route, Icon, iconColor, circleBg, pill, pillCls }: any) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(route)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[62px] sm:w-[72px] group relative"
                >
                  <div className={`relative w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] rounded-full ${circleBg} shadow-[0_1px_3px_rgba(0,0,0,0.14)] group-hover:shadow-md flex items-center justify-center ${iconColor} transition`}>
                    <Icon size={22} strokeWidth={1.7} />
                    {pill && (
                      <span className={`absolute -top-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[8.5px] font-bold shadow-2xs ${pillCls}`}>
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

          {/* الشريط الأخضر الواحد العريض أسفل الأيقونات مباشرة */}
          <div className="max-w-[1200px] mx-auto px-3">
            <button
              type="button"
              onClick={() => navigate('/market')}
              className="w-full py-2 px-3 rounded-[6px] bg-gradient-to-l from-[#00A650] to-[#39B54A] hover:opacity-95 text-white text-[12px] font-bold flex items-center justify-between shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition"
            >
              <span className="flex items-center gap-2 truncate">
                <Truck size={16} className="shrink-0" />
                <span className="truncate">توصيل مضمون في المحافظات اليمنية عبر شركائنا والتجار</span>
              </span>
              <ChevronLeft size={16} className="shrink-0" />
            </button>
          </div>
        </div>

        {/* بانر مدفوع إن وجد فقط (دون كسر تخطيط الأيقونات) */}
        <div className={`max-w-[1200px] mx-auto px-3 ${slot1HasAd ? '' : 'hidden'}`}>
          <AdBanner
            section="home"
            slot="slot_1"
            onAdResolved={(id) => setSlot1HasAd(Boolean(id))}
            className="rounded-[8px] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.10)] bg-white max-h-36 sm:max-h-52"
          />
        </div>

        {/* 3) شبكة الاكتشاف المتدرجة ذات العمودين المطابقة للصورة المرجعية (تدرج البطاقات + العروض الخاطفة) */}
        {loading ? (
          <div className="max-w-[1200px] mx-auto px-3 grid grid-cols-2 gap-2.5">
            <div className="h-72 rounded-[8px] bg-white animate-pulse" />
            <div className="space-y-2.5">
              <div className="h-52 rounded-[8px] bg-white animate-pulse" />
              <div className="h-44 rounded-[8px] bg-white animate-pulse" />
            </div>
          </div>
        ) : (
          <section className="max-w-[1200px] mx-auto px-3">
            {/* عرض الجوال والتابلت: عمودان متدرجان غير متساويين كما في Mercado Libre */}
            <div className="grid grid-cols-2 md:hidden gap-2.5 items-start">
              {/* العمود الأول: بطاقة الحملة الطويلة بنقاط + المنتجات الزوجية */}
              <div className="space-y-2.5 min-w-0">
                {renderTallCampaignCard()}
                {data?.latestClips?.[0] && (
                  <div
                    onClick={() => navigate('/clips')}
                    className="w-full aspect-[9/14] rounded-[8px] overflow-hidden relative bg-black shadow-[0_1px_3px_rgba(0,0,0,0.14)] cursor-pointer"
                  >
                    <video
                      src={data.latestClips[0].video_url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25" />
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] font-bold flex items-center gap-1">
                      <Play size={10} className="fill-white" /> {data.latestClips[0].views_count || 1}
                    </span>
                    <div className="absolute bottom-2 left-2 right-2 bg-white rounded-[6px] p-1.5 flex items-center gap-2 shadow">
                      <div className="w-9 h-9 rounded bg-[#F5F5F5] shrink-0 overflow-hidden flex items-center justify-center">
                        {data.latestClips[0].listing_image ? (
                          <img src={data.latestClips[0].listing_image} alt="" className="w-full h-full object-contain" />
                        ) : (
                          <PlaySquare size={16} className="text-[#3483FA]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10.5px] font-semibold text-[#333333] truncate">
                          {data.latestClips[0].listing_title || data.latestClips[0].content}
                        </p>
                        {data.latestClips[0].listing_price !== null && data.latestClips[0].listing_price !== undefined && (
                          <p className="text-[11px] font-bold text-[#00A650]">
                            {formatMarketPrice(data.latestClips[0].listing_price, data.latestClips[0].listing_currency as any)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
                {colRightItems.map((item, idx) =>
                  renderMlProductCard(item, paidProductSet.has(item.id) || isListingPromotionActive(item), Number((item as any).orders_count || 0) > 0)
                )}
              </div>

              {/* العمود الثاني: بطاقة الأكثر مبيعاً + بطاقة العروض الخاطفة الصفراء + المنتجات الفردية */}
              <div className="space-y-2.5 min-w-0">
                {colLeftItems[0] &&
                  renderMlProductCard(colLeftItems[0], paidProductSet.has(colLeftItems[0].id), Number((colLeftItems[0] as any).orders_count || 0) > 0)}
                {renderFlashDealsCard()}
                {colLeftItems.slice(1).map((item) =>
                  renderMlProductCard(item, paidProductSet.has(item.id) || isListingPromotionActive(item), false)
                )}
              </div>
            </div>

            {/* عرض الحاسوب: شبكة 4 أعمدة احترافية متدرجة */}
            <div className="hidden md:grid md:grid-cols-4 gap-3 items-start">
              <div className="space-y-3">
                {renderTallCampaignCard()}
              </div>
              <div className="space-y-3">
                {renderFlashDealsCard()}
              </div>
              {discoveryProducts.slice(0, 10).map((item, idx) => (
                <div key={item.id}>
                  {renderMlProductCard(item, paidProductSet.has(item.id) || isListingPromotionActive(item), Number((item as any).orders_count || 0) > 0)}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4) شريط الفيديوهات القصيرة (Clips) */}
        {!loading && data && (
          <section className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <PlaySquare size={18} className="text-[#E11D48]" />
                <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">فيديوهات كليبس التجارية</h2>
              </div>
              <button onClick={() => navigate('/clips')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>شاهد الكل</span>
                <ChevronLeft size={14} />
              </button>
            </div>

            {data.latestClips.length > 0 ? (
              <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
                {data.latestClips.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => navigate('/clips')}
                    className="w-[144px] sm:w-[172px] aspect-[9/15] shrink-0 rounded-[8px] overflow-hidden relative bg-black shadow-[0_1px_3px_rgba(0,0,0,0.16)] cursor-pointer group"
                  >
                    <video
                      src={c.video_url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                    <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/45 text-white flex items-center justify-center">
                      <Play size={13} className="fill-white" />
                    </span>
                    <div className="absolute bottom-2 left-2 right-2 text-white space-y-1">
                      <p className="text-[11px] font-bold line-clamp-2 leading-tight">{c.listing_title || c.content}</p>
                      {c.listing_price !== null && c.listing_price !== undefined && (
                        <span className="inline-block px-1.5 py-0.5 rounded bg-[#00A650] text-white text-[10px] font-bold">
                          {formatMarketPrice(c.listing_price, c.listing_currency)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-3">
                <div
                  onClick={() => navigate('/clips')}
                  className="bg-white rounded-[8px] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.10)] flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-[8px] bg-[#FFF1F2] text-[#E11D48] flex items-center justify-center shrink-0">
                      <PlaySquare size={22} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#333333]">أطلق أول فيديو تجاري لمنتجاتك</p>
                      <p className="text-[11px] text-[#666666]">ارفع فيديو قصير واربطه بمنتجك ليظهر في كليبس والرئيسية</p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold shrink-0">فتح كليبس</span>
                </div>
              </div>
            )}
          </section>
        )}



        {/* 5.5) الأكثر مشاهدة (بيانات حقيقية غير مكررة) */}
        {!loading && data && (data as any).mostViewedProducts?.filter((m: any) => !discoveryProducts.some((d) => d.id === m.id)).length > 0 && (
          <section className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">الأكثر مشاهدة في السوق</h2>
              <button onClick={() => navigate('/market')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>السوق المركزي</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {(data as any).mostViewedProducts
                .filter((m: any) => !discoveryProducts.some((d) => d.id === m.id))
                .map((item: MarketListing) => (
                  <div key={item.id} className="w-[162px] sm:w-[210px] shrink-0">
                    {renderMlProductCard(item, paidProductSet.has(item.id) || isListingPromotionActive(item), Number((item as any).orders_count || 0) > 0)}
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* 5.6) سيارات مميزة (بدون سلة مشتريات - إعلان مبوب مستقل) */}
        {!loading && data && (data as any).vehicleListings?.length > 0 && (
          <section className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">سيارات ومركبات مميزة</h2>
              <button onClick={() => navigate('/cars')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>سوق السيارات</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 px-3">
              {(data as any).vehicleListings.slice(0, 4).map((v: any) => (
                <article
                  key={v.id}
                  onClick={() => navigate(`/market/listing/${v.id}`)}
                  className="w-full bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F5F5F5] flex items-center justify-center overflow-hidden">
                    {v.images?.[0] ? <img src={v.images[0]} alt={v.title} className="w-full h-full object-cover" /> : <Car size={26} className="text-[#CCCCCC]" />}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <h3 className="text-xs font-bold text-[#333333] line-clamp-2">{v.title}</h3>
                    <p className="text-sm font-semibold text-[#333333]">{v.price ? formatMarketPrice(v.price, v.currency) : 'عرض سعر'}</p>
                    <p className="text-[10px] text-[#666666]">{v.governorate || 'اليمن'} · تواصل للمعاينة</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 5.7) عقارات مميزة (بدون سلة مشتريات - إعلان عقاري مستقل) */}
        {!loading && data && (data as any).propertyListings?.length > 0 && (
          <section className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">عقارات مميزة</h2>
              <button onClick={() => navigate('/properties')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>سوق العقارات</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 px-3">
              {(data as any).propertyListings.slice(0, 4).map((p: any) => (
                <article
                  key={p.id}
                  onClick={() => navigate(`/properties?itemId=${encodeURIComponent(p.id)}`)}
                  className="w-full bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] overflow-hidden cursor-pointer flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#F5F5F5] flex items-center justify-center overflow-hidden">
                    {Array.isArray(p.image_urls) && p.image_urls[0] ? (
                      <img src={p.image_urls[0]} alt={p.title} className="w-full h-full object-cover" />
                    ) : (
                      <Building2 size={26} className="text-[#CCCCCC]" />
                    )}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#E6F7EE] text-[#00A650] text-[9px] font-bold">
                      {p.listing_type === 'RENT' ? 'للإيجار' : 'للبيع'}
                    </span>
                    <h3 className="text-xs font-bold text-[#333333] line-clamp-2">{p.title}</h3>
                    <p className="text-sm font-semibold text-[#333333]">{p.price ? formatMarketPrice(p.price, p.currency || 'YER') : 'حسب الاتفاق'}</p>
                    <p className="text-[10px] text-[#666666] truncate">{p.city || 'اليمن'}{p.district ? ` · ${p.district}` : ''}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* 5.75) المطاعم والوجبات */}
        {!loading && data && (data as any).restaurantBusinesses?.length > 0 && (
          <section className="max-w-[1200px] mx-auto space-y-2.5">
            <div className="px-3 flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">المطاعم والوجبات</h2>
              <button onClick={() => navigate('/restaurants')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>كل المطاعم</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar px-3 pb-1">
              {(data as any).restaurantBusinesses.map((b: CommercialBusinessCard) => renderMlBusinessCard(b, 'مطعم'))}
            </div>
          </section>
        )}

        {/* 5.8) واجهات الأسواق المتخصصة (هواتف، طاقة، سيارات، عقارات، وظائف) */}
        {!loading && (
          <section className="max-w-[1200px] mx-auto px-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] sm:text-[19px] font-semibold text-[#333333]">الأسواق المتخصصة</h2>
              <button onClick={() => navigate('/categories')} className="text-[12px] font-medium text-[#3483FA] flex items-center gap-0.5">
                <span>كل الأقسام</span>
                <ChevronLeft size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {[
                { title: 'سوق الهواتف', sub: 'جديد ومستعمل ومقارنة', route: '/phones', Icon: Smartphone, cls: 'bg-[#EEF5FF] text-[#3483FA]' },
                { title: 'سوق الطاقة', sub: 'ألواح وبطاريات وإنفرترات', route: '/energy', Icon: Zap, cls: 'bg-[#FFFBEB] text-[#D97706]' },
                { title: 'سوق السيارات', sub: 'سيارات ومعارض وقطع غيار', route: '/cars', Icon: Car, cls: 'bg-[#F3F4F6] text-[#333333]' },
                { title: 'سوق العقارات', sub: 'بيع وإيجار أراضٍ وشقق', route: '/properties', Icon: Building2, cls: 'bg-[#E6F7EE] text-[#00A650]' },
                { title: 'سوق الخدمات', sub: 'صيانة ومقاولات وورش', route: '/services', Icon: Wrench, cls: 'bg-[#EEF5FF] text-[#3483FA]' },
              ].map(({ title, sub, route, Icon, cls }) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => navigate(route)}
                  className="bg-white rounded-[8px] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:shadow-md transition text-right flex items-center gap-2.5"
                >
                  <div className={`w-10 h-10 rounded-[8px] ${cls} flex items-center justify-center shrink-0`}>
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#333333] truncate">{title}</p>
                    <p className="text-[10px] text-[#666666] truncate">{sub}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 6) بقية الأقسام المرتبة من الإدارة */}
        {!loading && orderedSections.map(renderSectionBlock)}
      </main>

      {/* التذييل الرسمي للمنصة (البند 13) */}
      <footer className="max-w-[1200px] mx-auto px-3 pt-6 pb-8 mt-4 border-t border-[#DCDCDC] text-[11px] text-[#666666] space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-medium text-[#333333]">
          <button onClick={() => navigate('/market')} className="hover:text-[#3483FA]">السوق المركزي</button>
          <button onClick={() => navigate('/categories')} className="hover:text-[#3483FA]">الأقسام</button>
          <button onClick={() => navigate('/offers')} className="hover:text-[#3483FA]">العروض والكوبونات</button>
          <button onClick={() => navigate('/stores')} className="hover:text-[#3483FA]">المتاجر الرسمية</button>
          <button onClick={() => navigate('/sell')} className="hover:text-[#3483FA]">انشر إعلانك</button>
          <button onClick={() => navigate('/owner')} className="hover:text-[#3483FA]">تسجيل تاجر / مصنع</button>
          <button onClick={() => navigate('/help')} className="hover:text-[#3483FA]">المساعدة</button>
          <button onClick={() => navigate('/support')} className="hover:text-[#3483FA]">الدعم الفني</button>
        </div>
        <p className="text-[10.5px] text-[#888888]">
          Yemen Rating — المنظومة التجارية المتكاملة للتسوق والإعلانات المبوبة والمتاجر والمصانع والخدمات في اليمن.
        </p>
      </footer>

      {/* شريط الترحيب السفلي للزوار المطابق لصورة Mercado Libre 1 و 3 */}
      {!isLoggedIn && !promoDismissed && (
        <div className="fixed bottom-14 left-0 right-0 z-40 px-2 pb-1.5 pointer-events-none">
          <div className="max-w-md mx-auto bg-[#00A650] text-white rounded-[8px] px-2.5 py-2 shadow-lg flex items-center justify-between gap-2 pointer-events-auto">
            <div className="flex items-center gap-2 min-w-0">
              <Truck size={18} className="shrink-0 text-[#FFE600]" />
              <p className="text-[10.5px] font-bold leading-tight truncate">سجّل حسابك للتسوق والبيع ونشر إعلاناتك</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-2.5 py-1 rounded-[5px] bg-white text-[#3483FA] text-[10.5px] font-bold"
              >
                حساب جديد
              </button>
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="px-2.5 py-1 rounded-[5px] bg-[#007E3D] text-white text-[10.5px] font-bold"
              >
                دخول
              </button>
              <button type="button" onClick={() => setPromoDismissed(true)} aria-label="إغلاق" className="text-white/80 hover:text-white">
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
};
