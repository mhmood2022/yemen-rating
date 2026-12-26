import { supabase } from '../lib/supabase';
import { compressImage } from '../lib/imageUtils';
import { fetchUnifiedBusinessTaxonomy, UnifiedTaxonomyCategory } from '../constants/businessTaxonomy';
import { toArabicMarketError } from '../components/common/XMarketUI';
import type { MarketOffer } from '../types/marketplace';

export interface WeddingGuideCategory {
  id: string;
  slug: string;
  name_ar: string;
  subtitle_ar: string;
  image_url?: string | null;
  mobile_image_url?: string | null;
  linked_category_slugs: string[];
  keywords: string[];
  is_active: boolean;
  sort_order: number;
}

export interface WeddingGuideBanner {
  id: string;
  title_ar: string;
  subtitle_ar: string;
  badge_text?: string | null;
  button_text?: string | null;
  target_url?: string | null;
  desktop_image_url?: string | null;
  mobile_image_url?: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface WeddingGuideBusinessLink {
  id: string;
  category_id: string;
  business_id: string;
  is_featured: boolean;
  sort_order: number;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string | null;
  created_at: string;
  category?: WeddingGuideCategory | null;
  business?: any;
}

export type WeddingSectionKey = 'featured' | 'top_rated' | 'newest' | 'offers';

export interface WeddingGuideConfig {
  section_order: WeddingSectionKey[];
  show_featured: boolean;
  show_top_rated: boolean;
  show_newest: boolean;
  show_offers: boolean;
}

export const DEFAULT_WEDDING_CONFIG: WeddingGuideConfig = {
  section_order: ['featured', 'top_rated', 'newest', 'offers'],
  show_featured: true,
  show_top_rated: true,
  show_newest: true,
  show_offers: true,
};

let wgCache: { ts: number; data: any } | null = null;

export function invalidateWeddingGuideCache(): void {
  wgCache = null;
}

export function normWeddingText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

export async function uploadWeddingGuideImage(
  file: File,
  kind: 'category' | 'banner_desktop' | 'banner_mobile'
): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('يرجى تسجيل الدخول أولاً');

  const maxW = kind === 'banner_desktop' ? 1440 : 800;
  const blob = await compressImage(file, maxW, 0.82);
  const path = `wedding-guide/${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.webp`;

  const { error } = await supabase.storage
    .from('market-media')
    .upload(path, blob, { upsert: true, contentType: 'image/webp', cacheControl: '31536000' });
  if (error) throw new Error(toArabicMarketError(error, 'تعذر رفع الصورة'));

  const { data } = supabase.storage.from('market-media').getPublicUrl(path);
  return data.publicUrl;
}

export async function fetchWeddingGuideConfig(): Promise<WeddingGuideConfig> {
  try {
    const { data } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', 'wedding_guide_config')
      .maybeSingle();
    if (data?.value) {
      return { ...DEFAULT_WEDDING_CONFIG, ...JSON.parse(data.value) };
    }
  } catch {}
  return DEFAULT_WEDDING_CONFIG;
}

export async function saveWeddingGuideConfig(cfg: WeddingGuideConfig): Promise<void> {
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: 'wedding_guide_config',
      value: JSON.stringify(cfg),
      description: 'إعدادات ترتيب وظهور أقسام دليل العرسان',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) throw new Error(toArabicMarketError(error, 'تعذر حفظ إعدادات دليل العرسان'));
  invalidateWeddingGuideCache();
}

export async function fetchWeddingGuidePublicBundle(force = false): Promise<{
  categories: WeddingGuideCategory[];
  banners: WeddingGuideBanner[];
  links: WeddingGuideBusinessLink[];
  businesses: any[];
  taxSubs: UnifiedTaxonomyCategory[];
  reviewsMap: Map<string, { avg: number; count: number }>;
  offers: MarketOffer[];
  config: WeddingGuideConfig;
}> {
  if (!force && wgCache && Date.now() - wgCache.ts < 30_000) {
    return wgCache.data;
  }

  const [catsRes, banRes, linksRes, bizRes, revRes, offersRes, tax, cfg] = await Promise.all([
    supabase.from('wedding_guide_categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
    supabase.from('wedding_guide_banners').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
    supabase.from('wedding_guide_business_links').select('*, businesses(*)').eq('status', 'approved').order('sort_order', { ascending: true }),
    supabase.from('businesses').select('*').order('created_at', { ascending: false }),
    supabase.from('reviews').select('entity_id, stars').neq('is_hidden', true),
    supabase
      .from('market_offers')
      .select('*, market_listings(id, title, images, price, currency, catalog_product_id, department_id, publish_status, is_banned), businesses(id, name, logo_url, city, is_verified, badge_type)')
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString())
      .order('discount_percent', { ascending: false })
      .limit(40),
    fetchUnifiedBusinessTaxonomy().catch(() => ({ mains: [], subsByParent: {}, allSubs: [] })),
    fetchWeddingGuideConfig(),
  ]);

  if (bizRes.error) {
    console.error('WeddingGuide businesses query error:', bizRes.error);
  }

  const linksData = ((linksRes.data || []) as any[]).map((r) => ({
    ...r,
    business: r.businesses || null,
  })) as WeddingGuideBusinessLink[];

  // دمج المنشآت من الاستعلام العام + المنشآت المرتبطة صراحةً لضمان عدم فقدان أي منشأة مربوطة
  const bizById = new Map<string, any>();
  for (const b of bizRes.data || []) {
    bizById.set(b.id, b);
  }
  for (const lk of linksData) {
    if (lk.business && !bizById.has(lk.business.id)) {
      bizById.set(lk.business.id, lk.business);
    }
  }

  const visibleBiz = Array.from(bizById.values()).filter(
    (b: any) =>
      b.is_active !== false &&
      !b.is_hidden &&
      !['hidden', 'suspended', 'banned', 'rejected'].includes(String(b.status || '').toLowerCase())
  );

  const grouped = new Map<string, number[]>();
  (revRes.data || []).forEach((r: any) => {
    if (!r.entity_id) return;
    const s = Number(r.stars);
    if (s >= 1 && s <= 5) {
      const arr = grouped.get(r.entity_id) || [];
      arr.push(s);
      grouped.set(r.entity_id, arr);
    }
  });
  const reviewsMap = new Map<string, { avg: number; count: number }>();
  grouped.forEach((arr, id) => {
    const count = arr.length;
    const avg = Number((arr.reduce((a, b) => a + b, 0) / count).toFixed(1));
    reviewsMap.set(id, { avg, count });
  });

  const now = Date.now();
  const offers = ((offersRes.data || []) as any[])
    .filter((o) => new Date(o.starts_at).getTime() <= now && new Date(o.ends_at).getTime() > now)
    .filter((o) => !o.market_listings?.is_banned && o.market_listings?.publish_status === 'published')
    .map((o) => ({ ...o, listing: o.market_listings || undefined, business: o.businesses || undefined })) as MarketOffer[];

  const bundle = {
    categories: (catsRes.data || []) as WeddingGuideCategory[],
    banners: (banRes.data || []) as WeddingGuideBanner[],
    links: linksData,
    businesses: visibleBiz,
    taxSubs: tax.allSubs || [],
    reviewsMap,
    offers,
    config: cfg,
  };

  if (visibleBiz.length > 0 || linksData.length > 0) {
    wgCache = { ts: Date.now(), data: bundle };
  }
  return bundle;
}

