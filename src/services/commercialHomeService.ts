import { supabase } from '../lib/supabase';
import { formatMarketPrice, isListingPromotionActive } from './marketplaceService';
import type { MarketListing, MarketOffer } from '../types/marketplace';

export const COMMERCIAL_HOME_CONFIG_KEY = 'commercial_home_config';

export interface CommercialHomeConfig {
  featuredBusinessIds: string[];
  autoIncludePaidSubscribers: boolean;
  showLatestBusinesses: boolean;
  showActivitiesSection: boolean;
  showReviewsSection: boolean;
}

export const DEFAULT_COMMERCIAL_HOME_CONFIG: CommercialHomeConfig = {
  featuredBusinessIds: [],
  autoIncludePaidSubscribers: true,
  showLatestBusinesses: true,
  showActivitiesSection: true,
  showReviewsSection: true,
};

export interface CommercialBusinessCard {
  id: string;
  name: string;
  slug?: string | null;
  categoryId?: string | null;
  categoryName: string;
  city: string;
  logoUrl: string;
  coverUrl: string;
  isVerified: boolean;
  badgeType: 'gold' | 'blue' | 'gray' | 'none';
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  isPaidSubscriber: boolean;
  viewsCount?: number;
  phone?: string | null;
  address?: string | null;
  mapUrl?: string | null;
  createdAt?: string;
}

export interface CommercialActivityGroup {
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  count: number;
  businesses: CommercialBusinessCard[];
}

export interface CommercialReviewHighlight {
  id: string;
  businessId: string;
  businessName: string;
  businessLogo: string;
  businessCategory: string;
  stars: number;
  comment: string;
  createdAt: string;
}

export interface CommercialHomeData {
  config: CommercialHomeConfig;
  featuredBusinesses: CommercialBusinessCard[];
  activityGroups: CommercialActivityGroup[];
  latestBusinesses: CommercialBusinessCard[];
  featuredProducts: MarketListing[];
  featuredServices: MarketListing[];
  featuredOffers: MarketOffer[];
  latestOffers: MarketOffer[];
  recentReviews: CommercialReviewHighlight[];
}

export async function fetchCommercialHomeConfig(): Promise<CommercialHomeConfig> {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', COMMERCIAL_HOME_CONFIG_KEY)
      .maybeSingle();
    if (!error && data?.value) {
      const parsed = JSON.parse(data.value);
      return {
        ...DEFAULT_COMMERCIAL_HOME_CONFIG,
        ...parsed,
        featuredBusinessIds: Array.isArray(parsed?.featuredBusinessIds)
          ? parsed.featuredBusinessIds.map(String)
          : [],
      };
    }
  } catch {}
  return { ...DEFAULT_COMMERCIAL_HOME_CONFIG };
}

export async function saveCommercialHomeConfig(config: CommercialHomeConfig): Promise<void> {
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: COMMERCIAL_HOME_CONFIG_KEY,
      value: JSON.stringify(config),
      description: 'إعدادات الصفحة الرئيسية التجارية والمنشآت المميزة',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) throw error;
}

export async function toggleFeaturedBusiness(businessId: string): Promise<{ featured: boolean; ids: string[] }> {
  const cfg = await fetchCommercialHomeConfig();
  const exists = cfg.featuredBusinessIds.includes(businessId);
  const nextIds = exists
    ? cfg.featuredBusinessIds.filter((id) => id !== businessId)
    : [businessId, ...cfg.featuredBusinessIds];
  await saveCommercialHomeConfig({ ...cfg, featuredBusinessIds: nextIds });
  return { featured: !exists, ids: nextIds };
}

