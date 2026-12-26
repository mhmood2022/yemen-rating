import React, { useState, useEffect, useRef } from 'react';
import {
  Search, ArrowRight, X, SlidersHorizontal, User, Sparkles, Clock,
  Users, Image as ImageIcon, Heart, MessageCircle, Repeat2, Share,
  MoreHorizontal, BadgeCheck, Building2, MapPin, ShoppingBag, type LucideIcon
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { trackMarketEvent, trackMarketSearch } from '../services/marketIntelligenceTracker';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { YRSelect } from '../components/common/YRSelect';

type FilterType = 'top' | 'latest' | 'products' | 'businesses' | 'people' | 'media';

interface UserResult {
  id: string;
  full_name: string;
  username: string;
  avatar_url: string;
  is_verified?: boolean;
}

interface PostResult {
  id: string;
  content: string;
  image_url?: string;
  user_id: string;
  created_at: string;
  likes_count?: number;
  comments_count?: number;
  reposts_count?: number;
  author?: UserResult;
}

interface ProductListingResult {
  id: string;
  title: string;
  subtitle: string;
  city?: string;
  priceText?: string;
  sectionSlug: string;
  kindLabel: string;
  targetPath: string;
  imageUrl?: string;
  createdAt?: string;
}

export const SearchPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [filter, setFilter] = useState<FilterType>('top');
  const [govFilter, setGovFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);

  const [users, setUsers] = useState<UserResult[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [hiddenBizMatchesCount, setHiddenBizMatchesCount] = useState(0);
  const [posts, setPosts] = useState<PostResult[]>([]);
  const [products, setProducts] = useState<ProductListingResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const navigate = useNavigate();
  const userInteractedRef = useRef(false);
  const trackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = async (rawQ: string, activeFilter: FilterType, activeGov: string, trackMode: 'none' | 'immediate' | 'debounced') => {
    const trimmed = rawQ.trim();
    if (!trimmed) {
      setUsers([]);
      setBusinesses([]);
      setHiddenBizMatchesCount(0);
      setPosts([]);
      setProducts([]);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    const searchTerm = `%${trimmed}%`;
    let totalResultsCount = 0;

    try {
      // 0. المنشآت
      if (activeFilter === 'top' || activeFilter === 'businesses') {
        const { data: matchedCats } = await supabase
          .from('categories')
          .select('id, name, short_name')
          .or(`name.ilike.${searchTerm},short_name.ilike.${searchTerm}`);
        const catMap = new Map((matchedCats || []).map((c: any) => [c.id, c]));
        const catIds = (matchedCats || []).map((c: any) => c.id);

        let bizQ = supabase
          .from('businesses')
          .select('id, name, slug, city, logo_url, is_verified, category_id, sub_category, is_hidden, status')
          .limit(15);
        if (catIds.length > 0) {
          bizQ = bizQ.or(`name.ilike.${searchTerm},sub_category.ilike.${searchTerm},city.ilike.${searchTerm},category_id.in.(${catIds.join(',')})`);
        } else {
          bizQ = bizQ.or(`name.ilike.${searchTerm},sub_category.ilike.${searchTerm},city.ilike.${searchTerm}`);
        }
        const { data: bizRes } = await bizQ;
        const qLower = trimmed.toLowerCase();
        const visibleBiz = (bizRes || [])
          .filter((b: any) => !b.is_hidden && String(b.status || '').toLowerCase() !== 'hidden')
          .filter((b: any) => activeGov === 'all' || String(b.city || '').includes(activeGov))
          .sort((a: any, b: any) => {
            const aName = String(a.name || '').toLowerCase().includes(qLower) ? 1 : 0;
            const bName = String(b.name || '').toLowerCase().includes(qLower) ? 1 : 0;
            return bName - aName;
          });

        const hiddenMatched = (bizRes || []).filter((b: any) => {
          const isHidden = b.is_hidden || String(b.status || '').toLowerCase() === 'hidden';
          if (!isHidden) return false;
          const bName = String(b.name || '').toLowerCase();
          const bSlug = String(b.slug || '').toLowerCase();
          return bName.includes(qLower) || bSlug.includes(qLower);
        });
        setHiddenBizMatchesCount(visibleBiz.length === 0 ? hiddenMatched.length : 0);

        const allBizCatIds = [...new Set(visibleBiz.map((b: any) => b.category_id).filter((id: string) => id && !catMap.has(id)))];
        if (allBizCatIds.length > 0) {
          const { data: extraCats } = await supabase.from('categories').select('id, name, short_name').in('id', allBizCatIds);
          (extraCats || []).forEach((c: any) => catMap.set(c.id, c));
        }
        totalResultsCount += visibleBiz.length;
        setBusinesses(
          visibleBiz.map((b: any) => ({
            ...b,
            shortLabel: catMap.get(b.category_id)?.short_name || b.sub_category || catMap.get(b.category_id)?.name || '',
          }))
        );
      } else {
        setBusinesses([]);
        setHiddenBizMatchesCount(0);
      }

      // 1. المنتجات والإعلانات والخدمات التجارية (الأسواق المتخصصة)
      if (activeFilter === 'top' || activeFilter === 'products' || activeFilter === 'latest') {
        const [tabRes, propRes, aucRes, jobRes] = await Promise.allSettled([
          supabase
            .from('community_tab_listings')
            .select('id, section_id, title, description, price, currency, city, images, status, created_at')
            .eq('status', 'active')
            .or(`title.ilike.${searchTerm},description.ilike.${searchTerm},city.ilike.${searchTerm}`)
            .order('created_at', { ascending: false })
            .limit(10),
          supabase
            .from('properties')
            .select('id, title, property_type, listing_type, city, district, price, currency, image_urls, status, created_at')
            .eq('status', 'ACTIVE')
            .or(`title.ilike.${searchTerm},property_type.ilike.${searchTerm},city.ilike.${searchTerm},district.ilike.${searchTerm}`)
            .order('created_at', { ascending: false })
            .limit(8),
          supabase
            .from('auctions')
            .select('id, title, category, city, currency, starting_price, current_bid, sale_type, images, status, created_at')
            .or(`title.ilike.${searchTerm},category.ilike.${searchTerm},city.ilike.${searchTerm}`)
            .order('created_at', { ascending: false })
            .limit(8),
          supabase
            .from('jobs')
            .select('id, title, sector, work_type, city, salary_range, status, created_at')
            .eq('status', 'ACTIVE')
            .or(`title.ilike.${searchTerm},sector.ilike.${searchTerm},city.ilike.${searchTerm}`)
            .order('created_at', { ascending: false })
            .limit(8),
        ]);

        const collected: ProductListingResult[] = [];

        if (tabRes.status === 'fulfilled' && !tabRes.value.error && Array.isArray(tabRes.value.data)) {
          tabRes.value.data.forEach((r: any) => {
            const imgs = Array.isArray(r.images) ? r.images : [];
            collected.push({
              id: r.id,
              title: r.title,
              subtitle: r.description ? String(r.description).slice(0, 70) : 'إعلان تجاري',
              city: r.city || undefined,
              priceText: r.price ? `${Number(r.price).toLocaleString()} ${r.currency || 'YER'}` : undefined,
              sectionSlug: r.section_id || 'markets',
              kindLabel: 'منتج / إعلان',
              targetPath: `/feed?tab=${encodeURIComponent(r.section_id || 'forYou')}&itemId=${encodeURIComponent(r.id)}`,
              imageUrl: imgs[0],
              createdAt: r.created_at,
            });
          });
        }

        if (propRes.status === 'fulfilled' && !propRes.value.error && Array.isArray(propRes.value.data)) {
          propRes.value.data.forEach((p: any) => {
            const imgs = Array.isArray(p.image_urls) ? p.image_urls : [];
            collected.push({
              id: p.id,
              title: p.title,
              subtitle: [p.property_type, p.listing_type === 'RENT' ? 'إيجار' : 'بيع', p.district].filter(Boolean).join(' · '),
              city: p.city || undefined,
              priceText: p.price ? `${Number(p.price).toLocaleString()} ${p.currency || 'YER'}` : undefined,
              sectionSlug: 'real-estate',
              kindLabel: 'عقار',
              targetPath: `/feed?tab=properties&itemId=${encodeURIComponent(p.id)}`,
              imageUrl: imgs[0],
              createdAt: p.created_at,
            });
          });
        }

        if (aucRes.status === 'fulfilled' && !aucRes.value.error && Array.isArray(aucRes.value.data)) {
          aucRes.value.data.forEach((a: any) => {
            const imgs = Array.isArray(a.images) ? a.images : [];
            const pVal = a.current_bid || a.starting_price;
            collected.push({
              id: a.id,
              title: a.title,
              subtitle: [a.category, a.sale_type === 'fixed_price' ? 'بيع مباشر' : 'مزاد'].filter(Boolean).join(' · '),
              city: a.city || undefined,
              priceText: pVal ? `${Number(pVal).toLocaleString()} ${a.currency || 'YER'}` : undefined,
              sectionSlug: 'auctions',
              kindLabel: 'مزاد / عرض',
              targetPath: `/feed?tab=auctions&itemId=${encodeURIComponent(a.id)}`,
              imageUrl: imgs[0],
              createdAt: a.created_at,
            });
          });
        }

        if (jobRes.status === 'fulfilled' && !jobRes.value.error && Array.isArray(jobRes.value.data)) {
          jobRes.value.data.forEach((j: any) => {
            collected.push({
              id: j.id,
              title: j.title,
              subtitle: [j.sector, j.work_type].filter(Boolean).join(' · '),
              city: j.city || undefined,
              priceText: j.salary_range || undefined,
              sectionSlug: 'jobs',
              kindLabel: 'وظيفة',
              targetPath: `/feed?tab=jobs&itemId=${encodeURIComponent(j.id)}`,
              createdAt: j.created_at,
            });
          });
        }

        const govFilteredProducts = collected
          .filter((item) => activeGov === 'all' || String(item.city || '').includes(activeGov))
          .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

        totalResultsCount += govFilteredProducts.length;
        setProducts(govFilteredProducts);
      } else {
        setProducts([]);
      }

      // 2. المستخدمون
      if (activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'people') {
        const { data: usersData } = await supabase
          .from('profiles')
          .select('id, full_name, username, avatar_url, is_verified')
          .or(`full_name.ilike.${searchTerm},username.ilike.${searchTerm}`)
          .limit(10);
        totalResultsCount += (usersData || []).length;
        setUsers(usersData || []);
      } else {
        setUsers([]);
      }

      // 3. المنشورات
      if (activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'media') {
        let postQuery = supabase
          .from('posts')
          .select('id, content, image_url, user_id, created_at')
          .ilike('content', searchTerm)
          .limit(15);

        if (activeFilter === 'media') postQuery = postQuery.not('image_url', 'is', null);
        if (activeFilter === 'latest') postQuery = postQuery.order('created_at', { ascending: false });

        const { data: postsData } = await postQuery;
        if (postsData && postsData.length > 0) {
          const userIds = [...new Set(postsData.map((p) => p.user_id))];
          const { data: authorsData } = await supabase
            .from('profiles')
            .select('id, full_name, username, avatar_url, is_verified')
            .in('id', userIds);

          const postsWithAuthors = postsData.map((post) => ({
            ...post,
            author: authorsData?.find((a) => a.id === post.user_id),
          }));
          totalResultsCount += postsWithAuthors.length;
          setPosts(postsWithAuthors);
        } else {
          setPosts([]);
        }
      } else {
        setPosts([]);
      }

      // تتبع البحث الفعلي فقط (عند الإرسال الصريح أو بعد استقرار الكتابة بـ 1.5 ثانية)
      if (trackTimerRef.current) {
        clearTimeout(trackTimerRef.current);
        trackTimerRef.current = null;
      }
      if (trackMode === 'immediate') {
        userInteractedRef.current = false;
        void trackMarketSearch({
          rawQuery: trimmed,
          sectionSlug: activeFilter === 'top' ? 'all' : activeFilter,
          governorate: activeGov !== 'all' ? activeGov : null,
          resultsCount: totalResultsCount,
          source: 'search_page',
        });
      } else if (trackMode === 'debounced' && userInteractedRef.current) {
        trackTimerRef.current = setTimeout(() => {
          userInteractedRef.current = false;
          void trackMarketSearch({
            rawQuery: trimmed,
            sectionSlug: activeFilter === 'top' ? 'all' : activeFilter,
            governorate: activeGov !== 'all' ? activeGov : null,
            resultsCount: totalResultsCount,
            source: 'search_page',
          });
        }, 1500);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!query.trim()) {
      setUsers([]);
      setBusinesses([]);
      setHiddenBizMatchesCount(0);
      setPosts([]);
      setProducts([]);
      setHasSearched(false);
      return;
    }
    const t = setTimeout(() => {
      void runSearch(query, filter, govFilter, userInteractedRef.current ? 'debounced' : 'none');
    }, 550);
    return () => {
      clearTimeout(t);
      if (trackTimerRef.current) clearTimeout(trackTimerRef.current);
    };
  }, [query, filter, govFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    void runSearch(query, filter, govFilter, 'immediate');
  };

  const trackClick = (entityType: string, entityId: string, label: string, sectionSlug: string, city?: string) => {
    void trackMarketEvent({
      eventType: 'search_click',
      sectionSlug,
      entityType,
      entityId,
      productKey: label,
      governorate: city || (govFilter !== 'all' ? govFilter : null),
      source: 'search_page',
      dedupWindow: 'hour',
      metadata: { query: query.trim(), filter },
    });
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return `${date.getDate()} ${date.toLocaleString('ar-EG', { month: 'short' })}`;
  };

  const tabs: Array<{ id: FilterType; label: string; icon: LucideIcon }> = [
    { id: 'top', label: 'الأعلى', icon: Sparkles },
    { id: 'products', label: 'المنتجات', icon: ShoppingBag },
    { id: 'businesses', label: 'المنشآت', icon: Building2 },
    { id: 'people', label: 'الأشخاص', icon: Users },
    { id: 'latest', label: 'الأحدث', icon: Clock },
    { id: 'media', label: 'الوسائط', icon: ImageIcon },
  ];

  const hasAnyResults = users.length > 0 || posts.length > 0 || businesses.length > 0 || products.length > 0;

  return (
    <div dir="rtl" className="min-h-screen bg-[#FFFFFF] text-[#171717] font-['Tahoma',sans-serif] pb-24" style={{ fontFamily: 'Tahoma, sans-serif' }}>
      <div className="sticky top-0 bg-[#FFFFFF] z-20 border-b border-[#E5E7EB]">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 p-3">
          <button type="button" onClick={() => navigate(-1)} className="p-2 hover:bg-[#F9FAFB] rounded-full transition">
            <ArrowRight size={20} className="text-[#171717]" />
          </button>
          <div className="flex-1 relative flex items-center bg-[#FFFFFF] rounded-full px-3 py-2 border border-[#E5E7EB] focus-within:border-[#E01923] transition">
            <Search size={18} className="text-[#6B7280] ml-2 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                userInteractedRef.current = true;
                setQuery(e.target.value);
              }}
              placeholder="ابحث عن منتج، منشأة، عقار، شخص..."
              className="flex-1 min-w-0 bg-transparent text-sm text-[#171717] placeholder-[#6B7280] caret-[#E01923] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  userInteractedRef.current = false;
                  setQuery('');
                }}
                className="p-1 hover:bg-[#D1D5DB] rounded-full transition"
              >
                <X size={16} className="text-[#6B7280]" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="فلترة المحافظة"
            className={`relative p-2 hover:bg-[#F9FAFB] rounded-full transition ${govFilter !== 'all' ? 'text-[#E01923]' : 'text-[#374151]'}`}
          >
            <SlidersHorizontal size={20} className={govFilter !== 'all' ? 'text-[#E01923]' : 'text-[#374151]'} />
            {govFilter !== 'all' && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E01923]" />
            )}
          </button>
        </form>

        {showFilters && (
          <div className="px-3 pb-3 flex items-center gap-2 border-t border-[#E5E7EB]/50 pt-2.5">
            <div className="flex-1">
              <YRSelect compact searchable value={govFilter} onChange={setGovFilter} options={YEMEN_GOV_FILTER_OPTIONS} />
            </div>
            {govFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setGovFilter('all')}
                className="px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs font-bold text-[#374151] hover:text-[#171717]"
              >
                إلغاء
              </button>
            )}
          </div>
        )}

        <div className="flex items-center overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative flex-1 min-w-[82px] flex items-center justify-center gap-1.5 py-3 text-xs sm:text-sm font-bold transition-colors ${
                  isActive ? 'text-[#171717]' : 'text-[#6B7280] hover:text-[#171717]'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {isActive && <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#E01923] rounded-t-full" />}
              </button>
            );
          })}
        </div>
      </div>

      {loading && <div className="text-center py-10 text-[#6B7280] text-sm">جاري البحث...</div>}

      {!loading && hasSearched && (filter === 'top' || filter === 'businesses') && hiddenBizMatchesCount > 0 && (
        <div className="text-center py-8 px-4 space-y-1">
          <p className="text-sm font-bold text-[#374151]">هذه المنشأة غير متاحة للعرض حالياً</p>
          <p className="text-xs text-[#6B7280]">تم إيقاف عرض هذه المنشأة مؤقتاً في الدليل ونتائج البحث، وقد تكون قيد المراجعة الإدارية.</p>
        </div>
      )}

      {!loading && hasSearched && !hasAnyResults && hiddenBizMatchesCount === 0 && (
        <div className="text-center py-20 text-[#6B7280] text-sm px-4">
          لا توجد نتائج مطابقة لـ "{query}"
        </div>
      )}

      {!loading && hasAnyResults && (
        <div>
          {(filter === 'top' || filter === 'products' || filter === 'latest') && products.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-3 text-base font-bold text-[#E01923]">المنتجات والإعلانات والخدمات</h3>}
              {products.map((item) => (
                <div
                  key={`${item.sectionSlug}-${item.id}`}
                  onClick={() => {
                    trackClick('listing', item.id, item.title, item.sectionSlug, item.city);
                    navigate(item.targetPath);
                  }}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#080808] cursor-pointer transition border-b border-[#E5E7EB] last:border-0"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#16181C] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <ShoppingBag size={20} className="text-[#E01923]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[14px] font-bold text-[#171717] truncate">{item.title}</p>
                      <span className="px-2 py-0.5 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] text-[10px] font-bold text-[#374151]">
                        {item.kindLabel}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#4B5563] truncate mt-0.5">{item.subtitle}</p>
                    <div className="flex items-center gap-3 mt-1 text-[11px]">
                      {item.priceText && <span className="text-[#E01923] font-bold font-mono">{item.priceText}</span>}
                      {item.city && <span className="text-[#6B7280] flex items-center gap-0.5"><MapPin size={11} />{item.city}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'businesses') && businesses.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-3 text-base font-bold">المنشآت</h3>}
              {businesses.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    trackClick('business', b.id, b.name, 'businesses', b.city);
                    navigate(`/business-page/${b.id}`);
                  }}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#080808] cursor-pointer transition border-b border-[#E5E7EB] last:border-0"
                >
                  <div className="w-12 h-12 rounded-full bg-[#16181C] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                    {b.logo_url ? <img src={b.logo_url} alt={b.name} className="w-full h-full object-cover" /> : <Building2 size={22} className="text-[#6B7280]" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[15px] font-bold text-[#171717] truncate">{b.name}</p>
                      {b.is_verified && <BadgeCheck size={16} className="text-[#E01923] shrink-0" />}
                      {b.shortLabel && <span className="px-2 py-0.5 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] text-[10.5px] font-bold text-[#374151]">{b.shortLabel}</span>}
                    </div>
                    <p className="text-[12px] text-[#6B7280] flex items-center gap-1 mt-0.5"><MapPin size={12} /><span>{b.city || 'اليمن'}</span></p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'people') && users.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-3 text-base font-bold">أشخاص</h3>}
              {users.map((user) => (
                <div
                  key={user.id}
                  onClick={() => {
                    trackClick('user', user.id, user.full_name || user.username, 'people');
                    navigate(`/account?id=${user.id}`);
                  }}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-[#080808] cursor-pointer transition border-b border-[#E5E7EB] last:border-0"
                >
                  <div className="w-12 h-12 rounded-full bg-[#D1D5DB] overflow-hidden shrink-0">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><User size={24} className="text-[#6B7280]" /></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-[15px] font-bold text-[#171717] truncate">{user.full_name}</p>
                      {user.is_verified && <BadgeCheck size={16} className="text-[#E01923] shrink-0" />}
                    </div>
                    <p className="text-[14px] text-[#6B7280] truncate">@{user.username}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'latest' || filter === 'media') && posts.length > 0 && (
            <div>
              {filter === 'top' && <h3 className="px-4 py-3 text-base font-bold">منشورات</h3>}
              {posts.map((post) => (
                <div
                  key={post.id}
                  onClick={() => {
                    trackClick('post', post.id, post.content.slice(0, 60), 'community');
                    navigate(`/feed?postId=${post.id}`);
                  }}
                  className="px-4 py-3 border-b border-[#E5E7EB] hover:bg-[#080808] cursor-pointer transition"
                >
                  <div className="flex items-start gap-3 mb-2">
                    <div className="w-10 h-10 rounded-full bg-[#D1D5DB] overflow-hidden shrink-0">
                      {post.author?.avatar_url ? (
                        <img src={post.author.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><User size={20} className="text-[#6B7280]" /></div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1 text-sm">
                        <span className="font-bold text-[#171717] truncate">{post.author?.full_name || 'مستخدم'}</span>
                        {post.author?.is_verified && <BadgeCheck size={14} className="text-[#E01923] shrink-0" />}
                        <span className="text-[#6B7280] truncate">@{post.author?.username || 'user'}</span>
                        <span className="text-[#6B7280]">·</span>
                        <span className="text-[#6B7280]">{formatDate(post.created_at)}</span>
                      </div>
                    </div>
                    <MoreHorizontal size={18} className="text-[#6B7280] shrink-0" />
                  </div>
                  <p className="text-[15px] leading-[1.5] text-[#374151] mb-3 whitespace-pre-wrap">{post.content}</p>
                  {post.image_url && (
                    <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] mt-2 mb-3">
                      <img src={post.image_url} alt="مرفق" className="w-full h-auto max-h-80 object-cover" />
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[#6B7280] max-w-md">
                    <button type="button" className="flex items-center gap-1 hover:text-[#E01923] transition"><MessageCircle size={18} /><span className="text-xs">{post.comments_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#00BA7C] transition"><Repeat2 size={18} /><span className="text-xs">{post.reposts_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#F91880] transition"><Heart size={18} /><span className="text-xs">{post.likes_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#E01923] transition"><Share size={18} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!hasSearched && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-center px-4">
          <Search size={48} className="text-[#2F3336] mb-4" />
          <p className="text-[20px] text-[#171717] font-bold mb-1">ابحث في يمن ريتنج</p>
          <p className="text-[15px] text-[#6B7280]">ابحث عن المنتجات، العقارات، المزادات، المنشآت، الأشخاص، أو المنشورات.</p>
        </div>
      )}
    </div>
  );
};
