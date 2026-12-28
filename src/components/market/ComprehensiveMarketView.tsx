import { fetchCommunitySections, getCachedCommunitySections, getSectionIcon, SECTIONS_UPDATED_EVENT, type CommunitySection } from '../../services/sectionsService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgePercent,
  Clock,
  Flame,
  GitCompare,
  Heart,
  Layers,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { YRSelect } from '../common/YRSelect';
import {
  XSearchFilterBar,
  XToast,
  XToastState,
  YEMEN_GOV_FILTER_OPTIONS,
  toArabicMarketError,
} from '../common/XMarketUI';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { MarketListingCard } from './MarketListingCard';
import {
  AVAILABILITY_LABELS,
  checkoutMarketCart,
  clearCompareListings,
  fetchMarketBrands,
  fetchMarketDepartments,
  fetchMarketHomeHighlights,
  fetchMarketSchemas,
  fetchMarketplaceListings,
  fetchMyCartItems,
  fetchMyFavorites,
  formatMarketPrice,
  getCompareListings,
  getEffectivePrice,
  getRecentlyViewed,
  loadMarketBrowseState,
  normalizeArabicText,
  saveMarketBrowseState,
  searchCatalogProducts,
  toggleCompareListing,
  toggleMarketFavorite,
  updateCartItemQty,
} from '../../services/marketplaceService';
import type { RecentlyViewedEntry } from '../../services/marketplaceService';
import type {
  MarketAttributeSchema,
  MarketBrand,
  MarketCartItem,
  MarketCatalogProduct,
  MarketCurrency,
  MarketDepartment,
  MarketFavorite,
  MarketListing,
  MarketListingKind,
  MarketRankingConfig,
  MarketSaleType,
  MarketSortBy,
} from '../../types/marketplace';

interface Props {
  embedded?: boolean;
  initialDeptSlug?: string;
  customTitle?: string;
  onOpenOffers?: () => void;
}

const SORT_OPTIONS: Array<{ value: MarketSortBy; label: string }> = [
  { value: 'best_match', label: 'الأكثر ملاءمة' },
  { value: 'price_asc', label: 'السعر: الأقل للأعلى' },
  { value: 'price_desc', label: 'السعر: الأعلى للأقل' },
  { value: 'newest', label: 'الأحدث' },
  { value: 'most_viewed', label: 'الأكثر مشاهدة' },
  { value: 'most_engaged', label: 'الأكثر طلباً' },
  { value: 'top_discount', label: 'أعلى خصم' },
  { value: 'available_first', label: 'المتوفر أولاً' },
];

