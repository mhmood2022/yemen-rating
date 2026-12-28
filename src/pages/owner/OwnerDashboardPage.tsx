import { OwnerMarketProductsTab } from '../../components/owner/OwnerMarketProductsTab';
import { OwnerServicesAndRoutesTab } from '../../components/owner/OwnerServicesAndRoutesTab';
import { OwnerOffersManagerTab } from '../../components/owner/OwnerOffersManagerTab';
import { OwnerCommerceToolsTab } from '../../components/owner/OwnerCommerceToolsTab';
import { OwnerCampaignMetricsBar } from '../../components/owner/OwnerCampaignMetricsBar';
import { DEFAULT_CATEGORY_POLICY, fetchCategoryPolicy } from '../../services/categoryPoliciesService';
import { OwnerCompetitorsTab } from '../../components/owner/OwnerCompetitorsTab';
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { RatingStars } from '../../components/common/RatingStars';
import { VerifiedBadge } from '../../components/common/VerifiedBadge';
import { ReportPage } from '../../components/community/ReportPage';
import { AdSubscriptionWizardModal } from '../../components/ads/AdSubscriptionWizardModal';
import {
  adSubscriptionsService,
  AdProductType,
  AdSubscriptionOrder,
} from '../../services/adSubscriptionsService';
import {
  ArrowRight,
  Bell,
  Building2,
  Smartphone,
  Image as ImageIcon,
  Sparkles,
  Clock,
  CreditCard,
  Crown,
  Edit3,
  ExternalLink,
  Eye,
  Flag,
  Ban,
  Megaphone,
  MessageCircle,
  MessageSquare,
  TrendingUp,
  Trophy,
  BadgePercent,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getAccess } from '../../lib/access';
import { getCachedCommunitySections, fetchCommunitySections } from '../../services/sectionsService';
import { toggleBlockUser } from '../../services/socialService';

interface Review {
  id: string;
  user_id?: string;
  user_name?: string;
  user_avatar?: string;
  stars: number;
  comment?: string;
  created_at: string;
  owner_reply?: string;
  owner_reply_at?: string;
}

interface StatsData {
  views: number;
  page_views?: number;
  post_views?: number;
  ad_views: number;
  unique_views: number;
  phone_clicks: number;
  whatsapp_clicks: number;
  website_clicks: number;
  total_reviews: number;
  new_reviews: number;
  unanswered_reviews: number;
  answered_reviews: number;
  avg_rating: number;
  rating_distribution: Record<string, number>;
  views_trend: { date: string; count: number }[];
}

const AD_STATUS_META: Record<string, { label: string; dotCls: string; textCls: string }> = {
  active: { label: 'نشط', dotCls: 'bg-emerald-400', textCls: 'text-emerald-400' },
  approved: { label: 'معتمد', dotCls: 'bg-sky-400', textCls: 'text-sky-400' },
  pending_review: { label: 'قيد المراجعة', dotCls: 'bg-amber-400', textCls: 'text-amber-400' },
  pending_payment: { label: 'بانتظار الدفع', dotCls: 'bg-amber-400', textCls: 'text-amber-400' },
  draft: { label: 'مسودة', dotCls: 'bg-zinc-400', textCls: 'text-zinc-400' },
  rejected: { label: 'مرفوض', dotCls: 'bg-rose-400', textCls: 'text-rose-400' },
  expired: { label: 'منتهي', dotCls: 'bg-zinc-500', textCls: 'text-zinc-500' },
  cancelled: { label: 'ملغي', dotCls: 'bg-rose-400', textCls: 'text-rose-400' },
};

const AD_SECTION_LABELS: Record<string, string> = {
  phones: 'سوق الهاتف',
  phone_market: 'سوق الهاتف',
  energy: 'سوق الطاقة',
  solar: 'سوق الطاقة',
  solar_energy: 'سوق الطاقة',
  power: 'سوق الطاقة',
  cars: 'سوق السيارات',
  jobs: 'الوظائف',
  real_estate: 'العقارات',
  realestate: 'العقارات',
  restaurants: 'المطاعم والمقاهي',
  food: 'المطاعم والأغذية',
  health: 'الصحة والعيادات',
  medical: 'الصحة والعيادات',
  clinics: 'العيادات والمراكز الطبية',
  services: 'الخدمات',
  education: 'التعليم والتدريب',
  electronics: 'الإلكترونيات',
  shopping: 'المتاجر والتسوق',
  stores: 'المتاجر',
  travel: 'السفر والسياحة',
  home: 'المنزل والديكور',
  community: 'المجتمع',
  general: 'عام',
  all: 'جميع الأقسام',
};

const AD_TYPE_LABELS: Record<string, string> = {
  phone_feed: 'إعلان سوق',
  sponsor: 'راعي قسم',
  banner: 'إعلان بانر',
};

const formatAdCurrency = (currency?: string) => {
  if (currency === 'YER') return 'ر.ي';
  if (currency === 'SAR') return 'ر.س';
  if (currency === 'USD') return '$';
  return currency || 'ر.ي';
};