function mapBusinessRow(
  row: any,
  catMap: Map<string, { name: string; slug: string }>,
  featuredSet: Set<string>,
  paidSet: Set<string>
): CommercialBusinessCard {
  const cat = row.category_id ? catMap.get(String(row.category_id)) : undefined;
  const rawBadge = String(row.badge_type || 'none').toLowerCase();
  const badgeType = (['gold', 'blue', 'gray'].includes(rawBadge) ? rawBadge : row.is_verified ? 'blue' : 'none') as
    | 'gold'
    | 'blue'
    | 'gray'
    | 'none';
  return {
    id: String(row.id),
    name: String(row.name || 'منشأة تجارية'),
    slug: row.slug || null,
    categoryId: row.category_id || null,
    categoryName: cat?.name || row.sub_category || 'نشاط تجاري',
    city: String(row.city || 'اليمن'),
    logoUrl: String(row.logo_url || ''),
    coverUrl: String(row.cover_url || ''),
    isVerified: Boolean(row.is_verified),
    badgeType,
    rating: Number(row.rating || 0),
    reviewCount: Number(row.review_count || 0),
    isFeatured: featuredSet.has(String(row.id)) || paidSet.has(String(row.id)),
    isPaidSubscriber: paidSet.has(String(row.id)),
    viewsCount: Number(row.views_count || 0),
    phone: row.phone || null,
    address: row.address || null,
    mapUrl: row.map_url || null,
    createdAt: row.created_at,
  };
}

