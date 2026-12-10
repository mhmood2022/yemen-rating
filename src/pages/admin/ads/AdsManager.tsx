import React, { useEffect, useMemo, useState } from 'react';
import {
  NavLink,
  useNavigate } from 'react-router-dom';
import {
  Megaphone,
  Sparkles,
  Play,
  Pause,
  Trash2,
  Pencil,
  LayoutGrid,
  Table,
  ArrowRight,
  Eye,
  MousePointer,
  Calendar,
  Tag,
  ClipboardList,
  Plus,
  Copy,
  FileText,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Info,
  X,
  RefreshCw,
  Search,
  MessageCircle,
  Save,
  Upload,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { AdsManagerTab } from '../subscriptions/tabs/AdsManagerTab';
import { AdPricingManagerTab } from '../subscriptions/tabs/AdPricingManagerTab';
import {
  adsDatabaseService,
  ExtendedAdRecord,
  isAdCurrentlyValid,
} from '../../../services/adsDatabaseService';
import {
  adSubscriptionsService,
  AdSubscriptionOrder,
  PhoneAdPostRecord,
} from '../../../services/adSubscriptionsService';
import {
  getDynamicMarketSections,
  getDynamicSectionLabel,
  normalizeAdTargetSection,
} from '../../../utils/adGeneratorEngine';
import {
  fetchCommunitySections,
  saveCommunitySections,
  getCachedCommunitySections,
  SECTION_ICON_OPTIONS,
  type CommunitySection,
  type SpecializedCardStyle,
} from '../../../services/sectionsService';
import { AdminSelect } from '../../../components/admin/accounts-pages/AndroidAdminKit';

const SLOT_LABEL: Record<string, string> = {
  all: 'تدوير تلقائي',
  slot_1: 'الوحدة 1 (أعلى)',
  slot_2: 'الوحدة 2 (وسط/أسفل)',
  header_sponsor: 'رأس القسم (الراعي)',
};

type AdCategory = 'post_ad' | 'sponsor' | 'banner';
type AdStateBucket = 'active' | 'closed' | 'expired';

interface UnifiedAdItem {
  uid: string;
  id: string;
  source: 'published_ads' | 'ad_subscription_orders' | 'ads' | 'phone_ad_posts' | 'community_tab_listings';
  category: AdCategory;
  title: string;
  advertiserName: string;
  ownerName?: string;
  ownerAvatar?: string;
  ownerHandle?: string;
  businessId?: string | null;
  businessName?: string;
  businessLogo?: string;
  adTierLabel?: string;
  sections: string[];
  slotKey: string;
  stateBucket: AdStateBucket;
  isExpiringSoon: boolean;
  views: number;
  clicks: number;
  startDate: string;
  endDate: string;
  priority: number;
  rawPubAd?: ExtendedAdRecord;
  rawOrder?: AdSubscriptionOrder;
  rawLegacyAd?: any;
  rawPhonePost?: PhoneAdPostRecord;
  rawTabListing?: any;
}

const CATEGORY_META: Record<AdCategory, { label: string; badgeCls: string }> = {
  sponsor: { label: 'إعلان راعي', badgeCls: 'bg-white text-black font-black' },
  banner: { label: 'إعلان بانر', badgeCls: 'bg-sky-500/15 text-sky-300 border border-sky-500/30 font-bold' },
  post_ad: { label: 'إعلان منشور', badgeCls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold' },
};

const STATE_META: Record<AdStateBucket, { label: string; cls: string }> = {
  active: { label: 'نشط', cls: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' },
  closed: { label: 'مغلق / متوقف', cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/30' },
  expired: { label: 'منتهي', cls: 'bg-rose-500/15 text-rose-400 border border-rose-500/30' },
};

const BannerPreviewSlider: React.FC<{ ad: any }> = ({ ad }) => {
  const slides: string[] = (
    Array.isArray(ad.mediaUrls) && ad.mediaUrls.length > 0
      ? ad.mediaUrls
      : ad.mediaUrl
        ? [ad.mediaUrl]
        : []
  ).filter(Boolean);
  const [slideState, setSlideState] = useState<{ idx: number; prevIdx: number | null }>({ idx: 0, prevIdx: null });
  const idx = slideState.idx;
  const prevIdx = slideState.prevIdx;
  const dir = ad.slideDirection || 'right';
  const speedMs = Math.max(200, Number(ad.slideSpeedMs || 600));
  const intervalSec = Math.max(1, Number(ad.slideIntervalSec || 4));

  useEffect(() => {
    setSlideState({ idx: 0, prevIdx: null });
  }, [ad.id, slides.length]);

  useEffect(() => {
    if (ad.mediaType === 'video' || slides.length <= 1) return;
    const t = setInterval(() => {
      setSlideState((curr) => ({ prevIdx: curr.idx, idx: (curr.idx + 1) % slides.length }));
    }, intervalSec * 1000);
    return () => clearInterval(t);
  }, [ad.id, ad.mediaType, slides.length, intervalSec]);

  if (slides.length === 0 || ad.layoutStyle === 'text_only') return null;
  const curUrl = slides[idx] || slides[0];
  const oldUrl = prevIdx !== null && prevIdx !== idx ? slides[prevIdx] : null;
  const inAnim = dir === 'left' ? 'yrAdmSlideInLeft' : 'yrAdmSlideInRight';
  const outAnim = dir === 'left' ? 'yrAdmSlideOutRight' : 'yrAdmSlideOutLeft';

  return (
    <div className="absolute inset-0 z-0 overflow-hidden">
      <style>{`
        @keyframes yrAdmSlideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @keyframes yrAdmSlideOutLeft { from { transform: translateX(0); } to { transform: translateX(-100%); } }
        @keyframes yrAdmSlideInLeft { from { transform: translateX(-100%); } to { transform: translateX(0); } }
        @keyframes yrAdmSlideOutRight { from { transform: translateX(0); } to { transform: translateX(100%); } }
      `}</style>
      {ad.mediaType === 'video' ? (
        <video src={curUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
      ) : (
        <>
          {oldUrl && (
            <div
              key={`out-${idx}-${prevIdx}`}
              style={{ animation: `${outAnim} ${speedMs}ms ease-in-out forwards` }}
              className="absolute inset-0 w-full h-full overflow-hidden"
            >
              <img
                src={oldUrl}
                alt=""
                style={{ objectFit: ad.imageFit || 'cover', objectPosition: `${ad.imgPosX ?? 50}% ${ad.imgPosY ?? 50}%`, transform: `scale(${(ad.imgScale ?? 100) / 100})` }}
                className="w-full h-full"
              />
            </div>
          )}
          <div
            key={`in-${idx}-${curUrl}`}
            style={{ animation: oldUrl ? `${inAnim} ${speedMs}ms ease-in-out forwards` : undefined }}
            className="absolute inset-0 w-full h-full overflow-hidden"
          >
            <img
              src={curUrl}
              alt=""
              style={{ objectFit: ad.imageFit || 'cover', objectPosition: `${ad.imgPosX ?? 50}% ${ad.imgPosY ?? 50}%`, transform: `scale(${(ad.imgScale ?? 100) / 100})` }}
              className="w-full h-full"
            />
          </div>
        </>
      )}
      {(ad.showHeadline || ad.showDescription || Number(ad.imgOverlay || 0) > 0) && (
        <div className="absolute inset-0 bg-black" style={{ opacity: (Number(ad.imgOverlay ?? 35)) / 100 }} />
      )}
    </div>
  );
};

function isDateExpired(endStr?: string | null): boolean {
  if (!endStr) return false;
  const clean = String(endStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const todayStr = new Date().toISOString().split('T')[0];
  return clean < todayStr;
}

function checkExpiringSoon(endStr?: string | null, isActive?: boolean): boolean {
  if (!isActive || !endStr) return false;
  const dt = new Date(endStr);
  if (Number.isNaN(dt.getTime())) return false;
  const diff = dt.getTime() - Date.now();
  return diff >= 0 && diff <= 3 * 86400000;
}

export const AdsManager: React.FC = () => {
  const navigate = useNavigate();
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [pubAds, setPubAds] = useState<ExtendedAdRecord[]>([]);
  const [orders, setOrders] = useState<AdSubscriptionOrder[]>([]);
  const [legacyAds, setLegacyAds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [adsMainTab, setAdsMainTab] = useState<'campaigns' | 'orders' | 'pricing'>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'orders' || t === 'pricing') return t;
    } catch {}
    return 'campaigns';
  });
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);

  const [viewFormat, setViewFormat] = useState<'grid' | 'table'>('grid');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AdCategory>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all_filter');
  const [stateFilter, setStateFilter] = useState<'all' | AdStateBucket>('all');
  const [slotFilter, setSlotFilter] = useState<string>('all_slots');
  const [businessFilter, setBusinessFilter] = useState<string>('all_businesses');
  const [searchQuery, setSearchQuery] = useState('');
  const [tabListings, setTabListings] = useState<any[]>([]);
  const [bizMap, setBizMap] = useState<Record<string, any>>({});
  const [profMap, setProfMap] = useState<Record<string, any>>({});

  const [dynamicSections, setDynamicSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const marketSectionOptions = useMemo(() => getDynamicMarketSections(dynamicSections), [dynamicSections]);

  const [addSecOpen, setAddSecOpen] = useState(false);
  const [secLabel, setSecLabel] = useState('');
  const [secIdInput, setSecIdInput] = useState('');
  const [secIcon, setSecIcon] = useState('Tag');
  const [secStyle, setSecStyle] = useState<SpecializedCardStyle>('custom');
  const [secEnablePosts, setSecEnablePosts] = useState(true);
  const [secEnableSponsor, setSecEnableSponsor] = useState(true);
  const [secEnableBanners, setSecEnableBanners] = useState(true);
  const [secSaving, setSecSaving] = useState(false);

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ text, type });
    setTimeout(() => setNotice(null), 3500);
  };

  const loadAllAds = async () => {
    try {
      setLoading(true);
      const [secsRes, pubRes, ordRes, legRes, phonePostsRes, tabListingsRes] = await Promise.allSettled([
        fetchCommunitySections(),
        adsDatabaseService.getAllAds(),
        adSubscriptionsService.adminGetAllOrders(),
        supabase.from('ads').select('*').order('created_at', { ascending: false }),
        adSubscriptionsService.adminGetAllPhoneAdPosts(),
        supabase.from('community_tab_listings').select('*').order('created_at', { ascending: false }).limit(400),
      ]);

      if (secsRes.status === 'fulfilled' && Array.isArray(secsRes.value)) {
        setDynamicSections(secsRes.value);
      }

      if (pubRes.status === 'fulfilled' && Array.isArray(pubRes.value) && pubRes.value.length > 0) {
        setPubAds(pubRes.value);
        try { localStorage.setItem('yr_published_ads', JSON.stringify(pubRes.value)); } catch {}
      } else {
        try {
          const saved = localStorage.getItem('yr_published_ads');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) setPubAds(parsed);
          }
        } catch {}
      }

      if (ordRes.status === 'fulfilled' && Array.isArray(ordRes.value)) {
        setOrders(ordRes.value);
      }

      if (legRes.status === 'fulfilled' && Array.isArray((legRes.value as any)?.data)) {
        setLegacyAds((legRes.value as any).data);
      }
      const loadedPhonePosts = phonePostsRes.status === 'fulfilled' && Array.isArray(phonePostsRes.value) ? phonePostsRes.value : [];
      setPhonePosts(loadedPhonePosts);

      const loadedTabListings =
        tabListingsRes.status === 'fulfilled' && !(tabListingsRes.value as any)?.error && Array.isArray((tabListingsRes.value as any)?.data)
          ? (tabListingsRes.value as any).data
          : [];
      setTabListings(loadedTabListings);

      const loadedOrders = ordRes.status === 'fulfilled' && Array.isArray(ordRes.value) ? ordRes.value : [];
      const loadedPubAds = pubRes.status === 'fulfilled' && Array.isArray(pubRes.value) ? pubRes.value : [];

      const bizIds = Array.from(
        new Set(
          [
            ...loadedOrders.map((o: any) => o.business_id),
            ...loadedPhonePosts.map((p: any) => p.business_id),
            ...loadedTabListings.map((t: any) => t.business_id),
            ...loadedPubAds.map((a: any) => a.businessId || a.business_id),
          ].filter(Boolean)
        )
      );
      const userIds = Array.from(
        new Set(
          [
            ...loadedOrders.map((o: any) => o.user_id),
            ...loadedPhonePosts.map((p: any) => p.user_id),
            ...loadedTabListings.map((t: any) => t.user_id),
          ].filter(Boolean)
        )
      );

      const [bRes, pRes] = await Promise.all([
        bizIds.length > 0
          ? supabase.from('businesses').select('id, name, logo_url, username, owner_id').in('id', bizIds)
          : Promise.resolve({ data: [] as any[] }),
        userIds.length > 0
          ? supabase.from('profiles').select('id, full_name, avatar_url, username').in('id', userIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const nextBizMap: Record<string, any> = {};
      (bRes.data || []).forEach((b: any) => {
        nextBizMap[b.id] = b;
      });
      setBizMap(nextBizMap);

      const nextProfMap: Record<string, any> = {};
      (pRes.data || []).forEach((p: any) => {
        nextProfMap[p.id] = p;
      });
      setProfMap(nextProfMap);
    } catch (err) {
      console.error('Error loading ads:', err);
    } finally {
      setLoading(false);
    }
  };

  const [phonePosts, setPhonePosts] = useState<PhoneAdPostRecord[]>([]);
  const [editingItem, setEditingItem] = useState<UnifiedAdItem | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editAdvName, setEditAdvName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editCta, setEditCta] = useState('');
  const [editMedia, setEditMedia] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editStatus, setEditStatus] = useState<string>('active');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    loadAllAds();
  }, []);

  const unifiedAds = useMemo<UnifiedAdItem[]>(() => {
    const list: UnifiedAdItem[] = [];

    for (const ad of pubAds) {
      const cat: AdCategory = ad.adKind === 'sponsor' || ad.placementId === 'home_sponsor' ? 'sponsor' : 'banner';
      const valid = isAdCurrentlyValid(ad);
      const bucket: AdStateBucket =
        ad.status === 'active'
          ? (valid ? 'active' : 'expired')
          : ad.status === 'archived'
            ? 'expired'
            : 'closed';
      const endDate = ad.endDate || ad.contractExpiry || '';
      list.push({
        uid: `pub_${ad.id}`,
        id: ad.id,
        source: 'published_ads',
        category: cat,
        title: ad.headline || (ad as any).title || (cat === 'sponsor' ? (ad.advertiserName || 'إعلان راعي') : 'بانر إعلاني'),
        advertiserName: ad.advertiserName || '',
        sections: (ad.targetSections && ad.targetSections.length > 0 ? ad.targetSections : ['all']).map(normalizeAdTargetSection),
        slotKey: ad.slotKey || (cat === 'sponsor' ? 'header_sponsor' : 'all'),
        stateBucket: bucket,
        isExpiringSoon: checkExpiringSoon(endDate, bucket === 'active'),
        views: Number(ad.views || 0),
        clicks: Number(ad.clicks || 0),
        startDate: ad.startDate || '',
        endDate,
        priority: Number(ad.priority || 1),
        rawPubAd: ad,
      });
    }

    for (const ord of orders) {
      const cat: AdCategory =
        ord.ad_type === 'sponsor' ? 'sponsor' : ord.ad_type === 'phone_feed' ? 'post_ad' : 'banner';
      const endDate = ord.ends_at ? ord.ends_at.slice(0, 10) : '';
      const startRaw = (ord as any).starts_at || (ord as any).start_date || '';
      const expiredByDate = isDateExpired(endDate);
      const bucket: AdStateBucket =
        ord.status === 'expired' || (ord.status === 'active' && expiredByDate)
          ? 'expired'
          : ord.status === 'active'
            ? 'active'
            : 'closed';
      list.push({
        uid: `order_${ord.id}`,
        id: ord.id,
        source: 'ad_subscription_orders',
        category: cat,
        title: ord.ad_payload?.title || ord.package_name_snapshot || CATEGORY_META[cat].label,
        advertiserName: ord.ad_payload?.advertiserName || ord.business_name || ord.user_name || '',
        sections: [normalizeAdTargetSection(ord.section_id || (cat === 'post_ad' ? 'phones' : 'all'))],
        slotKey: ord.slot_key || (cat === 'sponsor' ? 'header_sponsor' : 'all'),
        stateBucket: bucket,
        isExpiringSoon: checkExpiringSoon(ord.ends_at, bucket === 'active'),
        views: 0,
        clicks: 0,
        startDate: startRaw ? String(startRaw).slice(0, 10) : '',
        endDate,
        priority: 1,
        rawOrder: ord,
      });
    }

    for (const la of legacyAds) {
      const st = String(la.status || '').toLowerCase();
      const cat: AdCategory =
        la.ad_type === 'in_feed' ? 'post_ad' : la.ad_type === 'sponsor' ? 'sponsor' : 'banner';
      const expiredByDate = isDateExpired(la.end_date);
      const bucket: AdStateBucket =
        st === 'expired' || ((st === 'published' || st === 'active') && expiredByDate)
          ? 'expired'
          : (st === 'published' || st === 'active')
            ? 'active'
            : 'closed';
      list.push({
        uid: `leg_${la.id}`,
        id: la.id,
        source: 'ads',
        category: cat,
        title: la.title || 'إعلان منشور',
        advertiserName: la.advertiser_name || '',
        sections: Array.isArray(la.placements) && la.placements.length > 0 ? la.placements.map(normalizeAdTargetSection) : ['all'],
        slotKey: 'all',
        stateBucket: bucket,
        isExpiringSoon: checkExpiringSoon(la.end_date, bucket === 'active'),
        views: Number(la.impressions || 0),
        clicks: Number(la.clicks || 0),
        startDate: la.start_date ? String(la.start_date).slice(0, 10) : '',
        endDate: la.end_date ? String(la.end_date).slice(0, 10) : '',
        priority: 1,
        rawLegacyAd: la,
      });
    }

    for (const pp of phonePosts) {
      const payload = pp.item_payload || {};
      const st = String(pp.status || '').toLowerCase();
      const endDate = pp.ends_at ? String(pp.ends_at).slice(0, 10) : '';
      const expiredByDate = isDateExpired(endDate);
      const bucket: AdStateBucket =
        st === 'expired' || (st === 'active' && expiredByDate)
          ? 'expired'
          : st === 'active'
            ? 'active'
            : 'closed';
      const biz = pp.business_id ? bizMap[pp.business_id] : null;
      const prof = pp.user_id ? profMap[pp.user_id] : null;
      const tierLbl = pp.ad_tier === 'vip' ? 'VIP مثبت' : pp.ad_tier === 'pro' ? 'إعلان ممول' : 'إعلان مميز';
      list.push({
        uid: `pp_${pp.id}`,
        id: pp.id,
        source: 'phone_ad_posts',
        category: 'post_ad',
        title: payload.name || payload.headline || 'إعلان منشور',
        advertiserName: biz?.name || payload.sellerName || prof?.full_name || 'معلن',
        ownerName: prof?.full_name || payload.sellerName || biz?.name || 'معلن',
        ownerAvatar: prof?.avatar_url || biz?.logo_url || payload.sellerAvatar || payload.logoUrl || '',
        ownerHandle: prof?.username || biz?.username || '',
        businessId: pp.business_id || null,
        businessName: biz?.name || '',
        businessLogo: biz?.logo_url || '',
        adTierLabel: tierLbl,
        sections: ['phones'],
        slotKey: 'all',
        stateBucket: bucket,
        isExpiringSoon: checkExpiringSoon(pp.ends_at, bucket === 'active'),
        views: Number(pp.views_count || payload.viewsCount || 0),
        clicks: 0,
        startDate: pp.starts_at ? String(pp.starts_at).slice(0, 10) : '',
        endDate,
        priority: pp.ad_tier === 'vip' ? 3 : pp.ad_tier === 'pro' ? 2 : 1,
        rawPhonePost: pp,
      });
    }

    for (const tl of tabListings) {
      const fv = tl.field_values || {};
      const st = String(tl.status || '').toLowerCase();
      const bucket: AdStateBucket =
        st === 'expired'
          ? 'expired'
          : st === 'active' && !tl.is_hidden
            ? 'active'
            : 'closed';
      const biz = tl.business_id ? bizMap[tl.business_id] : null;
      const prof = tl.user_id ? profMap[tl.user_id] : null;
      const tier = fv.adTier || (tl.is_pinned ? 'vip' : tl.is_featured ? 'pro' : 'basic');
      const tierLbl = tier === 'vip' ? 'VIP مثبت' : tier === 'pro' ? 'إعلان ممول' : tier === 'free' ? 'منشور مجاني' : 'إعلان مميز';
      list.push({
        uid: `tl_${tl.id}`,
        id: tl.id,
        source: 'community_tab_listings',
        category: 'post_ad',
        title: tl.title || 'إعلان سوق',
        advertiserName: biz?.name || fv.sellerName || prof?.full_name || 'معلن',
        ownerName: prof?.full_name || fv.sellerName || biz?.name || 'معلن',
        ownerAvatar: prof?.avatar_url || fv.sellerAvatar || biz?.logo_url || '',
        ownerHandle: fv.sellerUsername || prof?.username || biz?.username || '',
        businessId: tl.business_id || null,
        businessName: biz?.name || '',
        businessLogo: biz?.logo_url || '',
        adTierLabel: tierLbl,
        sections: [tl.section_id || 'all'],
        slotKey: 'all',
        stateBucket: bucket,
        isExpiringSoon: false,
        views: Number(tl.views_count || 0),
        clicks: Number(tl.likes_count || 0),
        startDate: tl.created_at ? String(tl.created_at).slice(0, 10) : '',
        endDate: '',
        priority: tier === 'vip' ? 3 : tier === 'pro' ? 2 : 1,
        rawTabListing: tl,
      });
    }

    return list;
  }, [pubAds, orders, legacyAds, phonePosts, tabListings, bizMap, profMap]);

  const businessAdCounts = useMemo(() => {
    const counts: Record<string, { id: string; name: string; count: number }> = {};
    unifiedAds.forEach((item) => {
      const bId = item.businessId || item.rawOrder?.business_id || (item.rawPubAd as any)?.businessId || null;
      if (!bId) return;
      const bName = item.businessName || bizMap[bId]?.name || item.advertiserName || 'منشأة';
      if (!counts[bId]) counts[bId] = { id: bId, name: bName, count: 0 };
      counts[bId].count += 1;
    });
    return counts;
  }, [unifiedAds, bizMap]);

  const adStats = useMemo(() => {
    const total = unifiedAds.length;
    const sponsors = unifiedAds.filter((a) => a.category === 'sponsor').length;
    const banners = unifiedAds.filter((a) => a.category === 'banner').length;
    const postAds = unifiedAds.filter((a) => a.category === 'post_ad').length;
    const active = unifiedAds.filter((a) => a.stateBucket === 'active').length;
    const closed = unifiedAds.filter((a) => a.stateBucket === 'closed').length;
    const expired = unifiedAds.filter((a) => a.stateBucket === 'expired').length;
    const expiringSoon = unifiedAds.filter((a) => a.isExpiringSoon).length;
    const totalViews = unifiedAds.reduce((s, a) => s + a.views, 0);
    const totalClicks = unifiedAds.reduce((s, a) => s + a.clicks, 0);
    const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : '0.0';
    return { total, sponsors, banners, postAds, active, closed, expired, expiringSoon, totalViews, totalClicks, ctr };
  }, [unifiedAds]);

  const filteredAds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedAds.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (stateFilter !== 'all' && item.stateBucket !== stateFilter) return false;
      if (slotFilter !== 'all_slots' && item.slotKey !== slotFilter) return false;
      if (businessFilter !== 'all_businesses') {
        const bId = item.businessId || item.rawOrder?.business_id || (item.rawPubAd as any)?.businessId || '';
        if (bId !== businessFilter) return false;
      }
      if (sectionFilter !== 'all_filter') {
        const normFilter = normalizeAdTargetSection(sectionFilter);
        if (!item.sections.includes(sectionFilter) && !item.sections.includes(normFilter) && !item.sections.includes('all')) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.advertiserName} ${item.ownerName || ''} ${item.businessName || ''} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedAds, categoryFilter, stateFilter, slotFilter, sectionFilter, businessFilter, searchQuery]);

  const togglePubAdStatus = async (ad: ExtendedAdRecord) => {
    const newStatus = ad.status === 'active' ? 'paused' : 'active';
    const updated = pubAds.map((a) => (a.id === ad.id ? ({ ...a, status: newStatus } as ExtendedAdRecord) : a));
    setPubAds(updated);
    try { localStorage.setItem('yr_published_ads', JSON.stringify(updated)); } catch {}
    await adsDatabaseService.updateAdStatus(ad.id, newStatus);
    showNotice(newStatus === 'active' ? 'تم تفعيل الإعلان بنجاح' : 'تم إيقاف الإعلان مؤقتاً');
  };

  const deletePubAd = async (id: string) => {
    const updated = pubAds.filter((a) => a.id !== id);
    setPubAds(updated);
    try { localStorage.setItem('yr_published_ads', JSON.stringify(updated)); } catch {}
    await adsDatabaseService.deleteAd(id);
    showNotice('تم حذف الإعلان بنجاح من قاعدة البيانات والمنصة.');
  };

  const duplicatePubAd = async (ad: ExtendedAdRecord) => {
    const newId = ad.adKind === 'sponsor' ? `sponsor_${Date.now()}` : `AD-${Date.now()}`;
    const copy: ExtendedAdRecord = {
      ...ad,
      id: newId,
      status: 'paused',
      views: 0,
      clicks: 0,
      headline: ad.headline ? `${ad.headline} (نسخة)` : undefined,
      advertiserName: ad.advertiserName ? `${ad.advertiserName} (نسخة)` : undefined,
      createdAt: new Date().toISOString(),
    };
    const ok = await adsDatabaseService.publishAd(copy);
    if (ok) {
      showNotice('تم نسخ الإعلان بحالة متوقف ويمكنك تعديله الآن.');
      await loadAllAds();
    } else {
      showNotice('تعذر نسخ الإعلان.', 'error');
    }
  };

  const toggleAnyAdStatus = async (item: UnifiedAdItem) => {
    try {
      if (item.rawPubAd) {
        await togglePubAdStatus(item.rawPubAd);
        return;
      }
      if (item.source === 'ad_subscription_orders' && item.rawOrder) {
        const nextAction = item.rawOrder.status === 'active' ? 'pause' : 'approve_activate';
        await adSubscriptionsService.adminReviewOrder(item.id, nextAction);
        showNotice(nextAction === 'pause' ? 'تم إيقاف إعلان العميل مؤقتاً' : 'تم تفعيل إعلان العميل بنجاح');
        await loadAllAds();
        return;
      }
      if (item.source === 'phone_ad_posts' && item.rawPhonePost) {
        const nextSt = item.rawPhonePost.status === 'active' ? 'paused' : 'active';
        await adSubscriptionsService.adminUpdatePhoneAdPost(item.id, { status: nextSt });
        showNotice(nextSt === 'active' ? 'تم تفعيل إعلان المنشور بنجاح' : 'تم إيقاف إعلان المنشور مؤقتاً');
        await loadAllAds();
        return;
      }
      if (item.source === 'community_tab_listings' && item.rawTabListing) {
        const isActive = item.rawTabListing.status === 'active' && !item.rawTabListing.is_hidden;
        const nextStatus = isActive ? 'hidden' : 'active';
        const { error } = await supabase
          .from('community_tab_listings')
          .update({ status: nextStatus, is_hidden: isActive, updated_at: new Date().toISOString() })
          .eq('id', item.id);
        if (error) throw error;
        showNotice(nextStatus === 'active' ? 'تم تفعيل إعلان السوق بنجاح' : 'تم إخفاء إعلان السوق مؤقتاً');
        await loadAllAds();
        return;
      }
      if (item.source === 'ads' && item.rawLegacyAd) {
        const cur = String(item.rawLegacyAd.status || '').toLowerCase();
        const nextSt = cur === 'published' || cur === 'active' ? 'paused' : 'published';
        const { error } = await supabase.from('ads').update({ status: nextSt }).eq('id', item.id);
        if (error) throw error;
        showNotice(nextSt === 'published' ? 'تم تفعيل الإعلان بنجاح' : 'تم إيقاف الإعلان مؤقتاً');
        await loadAllAds();
      }
    } catch (err: any) {
      showNotice(err?.message || 'تعذر تغيير حالة الإعلان', 'error');
    }
  };

  const deleteAnyAd = async (item: UnifiedAdItem) => {
    try {
      if (item.rawPubAd) {
        await deletePubAd(item.id);
        return;
      }
      if (item.source === 'ad_subscription_orders') {
        await adSubscriptionsService.adminDeleteOrder(item.id);
        setOrders((prev) => prev.filter((o) => o.id !== item.id));
        showNotice('تم حذف إعلان العميل نهائياً.');
        return;
      }
      if (item.source === 'phone_ad_posts') {
        await adSubscriptionsService.adminDeletePhoneAdPost(item.id);
        setPhonePosts((prev) => prev.filter((x) => x.id !== item.id));
        try {
          const saved = localStorage.getItem('yr_phone_market_items_v2');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
              localStorage.setItem('yr_phone_market_items_v2', JSON.stringify(parsed.filter((x) => x.id !== item.id)));
            }
          }
        } catch {}
        showNotice('تم حذف إعلان المنشور نهائياً.');
        return;
      }
      if (item.source === 'community_tab_listings') {
        const { error } = await supabase.from('community_tab_listings').delete().eq('id', item.id);
        if (error) throw error;
        setTabListings((prev) => prev.filter((t) => t.id !== item.id));
        showNotice('تم حذف إعلان السوق نهائياً.');
        return;
      }
      if (item.source === 'ads') {
        const { error } = await supabase.from('ads').delete().eq('id', item.id);
        if (error) throw error;
        setLegacyAds((prev) => prev.filter((a) => a.id !== item.id));
        showNotice('تم حذف الإعلان نهائياً.');
      }
    } catch (err: any) {
      showNotice(err?.message || 'تعذر حذف الإعلان', 'error');
    }
  };

  const deleteAllExpiredAndRejected = async () => {
    const targets = unifiedAds.filter((item) => {
      const ordSt = String(item.rawOrder?.status || '').toLowerCase();
      const legSt = String(item.rawLegacyAd?.status || '').toLowerCase();
      const ppSt = String(item.rawPhonePost?.status || '').toLowerCase();
      return (
        item.stateBucket === 'expired' ||
        ordSt === 'rejected' ||
        ordSt === 'cancelled' ||
        legSt === 'rejected' ||
        legSt === 'cancelled' ||
        ppSt === 'rejected'
      );
    });
    if (targets.length === 0) {
      showNotice('لا توجد إعلانات منتهية أو مرفوضة للحذف.');
      return;
    }
    try {
      for (const item of targets) {
        if (item.rawPubAd) {
          await adsDatabaseService.deleteAd(item.id);
        } else if (item.source === 'ad_subscription_orders') {
          await adSubscriptionsService.adminDeleteOrder(item.id);
        } else if (item.source === 'phone_ad_posts') {
          await adSubscriptionsService.adminDeletePhoneAdPost(item.id);
        } else if (item.source === 'community_tab_listings') {
          await supabase.from('community_tab_listings').delete().eq('id', item.id);
        } else if (item.source === 'ads') {
          await supabase.from('ads').delete().eq('id', item.id);
        }
      }
      showNotice(`تم حذف ${targets.length} إعلان منتهٍ أو مرفوض بنجاح.`);
      await loadAllAds();
    } catch (err: any) {
      showNotice(err?.message || 'حدث خطأ أثناء حذف بعض الإعلانات', 'error');
      await loadAllAds();
    }
  };

  const handleEditItem = (item: UnifiedAdItem) => {
    if (item.source === 'published_ads') {
      if (item.category === 'sponsor') {
        navigate(`/admin/sponsor?editId=${encodeURIComponent(item.id)}`);
      } else {
        navigate(`/admin/ads/generator?editId=${encodeURIComponent(item.id)}`);
      }
      return;
    }
    if (item.source === 'community_tab_listings' && item.rawTabListing) {
      const tl = item.rawTabListing;
      const fv = tl.field_values || {};
      setEditingItem(item);
      setEditAdvName(item.businessName || fv.sellerName || item.ownerName || '');
      setEditTitle(tl.title || '');
      setEditDesc(tl.description || '');
      setEditLink(tl.phone || '');
      setEditCta(fv.ctaLabel || 'واتساب');
      setEditMedia(Array.isArray(tl.images) && tl.images[0] ? tl.images[0] : '');
      setEditPrice(tl.price ? String(tl.price) : '');
      setEditEndDate('');
      setEditStatus(tl.status === 'active' && !tl.is_hidden ? 'active' : 'hidden');
      return;
    }
    const tl = item.rawTabListing;
    const tlFv = tl?.field_values || {};
    const payload = tl
      ? {
          ...tlFv,
          name: tl.title,
          description: tl.description,
          price: tl.price,
          currency: tl.currency,
          city: tl.city,
          sellerPhone: tl.phone,
          images: tl.images,
          sellerName: item.ownerName || tlFv.sellerName,
          logoUrl: item.ownerAvatar || item.businessLogo,
          specs: Array.isArray(tlFv.specs) ? tlFv.specs : [],
        }
      : item.rawPhonePost?.item_payload || item.rawOrder?.ad_payload || item.rawLegacyAd || {};
    setEditingItem(item);
    setEditAdvName(payload.sellerName || payload.advertiserName || item.advertiserName || '');
    setEditTitle(payload.name || payload.title || item.title || '');
    setEditDesc(payload.headline || payload.description || item.rawLegacyAd?.description || item.rawLegacyAd?.content || '');
    setEditLink(payload.sellerPhone || payload.linkUrl || payload.targetUrl || item.rawLegacyAd?.target_url || '');
    setEditCta(payload.ctaLabel || payload.ctaText || item.rawLegacyAd?.cta_text || '');
    setEditMedia((Array.isArray(payload.images) && payload.images[0]) || payload.mediaUrl || payload.image_url || item.rawLegacyAd?.image_url || '');
    setEditPrice(payload.price ? String(payload.price) : '');
    setEditEndDate(item.endDate || '');
    setEditStatus(
      item.rawPhonePost?.status ||
        item.rawOrder?.status ||
        String(item.rawLegacyAd?.status || 'active')
    );
  };

  const handleSaveEditedOrderOrLegacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);
    try {
      if (editingItem.source === 'ad_subscription_orders' && editingItem.rawOrder) {
        const oldPayload = editingItem.rawOrder.ad_payload || {};
        const nextPayload = {
          ...oldPayload,
          advertiserName: editAdvName.trim(),
          title: editTitle.trim(),
          description: editDesc.trim(),
          linkUrl: editLink.trim(),
          ctaText: editCta.trim(),
          mediaUrl: editMedia.trim(),
        };
        await adSubscriptionsService.adminUpdateOrder(editingItem.id, {
          ad_payload: nextPayload,
          status: editStatus as any,
          ends_at: editEndDate ? `${editEndDate}T23:59:59Z` : editingItem.rawOrder.ends_at,
        });
        showNotice('تم تحديث إعلان العميل بنجاح.');
      } else if (editingItem.source === 'phone_ad_posts' && editingItem.rawPhonePost) {
        const oldP = editingItem.rawPhonePost.item_payload || {};
        const nextImages = editMedia.trim()
          ? [editMedia.trim(), ...(Array.isArray(oldP.images) ? oldP.images.slice(1) : [])]
          : (Array.isArray(oldP.images) ? oldP.images : []);
        const nextPayload = {
          ...oldP,
          sellerName: editAdvName.trim(),
          name: editTitle.trim(),
          headline: editDesc.trim(),
          sellerPhone: editLink.trim(),
          ctaLabel: editCta.trim(),
          price: editPrice ? Number(editPrice) : oldP.price,
          images: nextImages,
        };
        await adSubscriptionsService.adminUpdatePhoneAdPost(editingItem.id, {
          item_payload: nextPayload,
          status: editStatus as any,
          ends_at: editEndDate ? `${editEndDate}T23:59:59Z` : editingItem.rawPhonePost.ends_at,
        });
        showNotice('تم تحديث إعلان المنشور بنجاح.');
      } else if (editingItem.source === 'community_tab_listings' && editingItem.rawTabListing) {
        const tl = editingItem.rawTabListing;
        const oldImgs = Array.isArray(tl.images) ? tl.images : [];
        const nextImgs = editMedia.trim()
          ? [editMedia.trim(), ...oldImgs.filter((x: string) => x !== editMedia.trim())]
          : oldImgs;
        const safeStatus = ['active', 'hidden', 'pending', 'expired', 'rejected'].includes(editStatus)
          ? editStatus
          : 'hidden';
        const { error } = await supabase
          .from('community_tab_listings')
          .update({
            title: editTitle.trim() || tl.title,
            description: editDesc.trim() || null,
            phone: editLink.trim() || null,
            price: editPrice ? Number(editPrice) : tl.price,
            images: nextImgs,
            status: safeStatus,
            is_hidden: safeStatus !== 'active',
            field_values: {
              ...(tl.field_values || {}),
              sellerName: editAdvName.trim() || tl.field_values?.sellerName,
              ctaLabel: editCta.trim() || tl.field_values?.ctaLabel || 'واتساب',
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingItem.id);
        if (error) throw error;
        showNotice('تم تحديث إعلان السوق بنجاح.');
      } else if (editingItem.source === 'ads') {
        const { error } = await supabase
          .from('ads')
          .update({
            advertiser_name: editAdvName.trim(),
            title: editTitle.trim(),
            description: editDesc.trim(),
            target_url: editLink.trim(),
            cta_text: editCta.trim(),
            image_url: editMedia.trim(),
            end_date: editEndDate || null,
            status: editStatus,
          })
          .eq('id', editingItem.id);
        if (error) throw error;
        showNotice('تم تحديث الإعلان بنجاح.');
      }
      setEditingItem(null);
      await loadAllAds();
    } catch (err: any) {
      showNotice(err?.message || 'تعذر حفظ التعديلات', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveNewAdSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = secLabel.trim();
    if (!cleanLabel) return showNotice('أدخل اسم القسم الجديد أولاً', 'error');
    const rawId = secIdInput.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '');
    const id = rawId || `sec_${Date.now()}`;
    if (dynamicSections.some((s) => s.id === id || s.label === cleanLabel)) {
      return showNotice('هذا القسم موجود بالفعل', 'error');
    }
    setSecSaving(true);
    try {
      const nextSection: CommunitySection = {
        id, label: cleanLabel, iconName: secIcon || 'Tag', isOpen: true, isBuiltIn: false,
        sortOrder: dynamicSections.length + 1, parentId: null, description: `قسم ${cleanLabel}`,
        isVisiblePublic: true, allowPosting: true, allowFreeTweets: true,
        allowSpecializedAds: secEnablePosts, allowSponsorAndBanners: secEnableSponsor || secEnableBanners,
        allowHeaderSponsor: secEnableSponsor, allowSlot1Banner: secEnableBanners, allowSlot2Banner: secEnableBanners,
        specializedCardStyle: secStyle, showTierCards: true, requireApproval: false, isArchived: false,
      };
      const updated = [...dynamicSections, nextSection];
      await saveCommunitySections(updated);
      setDynamicSections(updated);
      setSecLabel('');
      setSecIdInput('');
      setAddSecOpen(false);
      showNotice(`تمت إضافة قسم "${cleanLabel}" وتفعيله في المجتمع والإعلانات بنجاح.`);
    } catch {
      showNotice('تعذر حفظ القسم الجديد', 'error');
    } finally {
      setSecSaving(false);
    }
  };

  const disabledAdSections = useMemo(
    () => dynamicSections.filter((s) => !s.isArchived && s.allowSponsorAndBanners === false),
    [dynamicSections]
  );

  const enableExistingSectionForAds = async (secId: string) => {
    const updated = dynamicSections.map((s) =>
      s.id === secId
        ? { ...s, allowSponsorAndBanners: true, allowHeaderSponsor: true, allowSlot1Banner: true, allowSlot2Banner: true, allowSpecializedAds: true }
        : s
    );
    await saveCommunitySections(updated);
    setDynamicSections(updated);
    showNotice('تم تفعيل الإعلانات لهذا القسم بنجاح.');
  };

  const renderPublishedPreview = (item: UnifiedAdItem) => {
    if (item.category === 'sponsor') {
      const sp: any = item.rawPubAd || {
        ...(item.rawOrder?.ad_payload || {}),
        advertiserName: item.advertiserName,
        title: item.title,
        showTag: true,
        showText: true,
        showButton: Boolean(item.rawOrder?.ad_payload?.ctaText),
        showAdInfo: true,
      };
      const styles = sp.styles || {};
      const bg = styles.bgColor || sp.bgColor || '#0B0B0B';
      const accent = styles.accentColor || sp.accentColor || '#F5C400';
      const textCol = styles.textColor || sp.textColor || '#FFFFFF';
      const btnBg = styles.btnBgColor || sp.btnBgColor || '#16A34A';
      const btnTxt = styles.btnTextColor || sp.btnTextColor || '#FFFFFF';
      const height = Math.min(Math.max(Number(styles.customHeight || sp.customHeight || 104), 80), 150);
      const showTagFlag = (styles.showTag ?? sp.showTag) === true;
      const showBtnFlag = (styles.showButton ?? sp.showButton) === true;
      const legacyTxt = (styles.showText ?? sp.showText) === true;
      const showLogoFlag = (styles.showLogo ?? sp.showLogo) !== undefined ? Boolean(styles.showLogo ?? sp.showLogo) : legacyTxt;
      const showNameFlag = (styles.showName ?? sp.showName) !== undefined ? Boolean(styles.showName ?? sp.showName) : legacyTxt;
      const showPromoFlag = (styles.showPromoText ?? sp.showPromoText) !== undefined ? Boolean(styles.showPromoText ?? sp.showPromoText) : legacyTxt;
      const showInfoFlag = (styles.showAdInfo ?? sp.showAdInfo) === true;
      const adv = String(sp.advertiserName || '').trim();
      const rawTtl = String(sp.title || sp.headline || '').trim();
      const promoTtl = rawTtl && rawTtl !== adv ? rawTtl : '';
      const hasBottomTxt = (showNameFlag && Boolean(adv)) || (showPromoFlag && Boolean(promoTtl));

      return (
        <div
          className="relative w-full overflow-hidden"
          style={{ backgroundColor: bg, border: 'none', minHeight: sp.mediaUrl ? `${height}px` : '52px' }}
        >
          {sp.mediaUrl ? (
            <div className="relative w-full bg-black overflow-hidden" style={{ height: `${height}px` }}>
              {sp.mediaType === 'video' ? (
                <video src={sp.mediaUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
              ) : (
                <img src={sp.mediaUrl} alt="" className="w-full h-full object-cover" />
              )}
              <div className={`absolute inset-0 flex flex-col justify-between p-1.5 ${hasBottomTxt ? 'bg-gradient-to-t from-black/50 via-transparent to-transparent' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  {showTagFlag ? (
                    <span style={{ backgroundColor: `${accent}25`, color: accent }} className="px-1.5 py-[1px] rounded-full text-[8px] font-bold inline-flex items-center gap-1">
                      <Sparkles size={8} />
                      <span>{sp.sponsorTag || 'الراعي الرسمي'}</span>
                    </span>
                  ) : <span />}
                  {showInfoFlag && (
                    <span className="text-[7px] text-white/85 bg-black/35 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5">
                      <Info size={7} />
                      <span>إعلان الراعي</span>
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  {(showLogoFlag && sp.logoUrl) || (showNameFlag && adv) ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      {showLogoFlag && sp.logoUrl && <img src={sp.logoUrl} alt="" className="w-5 h-5 rounded-full object-cover bg-black shrink-0" />}
                      {showNameFlag && adv && <span style={{ color: textCol }} className="text-[11px] font-bold truncate">{adv}</span>}
                    </div>
                  ) : <span />}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {showPromoFlag && promoTtl && <span style={{ color: textCol }} className="text-[9.5px] font-bold truncate max-w-[140px]">{promoTtl}</span>}
                    {showBtnFlag && (
                      <span style={{ backgroundColor: btnBg, color: btnTxt }} className="text-[9px] font-bold px-2 py-[2px] rounded-full inline-flex items-center gap-1">
                        <span>{sp.ctaText || 'زيارة'}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {showTagFlag && <span style={{ color: accent, backgroundColor: `${accent}20` }} className="px-1.5 py-0.5 text-[8.5px] font-bold rounded-full shrink-0">{sp.sponsorTag || 'الراعي الرسمي'}</span>}
                {showLogoFlag && sp.logoUrl && <img src={sp.logoUrl} alt="" className="w-5 h-5 rounded-full object-cover shrink-0" />}
                {showNameFlag && adv && <span style={{ color: textCol }} className="font-bold truncate">{adv}</span>}
                {showPromoFlag && promoTtl && <span style={{ color: textCol }} className="text-[10px] opacity-90 truncate">{promoTtl}</span>}
              </div>
              {showBtnFlag && <span style={{ backgroundColor: btnBg, color: btnTxt }} className="text-[9px] font-bold px-2 py-[2px] rounded-full shrink-0">{sp.ctaText || 'زيارة'}</span>}
            </div>
          )}
        </div>
      );
    }

    if (item.rawPubAd && item.category === 'banner') {
      const ad: any = item.rawPubAd;
      return (
        <div
          style={{
            borderRadius: `${ad.borderRadius || 0}px`,
            border: 'none',
            backgroundColor: ad.bgStyle === 'transparent' ? '#000000' : (ad.bgColor || '#0B0B0B'),
          }}
          className="relative overflow-hidden w-full min-h-[120px] flex flex-col justify-between p-3"
        >
          <BannerPreviewSlider ad={ad} />

          {ad.showLogo && ad.logoUrl && (
            <img src={ad.logoUrl} alt="" style={{ width: `${ad.logoSize || 32}px`, height: `${ad.logoSize || 32}px` }} className="relative z-20 object-contain rounded-lg mb-1" />
          )}

          <div className="relative z-10 space-y-1">
            {ad.showBadge && ad.badgeText && (
              <span style={{ backgroundColor: ad.badgeBgColor || '#ffffff20', color: ad.badgeTextColor || '#FFFFFF' }} className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black">{ad.badgeText}</span>
            )}
            {ad.showHeadline && ad.headline && <h4 style={{ color: ad.headlineColor || '#FFFFFF' }} className="text-xs sm:text-sm font-black line-clamp-1">{ad.headline}</h4>}
            {ad.showDescription && ad.description && <p style={{ color: ad.descColor || '#D1D5DB' }} className="text-[11px] line-clamp-2">{ad.description}</p>}
            {ad.showPricing && ad.currentPrice && (
              <div className="flex items-center gap-2 text-xs font-mono pt-0.5">
                <span className="font-black text-white">{ad.currentPrice} {ad.currency === 'USD' ? '$' : ad.currency === 'SAR' ? 'ر.س' : 'ر.ي'}</span>
                {ad.oldPrice && <span className="text-zinc-400 line-through text-[11px]">{ad.oldPrice}</span>}
              </div>
            )}
          </div>

          {ad.showButton && (
            <div className="relative z-10 pt-1.5 flex items-center justify-between mt-1">
              <span style={{ backgroundColor: ad.btnBgColor || '#FFFFFF', color: ad.btnTextColor || '#000000' }} className="px-2 py-0.5 rounded-full font-bold text-[9.5px]">{ad.ctaText || 'اطلب الآن'}</span>
            </div>
          )}
        </div>
      );
    }

    const payload = item.rawPhonePost?.item_payload || item.rawOrder?.ad_payload || item.rawLegacyAd || {};
    const postImages: string[] = Array.isArray(payload.images) ? payload.images.filter(Boolean) : [];
    const mediaSrc = postImages[0] || payload.mediaUrl || payload.image_url || item.rawLegacyAd?.image_url || '';
    const isVideo = payload.mediaType === 'video' || String(mediaSrc).toLowerCase().endsWith('.mp4');
    const postHeadline = payload.headline && payload.description && payload.headline !== payload.description ? payload.headline : '';
    const desc = payload.description || payload.headline || item.rawLegacyAd?.description || item.rawLegacyAd?.content || '';
    const specs = Array.isArray(payload.specs) && payload.specs.length > 0
      ? payload.specs.map((s: any) => `${s.k}: ${s.v}`).filter(Boolean).slice(0, 6)
      : [
          payload.brand,
          payload.condition,
          payload.storage,
          payload.ram,
          payload.processor,
          payload.color,
          payload.simSupport,
          payload.delivery ? `التوصيل: ${payload.delivery}` : '',
          payload.negotiable ? `قابل للتفاوض: ${payload.negotiable}` : '',
        ].filter((v) => v && String(v).trim() && v !== 'لا ينطبق');
    const ctaText = payload.ctaLabel || payload.ctaText || item.rawLegacyAd?.cta_text || (payload.sellerPhone ? 'واتساب' : '');
    const linkUrl = payload.sellerPhone || payload.linkUrl || payload.targetUrl || item.rawLegacyAd?.target_url || '';
    const price = payload.price || item.rawLegacyAd?.price;
    const city = payload.city || item.rawLegacyAd?.city || '';
    const highlights: string[] = Array.isArray(payload.highlights) ? payload.highlights.filter(Boolean) : [];
    const isPostAd = item.category === 'post_ad';

    if (!isPostAd && mediaSrc) {
      // Customer Banner ad preview matching clean borderless AdBanner
      return (
        <div className="relative overflow-hidden w-full min-h-[100px] bg-black flex flex-col justify-between p-2">
          <img src={mediaSrc} alt="" className="absolute inset-0 w-full h-full object-cover z-0" />
          <div className="relative z-10 flex items-center justify-end">
            <span className="text-[7px] text-white/80 font-mono bg-black/35 px-1.5 py-[1px] rounded inline-flex items-center gap-0.5">
              <Info size={7} /> إعلان
            </span>
          </div>
          <div className="relative z-10 mt-auto flex items-center justify-between gap-2 pt-2">
            {item.title ? <span className="text-xs font-bold text-white truncate drop-shadow">{item.title}</span> : <span />}
            {ctaText && (
              <span className="px-2 py-[2px] rounded-full bg-[#FFC500] text-black font-bold text-[9px] shrink-0">
                {ctaText}
              </span>
            )}
          </div>
        </div>
      );
    }

    // Post-style Ad Preview matching real feed post appearance (PhoneTierCards)
    return (
      <div className="py-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-full bg-zinc-900 border border-[#2F3336] flex items-center justify-center font-black text-white text-xs shrink-0 overflow-hidden">
              {payload.logoUrl ? (
                <img src={payload.logoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                (item.advertiserName || item.title || 'م').charAt(0)
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold text-white truncate">{item.advertiserName || 'معلن'}</p>
                <span className="text-[10.5px] text-[#71767B]" dir="ltr">@{String(item.advertiserName || 'ad').replace(/s+/g, '_').slice(0, 14)}</span>
              </div>
              {city && <p className="text-[10px] text-[#71767B]">{city}</p>}
            </div>
          </div>
          <span className="h-5 inline-flex items-center gap-1 px-2 rounded-full bg-[#0077E6] text-white text-[9.5px] font-black shrink-0">
            <Megaphone size={10} />
            <span>{item.adTierLabel || 'إعلان ممول'}</span>
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <h4 className="text-[12.5px] font-bold text-white leading-snug">{item.title}</h4>
            {Number(price) > 0 && (
              <span className="text-[11px] font-bold font-mono text-[#38BDF8] shrink-0">
                {Number(price).toLocaleString()} ر.ي
              </span>
            )}
          </div>
          {postHeadline && <p className="text-[12px] font-bold text-amber-300 whitespace-pre-wrap break-words">{postHeadline}</p>}
          {desc && <p className="text-[12px] text-[#D6D9DB] whitespace-pre-wrap break-words leading-relaxed">{desc}</p>}
          {specs.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {specs.map((sp, i) => (
                <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-[#0B0B0B] text-zinc-300 border border-[#2F3336]">{sp}</span>
              ))}
            </div>
          )}
          {highlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {highlights.slice(0, 4).map((h, i) => (
                <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-zinc-300 border border-[#2F3336]">{h}</span>
              ))}
            </div>
          )}
        </div>

        {mediaSrc && (
          <div className="rounded-xl overflow-hidden border border-[#2F3336] bg-[#0B0B0B] max-h-64">
            {isVideo ? (
              <video src={mediaSrc} controls muted playsInline className="w-full max-h-64 object-cover" />
            ) : (
              <img src={mediaSrc} alt="" className="w-full max-h-64 object-cover" />
            )}
          </div>
        )}

        {(ctaText || linkUrl) && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-[#71767B] truncate" dir="ltr">{linkUrl}</span>
            {ctaText && (
              <span className="px-2.5 py-1 rounded-full bg-[#16A34A] text-white font-bold text-[10px] inline-flex items-center gap-1 shrink-0">
                <MessageCircle size={11} />
                <span>{ctaText}</span>
              </span>
            )}
          </div>
        )}

        {item.rawOrder?.ad_type === 'phone_feed' && (
          <div className="flex items-center gap-3 text-[11px] text-[#71767B] pt-1.5 border-t border-[#2F3336]/60">
            <span>المنشورات المتبقية: {item.rawOrder.remaining_posts}/{item.rawOrder.post_quota}</span>
            <span>الإبراز المتبقي: {item.rawOrder.remaining_highlights}/{item.rawOrder.highlight_quota}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div dir="rtl" className="space-y-4 font-['Cairo',sans-serif] text-white pb-16">
      {notice && (
        <div className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between border ${notice.type === 'success' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/15 border-rose-500/30 text-rose-300'}`}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="p-1 hover:text-white cursor-pointer"><X size={14} /></button>
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'campaigns', label: 'كل الإعلانات المنشورة', icon: Megaphone },
            { id: 'orders', label: 'الطلبات والاشتراكات الإعلانية', icon: ClipboardList },
            { id: 'pricing', label: 'أسعار وباقات الإعلانات', icon: Tag },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = adsMainTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAdsMainTab(tab.id as any)}
                className={`px-4 py-2.5 rounded-full text-xs font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition ${active ? 'bg-white text-black' : 'bg-[#0B0B0B] text-[#71767B] border border-[#2F3336] hover:text-white'}`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button type="button" onClick={() => setAddSecOpen(true)} className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black flex items-center gap-1.5 cursor-pointer transition">
          <Plus size={14} />
          <span>إضافة قسم للإعلانات</span>
        </button>
      </div>

      {adsMainTab === 'orders' && <div className="bg-black border border-[#2F3336] rounded-2xl p-4"><AdsManagerTab initialOrderId={focusOrderId} /></div>}
      {adsMainTab === 'pricing' && <div className="bg-black border border-[#2F3336] rounded-2xl p-4"><AdPricingManagerTab /></div>}

      {adsMainTab === 'campaigns' && (
        <>
          <div className="bg-black p-3.5 sm:p-4 rounded-2xl border border-[#2F3336] space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2.5">
              <div className="flex items-center gap-2">
                <NavLink to="/admin" className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white flex items-center justify-center shrink-0 transition cursor-pointer" title="رجوع">
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </NavLink>
                <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-1.5">
                  <Megaphone className="w-4 h-4 text-white" />
                  <span>إدارة الإعلانات ({filteredAds.length})</span>
                </h2>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-0.5 bg-[#0B0B0B] p-0.5 rounded-full border border-[#2F3336]">
                  <button type="button" onClick={() => setViewFormat('grid')} className={`p-1.5 rounded-full transition cursor-pointer ${viewFormat === 'grid' ? 'bg-white text-black' : 'text-[#71767B] hover:text-white'}`} title="عرض شبكي"><LayoutGrid size={14} /></button>
                  <button type="button" onClick={() => setViewFormat('table')} className={`p-1.5 rounded-full transition cursor-pointer ${viewFormat === 'table' ? 'bg-white text-black' : 'text-[#71767B] hover:text-white'}`} title="عرض جدول"><Table size={14} /></button>
                </div>
                <button type="button" onClick={loadAllAds} className="px-3 py-1.5 rounded-full bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                  <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                  <span>تحديث</span>
                </button>
                <button type="button" onClick={deleteAllExpiredAndRejected} className="px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 hover:bg-rose-600 hover:text-white text-rose-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition">
                  <Trash2 size={13} />
                  <span>حذف المنتهية والمرفوضة</span>
                </button>
                <NavLink to="/admin/sponsor" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#0B0B0B] hover:border-white text-white border border-[#2F3336] font-bold text-xs transition">
                  <Sparkles size={13} />
                  <span>إدارة الرعاة</span>
                </NavLink>
                <NavLink to="/admin/ads/generator" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs transition">
                  <Plus size={13} />
                  <span>إنشاء بانر</span>
                </NavLink>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {[
                { label: 'إجمالي الإعلانات', value: adStats.total, icon: Layers, active: categoryFilter === 'all' && stateFilter === 'all', onClick: () => { setCategoryFilter('all'); setStateFilter('all'); } },
                { label: 'إعلانات الرعاة', value: adStats.sponsors, icon: Sparkles, active: categoryFilter === 'sponsor', onClick: () => setCategoryFilter(categoryFilter === 'sponsor' ? 'all' : 'sponsor') },
                { label: 'إعلانات البانر', value: adStats.banners, icon: Megaphone, active: categoryFilter === 'banner', onClick: () => setCategoryFilter(categoryFilter === 'banner' ? 'all' : 'banner') },
                { label: 'إعلانات المنشورات', value: adStats.postAds, icon: FileText, active: categoryFilter === 'post_ad', onClick: () => setCategoryFilter(categoryFilter === 'post_ad' ? 'all' : 'post_ad') },
                { label: 'النشطة', value: adStats.active, icon: CheckCircle2, cls: 'text-emerald-400', active: stateFilter === 'active', onClick: () => setStateFilter(stateFilter === 'active' ? 'all' : 'active') },
                { label: 'المغلقة / المتوقفة', value: adStats.closed, icon: Pause, cls: 'text-amber-300', active: stateFilter === 'closed', onClick: () => setStateFilter(stateFilter === 'closed' ? 'all' : 'closed') },
                { label: 'المنتهية', value: adStats.expired, icon: XCircle, cls: 'text-rose-400', active: stateFilter === 'expired', onClick: () => setStateFilter(stateFilter === 'expired' ? 'all' : 'expired') },
                { label: `نسبة التفاعل (${adStats.ctr}%)`, value: `${adStats.totalClicks}/${adStats.totalViews}`, icon: MousePointer, cls: 'text-sky-400', active: false, onClick: () => { setCategoryFilter('all'); setStateFilter('all'); } },
              ].map((card: any) => {
                const Icon = card.icon;
                return (
                  <button key={card.label} type="button" onClick={card.onClick} className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex flex-col justify-between gap-1.5 ${card.active ? 'bg-[#0B0B0B] border-white ring-1 ring-white/70' : 'bg-[#0B0B0B] border-[#2F3336] hover:border-white'}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10.5px] text-[#71767B] font-bold truncate">{card.label}</span>
                      <Icon size={13} className="text-white shrink-0" />
                    </div>
                    <div className={`text-base font-black tabular-nums ${card.cls || 'text-white'}`}>{card.value}</div>
                  </button>
                );
              })}
            </div>

            {adStats.expiringSoon > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>تنبيه: يوجد {adStats.expiringSoon} إعلان نشط ستنتهي صلاحيته خلال 3 أيام.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 pt-2 border-t border-[#2F3336]">
              <div className="relative">
                <Search size={14} className="absolute right-3 top-3 text-[#71767B]" />
                <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="بحث بعنوان الإعلان أو المعلن..." className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded pr-9 pl-3 text-xs text-white outline-none caret-white" />
              </div>
              <AdminSelect compact title="نوع الإعلان" value={categoryFilter} onChange={(v) => setCategoryFilter(v as any)} options={[{ value: 'all', label: 'كل الأنواع' }, { value: 'sponsor', label: 'إعلانات الرعاة' }, { value: 'banner', label: 'إعلانات البانر' }, { value: 'post_ad', label: 'إعلانات المنشورات' }]} />
              <AdminSelect compact title="القسم" value={sectionFilter} onChange={setSectionFilter} options={[{ value: 'all_filter', label: 'كل الأقسام' }, ...marketSectionOptions.map((sec) => ({ value: sec.id, label: sec.label }))]} />
              <AdminSelect compact title="الموضع" value={slotFilter} onChange={setSlotFilter} options={[{ value: 'all_slots', label: 'كل المواضع' }, { value: 'header_sponsor', label: 'رأس القسم (الراعي)' }, { value: 'slot_1', label: 'الوحدة 1 (أعلى)' }, { value: 'slot_2', label: 'الوحدة 2 (وسط/أسفل)' }, { value: 'all', label: 'تدوير تلقائي' }]} />
              <AdminSelect compact title="الحالة" value={stateFilter} onChange={(v) => setStateFilter(v as any)} options={[{ value: 'all', label: 'كل الحالات' }, { value: 'active', label: 'نشط' }, { value: 'closed', label: 'مغلق / متوقف' }, { value: 'expired', label: 'منتهي' }]} />
              <AdminSelect
                compact
                title="المنشأة"
                value={businessFilter}
                onChange={setBusinessFilter}
                options={[
                  { value: 'all_businesses', label: 'كل المنشآت' },
                  ...Object.values(businessAdCounts)
                    .sort((a, b) => b.count - a.count)
                    .map((b) => ({ value: b.id, label: `${b.name} (${b.count})` })),
                ]}
              />
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12 text-[#71767B] bg-black rounded-2xl border border-[#2F3336] text-xs">جارٍ تحميل الإعلانات...</div>
          ) : filteredAds.length === 0 ? (
            <div className="text-center py-12 text-[#71767B] bg-black rounded-2xl border border-[#2F3336] text-xs space-y-3">
              <p>لا توجد إعلانات مطابقة للتصفية الحالية.</p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <NavLink to="/admin/ads/generator" className="px-4 py-2 rounded-full bg-white text-black font-black text-xs">إنشاء إعلان بانر</NavLink>
                <NavLink to="/admin/sponsor" className="px-4 py-2 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-white font-bold text-xs">إضافة راعي قسم</NavLink>
              </div>
            </div>
          ) : viewFormat === 'grid' ? (
            <div className="bg-black border-t border-b border-[#2F3336]/60 divide-y divide-[#2F3336]/60">
              {filteredAds.map((item) => {
                const catMeta = CATEGORY_META[item.category];
                const stMeta = STATE_META[item.stateBucket];
                const sectionsLabel = item.sections.map((s) => getDynamicSectionLabel(s, dynamicSections)).join('، ');
                const ctr = item.views > 0 ? ((item.clicks / item.views) * 100).toFixed(1) : '0.0';
                const bId = item.businessId || item.rawOrder?.business_id || (item.rawPubAd as any)?.businessId || null;
                const bizInfo = bId ? businessAdCounts[bId] : null;
                const avatarSrc = item.ownerAvatar || item.businessLogo || '';
                const ownerLabel = item.ownerName || item.rawOrder?.user_name || item.advertiserName || 'معلن';
                const bizLabel = item.businessName || item.rawOrder?.business_name || (bId && bizMap[bId]?.name) || '';
                return (
                  <div key={item.uid} className="py-4 px-2 sm:px-3 space-y-3 hover:bg-white/[0.015] transition">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {avatarSrc ? (
                          <img src={avatarSrc} alt="" className="w-10 h-10 rounded-full object-cover border border-[#2F3336] shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#16181C] border border-[#2F3336] flex items-center justify-center font-black text-white text-xs shrink-0">
                            {ownerLabel.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-white truncate">{ownerLabel}</span>
                            {bizLabel && (
                              <button
                                type="button"
                                onClick={() => bId && setBusinessFilter(businessFilter === bId ? 'all_businesses' : bId)}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                                  businessFilter === bId
                                    ? 'bg-white text-black'
                                    : 'bg-[#16181C] text-[#E7E9EA] hover:bg-white/15'
                                }`}
                                title="اضغط لعرض كل إعلانات هذه المنشأة"
                              >
                                {bizLabel}{bizInfo ? ` (${bizInfo.count} منشور)` : ''}
                              </button>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}>{stMeta.label}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[#71767B]">
                            <span className="text-[#E7E9EA] font-bold">{item.adTierLabel || catMeta.label}</span>
                            <span>·</span>
                            <span>مكان النشر: <strong className="text-white">{sectionsLabel}</strong></span>
                            {item.slotKey !== 'all' && (
                              <>
                                <span>·</span>
                                <span>{SLOT_LABEL[item.slotKey] || item.slotKey}</span>
                              </>
                            )}
                            {item.isExpiringSoon && (
                              <span className="text-amber-300 font-bold inline-flex items-center gap-1">
                                · <Clock size={10} /> ينتهي قريباً
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => toggleAnyAdStatus(item)} className="p-2 rounded-full hover:bg-white/[0.08] text-white border border-[#2F3336] cursor-pointer" title={item.stateBucket === 'active' ? 'إيقاف مؤقت' : 'تفعيل'}>
                          {item.stateBucket === 'active' ? <Pause size={12} /> : <Play size={12} />}
                        </button>
                        {item.rawPubAd && (
                          <button type="button" onClick={() => duplicatePubAd(item.rawPubAd!)} className="p-2 rounded-full hover:bg-white/[0.08] text-white border border-[#2F3336] cursor-pointer" title="تكرار الإعلان">
                            <Copy size={12} />
                          </button>
                        )}
                        <button type="button" onClick={() => handleEditItem(item)} className="px-3 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-[11px] inline-flex items-center gap-1 cursor-pointer transition" title="تعديل الإعلان">
                          <Pencil size={11} /><span>تعديل</span>
                        </button>
                        <button type="button" onClick={() => deleteAnyAd(item)} className="p-2 rounded-full bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white border border-rose-500/20 cursor-pointer transition" title="حذف الإعلان نهائياً">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="pr-0 sm:pr-12">
                      {renderPublishedPreview(item)}
                    </div>
                    <div className="pr-0 sm:pr-12 flex items-center justify-between flex-wrap gap-2 text-[11px] text-[#71767B] pt-1">
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1"><Eye size={12} /><strong className="text-white tabular-nums">{item.views.toLocaleString('en-US')}</strong> مشاهدة</span>
                        <span className="flex items-center gap-1"><MousePointer size={12} /><strong className="text-white tabular-nums">{item.clicks.toLocaleString('en-US')}</strong> {item.source === 'community_tab_listings' ? 'إعجاب' : 'نقرة'}</span>
                        {item.source !== 'community_tab_listings' && (
                          <span>نسبة النقر: {ctr}%</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px]">
                        <Calendar size={11} /><span>{item.startDate || 'فوري'}{item.endDate ? ` — ${item.endDate}` : ''}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-black rounded-2xl border border-[#2F3336] overflow-x-auto">
              <table className="w-full text-right text-xs min-w-[680px]">
                <thead className="bg-[#0B0B0B] text-[#71767B] border-b border-[#2F3336]">
                  <tr>
                    <th className="py-3 px-3">النوع</th>
                    <th className="py-3 px-3">الإعلان والمعلن</th>
                    <th className="py-3 px-3">الأقسام والموضع</th>
                    <th className="py-3 px-3">الصلاحية</th>
                    <th className="py-3 px-3 text-center">المشاهدات / النقرات</th>
                    <th className="py-3 px-3 text-center">الحالة</th>
                    <th className="py-3 px-3 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2F3336] text-white text-[11px]">
                  {filteredAds.map((item) => {
                    const catMeta = CATEGORY_META[item.category];
                    const stMeta = STATE_META[item.stateBucket];
                    const sectionsLabel = item.sections.map((s) => getDynamicSectionLabel(s, dynamicSections)).join('، ');
                    return (
                      <tr key={item.uid} className="hover:bg-[#0B0B0B]">
                        <td className="py-2.5 px-3"><span className={`px-2 py-0.5 rounded-full text-[10px] ${catMeta.badgeCls}`}>{catMeta.label}</span></td>
                        <td className="py-2.5 px-3"><div className="font-bold truncate max-w-[180px]">{item.title}</div>{item.advertiserName && <div className="text-[10px] text-[#71767B] truncate max-w-[180px]">{item.advertiserName}</div>}</td>
                        <td className="py-2.5 px-3 text-zinc-300"><div className="truncate max-w-[180px]">{sectionsLabel}</div><div className="text-[10px] text-[#71767B]">{SLOT_LABEL[item.slotKey] || 'تدوير تلقائي'}</div></td>
                        <td className="py-2.5 px-3 font-mono text-[10px] text-zinc-300">{item.startDate || 'فوري'} — {item.endDate || 'مفتوح'}</td>
                        <td className="py-2.5 px-3 text-center font-mono">{item.views} / {item.clicks}</td>
                        <td className="py-2.5 px-3 text-center"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}>{stMeta.label}</span></td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button type="button" onClick={() => toggleAnyAdStatus(item)} className="p-1.5 rounded-full bg-[#0B0B0B] border border-[#2F3336] hover:border-white cursor-pointer" title={item.stateBucket === 'active' ? 'إيقاف مؤقت' : 'تفعيل'}>{item.stateBucket === 'active' ? <Pause size={12} /> : <Play size={12} />}</button>
                            <button type="button" onClick={() => handleEditItem(item)} className="px-2.5 py-1 rounded-full bg-white text-black font-black text-[10px] cursor-pointer">تعديل</button>
                            <button type="button" onClick={() => deleteAnyAd(item)} className="p-1.5 rounded-full bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white cursor-pointer" title="حذف"><Trash2 size={12} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {editingItem && (
        <div className="fixed inset-0 z-[230] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl" onClick={() => setEditingItem(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-lg bg-black border-t sm:border border-[#2F3336] rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-3">
              <h3 className="text-sm font-black text-white">تعديل إعلان العميل / المنشور</h3>
              <button type="button" onClick={() => setEditingItem(null)} className="w-8 h-8 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"><X size={15} /></button>
            </div>
            <form onSubmit={handleSaveEditedOrderOrLegacy} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">اسم المعلن</label>
                  <input value={editAdvName} onChange={(e) => setEditAdvName(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">عنوان الإعلان</label>
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[#71767B] mb-1">نص / وصف الإعلان</label>
                <textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded p-2.5 text-white outline-none resize-none" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">الرابط / رقم الواتساب</label>
                  <input dir="ltr" value={editLink} onChange={(e) => setEditLink(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">نص زر الإجراء</label>
                  <input value={editCta} onChange={(e) => setEditCta(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
              </div>
              {editingItem.source === 'phone_ad_posts' && (
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">السعر</label>
                  <input type="number" dir="ltr" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
              )}
              <div>
                <label className="block text-[11px] text-[#71767B] mb-1">رابط الصورة / الفيديو</label>
                <input dir="ltr" value={editMedia} onChange={(e) => setEditMedia(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">الحالة</label>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] rounded px-3 text-white outline-none">
                    <option value={editingItem.source === 'ads' ? 'published' : 'active'}>نشط</option>
                    <option value="paused">موقوف مؤقتاً</option>
                    <option value="rejected">مرفوض</option>
                    <option value="expired">منتهي</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">تاريخ الانتهاء</label>
                  <input type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} style={{ colorScheme: 'dark' }} className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] rounded px-3 text-white font-mono outline-none" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2F3336]">
                {editingItem.source === 'ad_subscription_orders' && (
                  <button type="button" onClick={() => { setFocusOrderId(editingItem.id); setEditingItem(null); setAdsMainTab('orders'); }} className="mr-auto px-3 py-2 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-zinc-300 hover:text-white font-bold cursor-pointer">
                    فتح تفاصيل الطلب والإيصال
                  </button>
                )}
                <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-2 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-white font-bold cursor-pointer">إلغاء</button>
                <button type="submit" disabled={savingEdit} className="px-5 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                  <Save size={13} />
                  <span>{savingEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {addSecOpen && (
        <div className="fixed inset-0 z-[220] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl" onClick={() => setAddSecOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-lg bg-black border-t sm:border border-[#2F3336] rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-3">
              <h3 className="text-sm font-black text-white">إضافة أو تفعيل قسم في الإعلانات والمجتمع</h3>
              <button type="button" onClick={() => setAddSecOpen(false)} className="w-8 h-8 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"><X size={15} /></button>
            </div>
            {disabledAdSections.length > 0 && (
              <div className="p-3 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2">
                <p className="font-bold text-white">أقسام موجودة في المجتمع غير مفعلة للإعلانات:</p>
                <div className="flex flex-wrap gap-2">
                  {disabledAdSections.map((s) => (
                    <button key={s.id} type="button" onClick={() => enableExistingSectionForAds(s.id)} className="px-3 py-1.5 rounded-full bg-white text-black font-black text-[11px] cursor-pointer">تفعيل: {s.label}</button>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={handleSaveNewAdSection} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">اسم التبويب / القسم *</label>
                  <input required value={secLabel} onChange={(e) => setSecLabel(e.target.value)} placeholder="مثال: سوق الطاقة" className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">المعرف البرمجي (اختياري)</label>
                  <input dir="ltr" value={secIdInput} onChange={(e) => setSecIdInput(e.target.value)} placeholder="energy_market" className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded px-3 text-white outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">الأيقونة</label>
                  <AdminSelect searchable title="اختر الأيقونة" value={secIcon} onChange={setSecIcon} options={SECTION_ICON_OPTIONS.map((o) => ({ value: o.name, label: o.label }))} />
                </div>
                <div>
                  <label className="block text-[11px] text-[#71767B] mb-1">نمط بطاقة القسم</label>
                  <AdminSelect title="نمط البطاقة" value={secStyle} onChange={(v) => setSecStyle(v as SpecializedCardStyle)} options={[{ value: 'custom', label: 'عام / مخصص' }, { value: 'energy', label: 'الطاقة الشمسية' }, { value: 'cars', label: 'السيارات والمركبات' }, { value: 'phone', label: 'الهواتف' }, { value: 'property', label: 'العقارات' }, { value: 'job', label: 'الوظائف' }, { value: 'auction', label: 'المزادات' }]} />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2">
                <p className="font-bold text-white">تفعيل أنواع الإعلانات داخل القسم:</p>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black border border-[#2F3336] cursor-pointer"><input type="checkbox" checked={secEnablePosts} onChange={(e) => setSecEnablePosts(e.target.checked)} /><span>إعلانات المنشورات</span></label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black border border-[#2F3336] cursor-pointer"><input type="checkbox" checked={secEnableSponsor} onChange={(e) => setSecEnableSponsor(e.target.checked)} /><span>إعلان الراعي</span></label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black border border-[#2F3336] cursor-pointer"><input type="checkbox" checked={secEnableBanners} onChange={(e) => setSecEnableBanners(e.target.checked)} /><span>إعلانات البانر (1 و 2)</span></label>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2F3336]">
                <button type="button" onClick={() => setAddSecOpen(false)} className="px-4 py-2 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-white font-bold cursor-pointer">إلغاء</button>
                <button type="submit" disabled={secSaving} className="px-5 py-2 rounded-full bg-white hover:bg-zinc-200 text-black font-black cursor-pointer disabled:opacity-50">{secSaving ? 'جارٍ الحفظ...' : 'إضافة وتفعيل القسم'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdsManager;