export async function fetchActiveWeddingCategories(): Promise<WeddingGuideCategory[]> {
  const { data } = await supabase
    .from('wedding_guide_categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  return (data || []) as WeddingGuideCategory[];
}

export async function fetchAdminWeddingCategories(): Promise<WeddingGuideCategory[]> {
  const { data, error } = await supabase.from('wedding_guide_categories').select('*').order('sort_order', { ascending: true });
  if (error) throw new Error(toArabicMarketError(error, 'تعذر تحميل تصنيفات دليل العرسان'));
  return (data || []) as WeddingGuideCategory[];
}

export async function upsertWeddingCategory(
  payload: Partial<WeddingGuideCategory> & { slug: string; name_ar: string }
): Promise<WeddingGuideCategory> {
  const { data, error } = await supabase
    .from('wedding_guide_categories')
    .upsert({ ...payload, updated_at: new Date().toISOString() }, { onConflict: payload.id ? 'id' : 'slug' })
    .select()
    .single();
  if (error) throw new Error(toArabicMarketError(error, 'تعذر حفظ التصنيف'));
  invalidateWeddingGuideCache();
  return data as WeddingGuideCategory;
}

export async function fetchAdminWeddingBanners(): Promise<WeddingGuideBanner[]> {
  const { data, error } = await supabase.from('wedding_guide_banners').select('*').order('sort_order', { ascending: true });
  if (error) throw new Error(toArabicMarketError(error, 'تعذر تحميل بانرات دليل العرسان'));
  return (data || []) as WeddingGuideBanner[];
}

export async function upsertWeddingBanner(payload: Partial<WeddingGuideBanner>): Promise<WeddingGuideBanner> {
  const { data, error } = await supabase
    .from('wedding_guide_banners')
    .upsert({ ...payload, updated_at: new Date().toISOString() })
    .select()
    .single();
  if (error) throw new Error(toArabicMarketError(error, 'تعذر حفظ البانر'));
  invalidateWeddingGuideCache();
  return data as WeddingGuideBanner;
}

export async function deleteWeddingBanner(id: string): Promise<void> {
  const { error } = await supabase.from('wedding_guide_banners').delete().eq('id', id);
  if (error) throw new Error(toArabicMarketError(error, 'تعذر حذف البانر'));
  invalidateWeddingGuideCache();
}

export async function fetchAdminWeddingLinks(): Promise<WeddingGuideBusinessLink[]> {
  const { data, error } = await supabase
    .from('wedding_guide_business_links')
    .select('*, wedding_guide_categories(*), businesses(id, name, city, logo_url, is_verified, badge_type)')
    .order('created_at', { ascending: false });
  if (error) throw new Error(toArabicMarketError(error, 'تعذر تحميل ربط المنشآت'));
  return ((data || []) as any[]).map((r) => ({
    ...r,
    category: r.wedding_guide_categories || null,
    business: r.businesses || null,
  }));
}

export async function upsertWeddingBusinessLink(payload: {
  id?: string;
  category_id: string;
  business_id: string;
  is_featured?: boolean;
  sort_order?: number;
  status?: 'pending' | 'approved' | 'rejected';
  admin_notes?: string;
}): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase.from('wedding_guide_business_links').upsert(
    {
      ...payload,
      requested_by: auth?.user?.id || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'category_id,business_id' }
  );
  if (error) throw new Error(toArabicMarketError(error, 'تعذر ربط المنشأة بالتصنيف'));
  invalidateWeddingGuideCache();
}

export async function deleteWeddingBusinessLink(id: string): Promise<void> {
  const { error } = await supabase.from('wedding_guide_business_links').delete().eq('id', id);
  if (error) throw new Error(toArabicMarketError(error, 'تعذر فك الربط'));
  invalidateWeddingGuideCache();
}

export async function fetchMyBusinessWeddingLinks(businessId: string): Promise<WeddingGuideBusinessLink[]> {
  const { data, error } = await supabase
    .from('wedding_guide_business_links')
    .select('*, wedding_guide_categories(*)')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({ ...r, category: r.wedding_guide_categories || null }));
}