const isNonCartMarketItem = (l: any) => l?.listing_format === 'vehicle' || l?.listing_format === 'classified';
export const ComprehensiveMarketView: React.FC<Props> = ({ embedded = false, initialDeptSlug, customTitle, onOpenOffers }) => {
  const navigate = useNavigate();
  const specializedMarketMode: 'cars' | 'phones' | 'energy' | undefined =
    initialDeptSlug === 'cars' || initialDeptSlug === 'phones' || initialDeptSlug === 'energy'
      ? initialDeptSlug
      : undefined;
  const isIsolatedMarket = Boolean(initialDeptSlug && initialDeptSlug !== 'market');
  const saved = useMemo(() => (initialDeptSlug ? null : loadMarketBrowseState()), [initialDeptSlug]);
  const restoredScrollRef = useRef(false);

  const [viewMode, setViewMode] = useState<'feed' | 'catalog' | 'favorites'>(!initialDeptSlug && saved?.viewMode === 'favorites' ? 'favorites' : 'feed');
  const [showCategoriesBar, setShowCategoriesBar] = useState(false);
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [communitySections, setCommunitySections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  useEffect(() => {
    fetchCommunitySections().then(setCommunitySections).catch(() => {});
    const onSec = () => setCommunitySections(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);
  const specializedSections = useMemo(
    () =>
      communitySections
        .filter((sec) => !sec.parentId && sec.isOpen && !sec.isArchived && sec.isVisiblePublic !== false)
        .filter((sec) => sec.id !== 'market' && sec.id !== 'community')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [communitySections]
  );
  const [allSchemas, setAllSchemas] = useState<MarketAttributeSchema[]>([]);
  const [brands, setBrands] = useState<MarketBrand[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<MarketCatalogProduct[]>([]);

  const [listings, setListings] = useState<MarketListing[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [rankingConfig, setRankingConfig] = useState<MarketRankingConfig | null>(null);
  const [highlights, setHighlights] = useState<{
    featuredOffers: MarketListing[];
    mostPopular: MarketListing[];
    newest: MarketListing[];
  }>({ featuredOffers: [], mostPopular: [], newest: [] });

  const [favorites, setFavorites] = useState<MarketFavorite[]>([]);
  const [cartItems, setCartItems] = useState<MarketCartItem[]>([]);
  const [recentViewed, setRecentViewed] = useState<RecentlyViewedEntry[]>(() => getRecentlyViewed());
  const [compareItems, setCompareItems] = useState<MarketListing[]>(() => getCompareListings());
  const [compareOpen, setCompareOpen] = useState(false);

  const [selectedMainDeptId, setSelectedMainDeptId] = useState<string>(initialDeptSlug ? 'all' : (saved?.selectedMainDeptId || 'all'));
  const [selectedSubDeptId, setSelectedSubDeptId] = useState<string>(saved?.selectedSubDeptId || 'all');
  const [selectedProductType, setSelectedProductType] = useState<string>(saved?.selectedProductType || 'all');
  const [listingKind, setListingKind] = useState<'all' | MarketListingKind>((saved?.listingKind as any) || 'all');
  const [saleType, setSaleType] = useState<'all' | MarketSaleType>((saved?.saleType as any) || 'all');
  const [query, setQuery] = useState(saved?.query || '');
  const [debouncedQuery, setDebouncedQuery] = useState(saved?.query || '');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [governorate, setGovernorate] = useState(saved?.governorate || 'all');
  const [currency, setCurrency] = useState<'all' | MarketCurrency>((saved?.currency as any) || 'all');
  const [condition, setCondition] = useState(saved?.condition || 'all');
  const [availableOnly, setAvailableOnly] = useState(Boolean(saved?.availableOnly));
  const [offersOnly, setOffersOnly] = useState(Boolean(saved?.offersOnly));
  const [minPrice, setMinPrice] = useState(saved?.minPrice || '');
  const [maxPrice, setMaxPrice] = useState(saved?.maxPrice || '');
  const [specFilters, setSpecFilters] = useState<Record<string, string>>(saved?.specFilters || {});
  const [sortBy, setSortBy] = useState<MarketSortBy>((saved?.sortBy as any) || 'best_match');
  const [page, setPage] = useState(saved?.page || 1);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<XToastState | null>(null);

  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'delivery' | 'pickup'>('delivery');
  const [checkingOut, setCheckingOut] = useState(false);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const qParam = sp.get('q');
      if (qParam) {
        setQuery(qParam);
        setDebouncedQuery(qParam);
        setViewMode('feed');
      }
      const slugParam = (initialDeptSlug || sp.get('dept') || '').toLowerCase();
      if (slugParam && departments.length > 0 && slugParam !== 'market') {
        const exactSlugMap: Record<string, string[]> = {
          phones: ['electronics_phones_pc', 'phones'],
          energy: ['solar_electricity', 'energy', 'solar'],
          cars: ['auto_spare_parts', 'cars'],
          clothing: ['fashion_clothing', 'clothing', 'fashion'],
        };
        const kwMap: Record<string, RegExp> = {
          phones: /هاتف|هواتف|جوال|موبايل|إلكترون|phone/i,
          energy: /طاقة|شمس|بطاري|انفرتر|كهرباء|energy|solar/i,
          cars: /سيار|مركب|دراج|قطع غيار|auto|car/i,
          clothing: /ملابس|أزياء|ازياء|أحذية|احذية|clothing|fashion/i,
        };
        const mappedSlugs = exactSlugMap[slugParam] || [slugParam];
        const matcher = kwMap[slugParam];
        const found = departments.find((d) =>
          mappedSlugs.includes((d.slug || '').toLowerCase()) || (matcher && matcher.test(d.name_ar || ''))
        );
        if (found) {
          if (found.parent_id) {
            setSelectedMainDeptId(found.parent_id);
            setSelectedSubDeptId(found.id);
          } else {
            setSelectedMainDeptId(found.id);
            setSelectedSubDeptId('all');
          }
          setViewMode('feed');
        }
      }
    } catch {}
  }, [initialDeptSlug, departments]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 280);
    return () => clearTimeout(t);
  }, [query]);

  // مراقبة انقطاع الإنترنت وعودته
  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      void loadListings();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // تحميل البيانات الأساسية بشكل متدرج وخفيف
  useEffect(() => {
    Promise.all([
      fetchMarketDepartments(false),
      fetchMyFavorites(),
      fetchMyCartItems(),
      fetchMarketHomeHighlights(),
    ])
      .then(([depts, favs, cart, hl]) => {
        setDepartments(depts);
        setFavorites(favs);
        setCartItems(cart);
        setHighlights(hl);
      })
      .catch(() => {});
  }, []);

  // تحميل الكتالوج والماركات والخصائص عند الحاجة فقط (عند فتح البحث أو الفلاتر أو تبويب الكتالوج)
  useEffect(() => {
    if (viewMode === 'catalog' || filterModalOpen || query.length >= 2 || selectedMainDeptId !== 'all' || Boolean(specializedMarketMode)) {
      if (allSchemas.length === 0) {
        fetchMarketSchemas(undefined, undefined, false).then(setAllSchemas).catch(() => {});
      }
      if (catalogProducts.length === 0) {
        searchCatalogProducts('', undefined, false, 80).then(setCatalogProducts).catch(() => {});
      }
      if (brands.length === 0 && viewMode === 'catalog') {
        fetchMarketBrands().then(setBrands).catch(() => {});
      }
    }
  }, [viewMode, filterModalOpen, query, selectedMainDeptId, allSchemas.length, catalogProducts.length, brands.length]);

  const mainDepartments = useMemo(() => departments.filter((d) => !d.parent_id), [departments]);
  const subDepartments = useMemo(
    () => (selectedMainDeptId === 'all' ? [] : departments.filter((d) => d.parent_id === selectedMainDeptId)),
    [departments, selectedMainDeptId]
  );

  const activeDeptId = selectedSubDeptId !== 'all' ? selectedSubDeptId : selectedMainDeptId;

  const deptSchemas = useMemo(() => {
    if (specializedMarketMode === 'cars') return allSchemas.filter((s) => s.product_type_key === 'cars');
    if (specializedMarketMode === 'phones') return allSchemas.filter((s) => s.product_type_key === 'smartphones');
    if (specializedMarketMode === 'energy') return allSchemas.filter((s) => ['solar_panels', 'batteries', 'inverters'].includes(s.product_type_key || ''));
    return activeDeptId === 'all' ? [] : allSchemas.filter((s) => s.department_id === activeDeptId);
  }, [allSchemas, activeDeptId, specializedMarketMode]);

  const catalogTypesSummary = useMemo(() => {
    const map = new Map<string, { key: string; label: string; departmentId: string; deptName: string; fieldsCount: number }>();
    const deptById = new Map(departments.map((d) => [d.id, d]));
    for (const s of allSchemas) {
      if (!s.product_type_key) continue;
      const k = `${s.department_id}:${s.product_type_key}`;
      const cur = map.get(k);
      if (cur) cur.fieldsCount += 1;
      else {
        map.set(k, {
          key: s.product_type_key,
          label: s.product_type_label || s.product_type_key,
          departmentId: s.department_id,
          deptName: deptById.get(s.department_id)?.name_ar || 'المنتجات',
          fieldsCount: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [allSchemas, departments]);

  const productTypeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of deptSchemas) {
      if (s.product_type_key) map.set(s.product_type_key, s.product_type_label || s.product_type_key);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [deptSchemas]);

  const activeFilterSchemas = useMemo(() => {
    return deptSchemas.filter((s) => {
      if (!s.is_filterable || !s.is_active) return false;
      if (selectedProductType !== 'all') {
        return s.product_type_key === selectedProductType || !s.product_type_key;
      }
      return !s.product_type_key || productTypeOptions.length <= 1;
    });
  }, [deptSchemas, selectedProductType, productTypeOptions.length]);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === activeDeptId) || null,
    [departments, activeDeptId]
  );

  const searchSuggestions = useMemo(() => {
    const q = normalizeArabicText(query);
    if (q.length < 2) return [];
    const results: Array<{ label: string; sub: string; action: () => void }> = [];
    for (const d of departments) {
      if (normalizeArabicText(d.name_ar).includes(q)) {
        results.push({
          label: d.name_ar,
          sub: 'قسم تجاري',
          action: () => {
            if (d.parent_id) {
              setSelectedMainDeptId(d.parent_id);
              setSelectedSubDeptId(d.id);
            } else {
              setSelectedMainDeptId(d.id);
              setSelectedSubDeptId('all');
            }
            setQuery('');
            setShowSuggestions(false);
            setViewMode('feed');
          },
        });
      }
    }
    for (const p of catalogProducts) {
      const hay = normalizeArabicText(`${p.title} ${p.brand_name} ${p.model_number}`);
      if (hay.includes(q)) {
        results.push({
          label: p.title,
          sub: `${p.brand_name} ${p.model_number}`.trim(),
          action: () => {
            setShowSuggestions(false);
            navigate(`/market/product/${p.id}`);
          },
        });
      }
      if (results.length >= 7) break;
    }
    return results.slice(0, 7);
  }, [query, departments, catalogProducts, navigate]);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchMarketplaceListings({
        query: debouncedQuery,
        departmentId: specializedMarketMode ? 'all' : activeDeptId,
        specializedMarket: specializedMarketMode,
        listingKind,
        saleType,
        productTypeKey: selectedProductType,
        governorate,
        currency,
        condition,
        availableOnly,
        offersOnly,
        minPrice: minPrice ? Number(minPrice) : null,
        maxPrice: maxPrice ? Number(maxPrice) : null,
        specFilters,
        sortBy,
        groupCatalogProducts: true,
        page,
        pageSize: 20,
      });
      setListings(res.items);
      setTotalCount(res.totalCount);
      setRankingConfig(res.rankingConfig);
    } catch (err: any) {
      setErrorMsg(toArabicMarketError(err, 'تعذر تحميل السوق التجاري حالياً'));
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQuery,
    activeDeptId,
    specializedMarketMode,
    listingKind,
    saleType,
    selectedProductType,
    governorate,
    currency,
    condition,
    availableOnly,
    offersOnly,
    minPrice,
    maxPrice,
    specFilters,
    sortBy,
    page,
  ]);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  // حفظ حالة التصفح وموضع التمرير واستعادتها عند الرجوع
  useEffect(() => {
    if (initialDeptSlug) return;
    const persist = () => {
      saveMarketBrowseState({
        viewMode,
        selectedMainDeptId,
        selectedSubDeptId,
        selectedProductType,
        listingKind,
        saleType,
        query,
        governorate,
        currency: String(currency),
        condition,
        availableOnly,
        offersOnly,
        minPrice,
        maxPrice,
        specFilters,
        sortBy,
        page,
        scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      });
    };
    persist();
    window.addEventListener('scroll', persist, { passive: true });
    return () => window.removeEventListener('scroll', persist);
  }, [
    viewMode,
    selectedMainDeptId,
    selectedSubDeptId,
    selectedProductType,
    listingKind,
    saleType,
    query,
    governorate,
    currency,
    condition,
    availableOnly,
    offersOnly,
    minPrice,
    maxPrice,
    specFilters,
    sortBy,
    page,
  ]);

  useEffect(() => {
    if (!loading && !restoredScrollRef.current && saved?.scrollY && saved.scrollY > 120) {
      restoredScrollRef.current = true;
      requestAnimationFrame(() => window.scrollTo(0, saved.scrollY!));
    }
  }, [loading, saved?.scrollY]);

  useEffect(() => {
    setRecentViewed(getRecentlyViewed());
  }, []);

  const favProdIds = useMemo(
    () => new Set(favorites.map((f) => f.catalog_product_id).filter(Boolean) as string[]),
    [favorites]
  );
  const favListIds = useMemo(
    () => new Set(favorites.map((f) => f.listing_id).filter(Boolean) as string[]),
    [favorites]
  );
  const compareIds = useMemo(() => new Set(compareItems.map((c) => c.id)), [compareItems]);

  const handleToggleFav = async (item: MarketListing) => {
    try {
      const added = await toggleMarketFavorite(
        item.catalog_product_id ? { catalogProductId: item.catalog_product_id } : { listingId: item.id }
      );
      notify(added ? 'تمت الإضافة إلى المفضلة' : 'تمت الإزالة من المفضلة');
      setFavorites(await fetchMyFavorites());
    } catch (err: any) {
      notify(toArabicMarketError(err, 'يرجى تسجيل الدخول لحفظ المفضلة'), 'error');
    }
  };

  const handleToggleCompare = (item: MarketListing) => {
    const res = toggleCompareListing(item);
    if (res.limitReached) {
      notify('يمكنك مقارنة 4 منتجات كحد أقصى في نفس الوقت', 'error');
      return;
    }
    setCompareItems(res.list);
    notify(res.added ? 'تمت الإضافة للمقارنة' : 'تمت الإزالة من المقارنة');
  };

  const handleCartCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    setCheckingOut(true);
    try {
      await checkoutMarketCart({
        items: cartItems,
        customerName: custName,
        customerPhone: custPhone,
        deliveryAddress: fulfillmentMethod === 'delivery' ? custAddress : 'استلام من المنشأة',
        fulfillmentMethod,
      });
      notify('تم إرسال الطلبات للتجار بنجاح');
      setCartItems([]);
      setCartOpen(false);
      setCustName('');
      setCustPhone('');
      setCustAddress('');
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر إرسال الطلب'), 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (listingKind !== 'all') c++;
    if (saleType !== 'all') c++;
    if (selectedProductType !== 'all') c++;
    if (governorate !== 'all') c++;
    if (currency !== 'all') c++;
    if (condition !== 'all') c++;
    if (availableOnly) c++;
    if (offersOnly) c++;
    if (minPrice || maxPrice) c++;
    if (sortBy !== 'best_match') c++;
    c += Object.values(specFilters).filter((v) => v && v !== 'all').length;
    return c;
  }, [listingKind, saleType, selectedProductType, governorate, currency, condition, availableOnly, offersOnly, minPrice, maxPrice, sortBy, specFilters]);

  const resetFilters = () => {
    setListingKind('all');
    setSaleType('all');
    setSelectedProductType('all');
    setGovernorate('all');
    setCurrency('all');
    setCondition('all');
    setAvailableOnly(false);
    setOffersOnly(false);
    setMinPrice('');
    setMaxPrice('');
    setSpecFilters({});
    setSortBy('best_match');
    setPage(1);
  };

  const insertBannerEvery = Math.max(4, rankingConfig?.sponsoredInsertEvery || 6);
  const showHomeSections =
    !isIsolatedMarket &&
    viewMode === 'feed' &&
    selectedMainDeptId === 'all' &&
    !debouncedQuery &&
    activeFiltersCount === 0;

  return (
    <div className="yr-commercial-light bg-[#EBEBEB] text-[#1F2937] min-h-[75vh] pb-12 font-['Cairo',sans-serif]" dir="rtl">
      <XToast toast={toast} />

      {isOffline && (
        <div className="bg-amber-950/80 border-b border-amber-500/40 px-3 py-1.5 flex items-center justify-between text-[11px] text-amber-200">
          <span className="flex items-center gap-1.5 font-bold">
            <WifiOff size={13} />
            انقطع اتصال الإنترنت — يتم عرض آخر بيانات محفوظة مؤقتاً
          </span>
          <button type="button" onClick={() => void loadListings()} className="underline font-black">
            تحديث
          </button>
        </div>
      )}

      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFE600] shadow-[0_1px_2px_rgba(0,0,0,0.10)] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="رجوع"
              className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333] shrink-0 shadow-xs transition"
            >
              <ArrowRight size={18} />
            </button>
            <h1 className="text-[14px] font-black text-[#171717] truncate">{customTitle || 'السوق المركزي'}</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'favorites' ? 'feed' : 'favorites')}
              aria-label="المفضلة"
              className="relative w-8 h-8 rounded-full border border-[#E5E7EB] flex items-center justify-center text-[#171717]"
            >
              <Heart size={14} className={viewMode === 'favorites' ? 'fill-rose-500 text-rose-500' : ''} />
              {favorites.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] rounded-full bg-[#3483FA] text-white text-[9px] font-black flex items-center justify-center">
                  {favorites.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="السلة"
              className="relative w-8 h-8 rounded-full border border-[#E5E7EB] flex items-center justify-center text-[#171717]"
            >
              <ShoppingCart size={14} />
              {cartItems.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] rounded-full bg-[#3483FA] text-white text-[9px] font-black flex items-center justify-center">
                  {cartItems.length}
                </span>
              )}
            </button>
          </div>
        </header>
      )}

      <MarketSponsorSlot section={initialDeptSlug || "market"} />
      {specializedMarketMode === 'cars' && (
        <div className="max-w-[1200px] mx-auto px-3 pt-2">
          <div className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#333333]">تصفح سيارات البيع (أفراد ومعارض) أو انشر سيارتك الآن</span>
            <div className="flex gap-2">
              <button onClick={() => navigate('/classifieds?format=vehicle')} className="px-3 py-1.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-semibold">إعلانات السيارات</button>
              <button onClick={() => navigate('/classifieds?format=vehicle&tab=publish')} className="px-3 py-1.5 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] text-xs font-semibold">أضف سيارة للبيع</button>
            </div>
          </div>
        </div>
      )}

      {/* شريط البحث الذكي + التبويبات + التصنيفات */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[#E5E7EB]/50 space-y-2 relative">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0" onFocus={() => setShowSuggestions(true)}>
            <XSearchFilterBar
              theme="light"
              searchQuery={query}
              onSearchChange={(v) => {
                setQuery(v);
                setShowSuggestions(true);
                setPage(1);
              }}
              placeholder={
                specializedMarketMode === 'cars'
                  ? 'ابحث عن سيارة (ماركة، موديل، مدينة)...'
                  : specializedMarketMode === 'phones'
                    ? 'ابحث عن هاتف (سامسونج، آيفون، هواوي...)...'
                    : specializedMarketMode === 'energy'
                      ? 'ابحث عن ألواح شمسية، بطاريات، إنفرترات...'
                      : 'ابحث بمنتج، ماركة، موديل أو مواصفة...'
              }
              activeFiltersCount={activeFiltersCount}
              onOpenFilter={() => setFilterModalOpen(true)}
              sectionIcon={<ShoppingBag size={18} className="text-[#171717]" />}
              trackingSection={initialDeptSlug || "market"}
              trackingCategory={activeDeptId}
              trackingGovernorate={governorate}
              trackingResultsCount={totalCount}
            />
          </div>
          {embedded && (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="السلة"
              className="relative w-8 h-8 rounded-full border border-[#E5E7EB] flex items-center justify-center text-[#171717] shrink-0"
            >
              <ShoppingCart size={14} />
              {cartItems.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] rounded-full bg-[#3483FA] text-white text-[9px] font-black flex items-center justify-center">
                  {cartItems.length}
                </span>
              )}
            </button>
          )}
        </div>

        {showSuggestions && searchSuggestions.length > 0 && (
          <div className="border border-[#E5E7EB] rounded-2xl bg-[#FFFFFF] divide-y divide-[#E5E7EB]/50 overflow-hidden z-40">
            {searchSuggestions.map((sg, i) => (
              <button
                key={i}
                type="button"
                onClick={sg.action}
                className="w-full px-3 py-2 text-right flex items-center justify-between text-xs hover:bg-[#F9FAFB]"
              >
                <span className="font-bold text-[#171717] truncate">{sg.label}</span>
                <span className="text-[10px] text-[#6B7280] shrink-0">{sg.sub}</span>
              </button>
            ))}
          </div>
        )}

        {!isIsolatedMarket ? (
        <div className="flex items-center border-b border-[#E5E7EB]/60 -mx-3 px-1">
          {[
            {
              id: 'all',
              label: `الكل (${totalCount})`,
              active: !showCategoriesBar && viewMode !== 'favorites' && listingKind === 'all' && !offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('all');
                setOffersOnly(false);
                setPage(1);
              },
            },
            {
              id: 'products',
              label: 'المنتجات',
              active: !showCategoriesBar && viewMode !== 'favorites' && listingKind === 'product' && !offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('product');
                setOffersOnly(false);
                setPage(1);
              },
            },
            {
              id: 'offers',
              label: 'العروض',
              active: !showCategoriesBar && viewMode !== 'favorites' && offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('all');
                setOffersOnly(true);
                setPage(1);
              },
            },
            {
              id: 'services',
              label: 'الخدمات',
              active: !showCategoriesBar && viewMode !== 'favorites' && listingKind === 'service' && !offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('service');
                setOffersOnly(false);
                setPage(1);
              },
            },
            {
              id: 'categories',
              label: 'التصنيفات',
              active: showCategoriesBar,
              onClick: () => {
                setShowCategoriesBar((v) => !v);
                if (viewMode === 'favorites') setViewMode('feed');
              },
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={t.onClick}
              className={`flex-1 py-2 text-[11px] font-bold relative text-center whitespace-nowrap transition ${
                t.active ? 'text-[#3483FA] font-black' : 'text-[#6B7280] hover:text-[#171717]'
              }`}
            >
              {t.label}
              {t.active && <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[#E01923]" />}
            </button>
          ))}
        </div>
        ) : (
        <div className="flex items-center border-b border-[#E5E7EB]/60 -mx-3 px-1">
          {[
            {
              id: 'all',
              label: `الكل (${totalCount})`,
              active: viewMode !== 'favorites' && !offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('all');
                setOffersOnly(false);
                setPage(1);
              },
            },
            {
              id: 'offers',
              label: 'العروض',
              active: viewMode !== 'favorites' && offersOnly,
              onClick: () => {
                setShowCategoriesBar(false);
                setViewMode('feed');
                setListingKind('all');
                setOffersOnly(true);
                setPage(1);
              },
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={t.onClick}
              className={`flex-1 py-2 text-[11px] font-bold relative text-center whitespace-nowrap transition ${
                t.active ? 'text-[#3483FA] font-black' : 'text-[#6B7280] hover:text-[#171717]'
              }`}
            >
              {t.label}
              {t.active && <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[#E01923]" />}
            </button>
          ))}
        </div>
        )}

        {!isIsolatedMarket && (
        <>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedMainDeptId('all');
              setSelectedSubDeptId('all');
              setSelectedProductType('all');
              setSpecFilters({});
              setPage(1);
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
              selectedMainDeptId === 'all' ? 'bg-[#3483FA] text-white' : 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#111827]'
            }`}
          >
            الكل
          </button>
          {mainDepartments.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedMainDeptId(d.id);
                setSelectedSubDeptId('all');
                setSelectedProductType('all');
                setSpecFilters({});
                if (viewMode === 'favorites') setViewMode('feed');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition ${
                selectedMainDeptId === d.id ? 'bg-[#3483FA] text-white' : 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#111827]'
              }`}
            >
              {d.name_ar}
            </button>
          ))}
        </div>

        {subDepartments.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
            <button
              type="button"
              onClick={() => setSelectedSubDeptId('all')}
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${
                selectedSubDeptId === 'all' ? 'bg-[#3483FA] text-white' : 'text-[#6B7280]'
              }`}
            >
              كل الفرعيات
            </button>
            {subDepartments.map((sd) => (
              <button
                key={sd.id}
                type="button"
                onClick={() => setSelectedSubDeptId(sd.id)}
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${
                  selectedSubDeptId === sd.id ? 'bg-[#3483FA] text-white' : 'text-[#6B7280]'
                }`}
              >
                {sd.name_ar}
              </button>
            ))}
          </div>
        )}
        </>)}
      </div>

      {viewMode === 'favorites' ? (
        <div className="px-3 pt-3 space-y-2">
          {favorites.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Heart size={28} className="mx-auto text-[#9CA3AF]" />
              <p className="text-xs font-bold text-[#171717]">قائمة المفضلة فارغة</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]/50">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  onClick={() =>
                    fav.catalog_product_id
                      ? navigate(`/market/product/${fav.catalog_product_id}`)
                      : fav.listing_id
                        ? navigate(`/market/listing/${fav.listing_id}`)
                        : null
                  }
                  className="py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#171717] truncate">
                      {fav.catalog_product?.title || fav.listing?.title}
                    </p>
                    <p className="text-[10.5px] text-[#6B7280]">
                      {fav.catalog_product?.brand_name || fav.listing?.business?.name || ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await toggleMarketFavorite({
                        catalogProductId: fav.catalog_product_id || undefined,
                        listingId: fav.listing_id || undefined,
                      });
                      setFavorites(await fetchMyFavorites());
                    }}
                    className="text-rose-400 p-1"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : viewMode === 'catalog' ? (
        <div className="divide-y divide-[#E5E7EB]/50">
          <div className="px-3 py-3 space-y-2">
            <h2 className="text-xs font-black text-[#171717] flex items-center gap-1.5">
              <Layers size={14} className="text-[#3483FA]" />
              كتالوج الأقسام والأصناف ({mainDepartments.length} قسماً · {catalogTypesSummary.length} صنفاً)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
              {catalogTypesSummary.map((pt) => (
                <button
                  key={`${pt.departmentId}-${pt.key}`}
                  type="button"
                  onClick={() => {
                    setSelectedMainDeptId(pt.departmentId);
                    setSelectedSubDeptId('all');
                    setSelectedProductType(pt.key);
                    setViewMode('feed');
                    setPage(1);
                  }}
                  className="p-2.5 text-right border border-[#E5E7EB]/75 rounded-xl hover:border-[#E01923]/60 bg-[#FFFFFF]"
                >
                  <p className="text-xs font-bold text-[#171717] truncate">{pt.label}</p>
                  <p className="text-[10px] text-[#6B7280] mt-0.5">{pt.deptName} · {pt.fieldsCount} مواصفات</p>
                </button>
              ))}
            </div>
          </div>

          <div className="px-3 py-3 space-y-2">
            <h2 className="text-xs font-black text-[#171717] flex items-center gap-1.5">
              <Package size={14} className="text-[#3483FA]" />
              المنتجات المرجعية بالكتالوج ({catalogProducts.length})
            </h2>
            {catalogProducts.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B7280]">
                لا توجد منتجات مرجعية مضافة بعد — تبدأ الإضافة من لوحة الإدارة أو التاجر.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]/50">
                {catalogProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => navigate(`/market/product/${prod.id}`)}
                    className="w-full py-2.5 flex items-center gap-3 text-right hover:bg-[#F9FAFB]"
                  >
                    <div className="w-12 h-12 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB]/60 overflow-hidden shrink-0 flex items-center justify-center">
                      {prod.images?.[0] ? (
                        <img src={prod.images[0]} alt="" loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <Package size={16} className="text-[#9CA3AF]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] text-[#6B7280] truncate">
                        {prod.brand_name} {prod.model_number ? `· ${prod.model_number}` : ''}
                      </p>
                      <p className="text-xs font-bold text-[#171717] truncate">{prod.title}</p>
                      <p className="text-[10px] text-[#9CA3AF]" dir="ltr">{prod.sku_internal}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {brands.length > 0 && (
            <div className="px-3 py-3 space-y-2">
              <h2 className="text-xs font-black text-[#171717]">الماركات</h2>
              <div className="flex flex-wrap gap-1.5">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setQuery(b.name_ar);
                      setViewMode('feed');
                    }}
                    className="px-2.5 py-1 rounded-full border border-[#E5E7EB] text-[11px] font-bold text-[#171717]"
                  >
                    {b.name_ar}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          
      {!isIsolatedMarket && showCategoriesBar && (
        <div className="px-3 py-3 border-b border-[#E5E7EB] bg-[#F9FAFB] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#171717]">جميع تصنيفات السوق المركزي</span>
            <button
              type="button"
              onClick={() => setShowCategoriesBar(false)}
              className="text-[11px] font-bold text-[#3483FA]"
            >
              إغلاق
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mainDepartments.map((d) => (
              <button
                key={`cat-grid-${d.id}`}
                type="button"
                onClick={() => {
                  setSelectedMainDeptId(d.id);
                  setSelectedSubDeptId('all');
                  setSelectedProductType('all');
                  setSpecFilters({});
                  setViewMode('feed');
                  setShowCategoriesBar(false);
                  setPage(1);
                }}
                className={`p-2.5 rounded-xl border text-right text-xs font-bold transition ${
                  selectedMainDeptId === d.id
                    ? 'bg-[#FFFFFF] border-[#E01923] text-[#3483FA]'
                    : 'bg-white border-[#E5E7EB] text-[#171717] hover:border-[#E01923]'
                }`}
              >
                {d.name_ar}
              </button>
            ))}
          </div>
        </div>
      )}
      <AdBanner section="market" slot="slot_1" className="border-b border-[#E5E7EB]/40" />

          {/* أشرطة التنظيم التجاري (العروض المميزة + الأكثر طلباً + الأحدث + شوهدت مؤخراً) */}
          {showHomeSections && (
            <div className="divide-y divide-[#E5E7EB]/40 border-b border-[#E5E7EB]/50">
              

              
            </div>
          )}

          {/* شبكة السوق الرئيسية: بطاقتان جنباً إلى جنب على الهاتف */}
          <div className="px-2.5 sm:px-4 pt-3 space-y-2.5">
            {showHomeSections && listings.length > 0 && (
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black text-[#171717] flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#3483FA]" />
                  تصفح السوق والأحدث ({totalCount})
                </h2>
                <button
                  type="button"
                  onClick={() => setFilterModalOpen(true)}
                  className="text-[11px] font-bold text-[#4B5563]"
                >
                  فرز وتصفية
                </button>
              </div>
            )}

            {loading && listings.length === 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-52 rounded-xl border border-[#E5E7EB]/50 bg-[#F9FAFB] animate-pulse" />
                ))}
              </div>
            ) : errorMsg ? (
              <div className="py-12 text-center space-y-2.5">
                <p className="text-xs font-bold text-rose-400">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => void loadListings()}
                  className="px-4 py-1.5 rounded-full bg-[#3483FA] text-white text-xs font-black inline-flex items-center gap-1"
                >
                  <RefreshCw size={13} />
                  إعادة المحاولة
                </button>
              </div>
            ) : listings.length === 0 ? (
              <div className="py-12 text-center px-4 space-y-2.5">
                <Package size={30} className="mx-auto text-[#9CA3AF]" />
                <p className="text-sm font-bold text-[#171717]">لا توجد منتجات أو خدمات مطابقة حالياً</p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('feed')}
                    className="px-4 py-1.5 rounded-full bg-[#3483FA] text-white text-xs font-black"
                  >عرض جميع المنتجات</button>
                  {(activeFiltersCount > 0 || query) && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        resetFilters();
                      }}
                      className="px-4 py-1.5 rounded-full border border-[#E5E7EB] text-[#171717] text-xs font-bold"
                    >
                      مسح الفلاتر
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
                  {listings.map((item, idx) => (
                    <React.Fragment key={item.id}>
                      <MarketListingCard
                        listing={item}
                        isFavorite={
                          (item.catalog_product_id && favProdIds.has(item.catalog_product_id)) ||
                          favListIds.has(item.id)
                        }
                        onToggleFavorite={handleToggleFav}
                        isCompared={compareIds.has(item.id)}
                        onToggleCompare={handleToggleCompare}
                      />
                      {(idx + 1) % insertBannerEvery === 0 && idx + 1 < listings.length && (
                        <div className="col-span-3 sm:col-span-4 lg:col-span-5 my-1">
                          <AdBanner section="market" slot="slot_2" />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {listings.length < totalCount && (
                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setPage((p) => p + 1)}
                      disabled={loading}
                      className="px-5 py-2 rounded-full bg-[#3483FA] text-white text-xs font-black"
                    >
                      {loading ? 'جارٍ التحميل...' : `عرض المزيد (${totalCount - listings.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* شريط مقارنة المنتجات العائم */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-16 left-3 right-3 sm:left-auto sm:right-6 sm:w-96 z-40 bg-[#FFFFFF] border border-[#E01923]/60 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-[#171717]">
            <GitCompare size={15} className="text-[#3483FA]" />
            <span>مقارنة ({compareItems.length}/4)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-3 py-1 rounded-full bg-[#3483FA] text-white text-[11px] font-black"
            >
              قارن الآن
            </button>
            <button
              type="button"
              onClick={() => {
                clearCompareListings();
                setCompareItems([]);
              }}
              className="p-1 text-[#6B7280] hover:text-[#171717]"
              aria-label="إلغاء المقارنة"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* نافذة مقارنة المنتجات جنباً إلى جنب */}
      {compareOpen && (
        <div
          data-no-tab-swipe="true"
          className="fixed inset-0 z-[9999] bg-[#FFFFFF]/50 flex items-end sm:items-center justify-center"
          onClick={() => setCompareOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[88vh] flex flex-col bg-[#FFFFFF] border-t sm:border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl"
          >
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="text-sm font-black text-[#171717]">مقارنة المنتجات ({compareItems.length})</h3>
              <button type="button" onClick={() => setCompareOpen(false)} className="text-[#6B7280]">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${compareItems.length}, minmax(160px, 1fr))` }}>
                {compareItems.map((it) => {
                  const eff = getEffectivePrice(it);
                  const specs = it.listing_kind === 'product' ? it.catalog_product?.specs || {} : it.service_attrs || {};
                  return (
                    <div key={it.id} className="border border-[#E5E7EB] rounded-2xl p-2.5 space-y-2 text-xs">
                      <div className="h-24 bg-[#F9FAFB] rounded-xl overflow-hidden">
                        {it.images?.[0] && <img src={it.images[0]} alt={it.title} className="w-full h-full object-cover" />}
                      </div>
                      <p className="font-black text-[#171717] line-clamp-2">{it.title}</p>
                      <p className={`font-black font-mono ${eff.hasActiveOffer ? 'text-[#A30B24]' : 'text-[#3483FA]'}`}>
                        {formatMarketPrice(eff.price, it.currency)}
                      </p>
                      <p className="text-[11px] text-[#4B5563]">المنشأة: {it.business?.name || 'بائع'}</p>
                      <p className="text-[11px] text-[#3483FA]">{AVAILABILITY_LABELS[it.availability_status]}</p>
                      <div className="pt-1 border-t border-[#E5E7EB]/50 space-y-1 text-[10.5px]">
                        {Object.entries(specs).slice(0, 6).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-1">
                            <span className="text-[#6B7280] truncate">{k}:</span>
                            <span className="text-[#171717] font-bold truncate">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareOpen(false);
                          navigate(it.catalog_product_id ? `/market/product/${it.catalog_product_id}` : `/market/listing/${it.id}`);
                        }}
                        className="w-full py-1.5 rounded-full bg-[#3483FA] text-white text-[11px] font-black"
                      >
                        عرض التفاصيل
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* نافذة الفلترة السفلية */}
      {filterModalOpen && (
        <div
          data-no-tab-swipe="true"
          className="fixed inset-0 z-[9999] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => setFilterModalOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#FFFFFF] border-t sm:border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl"
          >
            <div className="w-12 h-1 rounded-full bg-[#D1D5DB] mx-auto mt-3 sm:hidden shrink-0" />
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterModalOpen(false)}
                  aria-label="رجوع"
                  className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] text-[#171717] flex items-center justify-center"
                >
                  <ArrowRight size={18} />
                </button>
                <h3 className="text-sm font-black text-[#171717]">تصفية وترتيب</h3>
              </div>
              <button type="button" onClick={resetFilters} className="text-xs font-bold text-[#3483FA]">
                إعادة ضبط
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div>
                <label className="text-xs font-bold text-[#6B7280] block mb-1">الترتيب</label>
                <YRSelect variant="light" value={sortBy} onChange={(v) => setSortBy(v as MarketSortBy)} options={SORT_OPTIONS} />
              </div>

              {productTypeOptions.length > 0 && (
                <div>
                  <label className="text-xs font-bold text-[#6B7280] block mb-1">صنف المنتج</label>
                  <YRSelect variant="light"
                    value={selectedProductType}
                    onChange={(v) => {
                      setSelectedProductType(v);
                      setSpecFilters({});
                    }}
                    options={[{ value: 'all', label: 'كل الأصناف' }, ...productTypeOptions]}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-[#6B7280] block mb-1">نوع البيع</label>
                  <YRSelect variant="light"
                    value={saleType}
                    onChange={(v) => setSaleType(v as any)}
                    options={[
                      { value: 'all', label: 'الكل' },
                      { value: 'retail', label: 'تجزئة' },
                      { value: 'wholesale', label: 'جملة' },
                    ]}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B7280] block mb-1">المحافظة</label>
                  <YRSelect variant="light" value={governorate} onChange={setGovernorate} options={YEMEN_GOV_FILTER_OPTIONS} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-[#6B7280] block mb-1">العملة</label>
                  <YRSelect variant="light"
                    value={currency}
                    onChange={(v) => setCurrency(v as any)}
                    options={[
                      { value: 'all', label: 'الكل' },
                      { value: 'YER', label: 'ريال يمني' },
                      { value: 'USD', label: 'دولار' },
                      { value: 'SAR', label: 'ريال سعودي' },
                    ]}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B7280] block mb-1">الحالة</label>
                  <YRSelect variant="light"
                    value={condition}
                    onChange={setCondition}
                    options={[
                      { value: 'all', label: 'الكل' },
                      { value: 'new', label: 'جديد' },
                      { value: 'used', label: 'مستعمل' },
                      { value: 'refurbished', label: 'مجدد' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="أقل سعر"
                  className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                />
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="أعلى سعر"
                  className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                />
              </div>

              {activeFilterSchemas.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-2.5">
                  <p className="text-xs font-black text-[#171717]">مواصفات {selectedDept?.name_ar}</p>
                  {activeFilterSchemas.map((sc) => (
                    <div key={sc.id}>
                      <label className="text-xs font-bold text-[#6B7280] block mb-1">
                        {sc.label_ar} {sc.unit_ar ? `(${sc.unit_ar})` : ''}
                      </label>
                      {sc.field_type === 'select' || sc.field_type === 'multi_select' ? (
                        <YRSelect variant="light"
                          value={specFilters[sc.field_key] || 'all'}
                          onChange={(v) => setSpecFilters((prev) => ({ ...prev, [sc.field_key]: v }))}
                          options={[{ value: 'all', label: 'الكل' }, ...sc.options]}
                        />
                      ) : (
                        <input
                          type="text"
                          value={specFilters[sc.field_key] || ''}
                          onChange={(e) => setSpecFilters((prev) => ({ ...prev, [sc.field_key]: e.target.value }))}
                          placeholder={`تصفية بـ ${sc.label_ar}`}
                          className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-5 pt-1 text-xs font-bold">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
                  المتوفر فقط
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={offersOnly} onChange={(e) => setOffersOnly(e.target.checked)} />
                  عروض فقط
                </label>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#E5E7EB] bg-[#FFFFFF] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setFilterModalOpen(false);
                }}
                className="w-full py-2.5 rounded-full bg-[#3483FA] text-white font-black text-sm"
              >
                عرض النتائج ({totalCount})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* سلة المشتريات */}
      {cartOpen && (
        <div
          data-no-tab-swipe="true"
          className="fixed inset-0 z-[9999] bg-[#FFFFFF]/50 flex items-end sm:items-center justify-center"
          onClick={() => setCartOpen(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-[#FFFFFF] border-t sm:border border-[#E5E7EB] rounded-t-3xl sm:rounded-2xl"
          >
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setCartOpen(false)} aria-label="رجوع" className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center">
                  <ArrowRight size={18} />
                </button>
                <h3 className="text-sm font-black text-[#171717]">سلة المشتريات ({cartItems.length})</h3>
              </div>
              <button type="button" onClick={() => setCartOpen(false)} className="text-[#6B7280]">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cartItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6B7280]">سلة المشتريات فارغة</p>
              ) : (
                <>
                  <div className="divide-y divide-[#E5E7EB]/50">
                    {cartItems.map((ci) => {
                      const l = ci.listing!;
                      const eff = getEffectivePrice(l);
                      return (
                        <div key={ci.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#171717] truncate">{l.title}</p>
                            <p className={`text-[10.5px] ${eff.hasActiveOffer ? 'text-[#A30B24] font-bold' : 'text-[#6B7280]'}`}>
                              {l.business?.name || 'بائع'} · {formatMarketPrice(eff.price, l.currency)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await updateCartItemQty(ci.id, ci.quantity - 1);
                                setCartItems(await fetchMyCartItems());
                              }}
                              className="w-6 h-6 rounded-full border border-[#E5E7EB] flex items-center justify-center"
                            >
                              <Minus size={11} />
                            </button>
                            <span className="text-xs font-bold w-5 text-center">{ci.quantity}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateCartItemQty(ci.id, ci.quantity + 1);
                                setCartItems(await fetchMyCartItems());
                              }}
                              className="w-6 h-6 rounded-full border border-[#E5E7EB] flex items-center justify-center"
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form id="cart-checkout-form" onSubmit={handleCartCheckout} className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setFulfillmentMethod('delivery')}
                        className={`py-2 rounded-xl border font-bold ${
                          fulfillmentMethod === 'delivery' ? 'bg-[#3483FA] text-white border-white' : 'border-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        توصيل للعنوان
                      </button>
                      <button
                        type="button"
                        onClick={() => setFulfillmentMethod('pickup')}
                        className={`py-2 rounded-xl border font-bold ${
                          fulfillmentMethod === 'pickup' ? 'bg-[#3483FA] text-white border-white' : 'border-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        استلام من المنشأة
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="الاسم الكامل *"
                      value={custName}
                      onChange={(e) => setCustName(e.target.value)}
                      className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="رقم الهاتف / واتساب *"
                      value={custPhone}
                      onChange={(e) => setCustPhone(e.target.value)}
                      className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                    />
                    {fulfillmentMethod === 'delivery' && (
                      <input
                        type="text"
                        placeholder="عنوان التوصيل (المحافظة والشارع)"
                        value={custAddress}
                        onChange={(e) => setCustAddress(e.target.value)}
                        className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#E01923] !rounded-2xl !px-3.5 !py-2.5 text-xs"
                      />
                    )}
                  </form>
                </>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="p-4 border-t border-[#E5E7EB]">
                <button
                  type="submit"
                  form="cart-checkout-form"
                  disabled={checkingOut}
                  className="w-full py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black"
                >
                  {checkingOut ? 'جارٍ إرسال الطلبات...' : 'إرسال الطلب للتجار'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
