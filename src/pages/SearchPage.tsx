import React, { useState, useEffect, useRef } from 'react';
import {
  Search, ArrowRight, X, SlidersHorizontal, User, Sparkles, Clock,
  Users, Image as ImageIcon, Heart, MessageCircle, Repeat2, Share,
  MoreHorizontal, BadgeCheck, Building2, MapPin, ShoppingBag, Compass,
  BadgePercent, type LucideIcon,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { trackMarketEvent, trackMarketSearch } from '../services/marketIntelligenceTracker';
import {
  runGlobalSearch,
  type GlobalSearchScope,
  type SearchBusinessHit,
  type SearchProductHit,
  type SearchRouteShortcut,
} from '../services/globalSearchService';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { YRSelect } from '../components/common/YRSelect';
import { matchesArabicSearch } from '../utils/arabicSearch';

type FilterType = 'top' | 'products' | 'offers' | 'businesses' | 'routes' | 'people' | 'latest' | 'media';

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

export const SearchPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const initialGov = searchParams.get('gov') || 'all';
  const initialFilterParam = (searchParams.get('filter') || 'top') as FilterType;
  const validFilters: FilterType[] = ['top', 'products', 'offers', 'businesses', 'routes', 'people', 'latest', 'media'];

  const [query, setQuery] = useState(initialQ);
  const [filter, setFilter] = useState<FilterType>(
    validFilters.includes(initialFilterParam) ? initialFilterParam : 'top'
  );
  const [govFilter, setGovFilter] = useState<string>(initialGov);
  const [showFilters, setShowFilters] = useState(initialGov !== 'all');

  const [routes, setRoutes] = useState<SearchRouteShortcut[]>([]);
  const [businesses, setBusinesses] = useState<SearchBusinessHit[]>([]);
  const [hiddenBizMatchesCount, setHiddenBizMatchesCount] = useState(0);
  const [products, setProducts] = useState<SearchProductHit[]>([]);
  const [users, setUsers] = useState<UserResult[]>([]);
  const [posts, setPosts] = useState<PostResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const navigate = useNavigate();
  const userInteractedRef = useRef(false);
  const trackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mapFilterToScope = (f: FilterType): GlobalSearchScope | null => {
    if (f === 'top' || f === 'latest') return 'all';
    if (f === 'products') return 'products';
    if (f === 'offers') return 'offers';
    if (f === 'businesses') return 'businesses';
    if (f === 'routes') return 'routes';
    return null;
  };

  const runSearch = async (
    rawQ: string,
    activeFilter: FilterType,
    activeGov: string,
    trackMode: 'none' | 'immediate' | 'debounced'
  ) => {
    const trimmed = rawQ.trim();
    if (!trimmed) {
      setRoutes([]);
      setBusinesses([]);
      setHiddenBizMatchesCount(0);
      setProducts([]);
      setUsers([]);
      setPosts([]);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    let totalResultsCount = 0;

    try {
      const scope = mapFilterToScope(activeFilter);
      const searchTerm = `%${trimmed}%`;

      const [globalRes, usersRes, postsRes] = await Promise.all([
        scope
          ? runGlobalSearch({ query: trimmed, governorate: activeGov, scope, limitPerGroup: 24 })
          : Promise.resolve({ routes: [], businesses: [], hiddenBusinessesCount: 0, products: [], totalCount: 0 }),

        activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'people'
          ? supabase
              .from('profiles')
              .select('id, full_name, username, avatar_url, is_verified')
              .limit(60)
          : Promise.resolve({ data: null }),

        activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'media'
          ? (() => {
              let pq = supabase
                .from('posts')
                .select('id, content, image_url, user_id, created_at, likes_count, comments_count, reposts_count')
                .order('created_at', { ascending: false })
                .limit(60);
              if (activeFilter === 'media') pq = pq.not('image_url', 'is', null);
              return pq;
            })()
          : Promise.resolve({ data: null }),
      ]);

      setRoutes(globalRes.routes);
      setBusinesses(globalRes.businesses);
      setHiddenBizMatchesCount(globalRes.hiddenBusinessesCount);
      setProducts(globalRes.products);
      totalResultsCount += globalRes.totalCount;

      if (activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'people') {
        const matchedUsers = ((usersRes as any)?.data || []).filter((u: UserResult) =>
          matchesArabicSearch(`${u.full_name || ''} ${u.username || ''}`, trimmed)
        ).slice(0, 15);
        totalResultsCount += matchedUsers.length;
        setUsers(matchedUsers);
      } else {
        setUsers([]);
      }

      if (activeFilter === 'top' || activeFilter === 'latest' || activeFilter === 'media') {
        const rawPosts = ((postsRes as any)?.data || []).filter((p: any) =>
          matchesArabicSearch(p.content || '', trimmed)
        ).slice(0, 15);
        if (rawPosts.length > 0) {
          const userIds = [...new Set(rawPosts.map((p: any) => p.user_id))];
          const { data: authorsData } = await supabase
            .from('profiles')
            .select('id, full_name, username, avatar_url, is_verified')
            .in('id', userIds);
          const postsWithAuthors = rawPosts.map((post: any) => ({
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
        }, 1400);
      }
      void searchTerm;
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!query.trim()) {
      setRoutes([]);
      setBusinesses([]);
      setHiddenBizMatchesCount(0);
      setProducts([]);
      setUsers([]);
      setPosts([]);
      setHasSearched(false);
      return;
    }
    const t = setTimeout(() => {
      void runSearch(query, filter, govFilter, userInteractedRef.current ? 'debounced' : 'none');
    }, 320);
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
    { id: 'top', label: 'الكل', icon: Sparkles },
    { id: 'businesses', label: 'المنشآت', icon: Building2 },
    { id: 'products', label: 'المنتجات', icon: ShoppingBag },
    { id: 'offers', label: 'العروض', icon: BadgePercent },
    { id: 'routes', label: 'الأدلة', icon: Compass },
    { id: 'people', label: 'الأشخاص', icon: Users },
    { id: 'latest', label: 'الأحدث', icon: Clock },
    { id: 'media', label: 'الوسائط', icon: ImageIcon },
  ];

  const hasAnyResults = routes.length > 0 || businesses.length > 0 || products.length > 0 || users.length > 0 || posts.length > 0;

  return (
    <div dir="rtl" className="min-h-screen bg-[#FFFFFF] text-[#171717] font-['Cairo',sans-serif] pb-24">
      <div className="sticky top-0 bg-[#FFFFFF] z-20 border-b border-[#E5E7EB]">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 p-3">
          <button type="button" onClick={() => navigate(-1)} className="p-2 hover:bg-[#F3F4F6] rounded-full transition">
            <ArrowRight size={20} className="text-[#171717]" />
          </button>
          <div className="flex-1 relative flex items-center bg-[#FFFFFF] rounded-full px-3 py-2 border border-[#E5E7EB] focus-within:border-[#E01923] transition">
            <Search size={18} className="text-[#E01923] ml-2 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                userInteractedRef.current = true;
                setQuery(e.target.value);
              }}
              placeholder="ابحث عن منتج، منشأة، بنك، مستشفى، جامعة، عقار..."
              className="flex-1 min-w-0 bg-transparent text-sm text-[#171717] placeholder-[#6B7280] caret-[#E01923] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  userInteractedRef.current = false;
                  setQuery('');
                }}
                className="p-1 hover:bg-[#F3F4F6] rounded-full transition"
              >
                <X size={16} className="text-[#6B7280]" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="فلترة المحافظة"
            className={`relative p-2 hover:bg-[#F3F4F6] rounded-full transition ${govFilter !== 'all' ? 'text-[#E01923]' : 'text-[#374151]'}`}
          >
            <SlidersHorizontal size={20} />
            {govFilter !== 'all' && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E01923]" />}
          </button>
        </form>

        {showFilters && (
          <div className="px-3 pb-3 flex items-center gap-2 border-t border-[#E5E7EB]/50 pt-2.5">
            <div className="flex-1">
              <YRSelect variant="light" compact searchable value={govFilter} onChange={setGovFilter} options={YEMEN_GOV_FILTER_OPTIONS} />
            </div>
            {govFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setGovFilter('all')}
                className="px-3 py-2 rounded-xl border border-[#E5E7EB] text-xs font-bold text-[#374151]"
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
                className={`relative flex-none px-3.5 flex items-center justify-center gap-1.5 py-3 text-xs font-bold whitespace-nowrap transition-colors ${
                  isActive ? 'text-[#E01923] font-black' : 'text-[#6B7280] hover:text-[#171717]'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {isActive && <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#E01923] rounded-t-full" />}
              </button>
            );
          })}
        </div>
      </div>

      {loading && <div className="text-center py-10 text-[#6B7280] text-sm font-bold">جاري البحث...</div>}

      {!loading && hasSearched && (filter === 'top' || filter === 'businesses') && hiddenBizMatchesCount > 0 && (
        <div className="text-center py-8 px-4 space-y-1">
          <p className="text-sm font-bold text-[#374151]">هذه المنشأة غير متاحة للعرض حالياً</p>
          <p className="text-xs text-[#6B7280]">تم إيقاف عرض هذه المنشأة مؤقتاً في الدليل ونتائج البحث.</p>
        </div>
      )}

      {!loading && hasSearched && !hasAnyResults && hiddenBizMatchesCount === 0 && (
        <div className="text-center py-20 text-[#6B7280] text-sm px-4">
          لا توجد نتائج مطابقة لـ "{query}"
        </div>
      )}

      {!loading && hasAnyResults && (
        <div>
          {(filter === 'top' || filter === 'routes') && routes.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-2.5 text-sm font-black text-[#E01923]">الأدلة والأقسام المباشرة</h3>}
              {routes.map((rt) => (
                <div
                  key={rt.id}
                  onClick={() => navigate(rt.route)}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F9FAFB] cursor-pointer transition border-b border-[#F3F4F6] last:border-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#E01923] flex items-center justify-center shrink-0">
                      <Compass size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-[#111827] truncate">{rt.title}</p>
                      <p className="text-xs text-[#6B7280] truncate">{rt.subtitle}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[11px] font-bold text-[#374151] shrink-0">
                    {rt.badge}
                  </span>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'businesses') && businesses.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-2.5 text-sm font-black text-[#E01923]">المنشآت والخدمات</h3>}
              {businesses.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    trackClick('business', b.id, b.name, 'businesses', b.city);
                    navigate(`/business-page/${b.id}`);
                  }}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#F9FAFB] cursor-pointer transition border-b border-[#F3F4F6] last:border-0"
                >
                  <div className="w-12 h-12 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                    {b.logoUrl ? <img src={b.logoUrl} alt={b.name} className="w-full h-full object-contain" /> : <Building2 size={20} className="text-[#6B7280]" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-black text-[#171717] truncate">{b.name}</p>
                      {b.isVerified && <BadgeCheck size={15} className="text-[#E01923] shrink-0" />}
                      <span className="px-2 py-0.5 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] text-[10.5px] font-bold text-[#374151]">
                        {b.categoryLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280] flex items-center gap-1.5 mt-0.5 truncate">
                      <MapPin size={12} className="text-[#E01923] shrink-0" />
                      <span>{b.city}</span>
                      {b.matchedService && <span>· {b.matchedService}</span>}
                    </p>
                  </div>
                  {b.reviewCount > 0 && (
                    <span className="text-xs font-black text-[#E01923] shrink-0">★ {b.rating.toFixed(1)}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'products' || filter === 'offers' || filter === 'latest') && products.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-2.5 text-sm font-black text-[#E01923]">المنتجات والعروض والأسواق</h3>}
              {products.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    trackClick('listing', item.id, item.title, item.sectionSlug, item.city);
                    navigate(item.targetPath);
                  }}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#F9FAFB] cursor-pointer transition border-b border-[#F3F4F6] last:border-0"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <ShoppingBag size={20} className="text-[#E01923]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-black text-[#171717] truncate">{item.title}</p>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.hasOffer ? 'bg-[#E01923] text-white' : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#374151]'}`}>
                        {item.kindLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5563] truncate mt-0.5">{item.subtitle}</p>
                    <div className="flex items-center gap-3 mt-1 text-[11px]">
                      {item.priceText && <span className="text-[#E01923] font-black font-mono">{item.priceText}</span>}
                      {item.city && <span className="text-[#6B7280] flex items-center gap-0.5"><MapPin size={11} />{item.city}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'people') && users.length > 0 && (
            <div className="border-b border-[#E5E7EB]">
              {filter === 'top' && <h3 className="px-4 py-2.5 text-sm font-black text-[#E01923]">أشخاص</h3>}
              {users.map((user) => (
                <div
                  key={user.id}
                  onClick={() => {
                    trackClick('user', user.id, user.full_name || user.username, 'people');
                    navigate(`/account?id=${user.id}`);
                  }}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-[#F9FAFB] cursor-pointer transition border-b border-[#F3F4F6] last:border-0"
                >
                  <div className="w-11 h-11 rounded-full bg-[#F3F4F6] overflow-hidden shrink-0">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><User size={20} className="text-[#6B7280]" /></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-bold text-[#171717] truncate">{user.full_name}</p>
                      {user.is_verified && <BadgeCheck size={15} className="text-[#E01923] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#6B7280] truncate">@{user.username}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(filter === 'top' || filter === 'latest' || filter === 'media') && posts.length > 0 && (
            <div>
              {filter === 'top' && <h3 className="px-4 py-2.5 text-sm font-black text-[#E01923]">منشورات</h3>}
              {posts.map((post) => (
                <div
                  key={post.id}
                  onClick={() => {
                    trackClick('post', post.id, post.content.slice(0, 60), 'community');
                    navigate(`/feed?postId=${post.id}`);
                  }}
                  className="px-4 py-3 border-b border-[#F3F4F6] hover:bg-[#F9FAFB] cursor-pointer transition"
                >
                  <div className="flex items-start gap-3 mb-2">
                    <div className="w-10 h-10 rounded-full bg-[#F3F4F6] overflow-hidden shrink-0">
                      {post.author?.avatar_url ? (
                        <img src={post.author.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><User size={18} className="text-[#6B7280]" /></div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1 text-xs">
                        <span className="font-bold text-[#171717] truncate">{post.author?.full_name || 'مستخدم'}</span>
                        {post.author?.is_verified && <BadgeCheck size={13} className="text-[#E01923] shrink-0" />}
                        <span className="text-[#6B7280] truncate">@{post.author?.username || 'user'}</span>
                        <span className="text-[#6B7280]">·</span>
                        <span className="text-[#6B7280]">{formatDate(post.created_at)}</span>
                      </div>
                    </div>
                    <MoreHorizontal size={16} className="text-[#6B7280] shrink-0" />
                  </div>
                  <p className="text-sm leading-[1.5] text-[#374151] mb-2 whitespace-pre-wrap">{post.content}</p>
                  {post.image_url && (
                    <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] mt-2 mb-2">
                      <img src={post.image_url} alt="مرفق" className="w-full h-auto max-h-80 object-cover" />
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[#6B7280] max-w-md">
                    <button type="button" className="flex items-center gap-1 hover:text-[#E01923] transition"><MessageCircle size={16} /><span className="text-xs">{post.comments_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#00BA7C] transition"><Repeat2 size={16} /><span className="text-xs">{post.reposts_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#F91880] transition"><Heart size={16} /><span className="text-xs">{post.likes_count || 0}</span></button>
                    <button type="button" className="flex items-center gap-1 hover:text-[#E01923] transition"><Share size={16} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!hasSearched && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-center px-4">
          <Search size={44} className="text-[#E01923]/70 mb-4" />
          <p className="text-lg text-[#171717] font-black mb-1">ابحث عن أي شيء في يمن ريتنج</p>
          <p className="text-xs text-[#6B7280]">منشآت، خدمات، بنوك، مستشفيات، جامعات، سيارات، منتجات، عروض، عقارات ووظائف.</p>
        </div>
      )}
    </div>
  );
};