export async function fetchCommercialHomeData(): Promise<CommercialHomeData> {
  const nowIso = new Date().toISOString();
  const [config, catsRes, bizRes, paidSubsRes, promoListingsRes, offersRes, reviewsRes] = await Promise.all([
    fetchCommercialHomeConfig(),
    supabase.from('categories').select('id, name, short_name, slug').order('sort_order', { ascending: true }),
    supabase
      .from('businesses')
      .select('id, name, slug, category_id, sub_category, city, address, phone, map_url, views_count, logo_url, cover_url, is_verified, badge_type, rating, review_count, is_active, is_hidden, status, created_at')
      .order('created_at', { ascending: false })
      .limit(120),
    supabase
      .from('ad_subscription_orders')
      .select('business_id, ends_at, status')
      .eq('status', 'active'),
    supabase
      .from('market_listings')
      .select('*, businesses (id, name, slug, logo_url, city, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden), market_catalog_products(*), market_departments(*)')
      .eq('publish_status', 'published')
      .eq('is_banned', false)
      .neq('ad_tier', 'free')
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('market_offers')
      .select('*, market_listings (*, market_catalog_products(*), market_departments(*)), businesses (id, name, slug, logo_url, city, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden)')
      .eq('status', 'active')
      .lte('starts_at', nowIso)
      .gt('ends_at', nowIso)
      .order('is_sponsored', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(24),
    supabase
      .from('reviews')
      .select('id, entity_id, stars, comment, is_hidden, created_at')
      .neq('is_hidden', true)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const catMap = new Map<string, { name: string; slug: string }>();
  for (const c of (catsRes.data || []) as any[]) {
    catMap.set(String(c.id), { name: String(c.short_name || c.name || 'نشاط'), slug: String(c.slug || '') });
  }

  const paidSet = new Set<string>();
  if (config.autoIncludePaidSubscribers) {
    for (const sub of (paidSubsRes.data || []) as any[]) {
      if (!sub.business_id) continue;
      if (!sub.ends_at || new Date(sub.ends_at).getTime() > Date.now()) {
        paidSet.add(String(sub.business_id));
      }
    }
  }
  const featuredSet = new Set<string>(config.featuredBusinessIds);

  const visibleBizRows = ((bizRes.data || []) as any[]).filter(
    (b) =>
      b.is_active !== false &&
      b.is_hidden !== true &&
      !['hidden', 'suspended', 'banned', 'rejected'].includes(String(b.status || '').toLowerCase())
  );

  const allBizCards = visibleBizRows.map((row) => mapBusinessRow(row, catMap, featuredSet, paidSet));
  const bizById = new Map(allBizCards.map((b) => [b.id, b]));

  // المنشآت المميزة (حسب ترتيب الإدارة أولاً ثم الاشتراكات المدفوعة النشطة)
  const featuredBusinesses: CommercialBusinessCard[] = [];
  const seenFeat = new Set<string>();
  for (const id of config.featuredBusinessIds) {
    const b = bizById.get(id);
    if (b && !seenFeat.has(b.id)) {
      featuredBusinesses.push(b);
      seenFeat.add(b.id);
    }
  }
  for (const b of allBizCards) {
    if (b.isPaidSubscriber && !seenFeat.has(b.id)) {
      featuredBusinesses.push(b);
      seenFeat.add(b.id);
    }
  }

  // منشآت حسب النشاط (أقسام حقيقية من categories بها منشآت)
  const groupsMap = new Map<string, CommercialActivityGroup>();
  for (const b of allBizCards) {
    const cId = b.categoryId || 'general';
    const cMeta = b.categoryId ? catMap.get(String(b.categoryId)) : undefined;
    const g = groupsMap.get(cId) || {
      categoryId: cId,
      categoryName: cMeta?.name || b.categoryName,
      categorySlug: cMeta?.slug || '',
      count: 0,
      businesses: [],
    };
    g.count += 1;
    if (g.businesses.length < 6) g.businesses.push(b);
    groupsMap.set(cId, g);
  }
  const activityGroups = Array.from(groupsMap.values())
    .filter((g) => g.businesses.length > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // المنتجات والخدمات المروّجة المدفوعة فقط
  const promoListings: MarketListing[] = ((promoListingsRes.data || []) as any[])
    .map((r) => ({
      ...r,
      images: Array.isArray(r.images) && r.images.length > 0 ? r.images : r.market_catalog_products?.images || [],
      business: r.businesses || null,
      catalog_product: r.market_catalog_products || null,
      department: r.market_departments || null,
    }))
    .filter((l: MarketListing) => {
      const b = l.business;
      if (b && (b.is_active === false || b.is_hidden || b.market_store_hidden)) return false;
      return isListingPromotionActive(l);
    });

  const featuredProducts = promoListings.filter((l) => l.listing_kind === 'product').slice(0, 10);
  const featuredServices = promoListings.filter((l) => l.listing_kind === 'service').slice(0, 10);

  // العروض السارية (المميزة + الأحدث)
  const activeOffers: MarketOffer[] = ((offersRes.data || []) as any[])
    .map((o) => ({
      ...o,
      listing: o.market_listings
        ? {
            ...o.market_listings,
            images:
              Array.isArray(o.market_listings.images) && o.market_listings.images.length > 0
                ? o.market_listings.images
                : o.market_listings.market_catalog_products?.images || [],
            catalog_product: o.market_listings.market_catalog_products || null,
            department: o.market_listings.market_departments || null,
          }
        : undefined,
      business: o.businesses || null,
    }))
    .filter((o: MarketOffer) => {
      const b = o.business;
      return !b || (b.is_active !== false && !b.is_hidden && !b.market_store_hidden);
    });

  const featuredOffers = activeOffers.filter((o) => Boolean(o.is_sponsored || (o.listing && isListingPromotionActive(o.listing))));
  const latestOffers = activeOffers.slice(0, 12);

  // تقييمات حقيقية مرتبطة بمنشآت ظاهرة
  const recentReviews: CommercialReviewHighlight[] = [];
  for (const r of (reviewsRes.data || []) as any[]) {
    const biz = bizById.get(String(r.entity_id || ''));
    if (!biz) continue;
    const stars = Number(r.stars || 0);
    const comment = String(r.comment || '').trim();
    if (stars <= 0 && !comment) continue;
    recentReviews.push({
      id: String(r.id),
      businessId: biz.id,
      businessName: biz.name,
      businessLogo: biz.logoUrl,
      businessCategory: biz.categoryName,
      stars,
      comment,
      createdAt: String(r.created_at || ''),
    });
    if (recentReviews.length >= 6) break;
  }

  return {
    config,
    featuredBusinesses,
    activityGroups,
    latestBusinesses: allBizCards.slice(0, 10),
    featuredProducts,
    featuredServices,
    featuredOffers,
    latestOffers,
    recentReviews,
  };
}

export { formatMarketPrice };