export const OwnerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const ownerNavState = (routerLocation.state as any) || {};
  const ownerUrlId = new URLSearchParams(window.location.search).get('id');

  const ownerDashCache = React.useMemo<any>(() => {
    const passedBiz = ownerNavState?.businessCache;
    if (passedBiz?.id && (!ownerUrlId || passedBiz.id === ownerUrlId)) {
      return {
        businessData: {
          id: passedBiz.id,
          name: passedBiz.name || '',
          logo_url: passedBiz.avatarUrl || passedBiz.logo_url || '',
          cover_url: passedBiz.coverUrl || passedBiz.cover_url || '',
          slug: passedBiz.username || passedBiz.slug || '',
          views_count: Number(passedBiz.viewsCount || passedBiz.views_count || 0),
          call_clicks: 0,
          whatsapp_clicks: 0,
          website_clicks: 0,
          rating: Number(passedBiz.rating || 0),
          review_count: Number(passedBiz.reviewCount || passedBiz.review_count || 0),
          is_verified: Boolean(passedBiz.isVerified || (passedBiz.verificationType && passedBiz.verificationType !== 'none')),
          badge_type: passedBiz.verificationType || passedBiz.badge_type || 'blue',
        },
      };
    }
    try {
      const key = ownerUrlId ? `yr_owner_dashboard_cache_${ownerUrlId}` : 'yr_owner_dashboard_cache_latest';
      const raw = localStorage.getItem(key) || localStorage.getItem('yr_owner_dashboard_cache_latest');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.businessData?.id && (!ownerUrlId || parsed.businessData.id === ownerUrlId)) {
          return parsed;
        }
      }
    } catch {}
    try {
      const rawBiz = localStorage.getItem('yr_my_business_cache');
      if (rawBiz) {
        const b = JSON.parse(rawBiz);
        if (b?.id && (!ownerUrlId || b.id === ownerUrlId)) {
          return {
            businessData: {
              id: b.id,
              name: b.name || '',
              logo_url: b.avatarUrl || '',
              cover_url: b.coverUrl || '',
              slug: b.username || '',
              views_count: 0,
              call_clicks: 0,
              whatsapp_clicks: 0,
              website_clicks: 0,
              rating: Number(b.rating || 0),
              review_count: Number(b.reviewCount || 0),
              is_verified: Boolean(b.verificationType && b.verificationType !== 'none'),
              badge_type: b.verificationType || 'blue',
            },
          };
        }
      }
    } catch {}
    return null;
  }, []);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [categoryPolicy, setCategoryPolicy] = useState(DEFAULT_CATEGORY_POLICY);
  const [ownerStoreStats, setOwnerStoreStats] = useState<{ products: number; offers: number }>({ products: 0, offers: 0 });
  const [reviewFilter, setReviewFilter] = useState<'all' | 'unanswered' | 'answered'>('all');
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string } | null>(null);
  const [businessData, setBusinessData] = useState<any>(
    ownerDashCache?.businessData || {
      id: null,
      name: '',
      logo_url: '',
      cover_url: '',
      slug: '',
      views_count: 0,
      call_clicks: 0,
      whatsapp_clicks: 0,
      website_clicks: 0,
      rating: 0,
      review_count: 0,
      is_verified: false,
      badge_type: 'blue',
    }
  );
  const [reviewsList, setReviewsList] = useState<Review[]>(ownerDashCache?.reviewsList || []);
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [statsPeriod, setStatsPeriod] = useState<number>(30);
  const [loading, setLoading] = useState(() => !ownerDashCache?.businessData?.id);
  const [accessStatus, setAccessStatus] = useState<'loading' | 'allowed' | 'unauthenticated' | 'forbidden' | 'not_found'>(() => (ownerDashCache?.businessData?.id ? 'allowed' : 'loading'));
  const [isAdminPreview, setIsAdminPreview] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);
  const [replyInput, setReplyInput] = useState<Record<string, string>>({});
  const [submittingReply, setSubmittingReply] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<{ name: string; context: string } | null>(null);

  const [isAdWizardOpen, setIsAdWizardOpen] = useState(false);
  const [adWizardType, setAdWizardType] = useState<AdProductType | null>(null);
  const [myAdOrders, setMyAdOrders] = useState<AdSubscriptionOrder[]>([]);
  const [ownerPublishedAds, setOwnerPublishedAds] = useState<any[]>([]);
  const [ownerPhoneAds, setOwnerPhoneAds] = useState<any[]>([]);
  const [adsInsightModalFilter, setAdsInsightModalFilter] = useState<'all' | 'banner' | 'sponsor' | 'featured' | null>(null);
  const [extraCounts, setExtraCounts] = useState(
    ownerDashCache?.extraCounts || {
      support: 0,
      reports: 0,
      blocks: 0,
      badgeVerified: 0,
      unreadNotifs: 0,
    }
  );

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setCurrentUser({
            id: session.user.id,
            name:
              session.user.user_metadata?.full_name ||
              session.user.user_metadata?.name ||
              session.user.email ||
              'مالك منشأة',
          });
        }

        const urlParams = new URLSearchParams(window.location.search);
        const targetId = urlParams.get('id');
        const tabParam = urlParams.get('tab');
        if (tabParam && ['overview', 'stats', 'reviews', 'products', 'services', 'offers', 'competitors', 'ads'].includes(tabParam)) {
          setActiveTab(tabParam);
        }

        if (!session?.user) {
          setAccessStatus('unauthenticated');
          return;
        }

        const acc = await getAccess();
        const isAdminViewer = Boolean(
          acc.isStaff || acc.role === 'super_admin' || acc.role === 'admin' || acc.role === 'staff'
        );

        let biz: any = null;
        if (targetId) {
          const { data } = await supabase.from('businesses').select('*').eq('id', targetId).maybeSingle();
          biz = data;
        } else {
          const { data } = await supabase.from('businesses').select('*').eq('owner_id', session.user.id).maybeSingle();
          biz = data;
          if (!biz) {
            const { data: paRow } = await supabase
              .from('page_admins')
              .select('business_id')
              .eq('user_id', session.user.id)
              .eq('is_active', true)
              .limit(1)
              .maybeSingle();
            if (paRow?.business_id) {
              const { data: delegatedBiz } = await supabase
                .from('businesses')
                .select('*')
                .eq('id', paRow.business_id)
                .maybeSingle();
              biz = delegatedBiz;
            }
          }
        }

        if (!biz) {
          setAccessStatus('not_found');
          return;
        }

        const isDirectOwner = biz.owner_id === session.user.id;
        let isDelegatedAdmin = false;
        if (!isDirectOwner && !isAdminViewer) {
          const { data: pa } = await supabase
            .from('page_admins')
            .select('id')
            .eq('business_id', biz.id)
            .eq('user_id', session.user.id)
            .eq('is_active', true)
            .maybeSingle();
          isDelegatedAdmin = Boolean(pa?.id);
        }

        if (!isDirectOwner && !isDelegatedAdmin && !isAdminViewer) {
          setAccessStatus('forbidden');
          return;
        }

        setIsAdminPreview(isAdminViewer && !isDirectOwner);
        setAccessStatus('allowed');
        setBusinessData(biz);

        const [revsRes, ordersRes, msgsRes, notifRes, reportsTableRes, userBlocksCntRes, bizBlocksCntRes, prodCntRes, offCntRes] = await Promise.allSettled([
          supabase.from('reviews').select('*').eq('entity_id', biz.id).order('created_at', { ascending: false }),
          adSubscriptionsService.getMyOrders(session.user.id),
          supabase.from('user_support_messages').select('id, message, metadata, unread_for_user, scope').eq('user_id', session.user.id),
          supabase.from('notifications').select('id, title, message, read').eq('user_id', session.user.id).eq('read', false).limit(100),
          supabase.from('reports').select('id, reporter_scope, reporter_business_id').eq('reporter_id', session.user.id),
          supabase.from('user_blocks').select('id, blocker_scope, blocker_business_id').eq('blocker_id', session.user.id),
          supabase.from('business_blocks').select('id, blocker_scope, blocker_business_id').eq('blocker_id', session.user.id),
          supabase.from('market_listings').select('id', { count: 'exact', head: true }).eq('business_id', biz.id).eq('publish_status', 'published').eq('is_banned', false),
          supabase.from('market_offers').select('id', { count: 'exact', head: true }).eq('business_id', biz.id).eq('status', 'active').gt('ends_at', new Date().toISOString()),
        ]);

        if (revsRes.status === 'fulfilled' && !revsRes.value.error) {
          setReviewsList(revsRes.value.data || []);
        }
        if (ordersRes.status === 'fulfilled') {
          setMyAdOrders((ordersRes.value || []).filter((o) => o.business_id === biz.id));
        }
        setOwnerStoreStats({
          products: prodCntRes.status === 'fulfilled' ? Number(prodCntRes.value.count || 0) : 0,
          offers: offCntRes.status === 'fulfilled' ? Number(offCntRes.value.count || 0) : 0,
        });

        let supportCnt = 0;
        let repCnt = 0;
        let unreadSupportBiz = 0;
        if (msgsRes.status === 'fulfilled' && !msgsRes.value.error) {
          const rows = (msgsRes.value.data || []).filter(
            (m: any) =>
              m?.metadata?.business_id === biz.id ||
              String(m?.message || '').includes(`(${biz.id})`) ||
              m?.scope === 'business'
          );
          repCnt = rows.filter((m: any) => m?.metadata?.kind === 'report' || String(m.message || '').includes('[بلاغ')).length;
          supportCnt = Math.max(0, rows.length - repCnt);
          unreadSupportBiz = rows.filter((m: any) => m?.unread_for_user).length;
        }

        let unreadBizNotif = 0;
        if (notifRes.status === 'fulfilled' && !notifRes.value.error) {
          unreadBizNotif = (notifRes.value.data || []).filter((n: any) => {
            const title = String(n?.title || '');
            const msg = String(n?.message || '');
            const isBiz = title.startsWith('[BIZ') || msg.includes('لصفحة المنشأة');
            if (!isBiz) return false;
            if (title.includes('[BIZ:')) return title.includes(`[BIZ:${biz.id}]`);
            return true;
          }).length;
        }

        const dbReportsCnt =
          reportsTableRes.status === 'fulfilled' && !reportsTableRes.value.error
            ? (reportsTableRes.value.data || []).filter((r: any) => r.reporter_scope === 'business' && (!r.reporter_business_id || r.reporter_business_id === biz.id)).length
            : 0;
        const userBlkCnt =
          userBlocksCntRes.status === 'fulfilled' && !userBlocksCntRes.value.error
            ? (userBlocksCntRes.value.data || []).filter((b: any) => b.blocker_scope === 'business' && (!b.blocker_business_id || b.blocker_business_id === biz.id)).length
            : 0;
        const bizBlkCnt =
          bizBlocksCntRes.status === 'fulfilled' && !bizBlocksCntRes.value.error
            ? (bizBlocksCntRes.value.data || []).filter((b: any) => b.blocker_scope === 'business' && (!b.blocker_business_id || b.blocker_business_id === biz.id)).length
            : 0;

        const nextExtraCounts = {
          support: supportCnt,
          reports: Math.max(repCnt, dbReportsCnt),
          blocks: userBlkCnt + bizBlkCnt,
          badgeVerified: biz?.is_verified ? 1 : 0,
          unreadNotifs: unreadBizNotif + unreadSupportBiz,
        };
        setExtraCounts(nextExtraCounts);
        try {
          const snap = JSON.stringify({
            businessData: biz,
            reviewsList: revsRes.status === 'fulfilled' && !revsRes.value.error ? (revsRes.value.data || []) : [],
            extraCounts: nextExtraCounts,
          });
          localStorage.setItem(`yr_owner_dashboard_cache_${biz.id}`, snap);
          localStorage.setItem('yr_owner_dashboard_cache_latest', snap);
        } catch {}
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const fetchStats = async (period: number) => {
    if (!businessData.id) return;
    setLoadingStats(true);
    try {
      const sinceIso = new Date(Date.now() - period * 86400000).toISOString();
      const bizId = businessData.id;

      const [rpcRes, phoneAdsRes, postsRes, pubAdsRes, miRes, tabListingsRes, secsRes] = await Promise.allSettled([
        supabase.rpc('get_owner_stats', { p_business_id: bizId, p_days: period }),
        supabase.from('phone_ad_posts').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('posts').select('id, views_count, created_at').eq('business_id', bizId),
        supabase.from('published_ads').select('*').order('created_at', { ascending: false }).limit(250),
        supabase.from('mi_events').select('event_type, session_id, metadata, created_at').eq('entity_id', bizId).gte('created_at', sinceIso).limit(2000),
        supabase.from('community_tab_listings').select('*').order('created_at', { ascending: false }).limit(300),
        fetchCommunitySections(),
      ]);

      const rpcData: any = rpcRes.status === 'fulfilled' && !rpcRes.value.error ? rpcRes.value.data : null;

      const myOrderIds = new Set(myAdOrders.map((o) => o.id));
      const myPubAdIds = new Set(myAdOrders.map((o) => o.published_ad_id).filter(Boolean));

      const liveSections = secsRes.status === 'fulfilled' && Array.isArray(secsRes.value)
        ? secsRes.value
        : getCachedCommunitySections();
      const secLabelMap = new Map(liveSections.map((s) => [s.id, s.label]));

      const allPhoneRows = phoneAdsRes.status === 'fulfilled' && !phoneAdsRes.value.error ? phoneAdsRes.value.data || [] : [];
      const bizPhoneRows = allPhoneRows
        .filter((r: any) => r.business_id === bizId || (r.order_id && myOrderIds.has(r.order_id)))
        .map((r: any) => ({
          ...r,
          _source: 'phone_ad_posts',
          _marketLabel: 'سوق الهاتف',
          _adTier: r.ad_tier || r.item_payload?.adTier || 'basic',
        }));

      const allTabRows = tabListingsRes.status === 'fulfilled' && !tabListingsRes.value.error ? tabListingsRes.value.data || [] : [];
      const ownerUid = businessData?.owner_id || currentUser?.id;
      const bizTabRows = allTabRows
        .filter((r: any) => r.business_id === bizId || (ownerUid && r.user_id === ownerUid))
        .map((r: any) => {
          const fv = r.field_values || {};
          return {
            ...r,
            _source: 'community_tab_listings',
            _marketLabel: secLabelMap.get(r.section_id) || AD_SECTION_LABELS[r.section_id] || r.section_id || 'سوق متخصص',
            _adTier: fv.adTier || (r.is_pinned ? 'vip' : r.is_featured ? 'pro' : 'basic'),
          };
        });

      const bizPhoneAds = [...bizPhoneRows, ...bizTabRows].sort(
        (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
      setOwnerPhoneAds(bizPhoneAds);
      const featuredViews = bizPhoneAds.reduce((sum: number, r: any) => sum + Number(r.views_count || 0), 0);

      const postRows = postsRes.status === 'fulfilled' && !postsRes.value.error ? postsRes.value.data || [] : [];
      const postViews = postRows.reduce((sum: number, r: any) => sum + Number(r.views_count || 0), 0);

      const pubAdRows = pubAdsRes.status === 'fulfilled' && !pubAdsRes.value.error ? pubAdsRes.value.data || [] : [];
      const bizPubAds = pubAdRows.filter((item: any) => {
        const d = item?.data || {};
        const link = String(d?.linkUrl || d?.targetUrl || item?.target_url || '');
        return (
          myPubAdIds.has(item.id) ||
          item?.business_id === bizId ||
          d?.businessId === bizId ||
          d?.business_id === bizId ||
          (d?.orderId && myOrderIds.has(d.orderId)) ||
          (item?.order_id && myOrderIds.has(item.order_id)) ||
          link.includes(`/business-page/${bizId}`)
        );
      });
      setOwnerPublishedAds(bizPubAds);

      let bannerAndSponsorViews = 0;
      let adWaClicks = 0;
      let adPhoneClicks = 0;
      let adWebsiteClicks = 0;

      bizPubAds.forEach((a: any) => {
        const d = a?.data || {};
        const v = Number(a.views ?? d.views ?? 0);
        const c = Number(a.clicks ?? d.clicks ?? 0);
        bannerAndSponsorViews += v;

        const actionType = String(d.actionType || '');
        const target = String(d.targetUrl || d.linkUrl || a.target_url || '');
        if (actionType === 'whatsapp' || target.includes('wa.me')) {
          adWaClicks += c;
        } else if (actionType === 'call' || target.startsWith('tel:')) {
          adPhoneClicks += c;
        } else {
          adWebsiteClicks += c;
        }
      });

      const miRows = miRes.status === 'fulfilled' && !miRes.value.error ? miRes.value.data || [] : [];
      const miBizViews = miRows.filter((e: any) => e.event_type === 'business_view').length;
      const miAdViews = miRows.filter((e: any) => e.event_type === 'ad_view').length;
      const miUniqueSessions = new Set(miRows.map((e: any) => e.session_id).filter(Boolean)).size;

      const miDirectWa = miRows.filter(
        (e: any) =>
          !e?.metadata?.ad_id &&
          (e.event_type === 'whatsapp_click' || (e.event_type === 'contact_click' && e?.metadata?.channel === 'whatsapp'))
      ).length;
      const miDirectPhone = miRows.filter(
        (e: any) =>
          !e?.metadata?.ad_id &&
          (e.event_type === 'call_click' || e.event_type === 'phone_click' || (e.event_type === 'contact_click' && e?.metadata?.channel === 'phone'))
      ).length;
      const miDirectWebsite = miRows.filter(
        (e: any) =>
          !e?.metadata?.ad_id &&
          (e.event_type === 'website_click' || (e.event_type === 'contact_click' && e?.metadata?.channel === 'website'))
      ).length;

      const totalAdViews = bannerAndSponsorViews + featuredViews + miAdViews;
      const basePageViews = Math.max(Number(businessData.views_count || 0), miBizViews);
      const totalViews = Math.max(Number(rpcData?.views || 0), totalAdViews + basePageViews + postViews);

      const dist: Record<string, number> = { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
      let starsSum = 0;
      let newRevs = 0;
      let unansweredRevs = 0;
      let answeredRevs = 0;
      reviewsList.forEach((r) => {
        const st = Math.min(5, Math.max(1, Math.round(Number(r.stars) || 0)));
        dist[String(st)] = (dist[String(st)] || 0) + 1;
        starsSum += Number(r.stars || 0);
        if (r.created_at >= sinceIso) newRevs += 1;
        if (r.owner_reply) answeredRevs += 1;
        else unansweredRevs += 1;
      });
      const computedAvg = reviewsList.length > 0 ? Number((starsSum / reviewsList.length).toFixed(1)) : Number(businessData.rating || 0);

      let trend: { date: string; count: number }[] = Array.isArray(rpcData?.views_trend) ? rpcData.views_trend : [];
      if (trend.length === 0) {
        const dayMap = new Map<string, number>();
        miRows.forEach((ev: any) => {
          const day = String(ev.created_at || '').slice(0, 10);
          if (day) dayMap.set(day, (dayMap.get(day) || 0) + 1);
        });
        bizPhoneAds.forEach((pa: any) => {
          const day = String(pa.created_at || '').slice(0, 10);
          if (day && Number(pa.views_count || 0) > 0) {
            dayMap.set(day, (dayMap.get(day) || 0) + Number(pa.views_count || 0));
          }
        });
        if (dayMap.size === 0 && totalViews > 0) {
          const today = new Date().toISOString().slice(0, 10);
          dayMap.set(today, totalViews);
        }
        trend = Array.from(dayMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([date, count]) => ({ date, count }));
      }

      setStatsData({
        views: totalViews,
        page_views: basePageViews,
        post_views: postViews,
        ad_views: totalAdViews,
        unique_views: Math.max(Number(rpcData?.unique_views || 0), miUniqueSessions),
        phone_clicks: Math.max(Number(rpcData?.phone_clicks || 0), Number(businessData.call_clicks || 0), miDirectPhone) + adPhoneClicks,
        whatsapp_clicks: Math.max(Number(rpcData?.whatsapp_clicks || 0), Number(businessData.whatsapp_clicks || 0), miDirectWa) + adWaClicks,
        website_clicks: Math.max(Number(rpcData?.website_clicks || 0), Number(businessData.website_clicks || 0), miDirectWebsite) + adWebsiteClicks,
        total_reviews: Math.max(Number(rpcData?.total_reviews || 0), reviewsList.length),
        new_reviews: Math.max(Number(rpcData?.new_reviews || 0), newRevs),
        unanswered_reviews: unansweredRevs,
        answered_reviews: answeredRevs,
        avg_rating: Number(rpcData?.avg_rating || 0) || computedAvg,
        rating_distribution:
          rpcData?.rating_distribution && Object.values(rpcData.rating_distribution).some((v: any) => Number(v) > 0)
            ? rpcData.rating_distribution
            : dist,
        views_trend: trend,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    if (businessData.id) fetchStats(statsPeriod);
  }, [businessData.id, statsPeriod, reviewsList.length, myAdOrders.length]);

  const handleOwnerReply = async (reviewId: string) => {
    const text = replyInput[reviewId]?.trim();
    if (!text) return;
    setSubmittingReply(reviewId);
    try {
      const { error } = await supabase
        .from('reviews')
        .update({
          owner_reply: text,
          owner_reply_at: new Date().toISOString(),
        })
        .eq('id', reviewId);
      if (!error) {
        setReviewsList((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? { ...r, owner_reply: text, owner_reply_at: new Date().toISOString() }
              : r
          )
        );
        setReplyInput((prev) => ({ ...prev, [reviewId]: '' }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingReply(null);
    }
  };

  const handleSubmitReport = async (reason: string) => {
    try {
      const msg = `[بلاغ من لوحة المالك]\nالمنشأة: ${businessData.name} (${businessData.id})\nالمُبلّغ عنه: ${reportTarget?.context || ''}\nالسبب: ${reason}`;
      await supabase.from('user_support_messages').insert({
        user_id: currentUser?.id || null,
        user_name: businessData.name || currentUser?.name || 'مالك منشأة',
        message: msg,
        status: 'PENDING',
        scope: 'business',
        business_id: businessData.id,
        business_name: businessData.name || null,
        metadata: { scope: 'business', kind: 'report', business_id: businessData.id, business_name: businessData.name },
      });
      await supabase.from('reports').insert({
        reported_item_type: 'review',
        reported_item_id: businessData.id,
        reported_user_id: null,
        reporter_id: currentUser?.id || null,
        reporter_name: businessData.name || currentUser?.name || 'مالك منشأة',
        reporter_scope: 'business',
        reporter_business_id: businessData.id,
        reason: `${reportTarget?.context ? reportTarget.context + ' — ' : ''}${reason}`,
        status: 'PENDING',
        created_at: new Date().toISOString(),
      });
      setExtraCounts((p) => ({ ...p, reports: p.reports + 1 }));
    } catch (err) {
      console.error(err);
    }
  };

  const publicBusinessPath = `/business-page/${businessData.id || businessData.slug || ''}`;
  const editBusinessPath = `/business-page/${businessData.id || businessData.slug || ''}?edit=1`;

  const toBusinessRecordState = () =>
    businessData?.id
      ? {
          id: businessData.id,
          ownerId: businessData.owner_id || currentUser?.id || '',
          name: businessData.name || '',
          username: businessData.slug || 'business',
          avatarUrl: businessData.logo_url || '',
          coverUrl: businessData.cover_url || '',
          description: businessData.description || '',
          city: businessData.city || businessData.governorate || '',
          phone: businessData.phone || '',
          rating: Number(statsData?.avg_rating ?? businessData.rating ?? 0),
          reviewCount: Number(statsData?.total_reviews ?? reviewsList.length ?? businessData.review_count ?? 0),
          followersCount: Number(businessData.followers_count || 0),
          verificationType: businessData.is_verified ? (businessData.badge_type || 'gold') : 'none',
        }
      : null;

  const openReportsPage = (defaultTab: 'reports' | 'blocks' = 'reports') => {
    if (businessData?.id) {
      navigate(
        `/reports?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(businessData.name || '')}&tab=${defaultTab}`,
        {
          state: {
            reportsContext: {
              scope: 'business',
              userId: currentUser?.id || '',
              businessId: businessData.id,
              name: businessData.name || 'صفحة المنشأة',
              avatarUrl: businessData.logo_url || '',
            },
          },
        }
      );
    } else {
      navigate(`/reports?tab=${defaultTab}`);
    }
  };

  const openSupportPage = () => {
    if (businessData?.id) {
      navigate(
        `/support?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(businessData.name || '')}`,
        {
          state: {
            supportContext: {
              scope: 'business',
              userId: currentUser?.id || '',
              businessId: businessData.id,
              name: businessData.name || 'صفحة المنشأة',
              avatarUrl: businessData.logo_url || '',
            },
          },
        }
      );
    } else {
      navigate('/support');
    }
  };

  const unansweredCount = reviewsList.filter((r) => !r.owner_reply).length;
  const answeredCount = reviewsList.filter((r) => Boolean(r.owner_reply)).length;
  const filteredReviews = reviewsList.filter((r) => {
    if (reviewFilter === 'unanswered') return !r.owner_reply;
    if (reviewFilter === 'answered') return Boolean(r.owner_reply);
    return true;
  });

  const LineChart = ({ data }: { data: { date: string; count: number }[] }) => {
    if (!data || data.length === 0) {
      return <div className="text-center text-[#666666] py-8 text-xs">لا توجد بيانات زيارات لهذه الفترة</div>;
    }

    const max = Math.max(...data.map((d) => d.count), 1);
    const width = 300;
    const height = 100;
    const step = width / Math.max(data.length - 1, 1);

    const points = data.map((d, i) => ({
      x: i * step,
      y: height - (d.count / max) * 80 - 10,
      ...d,
    }));

    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const areaD = `${pathD} L ${width} ${height} L 0 ${height} Z`;

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28" preserveAspectRatio="none">
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#lineGrad)" />
        <path d={pathD} fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="2.5" fill="#38BDF8" stroke="#0D0F12" strokeWidth="1" />
            <title>
              {p.date}: {p.count}
            </title>
          </g>
        ))}
      </svg>
    );
  };

  const DonutChart = ({
    distribution,
    total,
  }: {
    distribution: Record<string, number>;
    total: number;
  }) => {
    const colors = ['#10B981', '#38BDF8', '#A78BFA', '#F59E0B', '#F43F5E'];
    let cumulative = 0;
    const radius = 38;
    const circumference = 2 * Math.PI * radius;

    return (
      <div className="flex items-center justify-between gap-5 py-1.5">
        <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90">
            <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
            {[5, 4, 3, 2, 1].map((star, idx) => {
              const count = distribution?.[String(star)] || 0;
              const pct = total > 0 ? count / total : 0;
              const dash = pct * circumference;
              const offset = -cumulative * circumference;
              cumulative += pct;
              return (
                <circle
                  key={star}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={colors[idx]}
                  strokeWidth="8"
                  strokeLinecap={pct > 0.02 ? 'round' : 'butt'}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-sm font-black text-white tabular-nums leading-none">{total}</span>
            <span className="text-[9.5px] text-zinc-400 mt-0.5">تقييم</span>
          </div>
        </div>
        <div className="flex-1 space-y-1.5">
          {[5, 4, 3, 2, 1].map((star, idx) => (
            <div key={star} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ background: colors[idx] }} />
                <span className="text-[#666666]">{star} نجوم</span>
              </div>
              <span className="text-[#333333] font-bold tabular-nums">{distribution?.[String(star)] || 0}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="yr-admin-light min-h-screen bg-[#F2F3F5] flex items-center justify-center text-white text-sm font-bold">
        جاري تحميل لوحة المالك...
      </div>
    );
  }

  if (accessStatus === 'unauthenticated') {
    return (
      <div className="yr-admin-light min-h-screen bg-[#EBEBEB] text-[#333333] flex flex-col items-center justify-center p-6 text-center space-y-4" dir="rtl">
        <Building2 size={34} className="text-[#3483FA]" />
        <p className="text-base font-black">يجب تسجيل الدخول أولاً</p>
        <p className="text-xs text-[#666666]">لوحة إدارة المنشأة متاحة فقط لمالك المنشأة المسجل أو الإدارة المعتمدة</p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/account')}
            className="px-5 py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black cursor-pointer"
          >
            تسجيل الدخول
          </button>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-full bg-[#3483FA] border border-[#3483FA] text-white text-xs font-bold cursor-pointer"
          >
            العودة للرئيسية
          </button>
        </div>
      </div>
    );
  }

  if (accessStatus === 'forbidden') {
    return (
      <div className="yr-admin-light min-h-screen bg-[#EBEBEB] text-[#333333] flex flex-col items-center justify-center p-6 text-center space-y-4" dir="rtl">
        <Building2 size={34} className="text-rose-400" />
        <p className="text-base font-black">غير مصرح لك بالوصول إلى هذه المنشأة</p>
        <p className="text-xs text-[#666666]">لا تملك صلاحية ملكية أو تفويض إدارة لهذه الصفحة</p>
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black cursor-pointer"
        >
          العودة للرئيسية
        </button>
      </div>
    );
  }

  if (accessStatus !== 'allowed' || !businessData.id) {
    return (
      <div className="yr-admin-light min-h-screen bg-[#EBEBEB] text-[#333333] flex flex-col items-center justify-center p-6 text-center space-y-4" dir="rtl">
        <Building2 size={34} className="text-[#3483FA]" />
        <p className="text-base font-black">لم يتم العثور على المنشأة المطلوبة</p>
        <p className="text-xs text-[#666666]">تأكد من تسجيل الدخول بحساب المالك أو صحة رابط المنشأة</p>
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black cursor-pointer"
        >
          العودة للرئيسية
        </button>
      </div>
    );
  }

  const renderReviewsList = (items: Review[]) => (
    <div className="divide-y divide-[#2F3336]/50">
      {items.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#666666]">لا توجد تقييمات في هذا التصنيف حالياً</div>
      ) : (
        items.map((rev) => (
          <div key={rev.id} className="py-2.5 hover:bg-white/[0.02] transition">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => rev.user_id && navigate(`/account?id=${rev.user_id}`)}
                className="shrink-0 cursor-pointer hover:opacity-85 transition"
                title={rev.user_name || 'عرض الحساب'}
              >
                {rev.user_avatar ? (
                  <img src={rev.user_avatar} alt="" className="w-7 h-7 rounded-full object-cover border border-white/10" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#16181C] flex items-center justify-center font-bold text-[10px] text-white">
                    {(rev.user_name || 'م').charAt(0)}
                  </div>
                )}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div
                    onClick={() => rev.user_id && navigate(`/account?id=${rev.user_id}`)}
                    className="flex items-center gap-1.5 min-w-0 flex-wrap cursor-pointer hover:opacity-85"
                  >
                    <span className="font-bold text-xs text-[#333333] truncate max-w-[130px]">
                      {rev.user_name || 'مستخدم'}
                    </span>
                    <span className="text-[11.5px] text-[#666666] truncate max-w-[95px]" dir="ltr">
                      @{((rev.user_name || 'user').replace(/\s+/g, '')).toLowerCase()}
                    </span>
                    <span className="text-[11px] text-[#666666]">
                      · {new Date(rev.created_at).toLocaleDateString('ar-YE')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {rev.user_id && rev.user_id !== currentUser?.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!currentUser?.id || !rev.user_id) return;
                          const nowBlocked = await toggleBlockUser(currentUser.id, rev.user_id, {
                            scope: 'business',
                            businessId: businessData.id,
                          });
                          setExtraCounts((p: any) => ({
                            ...p,
                            blocks: Math.max(0, Number(p.blocks || 0) + (nowBlocked ? 1 : -1)),
                          }));
                        }}
                        className="text-[#666666] hover:text-amber-400 p-1 rounded-full transition cursor-pointer"
                        title="حظر الحساب من المنشأة"
                      >
                        <Ban size={13} />
                      </button>
                    )}
                    <button
                      onClick={() =>
                        setReportTarget({
                          name: rev.user_name || 'مستخدم',
                          context: `تقييم (${rev.id}): ${rev.comment || ''}`,
                        })
                      }
                      className="text-[#666666] hover:text-rose-400 p-1 rounded-full transition cursor-pointer"
                      title="إبلاغ عن التقييم"
                    >
                      <Flag size={13} />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 mt-0.5">
                  <RatingStars rating={Number(rev.stars) || 0} size={10} emptyColorClass="text-zinc-700" />
                  <span className="text-[11px] text-[#666666] tabular-nums">{Number(rev.stars || 0).toFixed(1)}</span>
                </div>

                <p className="text-xs text-[#D6D9DB] mt-1 leading-snug line-clamp-2">
                  {rev.comment || 'تقييم بدون تعليق'}
                </p>

                {rev.owner_reply ? (
                  <div className="mt-1.5 pr-2.5 border-r border-emerald-500/40">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#333333] font-bold">
                      <span>رد المنشأة</span>
                      <span className="text-[#666666] font-normal">
                        · {rev.owner_reply_at ? new Date(rev.owner_reply_at).toLocaleDateString('ar-YE') : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] mt-0.5 leading-snug">{rev.owner_reply}</p>
                  </div>
                ) : (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={replyInput[rev.id] || ''}
                      onChange={(e) => setReplyInput((p) => ({ ...p, [rev.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && replyInput[rev.id]?.trim()) {
                          e.preventDefault();
                          handleOwnerReply(rev.id);
                        }
                      }}
                      placeholder="اكتب ردك المختصر..."
                      className="flex-1 bg-[#16181C] border border-white/[0.08] rounded-full px-3 py-1 text-[11px] text-white placeholder-[#71767B] focus:outline-none focus:border-white/40"
                    />
                    <button
                      onClick={() => handleOwnerReply(rev.id)}
                      disabled={!replyInput[rev.id]?.trim() || submittingReply !== null}
                      className="px-4 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs disabled:opacity-35 transition cursor-pointer shrink-0"
                    >
                      {submittingReply === rev.id ? '...' : 'رد'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );

  useEffect(() => {
    if (businessData?.category_id) {
      fetchCategoryPolicy(businessData.category_id).then(setCategoryPolicy).catch(() => {});
    }
  }, [businessData?.category_id]);

  const realBannerAds = ownerPublishedAds.filter((a) => (a.ad_kind || a.data?.adKind) !== 'sponsor');
  const realSponsorAds = ownerPublishedAds.filter((a) => (a.ad_kind || a.data?.adKind) === 'sponsor');
  const bannerAdsCount = Math.max(realBannerAds.length, myAdOrders.filter((o) => o.ad_type === 'banner').length);
  const sponsorAdsCount = Math.max(realSponsorAds.length, myAdOrders.filter((o) => o.ad_type === 'sponsor').length);
  const featuredAdsCount = Math.max(
    ownerPhoneAds.length,
    myAdOrders.filter((o) => o.ad_type === 'phone_feed' || (o.ad_type as any) === 'featured' || (o.ad_type as any) === 'promoted').length
  );
  const activeSubsCount = myAdOrders.filter((o) => o.status === 'active').length;

  const quickActions = [
    ...(categoryPolicy.supports_products
      ? [{
          id: 'products',
          label: 'المنتجات والمخزون',
          icon: Smartphone,
          badgeCount: 0,
          onClick: () => setActiveTab('products'),
        }]
      : []),
    ...(categoryPolicy.supports_services || categoryPolicy.supports_routes
      ? [{
          id: 'services',
          label: categoryPolicy.supports_routes ? 'الخدمات والمسارات' : 'الخدمات والأنشطة',
          icon: Sparkles,
          badgeCount: 0,
          onClick: () => setActiveTab('services'),
        }]
      : []),
    ...(categoryPolicy.supports_offers
      ? [{
          id: 'offers',
          label: 'العروض الترويجية',
          icon: BadgePercent,
          badgeCount: 0,
          onClick: () => setActiveTab('offers'),
        }]
      : []),
    {
      id: 'notifications',
      label: 'الإشعارات',
      icon: Bell,
      badgeCount: extraCounts.unreadNotifs,
      onClick: () =>
        navigate(
          `/notifications?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(
            businessData.name || ''
          )}`
        ),
    },
    {
      id: 'badge',
      label: 'التوثيق',
      icon: Crown,
      badgeCount: 0,
      onClick: () =>
        navigate(
          `/premium?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(
            businessData.name || ''
          )}`
        ),
    },
    {
      id: 'competitors',
      label: 'أدائي والمنافسون',
      icon: Trophy,
      badgeCount: 0,
      onClick: () => setActiveTab('competitors'),
    },
    {
      id: 'ads',
      label: 'الإعلانات',
      icon: Megaphone,
      badgeCount: 0,
      onClick: () => setActiveTab('ads'),
    },
    {
      id: 'payments',
      label: 'المدفوعات',
      icon: CreditCard,
      badgeCount: 0,
      onClick: () =>
        navigate(
          `/my-payments?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(
            businessData.name || ''
          )}`
        ),
    },
    {
      id: 'support',
      label: 'الدعم',
      icon: MessageCircle,
      badgeCount: 0,
      onClick: openSupportPage,
    },
    {
      id: 'reports',
      label: 'البلاغات والحظر',
      icon: Flag,
      badgeCount: 0,
      onClick: () => openReportsPage('reports'),
    },
  ];

  return (
    <div className="yr-admin-light min-h-screen bg-[#EBEBEB] text-[#333333] flex flex-col pb-20" dir="rtl">
      {/* إظهار الهيدر في الصفحة الرئيسية فقط وإخفاؤه في الصفحات الفرعية */}
      {(activeTab === 'overview' || activeTab === 'stats') && (
        <header className="sticky top-0 z-30 bg-[#FFE600] border-b border-[#E5D000] shadow-xs">
          <div className="max-w-3xl mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => {
                  if (window.history.length > 1) {
                    navigate(-1);
                  } else {
                    navigate(publicBusinessPath, {
                      state: { businessCache: toBusinessRecordState(), isOwner: true },
                    });
                  }
                }}
                className="w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#333333] flex items-center justify-center shrink-0 transition cursor-pointer"
                title="رجوع"
              >
                <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
              <h1 className="text-[15px] font-black text-[#333333] truncate">
                {isAdminPreview ? 'معاينة إدارية إشرافية' : 'إدارة المنشأة والإحصائيات'}
              </h1>
            </div>
            <button
              onClick={() => navigate(publicBusinessPath)}
              className="px-3 py-1.5 rounded-full border border-[#CCCCCC] bg-white hover:bg-[#F5F5F5] text-[#333333] text-xs font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
            >
              <ExternalLink size={12} />
              <span>صفحة المنشأة</span>
            </button>
          </div>
        </header>
      )}

      <main className={`flex-1 max-w-3xl w-full mx-auto ${activeTab === 'products' ? 'px-0 sm:px-3.5' : 'px-3.5'}`}>
        {activeTab === 'overview' && (
          <>
            {/* ملف المنشأة بشكل X مسطح بدون بطاقة */}
            <div className="py-4 border-b border-[#E5E5E5] space-y-3.5">
              <div className="flex items-center gap-3 min-w-0">
                {businessData.logo_url ? (
                  <img
                    src={businessData.logo_url}
                    alt={businessData.name}
                    className="w-13 h-13 w-[52px] h-[52px] rounded-full object-cover shrink-0 border border-[#E5E5E5]"
                  />
                ) : (
                  <div className="w-[52px] h-[52px] rounded-full bg-[#E3EDFB] flex items-center justify-center text-[#3483FA] font-black text-lg shrink-0">
                    {(businessData.name || 'م').charAt(0)}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h2 className="text-[15px] font-black text-[#333333] truncate">{businessData.name}</h2>
                    {businessData.is_verified && (
                      <VerifiedBadge
                        type={(businessData.badge_type && businessData.badge_type !== 'none' ? businessData.badge_type : 'gold') as any}
                        size={15}
                        className="shrink-0"
                      />
                    )}
                  </div>
                  {businessData.slug && (
                    <p className="text-xs text-[#666666] truncate" dir="ltr" style={{ textAlign: 'right' }}>
                      @{businessData.slug}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 text-xs pt-0.5">
                    <RatingStars rating={Number(statsData?.avg_rating ?? businessData.rating ?? 0)} size={12} />
                    <span className="font-bold text-white tabular-nums">
                      {Number(statsData?.avg_rating ?? businessData.rating ?? 0).toFixed(1)}
                    </span>
                    <span className="text-[#666666]">
                      ({statsData?.total_reviews ?? reviewsList.length} تقييم)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate(editBusinessPath, { state: { businessCache: toBusinessRecordState(), isOwner: true, openEdit: true } })}
                  className="flex-1 py-2 px-3 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Edit3 size={13} />
                  <span>تعديل صفحة المنشأة</span>
                </button>
                <button
                  onClick={() => navigate(publicBusinessPath)}
                  className="flex-1 py-2 px-3 rounded-full bg-white border border-[#CCCCCC] hover:bg-[#F5F5F5] text-xs font-bold text-[#333333] flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Eye size={13} />
                  <span>عرض كزائر</span>
                </button>
              </div>
            </div>

            {/* شريط الأيقونات الأفقي الأنيق فوق الإحصائيات */}
            <div className="py-3.5 border-b border-[#E5E5E5]">
              <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={act.onClick}
                      className="flex flex-col items-center gap-1.5 min-w-[54px] shrink-0 group cursor-pointer"
                    >
                      <div className="relative w-11 h-11 rounded-full bg-white border border-[#E5E5E5] group-hover:bg-[#3483FA] group-hover:text-white text-[#333333] shadow-2xs flex items-center justify-center transition">
                        <Icon size={18} strokeWidth={1.8} />
                        {act.badgeCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-black flex items-center justify-center">
                            {act.badgeCount > 99 ? '99+' : act.badgeCount}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-[#333333] whitespace-nowrap">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {(activeTab === 'overview' || activeTab === 'stats') && (
          <div className="py-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-black flex items-center gap-2 text-[#333333]">
                <TrendingUp size={16} className="text-[#3483FA]" />
                <span>الإحصائيات والتحليلات</span>
              </h2>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { label: 'اليوم', days: 1 },
                  { label: '7 أيام', days: 7 },
                  { label: '30 يوم', days: 30 },
                  { label: '3 أشهر', days: 90 },
                  { label: '12 شهر', days: 365 },
                ].map((p) => (
                  <button
                    key={p.days}
                    onClick={() => setStatsPeriod(p.days)}
                    className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                      statsPeriod === p.days
                        ? 'bg-[#3483FA] text-white font-black'
                        : 'text-[#666666] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingStats ? (
              <div className="text-center text-[#666666] py-10 text-xs">جاري تحميل الإحصائيات...</div>
            ) : (
              <>
                {/* بطاقات صغيرة متناسقة لكل الإحصائيات بحدود رفيعة وهادئة */}
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white border border-[#E5E5E5] shadow-2xs px-2.5 py-2 text-right">
                      <p className="text-[10.5px] text-[#666666] truncate">مشاهدات الصفحة</p>
                      <p className="text-base font-black text-sky-400 tabular-nums mt-0.5">
                        {Number(statsData?.page_views ?? businessData.views_count ?? 0).toLocaleString('en-US')}
                      </p>
                      <p className="text-[9.5px] text-[#666666] truncate">زيارات الصفحة</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reviews')}
                      className="rounded-xl bg-white border border-[#E5E5E5] hover:border-[#3483FA]/40 shadow-2xs px-2.5 py-2 text-right transition cursor-pointer"
                    >
                      <p className="text-[10.5px] text-[#666666] truncate">إجمالي التقييمات</p>
                      <p className="text-base font-black text-[#3483FA] tabular-nums mt-0.5">
                        {Number(statsData?.total_reviews ?? reviewsList.length).toLocaleString('en-US')}
                      </p>
                      <p className="text-[9.5px] text-[#666666] tabular-nums truncate">
                        جديدة: {Number(statsData?.new_reviews ?? 0).toLocaleString('en-US')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ads')}
                      className="rounded-xl bg-white border border-[#E5E5E5] hover:border-[#3483FA]/40 shadow-2xs px-2.5 py-2 text-right transition cursor-pointer"
                    >
                      <p className="text-[10.5px] text-[#666666] truncate">الاشتراكات</p>
                      <p className="text-base font-black text-emerald-400 tabular-nums mt-0.5">
                        {activeSubsCount.toLocaleString('en-US')}
                      </p>
                      <p className="text-[9.5px] text-[#666666] truncate">
                        {businessData.is_verified ? 'موثقة' : 'إدارة الباقات'}
                      </p>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <StatRowItem label="مشاهدات الإعلانات" value={statsData?.ad_views ?? 0} colorClass="text-amber-400" compact onClick={() => setAdsInsightModalFilter('all')} />
                    <StatRowItem label="مشاهدات المنشورات" value={statsData?.post_views ?? 0} colorClass="text-cyan-400" compact />
                    <StatRowItem label="إجمالي المشاهدات" value={statsData?.views ?? businessData.views_count ?? 0} colorClass="text-sky-400" compact />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <StatRowItem label="نقر الواتساب" value={statsData?.whatsapp_clicks ?? businessData.whatsapp_clicks ?? 0} colorClass="text-emerald-400" compact />
                    <StatRowItem label="نقر اتصال" value={statsData?.phone_clicks ?? businessData.call_clicks ?? 0} colorClass="text-sky-400" compact />
                    <StatRowItem label="زيارات الموقع" value={statsData?.website_clicks ?? businessData.website_clicks ?? 0} colorClass="text-violet-400" compact />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <StatRowItem label="الأصناف / المنتجات" value={ownerStoreStats.products} colorClass="text-[#3483FA]" compact onClick={() => setActiveTab('products')} />
                    <StatRowItem label="العروض النشطة" value={ownerStoreStats.offers} colorClass="text-emerald-400" compact onClick={() => setActiveTab('products')} />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <StatRowItem label="إعلان بانر" value={bannerAdsCount} colorClass="text-amber-400" compact onClick={() => setAdsInsightModalFilter('banner')} />
                    <StatRowItem label="إعلان راعي" value={sponsorAdsCount} colorClass="text-cyan-400" compact onClick={() => setAdsInsightModalFilter('sponsor')} />
                    <StatRowItem label="إعلان مميز" value={featuredAdsCount} colorClass="text-fuchsia-400" compact onClick={() => setAdsInsightModalFilter('featured')} />
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <StatRowItem label="زوار مميزون" value={statsData?.unique_views ?? 0} colorClass="text-white" compact />
                    <StatRowItem
                      label="بدون رد"
                      value={statsData?.unanswered_reviews ?? unansweredCount}
                      colorClass="text-amber-400"
                      compact
                      onClick={() => {
                        setReviewFilter('unanswered');
                        setActiveTab('reviews');
                      }}
                    />
                    <StatRowItem
                      label="تم الرد"
                      value={statsData?.answered_reviews ?? answeredCount}
                      colorClass="text-emerald-400"
                      compact
                      onClick={() => {
                        setReviewFilter('answered');
                        setActiveTab('reviews');
                      }}
                    />
                    <StatRowItem
                      label="توثيق الشارة"
                      value={extraCounts.badgeVerified}
                      colorClass="text-[#3483FA]"
                      compact
                      badge={
                        businessData.is_verified ? (
                          <VerifiedBadge
                            type={(businessData.badge_type && businessData.badge_type !== 'none' ? businessData.badge_type : 'gold') as any}
                            size={13}
                          />
                        ) : undefined
                      }
                      onClick={() =>
                        navigate(`/premium?scope=business&businessId=${businessData.id}&businessName=${encodeURIComponent(businessData.name || '')}`)
                      }
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <StatRowItem label="رسائل الدعم" value={extraCounts.support} colorClass="text-sky-400" compact onClick={openSupportPage} />
                    <StatRowItem
                      label="البلاغات"
                      value={extraCounts.reports}
                      colorClass="text-rose-400"
                      compact
                      onClick={() => openReportsPage('reports')}
                    />
                    <StatRowItem
                      label="الحظر"
                      value={extraCounts.blocks || 0}
                      colorClass="text-amber-400"
                      compact
                      onClick={() => openReportsPage('blocks')}
                    />
                  </div>
                </div>

                {/* قائمة أحدث تقييمات العملاء بتصميم X المسطح */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black flex items-center gap-2 text-[#333333]">
                      <MessageSquare size={15} />
                      <span>أحدث تقييمات العملاء ({reviewsList.length})</span>
                    </h3>
                    {activeTab === 'overview' && reviewsList.length > 3 && (
                      <button
                        onClick={() => setActiveTab('reviews')}
                        className="text-xs font-bold text-white hover:underline cursor-pointer"
                      >
                        عرض الكل
                      </button>
                    )}
                  </div>
                  {renderReviewsList(activeTab === 'overview' ? reviewsList.slice(0, 5) : reviewsList)}
                </div>

                {/* الرسوم البيانية بدون بطاقات */}
                {statsData && (
                  <div className="space-y-3 pt-2">
                    <div className="rounded-2xl bg-white border border-[#E5E5E5] shadow-2xs p-3.5">
                      <h3 className="text-xs font-black text-white mb-2">توزيع التقييمات</h3>
                      <DonutChart
                        distribution={statsData.rating_distribution || {}}
                        total={statsData.total_reviews || reviewsList.length}
                      />
                    </div>
                    <div className="rounded-2xl bg-white border border-[#E5E5E5] shadow-2xs p-3.5">
                      <h3 className="text-xs font-black text-white mb-2">تطور الزيارات</h3>
                      <LineChart data={statsData.views_trend || []} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* تبويب التقييمات والردود */}
        {activeTab === 'reviews' && (
          <div className="py-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-[#E5E5E5]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#333333] flex items-center justify-center shrink-0 transition cursor-pointer"
                  title="رجوع"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>
                <h2 className="text-sm font-black text-white">إدارة التقييمات والردود</h2>
              </div>
              <div className="flex gap-1.5">
                {[
                  { id: 'all', label: `الكل (${reviewsList.length})` },
                  { id: 'unanswered', label: `بانتظار الرد (${unansweredCount})` },
                  { id: 'answered', label: `تم الرد (${answeredCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setReviewFilter(f.id as any)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      reviewFilter === f.id
                        ? 'bg-[#3483FA] text-white font-black'
                        : 'text-[#666666] hover:text-white border border-[#E5E5E5]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {renderReviewsList(filteredReviews)}
          </div>
        )}

        {/* تبويب الإعلانات بأسلوب X الصافي */}
        {activeTab === 'services' && (
          <div className="py-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 transition"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>
                <div>
                  <h2 className="text-sm font-black text-slate-900">
                    {categoryPolicy.supports_routes ? 'إدارة الخدمات ومسارات النقل' : 'إدارة خدمات المنشأة'}
                  </h2>
                  <p className="text-[11px] text-slate-500">مرتبطة تلقائياً بصفحة المنشأة ودليلها</p>
                </div>
              </div>
            </div>
            <OwnerServicesAndRoutesTab
              businessId={businessData.id}
              categoryId={businessData.category_id}
              policy={categoryPolicy}
              commercialProfile={businessData.commercial_profile}
            />
          </div>
        )}

        {activeTab === 'offers' && (
          <div className="py-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 transition"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>
                <div>
                  <h2 className="text-sm font-black text-slate-900">إدارة العروض الترويجية</h2>
                  <p className="text-[11px] text-slate-500">عروض عامة، عروض خدمات، وعروض منتجات</p>
                </div>
              </div>
            </div>
            <OwnerOffersManagerTab businessId={businessData.id} />
            <div className="pt-2 border-t border-[#E5E5E5]">
              <h3 className="text-sm font-black text-[#333333] mb-3">الكوبونات والشحن وطلبات التسعير والفيديوهات</h3>
              <OwnerCommerceToolsTab businessId={businessData.id} />
            </div>
          </div>
        )}

        {activeTab === 'products' && (
          <OwnerMarketProductsTab
            businessData={businessData}
            onBack={() => setActiveTab('overview')}
            onOpenAdsSubscriptionTab={() => setActiveTab('ads')}
          />
        )}

        {activeTab === 'competitors' && (
          <OwnerCompetitorsTab
            businessData={businessData}
            onNavigateTab={setActiveTab}
            onEditBusinessPage={() =>
              navigate(editBusinessPath, {
                state: { businessCache: toBusinessRecordState(), isOwner: true, openEdit: true },
              })
            }
          />
        )}

        {activeTab === 'ads' && (
          <div className="py-4 space-y-5">
            {/* رأس التبويب المسطح */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('overview')}
                  className="w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#333333] flex items-center justify-center shrink-0 transition cursor-pointer"
                  title="رجوع"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-black text-[#333333] truncate">إدارة الإعلانات</h2>
                  <p className="text-[11px] text-[#666666] truncate">اشتراكاتك النشطة وطلبات الترويج</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAdWizardType(null);
                  setIsAdWizardOpen(true);
                }}
                className="px-4 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black shrink-0 transition cursor-pointer"
              >
                + اشتراك جديد
              </button>
            </div>

            <OwnerCampaignMetricsBar orders={myAdOrders} />

            {/* صف مسطح لمعاينة المشاهدات الحقيقية بدون بطاقة */}
            {(myAdOrders.length > 0 || ownerPublishedAds.length > 0 || ownerPhoneAds.length > 0) && (
              <div className="pb-3 border-b border-[#E5E5E5] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#333333]">أداء إعلاناتك المنشورة</p>
                  <p className="text-[11px] text-[#666666] tabular-nums">
                    إجمالي المشاهدات:{' '}
                    <span className="text-white font-bold">
                      {Number(statsData?.ad_views ?? 0).toLocaleString('en-US')}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdsInsightModalFilter('all')}
                  className="px-3.5 py-1.5 rounded-full border border-[#2F3336] hover:bg-white/[0.06] text-white text-xs font-bold shrink-0 transition cursor-pointer"
                >
                  معاينة الإعلانات
                </button>
              </div>
            )}

            {/* أولاً: الاشتراكات الحالية */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-white">
                  اشتراكاتك الحالية ({myAdOrders.length})
                </h3>
                {activeSubsCount > 0 && (
                  <span className="text-[11px] font-bold text-emerald-400">
                    {activeSubsCount} نشط
                  </span>
                )}
              </div>

              {myAdOrders.length === 0 ? (
                <div className="py-8 text-center border-t border-b border-[#E5E5E5] space-y-1">
                  <p className="text-xs font-bold text-white">لا توجد اشتراكات إعلانية بعد</p>
                  <p className="text-[11px] text-[#666666]">اختر نوع الإعلان المناسب لنشاطك من القائمة بالأسفل</p>
                </div>
              ) : (
                <div className="divide-y divide-[#2F3336]/50 border-t border-b border-[#E5E5E5]">
                  {myAdOrders.map((ord) => {
                    const statusInfo = AD_STATUS_META[ord.status] || {
                      label: ord.status,
                      dotCls: 'bg-zinc-400',
                      textCls: 'text-zinc-400',
                    };
                    const typeLabel = AD_TYPE_LABELS[ord.ad_type] || 'إعلان';
                    const sectionName = AD_SECTION_LABELS[ord.section_id] || ord.section_id || 'عام';
                    const quota = Number(ord.post_quota || 0);
                    const remaining = Number(ord.remaining_posts || 0);
                    const insightTarget =
                      ord.ad_type === 'phone_feed' ? 'featured' : ord.ad_type === 'sponsor' ? 'sponsor' : 'banner';

                    return (
                      <div key={ord.id} className="py-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="text-[13px] font-black text-white">
                              {ord.package_name_snapshot}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#16181C] text-[#333333] text-[10px] font-bold">
                              {typeLabel}
                            </span>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0 ${statusInfo.textCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotCls}`} />
                            <span>{statusInfo.label}</span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-[#666666]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{sectionName}</span>
                            <span>·</span>
                            <span className="text-[#333333] font-bold tabular-nums">
                              {ord.is_free_order
                                ? 'مجاني'
                                : `${Number(ord.final_price || 0).toLocaleString('en-US')} ${formatAdCurrency(ord.currency)}`}
                            </span>
                            {ord.ad_type === 'phone_feed' && ord.status === 'active' && quota > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-[#333333] tabular-nums">
                                  المتبقي: <strong className="text-white">{remaining}</strong> من {quota}
                                </span>
                              </>
                            )}
                          </div>
                          {ord.ends_at && (
                            <span className="text-[11px] text-[#666666]">
                              ينتهي: {new Date(ord.ends_at).toLocaleDateString('ar-YE')}
                            </span>
                          )}
                        </div>

                        <div className="pt-0.5 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setAdsInsightModalFilter(insightTarget)}
                            className="text-[11px] font-bold text-[#333333] hover:text-white hover:underline flex items-center gap-1 transition cursor-pointer"
                          >
                            <Eye size={12} />
                            <span>عرض الإعلان والمشاهدات</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ثانياً: طلب اشتراك جديد */}
            <div className="space-y-2 pt-1">
              <div className="space-y-0.5">
                <h3 className="text-xs font-black text-white">طلب اشتراك إعلاني جديد</h3>
                <p className="text-[11px] text-[#666666]">
                  اختر نوع الإعلان المناسب لنشاطك في الأسواق أو أقسام المجتمع
                </p>
              </div>

              <div className="divide-y divide-[#2F3336]/50 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => {
                    setAdWizardType('phone_feed');
                    setIsAdWizardOpen(true);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.02] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#16181C] text-white flex items-center justify-center shrink-0">
                      <Smartphone size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white">إعلانات الأسواق (VIP · ممول · مميز)</p>
                      <p className="text-[11px] text-[#666666]">منشورات جاهزة لأسواق الهاتف والطاقة والسيارات</p>
                    </div>
                  </div>
                  <span className="px-3.5 py-1 rounded-full border border-[#2F3336] text-white text-[11px] font-bold shrink-0">
                    اختر
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdWizardType('sponsor');
                    setIsAdWizardOpen(true);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.02] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#16181C] text-white flex items-center justify-center shrink-0">
                      <Sparkles size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white">إعلان الراعي</p>
                      <p className="text-[11px] text-[#666666]">ظهور شعارك في أي سوق أو تبويب بالمجتمع</p>
                    </div>
                  </div>
                  <span className="px-3.5 py-1 rounded-full border border-[#2F3336] text-white text-[11px] font-bold shrink-0">
                    اختر
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdWizardType('banner');
                    setIsAdWizardOpen(true);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.02] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#16181C] text-white flex items-center justify-center shrink-0">
                      <ImageIcon size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-white">إعلان البانر</p>
                      <p className="text-[11px] text-[#666666]">مساحة مصورة تظهر في جميع أقسام المجتمع</p>
                    </div>
                  </div>
                  <span className="px-3.5 py-1 rounded-full border border-[#2F3336] text-white text-[11px] font-bold shrink-0">
                    اختر
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <AdSubscriptionWizardModal
        isOpen={isAdWizardOpen}
        onClose={() => setIsAdWizardOpen(false)}
        initialAdType={adWizardType}
        businessId={businessData.id}
        onOrderSubmitted={(newOrder) => {
          setMyAdOrders((prev) => [newOrder, ...prev]);
        }}
      />


      {/* نافذة عرض إعلانات المالك الفعلية كما تظهر للمستخدمين مع المشاهدات والنقرات الحقيقية */}
      {adsInsightModalFilter !== null && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAdsInsightModalFilter(null)}
        >
          <div
            className="w-full max-w-xl max-h-[88vh] bg-white border border-[#E5E5E5] text-[#333333] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="px-4 py-3 border-b border-[#E5E5E5] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">إعلاناتك ومشاهداتها الحقيقية</h3>
                <p className="text-[11px] text-[#666666] tabular-nums">
                  إجمالي مشاهدات الإعلانات: {Number(statsData?.ad_views ?? 0).toLocaleString('en-US')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdsInsightModalFilter(null)}
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-white flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <div className="px-4 py-2 border-b border-[#E5E5E5] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'banner', label: `بانر (${realBannerAds.length})` },
                { id: 'sponsor', label: `راعي (${realSponsorAds.length})` },
                { id: 'featured', label: `مميز (${ownerPhoneAds.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdsInsightModalFilter(t.id as any)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    adsInsightModalFilter === t.id
                      ? 'bg-[#3483FA] text-white font-black'
                      : 'text-[#666666] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#2F3336]/50 px-4">
              {(adsInsightModalFilter === 'all' || adsInsightModalFilter === 'banner' || adsInsightModalFilter === 'sponsor') &&
                ownerPublishedAds
                  .filter((a) => {
                    const kind = (a.ad_kind || a.data?.adKind) === 'sponsor' ? 'sponsor' : 'banner';
                    return adsInsightModalFilter === 'all' || adsInsightModalFilter === kind;
                  })
                  .map((ad) => {
                    const d = ad.data || {};
                    const isSponsor = (ad.ad_kind || d.adKind) === 'sponsor';
                    const mediaUrl = d.mediaUrl || d.media_url || d.image_url || '';
                    const isVideo = d.mediaType === 'video' || String(mediaUrl).endsWith('.mp4');
                    const headline = d.headline || d.title || d.advertiserName || businessData.name || 'إعلان';
                    const desc = d.description || '';
                    const cta = d.ctaText || 'زيارة الصفحة';
                    const realViews = Number(ad.views ?? d.views ?? 0);
                    const realClicks = Number(ad.clicks ?? d.clicks ?? 0);

                    return (
                      <div key={ad.id} className="py-4 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-white">
                            {isSponsor ? 'إعلان راعي (Sponsor)' : 'إعلان بانر (Banner)'}
                          </span>
                          <span className={ad.status === 'active' ? 'text-emerald-400 font-bold' : 'text-[#666666]'}>
                            {ad.status === 'active' ? 'نشط' : ad.status || 'متوقف'}
                          </span>
                        </div>

                        <div
                          className="relative w-full overflow-hidden rounded-xl border border-[#E5E5E5]"
                          style={{ backgroundColor: d.bgColor || '#090E1A', minHeight: '96px' }}
                        >
                          {mediaUrl && (
                            isVideo ? (
                              <video src={mediaUrl} muted playsInline className="w-full h-32 object-cover" />
                            ) : (
                              <img src={mediaUrl} alt={headline} className="w-full h-32 object-cover" />
                            )
                          )}
                          <div className={`${mediaUrl ? 'absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent' : ''} p-3 flex flex-col justify-end gap-1`}>
                            {isSponsor && d.sponsorTag && (
                              <span className="self-start px-2 py-0.5 rounded-full bg-white/15 text-[#3483FA] text-[9px] font-bold">
                                {d.sponsorTag}
                              </span>
                            )}
                            <p className="text-xs font-black text-white truncate">{headline}</p>
                            {desc && <p className="text-[11px] text-zinc-200 line-clamp-1">{desc}</p>}
                            <span
                              className="self-start mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                              style={{ backgroundColor: d.btnBgColor || '#FFFFFF', color: d.btnTextColor || '#000000' }}
                            >
                              {cta}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <div className="flex items-center gap-4">
                            <span className="text-[#666666]">
                              المشاهدات: <strong className="text-sky-400 tabular-nums">{realViews.toLocaleString('en-US')}</strong>
                            </span>
                            <span className="text-[#666666]">
                              النقرات: <strong className="text-emerald-400 tabular-nums">{realClicks.toLocaleString('en-US')}</strong>
                            </span>
                          </div>
                          {(ad.end_date || d.endDate) && (
                            <span className="text-[11px] text-[#666666]">
                              ينتهي: {ad.end_date || d.endDate}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

              {(adsInsightModalFilter === 'all' || adsInsightModalFilter === 'featured') &&
                ownerPhoneAds.map((pa) => {
                  const payload = pa.item_payload || {};
                  const img =
                    pa.image_url ||
                    (Array.isArray(pa.images) && pa.images[0]) ||
                    (Array.isArray(payload.images) && payload.images[0]) ||
                    payload.mediaUrl ||
                    '';
                  const title =
                    pa.title || payload.name || payload.headline || pa.device_name || pa.model || 'إعلان منشور';
                  const priceVal = pa.price ?? payload.price;
                  const currencyVal = formatAdCurrency(pa.currency || payload.currency);
                  const descVal = pa.description || payload.description || payload.headline || '';
                  const tierVal = pa._adTier || pa.ad_tier || payload.adTier || 'basic';
                  const tierLabel = tierVal === 'vip' ? 'VIP مثبت' : tierVal === 'pro' ? 'إعلان ممول' : tierVal === 'free' ? 'منشور مجاني' : 'إعلان مميز';
                  const marketLabel = pa._marketLabel || 'سوق الهاتف';
                  const isActive = pa.status === 'active' && !pa.is_hidden;
                  const statusLabel = isActive ? 'نشط' : pa.status === 'hidden' || pa.is_hidden ? 'مخفي' : pa.status === 'expired' ? 'منتهي' : 'متوقف';
                  const realViews = Number(pa.views_count || 0);
                  const realLikes = Number(pa.likes_count || 0);
                  return (
                    <div key={pa.id} className="py-4 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-bold text-white truncate">
                          {tierLabel} · {marketLabel}
                        </span>
                        <span className={isActive ? 'text-emerald-400 font-bold shrink-0' : 'text-[#666666] shrink-0'}>
                          {statusLabel}
                        </span>
                      </div>
                      <div className="flex items-start gap-3 p-2.5 rounded-xl border border-[#E5E5E5] bg-[#080808]">
                        {img ? (
                          <img src={img} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-[#E3EDFB] flex items-center justify-center text-[#3483FA] shrink-0">
                            <Smartphone size={20} />
                          </div>
                        )}
                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="text-xs font-black text-white truncate">
                            {title}
                          </p>
                          {Number(priceVal) > 0 && (
                            <p className="text-xs font-bold text-[#3483FA] tabular-nums">
                              {Number(priceVal).toLocaleString('en-US')} {currencyVal}
                            </p>
                          )}
                          {descVal && (
                            <p className="text-[11px] text-[#666666] line-clamp-2">{descVal}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-[#666666]">
                          المشاهدات: <strong className="text-sky-400 tabular-nums">{realViews.toLocaleString('en-US')}</strong>
                        </span>
                        <span className="text-[#666666]">
                          الإعجابات: <strong className="text-rose-400 tabular-nums">{realLikes.toLocaleString('en-US')}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}

              {ownerPublishedAds.length === 0 && ownerPhoneAds.length === 0 && (
                <div className="py-12 text-center space-y-2">
                  <p className="text-xs font-bold text-white">لا توجد إعلانات منشورة ومفعلة لهذه المنشأة بعد</p>
                  <p className="text-[11px] text-[#666666]">
                    {myAdOrders.length > 0
                      ? `لديك ${myAdOrders.length} طلب اشتراك إعلاني — بمجرد تفعيله ستظهر مشاهداته الحقيقية هنا.`
                      : 'ابدأ بإنشاء اشتراك إعلاني من قسم الإعلانات لتظهر مشاهداتك ونقراتك هنا.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAdsInsightModalFilter(null);
                      setActiveTab('ads');
                    }}
                    className="mt-2 px-4 py-1.5 rounded-full bg-[#3483FA] text-white text-xs font-black cursor-pointer"
                  >
                    الذهاب للإعلانات
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {reportTarget && (
        <ReportPage
          onClose={() => setReportTarget(null)}
          onSubmit={handleSubmitReport}
          authorName={reportTarget.name}
          type="account"
        />
      )}
    </div>
  );
};

const StatRowItem: React.FC<{
  label: string;
  value: number;
  colorClass?: string;
  compact?: boolean;
  badge?: React.ReactNode;
  onClick?: () => void;
}> = ({ label, value, colorClass = 'text-white', compact, badge, onClick }) => {
  const inner = (
    <>
      <p className="text-[10.5px] text-[#666666] truncate">{label}</p>
      <div className="flex items-center gap-1.5 mt-0.5">
        <p className={`${compact ? 'text-base' : 'text-lg'} font-black tabular-nums ${colorClass}`}>
          {Number(value || 0).toLocaleString('en-US')}
        </p>
        {badge}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-xl bg-white border border-[#E5E5E5] hover:border-[#3483FA]/40 shadow-2xs px-2.5 py-2 text-right transition cursor-pointer"
      >
        {inner}
      </button>
    );
  }
  return (
    <div className="rounded-xl bg-white border border-[#E5E5E5] shadow-2xs px-2.5 py-2 text-right">
      {inner}
    </div>
  );
};
