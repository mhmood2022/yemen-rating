import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  Eye,
  Heart,
  HeartHandshake,
  MapPin,
  Navigation,
  Phone,
  Star,
} from 'lucide-react';
import { toggleBookmarkItem, getUserBookmarks } from '../../services/bookmarksService';
import { supabase } from '../../lib/supabase';
import {
  DEFAULT_WEDDING_CONFIG,
  fetchWeddingGuidePublicBundle,
  normWeddingText,
  WeddingGuideBanner,
  WeddingGuideBusinessLink,
  WeddingGuideCategory,
  WeddingGuideConfig,
  WeddingSectionKey,
} from '../../services/weddingGuideService';
import { formatMarketPrice } from '../../services/marketplaceService';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { XFilterModal, XSearchFilterBar, YEMEN_GOV_FILTER_OPTIONS } from '../common/XMarketUI';
import { MobileBottomNav } from '../navigation/MobileBottomNav';
import { yrToast } from '../ui/Toast';
import type { MarketOffer } from '../../types/marketplace';

interface Props {
  embedded?: boolean;
}

type GuideTab = 'home' | 'categories' | 'businesses' | 'offers' | 'favorites';
type GuideSort = 'rating' | 'nearest' | 'newest' | 'most_viewed';

export const WeddingGuideView: React.FC<Props> = ({ embedded = false }) => {
  const navigate = useNavigate();

  const [guideTab, setGuideTab] = useState<GuideTab>('home');
  const [categories, setCategories] = useState<WeddingGuideCategory[]>([]);
  const [banners, setBanners] = useState<WeddingGuideBanner[]>([]);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [links, setLinks] = useState<WeddingGuideBusinessLink[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [taxSubs, setTaxSubs] = useState<any[]>([]);
  const [reviewsMap, setReviewsMap] = useState<Map<string, { avg: number; count: number }>>(new Map());
  const [offers, setOffers] = useState<MarketOffer[]>([]);
  const [config, setConfig] = useState<WeddingGuideConfig>(DEFAULT_WEDDING_CONFIG);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [governorate, setGovernorate] = useState<string>('all');
  const [sortBy, setSortBy] = useState<GuideSort>('rating');
  const [filterOpen, setFilterOpen] = useState(false);

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  const loadAll = useCallback(async (force = false) => {
    setLoading(true);
    setLoadError('');
    try {
      const [bundle, sessionRes] = await Promise.all([
        fetchWeddingGuidePublicBundle(force),
        supabase.auth.getSession(),
      ]);
      setCategories(bundle.categories);
      setBanners(bundle.banners);
      setLinks(bundle.links);
      setBusinesses(bundle.businesses);
      setTaxSubs(bundle.taxSubs);
      setReviewsMap(bundle.reviewsMap);
      setOffers(bundle.offers);
      setConfig(bundle.config);

      const uid = sessionRes.data?.session?.user?.id || '';
      setUserId(uid);
      if (uid) {
        const bm = await getUserBookmarks(uid);
        setBookmarkedIds(new Set(bm.items.filter((i) => i.item_type === 'business').map((i) => i.item_id)));
      }
    } catch {
      setLoadError('تعذر تحميل دليل العرسان حالياً، تحقق من الاتصال وأعد المحاولة');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const catById = useMemo(() => new Map(taxSubs.map((c) => [c.id, c])), [taxSubs]);

  const linksByCat = useMemo(() => {
    const map = new Map<string, WeddingGuideBusinessLink[]>();
    for (const l of links) {
      const arr = map.get(l.category_id) || [];
      arr.push(l);
      map.set(l.category_id, arr);
    }
    return map;
  }, [links]);

  const explicitLinkedBizIds = useMemo(() => new Set(links.map((l) => l.business_id)), [links]);

  const featuredBizIds = useMemo(() => {
    const set = new Set<string>();
    for (const l of links) {
      if (l.is_featured) set.add(l.business_id);
    }
    return set;
  }, [links]);

  const matchesWeddingCategory = useCallback(
    (biz: any, wCat: WeddingGuideCategory): boolean => {
      const explicitLinks = linksByCat.get(wCat.id) || [];
      return explicitLinks.some((l) => l.business_id === biz.id);
    },
    [linksByCat]
  );

  const allWeddingBusinesses = useMemo(() => {
    return businesses.filter((b) => explicitLinkedBizIds.has(b.id));
  }, [businesses, explicitLinkedBizIds]);

  const countsByWeddingCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of categories) {
      map.set(c.id, allWeddingBusinesses.filter((b) => matchesWeddingCategory(b, c)).length);
    }
    return map;
  }, [categories, allWeddingBusinesses, matchesWeddingCategory]);

  const weddingBizIdsSet = useMemo(() => new Set(allWeddingBusinesses.map((b) => b.id)), [allWeddingBusinesses]);
  const weddingOffers = useMemo(() => offers.filter((o) => weddingBizIdsSet.has(o.business_id)), [offers, weddingBizIdsSet]);

  const filterAndSortList = useCallback(
    (input: any[]) => {
      let list = [...input];

      if (selectedCatId !== 'all') {
        const target = categories.find((c) => c.id === selectedCatId);
        if (target) list = list.filter((b) => matchesWeddingCategory(b, target));
      }

      if (governorate !== 'all') {
        const gNorm = normWeddingText(governorate);
        list = list.filter((b) => normWeddingText(`${b.city || ''} ${b.address || ''}`).includes(gNorm));
      }

      const q = normWeddingText(searchQuery);
      if (q) {
        list = list.filter((b) => {
          const origCat = catById.get(b.category_id);
          const hay = normWeddingText(
            `${b.name || ''} ${b.description || ''} ${b.city || ''} ${b.address || ''} ${b.sub_category || ''} ${origCat?.name || ''}`
          );
          return hay.includes(q);
        });
      }

      list.sort((a, b) => {
        if (sortBy === 'newest') {
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
        }
        if (sortBy === 'most_viewed') {
          const aV = Number(a.views_count || 0);
          const bV = Number(b.views_count || 0);
          if (bV !== aV) return bV - aV;
          return (reviewsMap.get(b.id)?.count || 0) - (reviewsMap.get(a.id)?.count || 0);
        }
        const aFeat = featuredBizIds.has(a.id) ? 1 : 0;
        const bFeat = featuredBizIds.has(b.id) ? 1 : 0;
        if (bFeat !== aFeat) return bFeat - aFeat;
        const aAvg = reviewsMap.get(a.id)?.avg || 0;
        const bAvg = reviewsMap.get(b.id)?.avg || 0;
        if (bAvg !== aAvg) return bAvg - aAvg;
        return (reviewsMap.get(b.id)?.count || 0) - (reviewsMap.get(a.id)?.count || 0);
      });

      return list;
    },
    [selectedCatId, governorate, searchQuery, sortBy, categories, matchesWeddingCategory, catById, reviewsMap, featuredBizIds]
  );

  const filteredBusinesses = useMemo(() => filterAndSortList(allWeddingBusinesses), [filterAndSortList, allWeddingBusinesses]);
  const featuredList = useMemo(() => filteredBusinesses.filter((b) => featuredBizIds.has(b.id)).slice(0, 8), [filteredBusinesses, featuredBizIds]);
  const topRatedList = useMemo(() => [...filteredBusinesses].sort((a, b) => (reviewsMap.get(b.id)?.avg || 0) - (reviewsMap.get(a.id)?.avg || 0)).slice(0, 8), [filteredBusinesses, reviewsMap]);
  const newestList = useMemo(() => [...filteredBusinesses].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()).slice(0, 8), [filteredBusinesses]);
  const favoriteBusinesses = useMemo(() => allWeddingBusinesses.filter((b) => bookmarkedIds.has(b.id)), [allWeddingBusinesses, bookmarkedIds]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (selectedCatId !== 'all') c++;
    if (governorate !== 'all') c++;
    if (sortBy !== 'rating') c++;
    return c;
  }, [selectedCatId, governorate, sortBy]);

  const handleToggleBookmark = async (e: React.MouseEvent, biz: any) => {
    e.stopPropagation();
    if (!userId) {
      yrToast.info('يرجى تسجيل الدخول لحفظ المنشأة في المفضلة');
      return;
    }
    const res = await toggleBookmarkItem({
      userId,
      itemType: 'business',
      itemId: biz.id,
      businessId: biz.id,
      snapshot: {
        id: biz.id,
        businessId: biz.id,
        authorName: biz.name,
        authorUsername: biz.slug || '',
        authorAvatar: biz.logo_url || '',
        authorBadge: biz.badge_type || 'none',
        text: biz.description || biz.city || '',
        image: biz.cover_url || biz.logo_url || '',
      },
    });
    if (res.error) {
      yrToast.error(res.error);
      return;
    }
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (res.saved) next.add(biz.id);
      else next.delete(biz.id);
      return next;
    });
    yrToast.success(res.saved ? 'تمت الإضافة إلى المفضلة' : 'تمت الإزالة من المفضلة');
  };

  const openMapLocation = (e: React.MouseEvent, biz: any) => {
    e.stopPropagation();
    const url =
      biz.map_url && String(biz.map_url).trim()
        ? biz.map_url
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${biz.name} ${biz.address || ''} ${biz.city || 'اليمن'}`)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const renderBusinessCard = (biz: any, horizontal = false) => {
    const rev = reviewsMap.get(biz.id) || { avg: 0, count: 0 };
    const viewsCount = Number(biz.views_count || 0);
    const isFeatured = featuredBizIds.has(biz.id);
    const isFav = bookmarkedIds.has(biz.id);
    const cover = biz.cover_url || biz.logo_url || '';

    return (
      <article
        key={biz.id}
        onClick={() => navigate(`/business-page/${biz.id}?from=wedding_guide`)}
        className={`${
          horizontal ? 'w-[47vw] sm:w-[225px] shrink-0' : 'w-full'
        } rounded-2xl overflow-hidden bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.04)] hover:shadow-[0_6px_16px_rgba(229,25,45,0.10)] transition cursor-pointer flex flex-col justify-between`}
      >
        <div className="relative h-28 sm:h-34 w-full bg-[#FFFFFF] border-b border-[#F4F5F7] overflow-hidden">
          {cover ? (
            <img src={cover} alt={biz.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[#FFFFFF] flex items-center justify-center px-2">
              <span className="text-[11px] font-bold text-[#6B7280] truncate">{biz.name}</span>
            </div>
          )}

          {isFeatured && (
            <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#E01923] text-white text-[9.5px] font-black flex items-center gap-0.5 shadow">
              <Star size={9} className="fill-white text-white" />
              مميز
            </span>
          )}

          <button
            type="button"
            onClick={(e) => void handleToggleBookmark(e, biz)}
            aria-label="حفظ في المفضلة"
            className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-[#FFFFFF]/90 shadow-xs flex items-center justify-center active:scale-90 transition cursor-pointer"
          >
            <Heart
              size={15}
              strokeWidth={2.2}
              className={isFav ? 'fill-[#E01923] text-[#E01923]' : 'text-[#6B7280]'}
            />
          </button>
        </div>

        <div className="p-2.5 space-y-2 bg-[#FFFFFF] flex-1 flex flex-col justify-between">
          <div className="flex items-start gap-2">
            <div className="w-11 h-11 rounded-xl bg-[#FFFFFF] border border-[#F2F3F5] overflow-hidden shrink-0 flex items-center justify-center">
              {biz.logo_url ? (
                <img src={biz.logo_url} alt={biz.name} loading="lazy" className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm font-black text-[#E01923]">{String(biz.name || 'م')[0]}</span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1 min-w-0">
                <h3 className="text-[11.5px] sm:text-xs font-black text-[#111827] truncate">{biz.name}</h3>
                {biz.is_verified && <VerifiedBadge type={(biz.badge_type as any) || 'blue'} size={11} />}
              </div>

              <div className="flex items-center gap-1 text-[9px] text-[#6B7280]">
                <div className="flex items-center gap-[1px] shrink-0">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      size={8.5}
                      className={n <= Math.round(rev.avg) ? 'fill-[#E01923] text-[#E01923]' : 'text-[#E5E7EB]'}
                    />
                  ))}
                </div>
                <span className="font-bold text-[#111827]">{rev.count > 0 ? rev.avg.toFixed(1) : 'جديد'}</span>
                <span>({rev.count})</span>
              </div>

              <div className="flex items-center justify-between gap-1 text-[9.5px] text-[#6B7280]">
                <span className="flex items-center gap-0.5 truncate min-w-0">
                  <MapPin size={9.5} className="text-[#E01923] shrink-0" />
                  <span className="truncate">{[biz.city, biz.address].filter(Boolean).join(' - ') || 'اليمن'}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[9.5px] text-[#6B7280] shrink-0 font-mono" dir="ltr">
                  <Eye size={11} className="shrink-0" />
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
                navigate(`/business-page/${biz.id}?from=wedding_guide`);
              }}
              className="w-full py-1.5 px-2 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[10.5px] font-black flex items-center justify-center gap-0.5 transition"
            >
              <ChevronLeft size={12} />
              <span>تفاصيل المحل</span>
            </button>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={(e) => openMapLocation(e, biz)}
                className="py-1 px-1.5 rounded-full bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827] text-[10px] font-bold flex items-center justify-center gap-0.5 transition"
              >
                <Navigation size={10} className="text-[#E01923]" />
                <span>الموقع</span>
              </button>

              {biz.phone ? (
                <a
                  href={`tel:${biz.phone}`}
                  onClick={(e) => e.stopPropagation()}
                  className="py-1 px-1.5 rounded-full bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#111827] text-[10px] font-bold flex items-center justify-center gap-0.5 transition"
                >
                  <Phone size={10} className="text-[#E01923]" />
                  <span>اتصل</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/business-page/${biz.id}?from=wedding_guide`);
                  }}
                  className="py-1 px-1.5 rounded-full bg-[#F4F5F7] text-[#6B7280] text-[10px] font-bold"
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

  const renderCategoryTile = (cat: WeddingGuideCategory, compact = false) => {
    const active = selectedCatId === cat.id;
    const count = countsByWeddingCat.get(cat.id) || 0;
    return (
      <button
        key={cat.id}
        type="button"
        onClick={() => {
          setSelectedCatId(active ? 'all' : cat.id);
          if (guideTab === 'categories') setGuideTab('businesses');
        }}
        className={`${compact ? 'w-[74px] shrink-0' : 'w-full'} flex flex-col items-center gap-1.5 text-center group`}
      >
        <div
          className={`${compact ? 'w-[74px] h-[58px]' : 'w-full h-20 sm:h-24'} rounded-2xl overflow-hidden bg-[#FFFFFF] shadow-[0_2px_8px_rgba(0,0,0,0.04)] relative ${
            active ? 'ring-2 ring-[#E01923]' : 'group-hover:ring-1 group-hover:ring-[#E01923]/50'
          }`}
        >
          {cat.image_url ? (
            <img src={cat.image_url} alt={cat.name_ar} loading="lazy" decoding="async" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[#FFFFFF] flex items-center justify-center px-1">
              <span className="text-[9.5px] text-[#E01923] font-bold line-clamp-2">{cat.name_ar}</span>
            </div>
          )}
          {count > 0 && (
            <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded-full bg-[#E01923] text-white text-[8.5px] font-bold">
              {count}
            </span>
          )}
        </div>
        <span className={`text-[10px] font-bold leading-tight line-clamp-1 ${active ? 'text-[#E01923]' : 'text-[#111827]'}`}>
          {cat.name_ar}
        </span>
      </button>
    );
  };

  const activeBanner = banners[activeBannerIdx % Math.max(1, banners.length)] || null;
  const bannerHasPhoto = Boolean(activeBanner?.desktop_image_url || activeBanner?.mobile_image_url);

  const renderSection = (key: WeddingSectionKey) => {
    if (key === 'featured' && config.show_featured && featuredList.length > 0) {
      return (
        <section key="sec-featured" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#111827]">المنشآت المميزة</h3>
            <button type="button" onClick={() => setGuideTab('businesses')} className="text-[11px] font-bold text-[#E01923]">
              عرض الكل
            </button>
          </div>
          <div data-carousel-lock="true" data-no-tab-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar">
            {featuredList.map((b) => renderBusinessCard(b, true))}
          </div>
        </section>
      );
    }
    if (key === 'top_rated' && config.show_top_rated && topRatedList.length > 0) {
      return (
        <section key="sec-top" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#111827]">الأعلى تقييماً</h3>
            <button type="button" onClick={() => { setSortBy('rating'); setGuideTab('businesses'); }} className="text-[11px] font-bold text-[#E01923]">
              عرض الكل
            </button>
          </div>
          <div data-carousel-lock="true" data-no-tab-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar">
            {topRatedList.map((b) => renderBusinessCard(b, true))}
          </div>
        </section>
      );
    }
    if (key === 'newest' && config.show_newest && newestList.length > 0) {
      return (
        <section key="sec-newest" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#111827]">أحدث المنشآت</h3>
            <button type="button" onClick={() => { setSortBy('newest'); setGuideTab('businesses'); }} className="text-[11px] font-bold text-[#E01923]">
              عرض الكل
            </button>
          </div>
          <div data-carousel-lock="true" data-no-tab-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar">
            {newestList.map((b) => renderBusinessCard(b, true))}
          </div>
        </section>
      );
    }
    if (key === 'offers' && config.show_offers && weddingOffers.length > 0) {
      return (
        <section key="sec-offers" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#111827]">عروض وتجهيزات الزواج</h3>
            <button type="button" onClick={() => setGuideTab('offers')} className="text-[11px] font-bold text-[#E01923]">
              كل العروض
            </button>
          </div>
          <div data-carousel-lock="true" data-no-tab-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar">
            {weddingOffers.slice(0, 8).map((off) => {
              const img = off.listing?.images?.[0] || off.business?.logo_url || '';
              return (
                <button
                  key={off.id}
                  type="button"
                  onClick={() =>
                    off.listing?.catalog_product_id
                      ? navigate(`/market/product/${off.listing.catalog_product_id}`)
                      : navigate(`/market/listing/${off.listing_id}`)
                  }
                  className="w-36 shrink-0 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.04)] overflow-hidden text-right"
                >
                  <div className="relative h-20 bg-[#FFFFFF] border-b border-[#F4F5F7]">
                    {img && <img src={img} alt={off.title} loading="lazy" className="w-full h-full object-cover" />}
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[9px] font-black shadow-xs">
                      {off.discount_percent > 0 ? `${off.discount_percent}%-` : 'عرض'}
                    </span>
                  </div>
                  <div className="p-2 space-y-0.5 bg-[#FFFFFF]">
                    <p className="text-[11px] font-bold text-[#111827] truncate">{off.title}</p>
                    <p className="text-[11px] font-black text-[#E01923] font-mono">{formatMarketPrice(off.offer_price, off.currency)}</p>
                    <p className="text-[10px] text-[#6B7280] truncate">{off.business?.name}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      );
    }
    return null;
  };

  return (
    <div className="yr-commercial-light bg-[#F2F3F5] text-[#111827] min-h-[75vh] pb-20 font-['Cairo',sans-serif]" dir="rtl">
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E01923]/30">
          <div className="max-w-5xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                aria-label="رجوع"
                className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] flex items-center justify-center text-white active:scale-95 transition shrink-0 shadow-xs"
              >
                <ArrowRight size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-black text-[#111827] truncate">دليل العرسان</h1>
                <p className="text-[10px] text-[#6B7280] truncate">قاعات، فنادق، مجوهرات وتجهيزات الزفاف</p>
              </div>
            </div>
            <div className="w-9 h-9 rounded-full bg-[#F2F3F5] flex items-center justify-center text-[#E01923] shrink-0">
              <HeartHandshake size={20} />
            </div>
          </div>
        </header>
      )}

      {!embedded && <MarketSponsorSlot section="wedding_guide" />}

      <div className="px-3 pt-2.5 pb-2 border-b border-[#F2F3F5] space-y-2 bg-[#FFFFFF]">
        <XSearchFilterBar
          theme="light"
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="ابحث في دليل العرسان..."
          activeFiltersCount={activeFiltersCount}
          onOpenFilter={() => setFilterOpen(true)}
          trackingSection="wedding_guide"
          trackingGovernorate={governorate}
          trackingResultsCount={filteredBusinesses.length}
        />

        <div className="flex items-center border-b border-[#F4F5F7] -mx-3 px-2">
          {[
            { id: 'home', label: 'الرئيسية' },
            { id: 'categories', label: 'التصنيفات' },
            { id: 'businesses', label: `المنشآت (${filteredBusinesses.length})` },
            { id: 'offers', label: `العروض (${weddingOffers.length})` },
            { id: 'favorites', label: `المفضلة (${favoriteBusinesses.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setGuideTab(t.id as GuideTab)}
              className={`flex-1 py-2 text-[11px] font-bold relative text-center whitespace-nowrap ${
                guideTab === t.id ? 'text-[#E01923]' : 'text-[#6B7280]'
              }`}
            >
              {t.label}
              {guideTab === t.id && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#E01923] rounded-full" />}
            </button>
          ))}
        </div>
      </div>

      {guideTab === 'home' && activeBanner && (
        <div
          onClick={() => activeBanner.target_url && navigate(activeBanner.target_url)}
          className={`relative w-full overflow-hidden border-b border-[#F2F3F5] bg-[#FFFFFF] ${
            activeBanner.target_url ? 'cursor-pointer' : ''
          }`}
        >
          {bannerHasPhoto ? (
            <>
              {activeBanner.desktop_image_url && (
                <img
                  src={activeBanner.desktop_image_url}
                  alt={activeBanner.title_ar}
                  loading="eager"
                  className={`w-full max-h-44 sm:max-h-56 object-cover block ${activeBanner.mobile_image_url ? 'hidden sm:block' : ''}`}
                />
              )}
              {activeBanner.mobile_image_url && (
                <img
                  src={activeBanner.mobile_image_url}
                  alt={activeBanner.title_ar}
                  loading="eager"
                  className="sm:hidden w-full max-h-44 object-cover block"
                />
              )}
            </>
          ) : (
            <div className="p-4 sm:p-5 bg-gradient-to-l from-[#C4141D] to-[#E01923] text-white space-y-1">
              <h2 className="text-base font-black">{activeBanner.title_ar}</h2>
              <p className="text-xs text-white/90">{activeBanner.subtitle_ar}</p>
            </div>
          )}

          {banners.length > 1 && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
              {banners.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveBannerIdx(idx);
                  }}
                  aria-label={b.title_ar}
                  className={`h-1.5 rounded-full transition-all ${idx === activeBannerIdx ? 'w-5 bg-[#E01923]' : 'w-1.5 bg-white/70'}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {guideTab === 'home' && categories.length > 0 && (
        <div
          data-carousel-lock="true"
          data-no-tab-swipe="true"
          className="flex items-start gap-2.5 overflow-x-auto no-scrollbar px-3 pt-3 pb-1"
        >
          {categories.map((c) => renderCategoryTile(c, true))}
        </div>
      )}

      {(guideTab === 'home' || guideTab === 'businesses') && (
        <div
          data-carousel-lock="true"
          data-no-tab-swipe="true"
          className="px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {(selectedCatId !== 'all' || governorate !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCatId('all');
                setGovernorate('all');
                setSearchQuery('');
              }}
              className="px-3 py-1 rounded-full bg-[#FFFFFF] border border-[#E01923] text-[#E01923] text-[10.5px] font-bold whitespace-nowrap shrink-0"
            >
              عرض الكل
            </button>
          )}
          {[
            { id: 'rating', label: 'الأعلى تقييماً' },
            { id: 'nearest', label: 'الأقرب إليك' },
            { id: 'newest', label: 'الأحدث' },
            { id: 'most_viewed', label: 'الأكثر مشاهدة' },
          ].map((item) => {
            const active = sortBy === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSortBy(item.id as GuideSort);
                  if (item.id === 'nearest' && governorate === 'all') setFilterOpen(true);
                }}
                className={`px-3 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap shrink-0 transition ${
                  active ? 'bg-[#E01923] text-white' : 'bg-[#FFFFFF] text-[#4B5563] shadow-2xs'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <AdBanner section="wedding_guide" slot="slot_1" className="border-b border-[#F2F3F5]" />

      <div className="px-3 pt-3 space-y-5">
        {loadError ? (
          <div className="py-12 text-center space-y-2.5 bg-[#FFFFFF] rounded-2xl">
            <p className="text-xs font-bold text-[#E01923]">{loadError}</p>
            <button type="button" onClick={() => void loadAll(true)} className="px-4 py-1.5 rounded-full bg-[#E01923] text-white text-xs font-black">
              إعادة المحاولة
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-52 rounded-2xl bg-[#FFFFFF] animate-pulse" />
            ))}
          </div>
        ) : guideTab === 'categories' ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {categories.map((c) => renderCategoryTile(c, false))}
          </div>
        ) : guideTab === 'offers' ? (
          weddingOffers.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B7280] bg-[#FFFFFF] rounded-2xl">لا توجد عروض زفاف نشطة حالياً</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {weddingOffers.map((off) => {
                const img = off.listing?.images?.[0] || off.business?.logo_url || '';
                return (
                  <button
                    key={off.id}
                    type="button"
                    onClick={() =>
                      off.listing?.catalog_product_id
                        ? navigate(`/market/product/${off.listing.catalog_product_id}`)
                        : navigate(`/market/listing/${off.listing_id}`)
                    }
                    className="rounded-2xl bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.04)] overflow-hidden text-right"
                  >
                    <div className="relative h-24 bg-[#FFFFFF] border-b border-[#F4F5F7]">
                      {img && <img src={img} alt={off.title} loading="lazy" className="w-full h-full object-cover" />}
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#FACC15] text-[#E01923] text-[9px] font-black shadow-xs">
                        {off.discount_percent > 0 ? `${off.discount_percent}%-` : 'عرض'}
                      </span>
                    </div>
                    <div className="p-2 space-y-0.5 bg-[#FFFFFF]">
                      <p className="text-[11px] font-bold text-[#111827] line-clamp-2">{off.title}</p>
                      <p className="text-[11px] font-black text-[#E01923] font-mono">{formatMarketPrice(off.offer_price, off.currency)}</p>
                      <p className="text-[10px] text-[#6B7280] truncate">{off.business?.name}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : guideTab === 'favorites' ? (
          favoriteBusinesses.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B7280] bg-[#FFFFFF] rounded-2xl">لم تحفظ أي منشأة في المفضلة بعد</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {favoriteBusinesses.map((b) => renderBusinessCard(b, false))}
            </div>
          )
        ) : guideTab === 'home' && selectedCatId === 'all' && !searchQuery && governorate === 'all' ? (
          filteredBusinesses.length === 0 ? (
            <div className="py-12 text-center space-y-2 rounded-2xl bg-[#FFFFFF] px-4">
              <p className="text-xs font-bold text-[#111827]">لم يتم ربط أي منشآت بدليل العرسان بعد</p>
              <p className="text-[11px] text-[#6B7280]">اختر المنشآت من لوحة الإدارة ← دليل العرسان والصور ← ربط المنشآت لتظهر هنا مباشرة.</p>
            </div>
          ) : (
            <>
              {config.section_order.map((secKey) => renderSection(secKey))}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#111827]">منشآت دليل العرسان ({filteredBusinesses.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCatId('all');
                      setGovernorate('all');
                      setSearchQuery('');
                      setGuideTab('businesses');
                    }}
                    className="text-[11px] font-bold text-[#E01923] hover:underline"
                  >
                    مشاهدة الكل
                  </button>
                </div>
                <div data-carousel-lock="true" data-no-tab-swipe="true" className="flex gap-2 overflow-x-auto no-scrollbar">
                  {filteredBusinesses.slice(0, 12).map((b) => renderBusinessCard(b, true))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCatId('all');
                    setGovernorate('all');
                    setSearchQuery('');
                    setGuideTab('businesses');
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FFFFFF] shadow-[0_2px_8px_rgba(0,0,0,0.04)] text-[#E01923] text-xs font-black transition"
                >
                  مشاهدة جميع منشآت دليل العرسان ({allWeddingBusinesses.length})
                </button>
              </section>
            </>
          )
        ) : filteredBusinesses.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2.5 bg-[#FFFFFF] rounded-2xl">
            <p className="text-sm font-black text-[#111827]">لا توجد منشآت مطابقة حالياً</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCatId('all');
                setGovernorate('all');
                setSearchQuery('');
              }}
              className="px-4 py-1.5 rounded-full bg-[#E01923] text-white text-xs font-black"
            >
              عرض كل المنشآت
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {filteredBusinesses.map((b) => renderBusinessCard(b, false))}
          </div>
        )}
      </div>

      <XFilterModal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="تصفية دليل العرسان"
        activeFiltersCount={activeFiltersCount}
        onReset={() => {
          setSelectedCatId('all');
          setGovernorate('all');
          setSortBy('rating');
        }}
        resultsCount={filteredBusinesses.length}
        fields={[
          {
            label: 'التصنيف',
            value: selectedCatId,
            options: [{ value: 'all', label: 'جميع التصنيفات' }, ...categories.map((c) => ({ value: c.id, label: c.name_ar }))],
            onChange: setSelectedCatId,
          },
          {
            label: 'المحافظة / المدينة',
            value: governorate,
            options: YEMEN_GOV_FILTER_OPTIONS,
            onChange: setGovernorate,
          },
          {
            label: 'الترتيب',
            value: sortBy,
            options: [
              { value: 'rating', label: 'الأعلى تقييماً' },
              { value: 'nearest', label: 'الأقرب إليك' },
              { value: 'newest', label: 'الأحدث' },
              { value: 'most_viewed', label: 'الأكثر مشاهدة' },
            ],
            onChange: (v) => setSortBy(v as GuideSort),
          },
        ]}
      />

      {!embedded && <MobileBottomNav variant="light" />}
    </div>
  );
};
