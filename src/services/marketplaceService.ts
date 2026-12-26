import { supabase } from '../lib/supabase';
import { compressImage } from '../lib/imageUtils';
import { toArabicMarketError } from '../components/common/XMarketUI';
import { trackMarketEvent, trackMarketSearch } from './marketIntelligenceTracker';
import type {
  MarketAdTier,
  MarketAttributeSchema,
  MarketBrand,
  MarketCartItem,
  MarketCatalogProduct,
  MarketCurrency,
  MarketCurrencyRecord,
  MarketDepartment,
  MarketFavorite,
  MarketListing,
  MarketOffer,
  MarketOfferReport,
  MarketPriceHistoryEntry,
  MarketPriceTier,
  MarketProductRequest,
  MarketRankingConfig,
  MarketRequest,
  MarketSearchParams,
  MarketTaxonomyRequest,
  MarketUnit,
  MarketVariantOption,
} from '../types/marketplace';

export const DEFAULT_RANKING_CONFIG: MarketRankingConfig = {
  maxConsecutiveSameBusiness: 1,
  maxPerBusinessPerPage: 4,
  sponsoredInsertEvery: 6,
  vipBoost: 25,
  proBoost: 15,
  basicBoost: 7,
  relevanceWeight: 35,
  qualityWeight: 20,
  priceWeight: 15,
  trustWeight: 12,
  freshnessWeight: 10,
  engagementWeight: 8,
};

export const CURRENCY_LABELS: Record<string, string> = {
  YER: 'ريال يمني',
  USD: 'دولار',
  SAR: 'ريال سعودي',
};

export const AVAILABILITY_LABELS: Record<string, string> = {
  in_stock: 'متوفر',
  low_stock: 'كمية محدودة',
  out_of_stock: 'نفذت الكمية',
  available: 'متاح الآن',
  limited: 'مقاعد/حجوزات محدودة',
  unavailable: 'غير متاح حالياً',
};

export const SALE_TYPE_LABELS: Record<string, string> = {
  retail: 'تجزئة',
  wholesale: 'جملة',
  both: 'جملة وتجزئة',
};

const memCache = new Map<string, { ts: number; data: any }>();
const FEED_TTL_MS = 45_000;
const META_TTL_MS = 180_000;
let lastOfferExpiryCheckAt = 0;

function getCached<T>(key: string, ttlMs: number): T | null {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.ts < ttlMs) return hit.data as T;
  return null;
}

function setCached(key: string, data: any): void {
  memCache.set(key, { ts: Date.now(), data });
}

export function invalidateMarketplaceCache(): void {
  memCache.clear();
}

const BROWSE_STATE_KEY = 'yr_market_browse_state_v2';
const RECENT_VIEWED_KEY = 'yr_market_recently_viewed_v1';
const COMPARE_LIST_KEY = 'yr_market_compare_list_v1';

export interface MarketBrowseState {
  viewMode: 'feed' | 'catalog' | 'favorites';
  selectedMainDeptId: string;
  selectedSubDeptId: string;
  selectedProductType: string;
  listingKind: 'all' | 'product' | 'service';
  saleType: 'all' | 'retail' | 'wholesale' | 'both';
  query: string;
  governorate: string;
  currency: string;
  condition: string;
  availableOnly: boolean;
  offersOnly: boolean;
  minPrice: string;
  maxPrice: string;
  specFilters: Record<string, string>;
  sortBy: string;
  page: number;
  scrollY: number;
}

export function saveMarketBrowseState(state: MarketBrowseState): void {
  try {
    sessionStorage.setItem(BROWSE_STATE_KEY, JSON.stringify(state));
  } catch {}
}

export function loadMarketBrowseState(): Partial<MarketBrowseState> | null {
  try {
    const raw = sessionStorage.getItem(BROWSE_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export interface RecentlyViewedEntry {
  id: string;
  kind: 'product' | 'listing';
  path: string;
  title: string;
  image: string;
  price: number | null;
  previousPrice?: number | null;
  hasActiveOffer?: boolean;
  currency: string;
  businessName?: string;
  viewedAt: number;
}

export function recordRecentlyViewed(entry: Omit<RecentlyViewedEntry, 'viewedAt'>): void {
  try {
    const existing = getRecentlyViewed().filter((x) => x.path !== entry.path);
    const next = [{ ...entry, viewedAt: Date.now() }, ...existing].slice(0, 12);
    localStorage.setItem(RECENT_VIEWED_KEY, JSON.stringify(next));
  } catch {}
}

export function getRecentlyViewed(): RecentlyViewedEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_VIEWED_KEY);
    return raw ? (JSON.parse(raw) as RecentlyViewedEntry[]) : [];
  } catch {
    return [];
  }
}

export function getCompareListings(): MarketListing[] {
  try {
    const raw = sessionStorage.getItem(COMPARE_LIST_KEY);
    return raw ? (JSON.parse(raw) as MarketListing[]) : [];
  } catch {
    return [];
  }
}

export function toggleCompareListing(listing: MarketListing): { list: MarketListing[]; added: boolean; limitReached?: boolean } {
  const cur = getCompareListings();
  const exists = cur.some((x) => x.id === listing.id);
  if (exists) {
    const next = cur.filter((x) => x.id !== listing.id);
    try { sessionStorage.setItem(COMPARE_LIST_KEY, JSON.stringify(next)); } catch {}
    return { list: next, added: false };
  }
  if (cur.length >= 4) {
    return { list: cur, added: false, limitReached: true };
  }
  const next = [...cur, listing];
  try { sessionStorage.setItem(COMPARE_LIST_KEY, JSON.stringify(next)); } catch {}
  return { list: next, added: true };
}

export function clearCompareListings(): void {
  try { sessionStorage.removeItem(COMPARE_LIST_KEY); } catch {}
}

function throwArabic(err: any, fallback: string): never {
  throw new Error(toArabicMarketError(err, fallback));
}

export function formatMarketPrice(amount: number | null | undefined, currency: MarketCurrency = 'YER'): string {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return 'حسب الاتفاق / عرض سعر';
  }
  const formatted = Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const shortCur = currency === 'YER' ? '﷼' : currency === 'SAR' ? 'ر.س' : currency === 'USD' ? '$' : currency;
  return `${formatted} ${shortCur}`;
}

export function normalizeArabicText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (b.includes(a) || a.includes(b)) return 0.85;
  if (a.length < 3 || b.length < 3) return 0;
  let hits = 0;
  const maxLen = Math.max(a.length, b.length);
  const minLen = Math.min(a.length, b.length);
  if (Math.abs(a.length - b.length) > 3) return 0;
  for (let i = 0; i < minLen; i++) {
    if (a[i] === b[i] || (i + 1 < b.length && a[i] === b[i + 1]) || (i > 0 && a[i] === b[i - 1])) {
      hits++;
    }
  }
  return hits / maxLen;
}

function computeSearchRelevance(listing: MarketListing, rawQuery: string): number {
  const qNorm = normalizeArabicText(rawQuery);
  if (!qNorm) return 100;
  const tokens = qNorm.split(' ').filter((t) => t.length >= 1);
  if (tokens.length === 0) return 100;

  const title = normalizeArabicText(listing.title);
  const brand = normalizeArabicText(listing.catalog_product?.brand_name || '');
  const model = normalizeArabicText(listing.catalog_product?.model_number || '');
  const sku = normalizeArabicText(listing.catalog_product?.sku_internal || listing.seller_sku || '');
  const gtin = normalizeArabicText(listing.catalog_product?.gtin || listing.seller_barcode || '');
  const dept = normalizeArabicText(listing.department?.name_ar || '');
  const biz = normalizeArabicText(listing.business?.name || '');
  const gov = normalizeArabicText(`${listing.governorate || ''} ${listing.city || ''}`);
  const specsStr = normalizeArabicText(
    JSON.stringify(listing.listing_kind === 'product' ? listing.catalog_product?.specs || {} : listing.service_attrs || {})
  );
  const desc = normalizeArabicText(listing.description || '');

  if (sku && qNorm === sku) return 100;
  if (gtin && qNorm === gtin) return 100;
  if (model && qNorm === model) return 98;
  if (title === qNorm) return 96;

  let totalScore = 0;
  let matchedTokens = 0;

  for (const tok of tokens) {
    let best = 0;
    if (title.includes(tok)) best = Math.max(best, 1.0);
    if (model.includes(tok)) best = Math.max(best, 0.95);
    if (brand.includes(tok)) best = Math.max(best, 0.9);
    if (sku.includes(tok) || gtin.includes(tok)) best = Math.max(best, 0.95);
    if (dept.includes(tok)) best = Math.max(best, 0.8);
    if (biz.includes(tok)) best = Math.max(best, 0.8);
    if (gov.includes(tok)) best = Math.max(best, 0.75);
    if (specsStr.includes(tok)) best = Math.max(best, 0.75);
    if (desc.includes(tok)) best = Math.max(best, 0.55);

    if (best === 0) {
      const hayWords = `${title} ${brand} ${model} ${biz} ${specsStr}`.split(' ');
      for (const hw of hayWords) {
        const sim = tokenSimilarity(tok, hw);
        if (sim >= 0.68) best = Math.max(best, sim * 0.7);
      }
    }

    if (best > 0) matchedTokens++;
    totalScore += best;
  }

  if (matchedTokens === 0) return 0;
  return Math.round((totalScore / tokens.length) * (matchedTokens / tokens.length) * 100);
}

export function isListingPromotionActive(listing: MarketListing): boolean {
  if (!listing.ad_tier || listing.ad_tier === 'free') return false;
  if (!listing.ad_expires_at) return true;
  return new Date(listing.ad_expires_at).getTime() > Date.now();
}

export function isOfferCurrentlyActive(offer?: MarketOffer | null): boolean {
  if (!offer) return false;
  if (offer.status !== 'active') return false;
  const now = Date.now();
  return new Date(offer.starts_at).getTime() <= now && new Date(offer.ends_at).getTime() > now;
}

export function getEffectivePrice(listing: MarketListing): {
  price: number | null;
  previousPrice: number | null;
  hasActiveOffer: boolean;
  discountPercent: number;
  isSponsoredOffer: boolean;
} {
  const activeOffer = isOfferCurrentlyActive(listing.active_offer) ? listing.active_offer! : null;
  const isSponsoredOffer = Boolean(activeOffer?.is_sponsored || isListingPromotionActive(listing));

  if (activeOffer && activeOffer.offer_price !== null && activeOffer.offer_price !== undefined) {
    const newP = Number(activeOffer.offer_price);
    const prevP = activeOffer.previous_price !== null ? Number(activeOffer.previous_price) : listing.price;
    const computedPct =
      activeOffer.discount_percent > 0
        ? Number(activeOffer.discount_percent)
        : prevP && prevP > newP
          ? Math.round(((prevP - newP) / prevP) * 100)
          : 0;

    return {
      price: newP,
      previousPrice: prevP && prevP > newP ? prevP : null,
      hasActiveOffer: true,
      discountPercent: computedPct,
      isSponsoredOffer,
    };
  }
  return {
    price: listing.price !== null && listing.price !== undefined ? Number(listing.price) : null,
    previousPrice: null,
    hasActiveOffer: Boolean(activeOffer),
    discountPercent: activeOffer ? Number(activeOffer.discount_percent || 0) : 0,
    isSponsoredOffer,
  };
}

export function getVariantAndTierPrice(
  listing: MarketListing,
  variant?: MarketVariantOption | null,
  quantity = 1
): { unitPrice: number | null; previousPrice: number | null; hasActiveOffer: boolean; discountPercent: number; appliedTier?: MarketPriceTier | null } {
  const eff = getEffectivePrice(listing);
  let baseUnit = eff.price;

  if (variant && variant.price !== null && variant.price !== undefined && Number(variant.price) > 0) {
    baseUnit = Number(variant.price);
    if (eff.hasActiveOffer && eff.discountPercent > 0) {
      const discounted = Number((baseUnit * (1 - eff.discountPercent / 100)).toFixed(2));
      return {
        unitPrice: discounted,
        previousPrice: baseUnit,
        hasActiveOffer: true,
        discountPercent: eff.discountPercent,
        appliedTier: null,
      };
    }
  }

  const tiers = Array.isArray(listing.price_tiers)
    ? [...listing.price_tiers].sort((a, b) => Number(b.min_qty) - Number(a.min_qty))
    : [];
  const matchedTier = tiers.find((t) => quantity >= Number(t.min_qty) && Number(t.unit_price) > 0) || null;
  if (matchedTier) {
    return {
      unitPrice: Number(matchedTier.unit_price),
      previousPrice: baseUnit && baseUnit > Number(matchedTier.unit_price) ? baseUnit : eff.previousPrice,
      hasActiveOffer: eff.hasActiveOffer,
      discountPercent: eff.discountPercent,
      appliedTier: matchedTier,
    };
  }

  return {
    unitPrice: baseUnit,
    previousPrice: eff.previousPrice,
    hasActiveOffer: eff.hasActiveOffer,
    discountPercent: eff.discountPercent,
    appliedTier: null,
  };
}

export function isFieldVisibleForValues(schema: MarketAttributeSchema, values: Record<string, any>): boolean {
  const cond = schema.visibility_condition;
  if (!cond || !cond.dependsOn) return true;
  return String(values[cond.dependsOn] || '') === String(cond.equals || '');
}

export async function uploadMarketImage(file: File, folder = 'listings'): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('يرجى تسجيل الدخول أولاً لرفع الصور');

  const blob = await compressImage(file, 960, 0.78);
  const path = `${folder}/${session.user.id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.webp`;

  const { error } = await supabase.storage
    .from('market-media')
    .upload(path, blob, { upsert: true, contentType: 'image/webp', cacheControl: '31536000' });
  if (error) throwArabic(error, 'تعذر رفع الصورة، حاول مرة أخرى');

  const { data } = supabase.storage.from('market-media').getPublicUrl(path);
  return data.publicUrl;
}

export async function fetchRankingConfig(): Promise<MarketRankingConfig> {
  const cached = getCached<MarketRankingConfig>('ranking_config', META_TTL_MS);
  if (cached) return cached;
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', 'market_ranking_config')
      .maybeSingle();
    if (!error && data?.value) {
      const parsed = { ...DEFAULT_RANKING_CONFIG, ...JSON.parse(data.value) };
      setCached('ranking_config', parsed);
      return parsed;
    }
  } catch {}
  return DEFAULT_RANKING_CONFIG;
}

export async function saveRankingConfig(config: MarketRankingConfig): Promise<boolean> {
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: 'market_ranking_config',
      value: JSON.stringify(config),
      description: 'إعدادات خوارزمية الترتيب وتوزيع ظهور المنشآت وحصص الإعلانات في السوق التجاري',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (!error) invalidateMarketplaceCache();
  return !error;
}

export async function fetchMarketDepartments(includeInactive = false): Promise<MarketDepartment[]> {
  const cacheKey = `depts_${includeInactive ? 'all' : 'active'}`;
  const cached = getCached<MarketDepartment[]>(cacheKey, META_TTL_MS);
  if (cached) return cached;

  let q = supabase
    .from('market_departments')
    .select('id, parent_id, slug, name_ar, description, icon_name, listing_mode, linked_category_slugs, is_active, is_deleted, sort_order')
    .eq('is_deleted', false)
    .order('sort_order', { ascending: true });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throwArabic(error, 'تعذر تحميل أقسام السوق');
  const res = (data || []) as MarketDepartment[];
  setCached(cacheKey, res);
  return res;
}

export async function upsertMarketDepartment(
  payload: Partial<MarketDepartment> & { slug: string; name_ar: string }
): Promise<MarketDepartment> {
  const { data, error } = await supabase
    .from('market_departments')
    .upsert({ ...payload, updated_at: new Date().toISOString() }, { onConflict: payload.id ? 'id' : 'slug' })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر حفظ القسم التجاري');
  invalidateMarketplaceCache();
  return data as MarketDepartment;
}

export async function softDeleteMarketDepartment(id: string): Promise<void> {
  const { error } = await supabase
    .from('market_departments')
    .update({ is_deleted: true, is_active: false, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwArabic(error, 'تعذر حذف القسم');
  invalidateMarketplaceCache();
}

export async function fetchMarketSchemas(
  departmentId?: string,
  productTypeKey?: string | null,
  includeInactive = false
): Promise<MarketAttributeSchema[]> {
  const cacheKey = `schemas_${departmentId || 'all'}_${productTypeKey || 'all'}_${includeInactive ? '1' : '0'}`;
  const cached = getCached<MarketAttributeSchema[]>(cacheKey, META_TTL_MS);
  if (cached) return cached;

  let q = supabase
    .from('market_attribute_schemas')
    .select('id, department_id, product_type_key, product_type_label, field_key, label_ar, field_type, unit_ar, placeholder, options, is_required, is_filterable, is_comparable, allow_multiple, visibility_condition, show_on_card, is_active, sort_order')
    .order('sort_order', { ascending: true });
  if (departmentId && departmentId !== 'all') q = q.eq('department_id', departmentId);
  if (productTypeKey !== undefined && productTypeKey !== null && productTypeKey !== 'all') {
    q = q.eq('product_type_key', productTypeKey);
  }
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throwArabic(error, 'تعذر تحميل الخصائص الديناميكية');
  const mapped = ((data || []) as any[]).map((row) => ({
    ...row,
    options: Array.isArray(row.options) ? row.options : [],
  })) as MarketAttributeSchema[];
  setCached(cacheKey, mapped);
  return mapped;
}

export async function upsertMarketAttributeSchema(
  payload: Partial<MarketAttributeSchema> & { department_id: string; field_key: string; label_ar: string }
): Promise<MarketAttributeSchema> {
  const { data, error } = await supabase
    .from('market_attribute_schemas')
    .upsert({ ...payload, updated_at: new Date().toISOString() })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر حفظ الخاصية');
  invalidateMarketplaceCache();
  return data as MarketAttributeSchema;
}

export async function deleteMarketAttributeSchema(id: string): Promise<void> {
  const { error } = await supabase.from('market_attribute_schemas').delete().eq('id', id);
  if (error) throwArabic(error, 'تعذر حذف الخاصية');
  invalidateMarketplaceCache();
}

export async function fetchMarketBrands(): Promise<MarketBrand[]> {
  const cached = getCached<MarketBrand[]>('brands', META_TTL_MS);
  if (cached) return cached;
  const { data, error } = await supabase.from('market_brands').select('id, name_ar, name_en, slug, logo_url, is_active').eq('is_active', true).order('name_ar');
  if (error) throwArabic(error, 'تعذر تحميل العلامات التجارية');
  const res = (data || []) as MarketBrand[];
  setCached('brands', res);
  return res;
}

export async function upsertMarketBrand(payload: { id?: string; name_ar: string; name_en?: string; slug: string }): Promise<MarketBrand> {
  const { data, error } = await supabase
    .from('market_brands')
    .upsert(payload, { onConflict: payload.id ? 'id' : 'slug' })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر حفظ العلامة التجارية');
  invalidateMarketplaceCache();
  return data as MarketBrand;
}

export async function fetchMarketUnits(): Promise<MarketUnit[]> {
  const cached = getCached<MarketUnit[]>('units', META_TTL_MS);
  if (cached) return cached;
  const { data, error } = await supabase.from('market_units').select('id, code, label_ar, is_active, sort_order').eq('is_active', true).order('sort_order');
  if (error) return [];
  const res = (data || []) as MarketUnit[];
  setCached('units', res);
  return res;
}

export async function upsertMarketUnit(payload: { code: string; label_ar: string }): Promise<void> {
  const { error } = await supabase.from('market_units').upsert(payload, { onConflict: 'code' });
  if (error) throwArabic(error, 'تعذر حفظ وحدة القياس');
  invalidateMarketplaceCache();
}

export async function fetchMarketCurrencies(): Promise<MarketCurrencyRecord[]> {
  const cached = getCached<MarketCurrencyRecord[]>('currencies', META_TTL_MS);
  if (cached) return cached;
  const { data, error } = await supabase.from('market_currencies').select('*').eq('is_active', true).order('sort_order');
  if (error) {
    return [
      { code: 'YER', name_ar: 'ريال يمني', symbol: 'ر.ي', is_active: true, sort_order: 1 },
      { code: 'USD', name_ar: 'دولار أمريكي', symbol: '$', is_active: true, sort_order: 2 },
      { code: 'SAR', name_ar: 'ريال سعودي', symbol: 'ر.س', is_active: true, sort_order: 3 },
    ];
  }
  const res = (data || []) as MarketCurrencyRecord[];
  setCached('currencies', res);
  return res;
}

export async function upsertMarketCurrency(payload: { code: string; name_ar: string; symbol: string }): Promise<void> {
  const { error } = await supabase.from('market_currencies').upsert(payload, { onConflict: 'code' });
  if (error) throwArabic(error, 'تعذر حفظ العملة');
  invalidateMarketplaceCache();
}

export async function searchCatalogProducts(
  query = '',
  departmentId?: string,
  includeDrafts = false,
  limitCount = 80
): Promise<MarketCatalogProduct[]> {
  const cleanQ = query.trim();
  const cacheKey = `cat_${cleanQ}_${departmentId || 'all'}_${includeDrafts ? '1' : '0'}_${limitCount}`;
  const cached = getCached<MarketCatalogProduct[]>(cacheKey, FEED_TTL_MS);
  if (cached) return cached;

  let q = supabase
    .from('market_catalog_products')
    .select('id, sku_internal, gtin, department_id, product_type_key, title, brand_id, brand_name, model_number, has_brand_or_model, is_banned, ban_reason, description, images, specs, product_status, publish_status, created_at, updated_at')
    .is('merged_into_id', null)
    .order('updated_at', { ascending: false })
    .limit(limitCount);
  if (departmentId && departmentId !== 'all') q = q.eq('department_id', departmentId);
  if (!includeDrafts) q = q.eq('publish_status', 'published').eq('is_banned', false);
  if (cleanQ.length >= 2) {
    const escaped = cleanQ.replace(/[%_,]/g, ' ').trim();
    q = q.or(`title.ilike.%${escaped}%,brand_name.ilike.%${escaped}%,model_number.ilike.%${escaped}%,sku_internal.ilike.%${escaped}%`);
  }

  const { data, error } = await q;
  if (error) throwArabic(error, 'تعذر تحميل كتالوج المنتجات');
  const rows = ((data || []) as any[]).map((r) => ({
    ...r,
    images: Array.isArray(r.images) ? r.images : [],
    specs: r.specs && typeof r.specs === 'object' ? r.specs : {},
  })) as MarketCatalogProduct[];

  setCached(cacheKey, rows);
  return rows;
}

export async function findSimilarCatalogProducts(params: {
  brandName: string;
  modelNumber: string;
  gtin?: string | null;
  specs?: Record<string, any>;
  excludeId?: string;
}): Promise<{ exactDuplicate: MarketCatalogProduct | null; similarCandidates: MarketCatalogProduct[] }> {
  const cleanBrand = params.brandName.trim().toLowerCase();
  const cleanModel = params.modelNumber.trim().toLowerCase();
  const cleanGtin = (params.gtin || '').trim();

  let q = supabase
    .from('market_catalog_products')
    .select('id, sku_internal, gtin, department_id, title, brand_name, model_number')
    .is('merged_into_id', null)
    .limit(60);

  if (cleanGtin) {
    q = q.or(`gtin.eq.${cleanGtin},brand_name.ilike.%${cleanBrand}%`);
  } else if (cleanBrand) {
    q = q.ilike('brand_name', `%${cleanBrand}%`);
  }

  const { data } = await q;
  const rows = (data || []) as MarketCatalogProduct[];

  let exactDuplicate: MarketCatalogProduct | null = null;
  const similarCandidates: MarketCatalogProduct[] = [];

  for (const p of rows) {
    if (params.excludeId && p.id === params.excludeId) continue;
    if (cleanGtin && p.gtin && p.gtin.trim() === cleanGtin) {
      exactDuplicate = p;
      break;
    }
    if (
      cleanBrand &&
      cleanModel &&
      p.brand_name.trim().toLowerCase() === cleanBrand &&
      p.model_number.trim().toLowerCase() === cleanModel
    ) {
      exactDuplicate = p;
      break;
    }
    if (cleanBrand && p.brand_name.trim().toLowerCase() === cleanBrand && cleanModel) {
      if (tokenSimilarity(cleanModel, p.model_number.trim().toLowerCase()) >= 0.72) {
        similarCandidates.push(p);
      }
    }
  }

  return { exactDuplicate, similarCandidates };
}

export async function upsertCatalogProduct(
  payload: Partial<MarketCatalogProduct> & {
    department_id: string;
    title: string;
    brand_name?: string;
    model_number?: string;
  }
): Promise<MarketCatalogProduct> {
  const hasBrandModel = payload.has_brand_or_model !== false;
  const brand = (payload.brand_name || '').trim();
  const model = (payload.model_number || '').trim();

  if (hasBrandModel && brand && model) {
    const { exactDuplicate } = await findSimilarCatalogProducts({
      brandName: brand,
      modelNumber: model,
      gtin: payload.gtin,
      excludeId: payload.id,
    });
    if (exactDuplicate) {
      throw new Error(`يوجد منتج مرجعي مطابق مسجل مسبقاً: ${exactDuplicate.title} (${exactDuplicate.sku_internal})`);
    }
  }

  const sku = payload.sku_internal?.trim() || `YR-PRD-${Date.now().toString(36).toUpperCase()}`;
  const { data: authData } = await supabase.auth.getUser();

  const row = {
    ...(payload.id ? { id: payload.id } : {}),
    sku_internal: sku,
    gtin: payload.gtin?.trim() || null,
    department_id: payload.department_id,
    product_type_key: payload.product_type_key || null,
    title: payload.title.trim(),
    brand_id: payload.brand_id || null,
    brand_name: brand || 'بدون ماركة',
    model_number: model,
    has_brand_or_model: hasBrandModel,
    description: (payload.description || '').trim(),
    images: payload.images || [],
    specs: payload.specs || {},
    product_status: payload.product_status || 'active',
    publish_status: payload.publish_status || 'published',
    created_by: payload.created_by || authData?.user?.id || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from('market_catalog_products').upsert(row).select().single();
  if (error) throwArabic(error, 'تعذر حفظ المنتج في الكتالوج');
  invalidateMarketplaceCache();
  return data as MarketCatalogProduct;
}

export async function mergeCatalogProducts(sourceId: string, targetId: string): Promise<void> {
  if (sourceId === targetId) throw new Error('لا يمكن دمج المنتج مع نفسه');
  const { error: err1 } = await supabase
    .from('market_listings')
    .update({ catalog_product_id: targetId, updated_at: new Date().toISOString() })
    .eq('catalog_product_id', sourceId);
  if (err1) throwArabic(err1, 'تعذر نقل عروض التجار للمنتج المرجعي');

  const { error: err2 } = await supabase
    .from('market_catalog_products')
    .update({ merged_into_id: targetId, publish_status: 'suspended', updated_at: new Date().toISOString() })
    .eq('id', sourceId);
  if (err2) throwArabic(err2, 'تعذر إتمام دمج المنتج');
  invalidateMarketplaceCache();
}

export async function toggleCatalogProductBan(id: string, isBanned: boolean, reason?: string): Promise<void> {
  const { error } = await supabase
    .from('market_catalog_products')
    .update({
      is_banned: isBanned,
      ban_reason: isBanned ? reason || 'مخالفة سياسة السوق' : null,
      publish_status: isBanned ? 'suspended' : 'published',
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwArabic(error, 'تعذر تحديث حالة الحظر');
  invalidateMarketplaceCache();
}

const LISTING_FEED_SELECT = `
  id, listing_kind, department_id, catalog_product_id, business_id, owner_user_id,
  seller_type, sale_type, min_order_qty, seller_sku, seller_barcode, is_banned,
  title, description, images, service_attrs, custom_specs, variants, price_tiers,
  allow_quote_request, pickup_available, price, currency, stock_qty,
  availability_status, condition, warranty_text, delivery_available,
  governorate, city, contact_phone, contact_whatsapp, publish_status,
  ad_tier, ad_expires_at, views_count, clicks_count, inquiries_count,
  quality_score, created_at, updated_at,
  businesses (id, name, slug, logo_url, city, phone, whatsapp, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden),
  market_catalog_products (id, sku_internal, gtin, department_id, product_type_key, title, brand_name, model_number, images, specs, is_banned),
  market_departments (id, parent_id, slug, name_ar, listing_mode)
`;

function isBusinessVisibleInMarket(biz: any): boolean {
  if (!biz) return true;
  if (biz.is_active === false || biz.is_hidden === true || biz.market_store_hidden === true) return false;
  return true;
}

function hydrateListingRow(row: any, offersByListing: Map<string, MarketOffer>): MarketListing {
  const cat = row.market_catalog_products || row.catalog_product || null;
  const biz = row.businesses || row.business || null;
  const dept = row.market_departments || row.department || null;
  const offer = offersByListing.get(row.id) || null;
  const catImgs = Array.isArray(cat?.images) ? cat.images : [];
  const ownImgs = Array.isArray(row.images) ? row.images : [];

  return {
    ...row,
    images: ownImgs.length > 0 ? ownImgs : catImgs,
    service_attrs: row.service_attrs && typeof row.service_attrs === 'object' ? row.service_attrs : {},
    custom_specs: row.custom_specs && typeof row.custom_specs === 'object' ? row.custom_specs : {},
    variants: Array.isArray(row.variants) ? row.variants : [],
    price_tiers: Array.isArray(row.price_tiers) ? row.price_tiers : [],
    business: biz,
    catalog_product: cat
      ? { ...cat, images: catImgs, specs: cat.specs && typeof cat.specs === 'object' ? cat.specs : {} }
      : null,
    department: dept,
    active_offer: offer,
  };
}

function applyFairDistributionAndRanking(
  items: MarketListing[],
  config: MarketRankingConfig,
  query: string,
  sortBy: string
): MarketListing[] {
  const hasQuery = normalizeArabicText(query).length > 0;
  const now = Date.now();

  const scored = items.map((item) => {
    const relevance = item.relevance_score ?? 100;
    const quality = Number(item.quality_score || 0);
    const trust =
      (item.business?.is_verified ? 50 : 15) +
      Math.min(50, Number(item.business?.rating || 0) * 10);
    const ageDays = Math.max(0, (now - new Date(item.updated_at || item.created_at).getTime()) / 86400000);
    const freshness = Math.max(0, 100 - ageDays * 2.5);
    const engagement = Math.min(
      100,
      (item.views_count || 0) * 0.5 + (item.clicks_count || 0) * 2 + (item.inquiries_count || 0) * 5
    );
    const eff = getEffectivePrice(item);
    const priceSignal = eff.hasActiveOffer ? 95 : eff.price ? 70 : 40;

    const organicScore =
      (relevance * config.relevanceWeight +
        quality * config.qualityWeight +
        priceSignal * config.priceWeight +
        trust * config.trustWeight +
        freshness * config.freshnessWeight +
        engagement * config.engagementWeight) /
      100;

    const promoActive = isListingPromotionActive(item);
    const allowPromoBoost = promoActive && (!hasQuery || relevance >= 35);
    const tierBoost = !allowPromoBoost
      ? 0
      : item.ad_tier === 'vip'
        ? config.vipBoost
        : item.ad_tier === 'pro'
          ? config.proBoost
          : item.ad_tier === 'basic'
            ? config.basicBoost
            : 0;

    return { ...item, rank_score: Number((organicScore + tierBoost).toFixed(2)) };
  });

  if (sortBy === 'price_asc') {
    scored.sort((a, b) => (getEffectivePrice(a).price ?? Number.MAX_SAFE_INTEGER) - (getEffectivePrice(b).price ?? Number.MAX_SAFE_INTEGER));
  } else if (sortBy === 'price_desc') {
    scored.sort((a, b) => (getEffectivePrice(b).price ?? -1) - (getEffectivePrice(a).price ?? -1));
  } else if (sortBy === 'newest') {
    scored.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } else if (sortBy === 'most_viewed') {
    scored.sort((a, b) => (b.views_count || 0) - (a.views_count || 0));
  } else if (sortBy === 'most_engaged') {
    scored.sort((a, b) => (b.clicks_count + b.inquiries_count * 2) - (a.clicks_count + a.inquiries_count * 2));
  } else if (sortBy === 'top_discount') {
    scored.sort((a, b) => getEffectivePrice(b).discountPercent - getEffectivePrice(a).discountPercent);
  } else if (sortBy === 'available_first') {
    const rankAvail = (s: string) => (s === 'in_stock' || s === 'available' ? 2 : s === 'low_stock' || s === 'limited' ? 1 : 0);
    scored.sort((a, b) => rankAvail(b.availability_status) - rankAvail(a.availability_status) || (b.rank_score || 0) - (a.rank_score || 0));
  } else {
    scored.sort((a, b) => (b.rank_score || 0) - (a.rank_score || 0));
  }

  if (sortBy === 'best_match' || sortBy === 'available_first') {
    const maxConsec = Math.max(1, config.maxConsecutiveSameBusiness || 1);
    const maxPerPage = Math.max(1, config.maxPerBusinessPerPage || 4);
    const remaining = [...scored];
    const distributed: MarketListing[] = [];
    const deferred: MarketListing[] = [];
    const bizCount = new Map<string, number>();

    while (remaining.length > 0) {
      let pickedIdx = -1;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const sellerKey = cand.business_id || cand.owner_user_id || cand.id;
        const count = bizCount.get(sellerKey) || 0;
        if (count >= maxPerPage) continue;

        let consec = 0;
        for (let j = distributed.length - 1; j >= 0 && j >= distributed.length - maxConsec; j--) {
          const prevKey = distributed[j].business_id || distributed[j].owner_user_id || distributed[j].id;
          if (prevKey === sellerKey) consec++;
          else break;
        }
        if (consec < maxConsec) {
          pickedIdx = i;
          break;
        }
      }

      if (pickedIdx === -1) {
        deferred.push(...remaining.splice(0, remaining.length));
        break;
      }
      const [picked] = remaining.splice(pickedIdx, 1);
      distributed.push(picked);
      const sellerKey = picked.business_id || picked.owner_user_id || picked.id;
      bizCount.set(sellerKey, (bizCount.get(sellerKey) || 0) + 1);
    }

    return [...distributed, ...deferred];
  }

  return scored;
}

function triggerOfferAutoExpiry(): void {
  if (Date.now() - lastOfferExpiryCheckAt < 300_000) return;
  lastOfferExpiryCheckAt = Date.now();
  void supabase.rpc('market_expire_ended_offers').then(() => {}, () => {});
}

export async function fetchMarketplaceListings(params: MarketSearchParams = {}): Promise<{
  items: MarketListing[];
  totalCount: number;
  rankingConfig: MarketRankingConfig;
}> {
  triggerOfferAutoExpiry();

  const cacheKey = `feed_${JSON.stringify(params)}`;
  const cached = getCached<{ items: MarketListing[]; totalCount: number; rankingConfig: MarketRankingConfig }>(cacheKey, FEED_TTL_MS);
  if (cached) return cached;

  const deptsPromise = (params.departmentId && params.departmentId !== 'all' && !params.specializedMarket) ? fetchMarketDepartments(false) : Promise.resolve([]);
  const [config, allDepts] = await Promise.all([fetchRankingConfig(), deptsPromise]);

  let q = supabase
    .from('market_listings')
    .select(LISTING_FEED_SELECT)
    .eq('publish_status', 'published')
    .eq('is_banned', false);

  if (params.departmentId && params.departmentId !== 'all' && !params.specializedMarket) {
    const childIds = allDepts.filter((d) => d.parent_id === params.departmentId).map((d) => d.id);
    if (childIds.length > 0) {
      q = q.in('department_id', [params.departmentId, ...childIds]);
    } else {
      q = q.eq('department_id', params.departmentId);
    }
  }
  if (params.listingKind && params.listingKind !== 'all') q = q.eq('listing_kind', params.listingKind);
  if (params.currency && params.currency !== 'all') q = q.eq('currency', params.currency);
  if (params.condition && params.condition !== 'all') q = q.eq('condition', params.condition);
  if (params.availableOnly) q = q.not('availability_status', 'in', '("out_of_stock","unavailable")');
  if (params.minPrice !== null && params.minPrice !== undefined) q = q.gte('price', params.minPrice);
  if (params.maxPrice !== null && params.maxPrice !== undefined) q = q.lte('price', params.maxPrice);

  const query = (params.query || '').trim();
  if (query.length >= 2) {
    const escaped = query.replace(/[%_,]/g, ' ').trim();
    q = q.or(`title.ilike.%${escaped}%,description.ilike.%${escaped}%,governorate.ilike.%${escaped}%,seller_sku.ilike.%${escaped}%`);
  }

  const orderCol = params.sortBy === 'most_viewed' ? 'views_count' : params.sortBy === 'most_engaged' ? 'inquiries_count' : 'created_at';
  const fetchLimit = Math.min(200, Math.max(60, (params.page || 1) * (params.pageSize || 20) * 2));

  const [listingsRes, offersRes] = await Promise.all([
    q.order(orderCol, { ascending: false }).limit(fetchLimit),
    supabase
      .from('market_offers')
      .select('id, listing_id, business_id, offer_type, title, previous_price, offer_price, currency, discount_percent, quantity_limit, terms, starts_at, ends_at, price_verified, is_sponsored, status, created_at')
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString()),
  ]);

  if (listingsRes.error) throwArabic(listingsRes.error, 'تعذر تحميل بيانات السوق');

  const offersMap = new Map<string, MarketOffer>();
  for (const off of (offersRes.data || []) as MarketOffer[]) {
    if (isOfferCurrentlyActive(off) && !offersMap.has(off.listing_id)) {
      offersMap.set(off.listing_id, off);
    }
  }

  let items = ((listingsRes.data || []) as any[])
    .filter((r) => !r.market_catalog_products?.is_banned && isBusinessVisibleInMarket(r.businesses))
    .map((r) => hydrateListingRow(r, offersMap));

  if (params.specializedMarket) {
    items = items.filter((i) => {
      const text = normalizeArabicText(
        `${i.title || ''} ${i.description || ''} ${i.catalog_product?.title || ''} ${i.catalog_product?.brand_name || ''}`
      );
      const ptKey = String(i.catalog_product?.product_type_key || '').toLowerCase();
      const deptSlug = String(i.department?.slug || '').toLowerCase();

      if (params.specializedMarket === 'cars') {
        const isNonCarOrSpare =
          /قطع غيار|اسبير|بيرنج|رمان|فحمات|اقمش|بواجي|فلتر|فلاتر|سير|سيور|طرمب|رديتر|مساعدات|كفر|اطار|جنط|بطاري|زيت|زيوت|شمعات|انوار|مراي|صدام|رفرف|اكسسوار|عطر|ملاعق|منظف|مطعم|احذي|هاتف|جوال|هواوي|سامسونج|ايفون|ليثيوم|انفرتر|لوح شمس|لابتوب/.test(text) ||
          ['smartphones', 'laptops', 'batteries', 'solar_panels', 'inverters', 'perfumes', 'apparel', 'clothing', 'بيرنجات_رمان'].includes(ptKey);
        const isCar =
          ptKey === 'cars' ||
          /سيار|نيسان|تويوتا|صالون|لاندكروزر|برادو|هايلوكس|كامري|كورولا|هونداي|هيونداي|النترا|سوناتا|اكسنت|كيا|لكزس|مرسيدس|فورد|شفروليه|جمس|جيب|باص|شاحن|دينا|هوندا|car|toyota|nissan|hyundai|kia|lexus|honda/.test(text) ||
          (deptSlug === 'auto_spare_parts' && !isNonCarOrSpare);
        return !isNonCarOrSpare && isCar;
      }

      if (params.specializedMarket === 'energy') {
        const isNonEnergy =
          /هاتف|هواتف|جوال|موبايل|سيار|بيرنج|عطور|ملاعق|منظف|مطعم|احذي|ملابس/.test(text) ||
          ['smartphones', 'laptops', 'cars', 'perfumes', 'apparel', 'clothing'].includes(ptKey);
        const isEnergy =
          deptSlug === 'solar_electricity' ||
          ['solar_panels', 'batteries', 'inverters'].includes(ptKey) ||
          /طاقه شمس|لوح شمس|الواح شمس|انفرتر|محول كهرب|بطاري|ليثيوم|جل|انبوبي|منظوم|مولد|solar|inverter|lithium/.test(text);
        return !isNonEnergy && isEnergy;
      }

      if (params.specializedMarket === 'phones') {
        const isNonPhone =
          /سيار|هوندا|نيسان|تويوتا|بيرنج|عطور|ملاعق|منظف|مطعم|احذي|ملابس|ليثيوم|لوح شمس|انفرتر|لابتوب|laptop/.test(text) ||
          ['cars', 'solar_panels', 'batteries', 'inverters', 'laptops', 'perfumes', 'apparel', 'clothing'].includes(ptKey);
        const isPhone =
          ptKey === 'smartphones' ||
          /هاتف|هواتف|جوال|موبايل|ايفون|سامسونج|جالكسي|شاومي|ريدمي|هواوي|اوبو|فيفو|ريلمي|انفنكس|تكنو|نوكيا|الترا|s24|iphone|samsung|xiaomi|huawei|oppo|vivo|realme|smartphone/.test(text) ||
          (deptSlug === 'electronics_phones_pc' && !isNonPhone);
        return !isNonPhone && isPhone;
      }

      return true;
    });
  }

  if (params.productTypeKey && params.productTypeKey !== 'all') {
    items = items.filter((i) => i.catalog_product?.product_type_key === params.productTypeKey);
  }
  if (params.governorate && params.governorate !== 'all') {
    const govNorm = normalizeArabicText(params.governorate);
    items = items.filter(
      (i) =>
        normalizeArabicText(i.governorate).includes(govNorm) ||
        normalizeArabicText(i.city || '').includes(govNorm) ||
        normalizeArabicText(i.business?.city || '').includes(govNorm)
    );
  }
  if (params.saleType && params.saleType !== 'all') {
    items = items.filter((i) => i.sale_type === params.saleType || i.sale_type === 'both');
  }
  if (params.offersOnly) {
    items = items.filter((i) => isOfferCurrentlyActive(i.active_offer));
  }
  if (params.specFilters) {
    for (const [key, val] of Object.entries(params.specFilters)) {
      if (!val || val === 'all') continue;
      const target = normalizeArabicText(val);
      items = items.filter((i) => {
        const bag =
          i.listing_kind === 'product'
            ? { ...(i.catalog_product?.specs || {}), ...(i.custom_specs || {}) }
            : { ...(i.service_attrs || {}), ...(i.custom_specs || {}) };
        const rawVal = bag[key];
        if (rawVal === undefined || rawVal === null) return false;
        return normalizeArabicText(String(rawVal)).includes(target);
      });
    }
  }

  if (query) {
    items = items
      .map((i) => ({ ...i, relevance_score: computeSearchRelevance(i, query) }))
      .filter((i) => (i.relevance_score || 0) >= 20);
  }

  if (params.groupCatalogProducts !== false) {
    const grouped = new Map<string, MarketListing[]>();
    const nonCatalog: MarketListing[] = [];
    for (const it of items) {
      if (it.catalog_product_id) {
        const arr = grouped.get(it.catalog_product_id) || [];
        arr.push(it);
        grouped.set(it.catalog_product_id, arr);
      } else {
        nonCatalog.push(it);
      }
    }

    const collapsed: MarketListing[] = [...nonCatalog];
    for (const [, group] of grouped.entries()) {
      const sortedGroup = applyFairDistributionAndRanking(group, config, query, params.sortBy || 'best_match');
      const primary = { ...sortedGroup[0] };
      const prices = group
        .map((g) => getEffectivePrice(g).price)
        .filter((p): p is number => p !== null && p > 0);
      primary.sellers_count = group.length;
      primary.min_price = prices.length > 0 ? Math.min(...prices) : primary.price;
      primary.max_price = prices.length > 0 ? Math.max(...prices) : primary.price;
      collapsed.push(primary);
    }
    items = collapsed;
  }

  const ranked = applyFairDistributionAndRanking(items, config, query, params.sortBy || 'best_match');
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.max(1, params.pageSize || 20);
  const paged = ranked.slice(0, page * pageSize);

  if (query.length >= 2) {
    void trackMarketSearch({
      rawQuery: query,
      sectionSlug: 'market',
      categorySlug: params.departmentId !== 'all' ? params.departmentId : null,
      governorate: params.governorate !== 'all' ? params.governorate : null,
      resultsCount: ranked.length,
      source: 'marketplace_search',
    });
  }

  const result = { items: paged, totalCount: ranked.length, rankingConfig: config };
  setCached(cacheKey, result);
  return result;
}

export async function fetchMarketHomeHighlights(): Promise<{
  featuredOffers: MarketListing[];
  mostPopular: MarketListing[];
  newest: MarketListing[];
}> {
  const cached = getCached<any>('home_highlights', FEED_TTL_MS);
  if (cached) return cached;

  const [popRes, newRes, offRes] = await Promise.all([
    supabase
      .from('market_listings')
      .select(LISTING_FEED_SELECT)
      .eq('publish_status', 'published')
      .eq('is_banned', false)
      .order('inquiries_count', { ascending: false })
      .order('views_count', { ascending: false })
      .limit(10),
    supabase
      .from('market_listings')
      .select(LISTING_FEED_SELECT)
      .eq('publish_status', 'published')
      .eq('is_banned', false)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('market_offers')
      .select(`
        id, listing_id, business_id, offer_type, title, previous_price, offer_price, currency, discount_percent, quantity_limit, terms, starts_at, ends_at, price_verified, is_sponsored, status, created_at,
        market_listings (${LISTING_FEED_SELECT})
      `)
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString())
      .order('is_sponsored', { ascending: false })
      .order('discount_percent', { ascending: false })
      .limit(10),
  ]);

  const featuredOffers: MarketListing[] = ((offRes.data || []) as any[])
    .filter((o) => isOfferCurrentlyActive(o) && o.market_listings?.publish_status === 'published' && !o.market_listings?.is_banned && isBusinessVisibleInMarket(o.market_listings?.businesses))
    .map((o) => {
      const m = new Map<string, MarketOffer>([[o.listing_id, o]]);
      return hydrateListingRow(o.market_listings, m);
    });

  const offerByListing = new Map<string, MarketOffer>();
  featuredOffers.forEach((f) => {
    if (f.active_offer) offerByListing.set(f.id, f.active_offer);
  });

  const mostPopular = ((popRes.data || []) as any[])
    .filter((r) => isBusinessVisibleInMarket(r.businesses) && !r.market_catalog_products?.is_banned)
    .map((r) => hydrateListingRow(r, offerByListing))
    .slice(0, 8);

  const newest = ((newRes.data || []) as any[])
    .filter((r) => isBusinessVisibleInMarket(r.businesses) && !r.market_catalog_products?.is_banned)
    .map((r) => hydrateListingRow(r, offerByListing))
    .slice(0, 8);

  const out = { featuredOffers: featuredOffers.slice(0, 8), mostPopular, newest };
  setCached('home_highlights', out);
  return out;
}

async function fetchSimilarListingsFast(departmentId: string, excludeListingId?: string, excludeCatalogId?: string): Promise<MarketListing[]> {
  let q = supabase
    .from('market_listings')
    .select(LISTING_FEED_SELECT)
    .eq('department_id', departmentId)
    .eq('publish_status', 'published')
    .eq('is_banned', false)
    .order('views_count', { ascending: false })
    .limit(10);

  if (excludeListingId) q = q.neq('id', excludeListingId);
  if (excludeCatalogId) q = q.neq('catalog_product_id', excludeCatalogId);

  const { data } = await q;
  return ((data || []) as any[])
    .filter((r) => isBusinessVisibleInMarket(r.businesses) && !r.market_catalog_products?.is_banned)
    .map((r) => hydrateListingRow(r, new Map()))
    .slice(0, 6);
}

export async function fetchProductComparisonDetails(catalogProductId: string): Promise<{
  product: MarketCatalogProduct;
  department: MarketDepartment | null;
  sellers: MarketListing[];
  similarProducts: MarketListing[];
} | null> {
  const { data: prodData, error } = await supabase
    .from('market_catalog_products')
    .select('*, market_departments(*)')
    .eq('id', catalogProductId)
    .maybeSingle();

  if (error || !prodData) return null;

  const [sellersRes, similarProducts] = await Promise.all([
    supabase
      .from('market_listings')
      .select('*, businesses (id, name, slug, logo_url, city, phone, whatsapp, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden), market_departments(*)')
      .eq('catalog_product_id', catalogProductId)
      .eq('publish_status', 'published')
      .eq('is_banned', false),
    fetchSimilarListingsFast(prodData.department_id, undefined, catalogProductId),
  ]);

  const visibleRows = ((sellersRes.data || []) as any[]).filter((r) => isBusinessVisibleInMarket(r.businesses));
  const listingIds = visibleRows.map((r: any) => r.id);
  const offersMap = new Map<string, MarketOffer>();

  if (listingIds.length > 0) {
    const { data: offRows } = await supabase
      .from('market_offers')
      .select('*')
      .in('listing_id', listingIds)
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString());
    for (const off of (offRows || []) as MarketOffer[]) {
      if (isOfferCurrentlyActive(off)) offersMap.set(off.listing_id, off);
    }
  }

  const sellers = visibleRows
    .map((r) => hydrateListingRow({ ...r, market_catalog_products: prodData }, offersMap))
    .sort((a, b) => (getEffectivePrice(a).price ?? Number.MAX_SAFE_INTEGER) - (getEffectivePrice(b).price ?? Number.MAX_SAFE_INTEGER));

  return {
    product: {
      ...prodData,
      images: Array.isArray(prodData.images) ? prodData.images : [],
      specs: prodData.specs && typeof prodData.specs === 'object' ? prodData.specs : {},
    } as MarketCatalogProduct,
    department: prodData.market_departments || null,
    sellers,
    similarProducts,
  };
}

export async function fetchListingDetails(listingId: string): Promise<{
  listing: MarketListing;
  priceHistory: MarketPriceHistoryEntry[];
  moreFromBusiness: MarketListing[];
  similarListings: MarketListing[];
} | null> {
  const { data: row, error } = await supabase
    .from('market_listings')
    .select(
      '*, businesses (id, name, slug, logo_url, city, phone, whatsapp, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden), market_catalog_products(*), market_departments(*)'
    )
    .eq('id', listingId)
    .maybeSingle();

  if (error || !row) return null;

  const sameBizQuery = row.business_id
    ? supabase
        .from('market_listings')
        .select(LISTING_FEED_SELECT)
        .eq('business_id', row.business_id)
        .eq('publish_status', 'published')
        .eq('is_banned', false)
        .neq('id', listingId)
        .limit(6)
    : Promise.resolve({ data: [] });

  const [offRes, histRes, sameBizRes, similarListings] = await Promise.all([
    supabase
      .from('market_offers')
      .select('*')
      .eq('listing_id', listingId)
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString()),
    supabase
      .from('market_price_history')
      .select('*')
      .eq('listing_id', listingId)
      .order('changed_at', { ascending: false })
      .limit(12),
    sameBizQuery,
    fetchSimilarListingsFast(row.department_id, listingId),
  ]);

  const offersMap = new Map<string, MarketOffer>();
  for (const off of (offRes.data || []) as MarketOffer[]) {
    if (isOfferCurrentlyActive(off)) offersMap.set(off.listing_id, off);
  }

  const listing = hydrateListingRow(row, offersMap);
  const moreFromBusiness = ((sameBizRes.data || []) as any[])
    .filter((r) => isBusinessVisibleInMarket(r.businesses))
    .map((r) => hydrateListingRow(r, new Map()));

  void supabase.rpc('market_record_listing_interaction', { p_listing_id: listingId, p_kind: 'view' });
  void trackMarketEvent({
    eventType: 'listing_view',
    sectionSlug: 'market',
    categorySlug: listing.department?.slug || null,
    entityType: 'market_listing',
    entityId: listing.id,
    productKey: listing.catalog_product?.model_number || listing.title,
    governorate: listing.governorate || listing.business?.city || null,
    priceAmount: getEffectivePrice(listing).price,
    currency: (['YER', 'USD', 'SAR'].includes(listing.currency) ? listing.currency : 'YER') as 'YER' | 'USD' | 'SAR',
  });

  return {
    listing,
    priceHistory: (histRes.data || []) as MarketPriceHistoryEntry[],
    moreFromBusiness,
    similarListings,
  };
}

export async function upsertMarketListing(
  payload: Partial<MarketListing> & {
    listing_kind: 'product' | 'service';
    department_id: string;
    business_id?: string | null;
    title: string;
  }
): Promise<MarketListing> {
  const { data: authData } = await supabase.auth.getUser();
  const row: Record<string, any> = {
    ...(payload.id ? { id: payload.id } : {}),
    listing_kind: payload.listing_kind,
    department_id: payload.department_id,
    catalog_product_id: payload.listing_kind === 'product' ? payload.catalog_product_id : null,
    business_id: payload.business_id || null,
    owner_user_id: payload.owner_user_id || authData?.user?.id || null,
    seller_type: payload.business_id ? 'business' : 'individual',
    sale_type: payload.sale_type || 'retail',
    min_order_qty: Math.max(1, Number(payload.min_order_qty || 1)),
    video_url: payload.video_url?.trim() || null,
    seller_sku: payload.seller_sku?.trim() || null,
    seller_barcode: payload.seller_barcode?.trim() || null,
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    images: payload.images || [],
    service_attrs: payload.listing_kind === 'service' ? payload.service_attrs || {} : {},
    custom_specs: payload.custom_specs || {},
    variants: Array.isArray(payload.variants) ? payload.variants : [],
    price_tiers: Array.isArray(payload.price_tiers) ? payload.price_tiers : [],
    allow_quote_request: Boolean(payload.allow_quote_request),
    pickup_available: payload.pickup_available !== false,
    always_in_stock: Boolean(payload.always_in_stock),
    low_stock_threshold: Math.max(0, Number(payload.low_stock_threshold ?? 3)),
    allow_order_when_out_of_stock: Boolean(payload.allow_order_when_out_of_stock),
    image_hashes: Array.isArray(payload.image_hashes) ? payload.image_hashes : [],
    price: payload.price !== undefined && payload.price !== null && payload.price !== ('' as any) ? Number(payload.price) : null,
    currency: payload.currency || 'YER',
    stock_qty: payload.stock_qty !== undefined && payload.stock_qty !== null ? Number(payload.stock_qty) : null,
    availability_status: payload.availability_status || (payload.listing_kind === 'product' ? 'in_stock' : 'available'),
    condition: payload.listing_kind === 'service' ? 'service' : payload.condition || 'new',
    warranty_text: payload.warranty_text?.trim() || null,
    delivery_available: Boolean(payload.delivery_available),
    installation_available: Boolean(payload.installation_available),
    delivery_notes: payload.delivery_notes?.trim() || null,
    governorate: (payload.governorate || '').trim(),
    city: (payload.city || '').trim(),
    contact_phone: payload.contact_phone?.trim() || null,
    contact_whatsapp: payload.contact_whatsapp?.trim() || null,
    publish_status: payload.publish_status || 'published',
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from('market_listings').upsert(row).select().single();
  if (error) throwArabic(error, 'تعذر حفظ الإدراج');
  invalidateMarketplaceCache();
  return data as MarketListing;
}

export async function fetchBusinessMarketListings(businessId: string): Promise<MarketListing[]> {
  const [listRes, offRes] = await Promise.all([
    supabase
      .from('market_listings')
      .select('*, market_catalog_products(*), market_departments(*), businesses(id, name, slug, logo_url, city, is_verified, badge_type, is_active, is_hidden, market_store_hidden)')
      .eq('business_id', businessId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('market_offers')
      .select('*')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false }),
  ]);
  if (listRes.error) throwArabic(listRes.error, 'تعذر تحميل منتجات المنشأة');
  const offersMap = new Map<string, MarketOffer>();
  for (const off of (offRes.data || []) as MarketOffer[]) {
    if (isOfferCurrentlyActive(off) && !offersMap.has(off.listing_id)) {
      offersMap.set(off.listing_id, off);
    }
  }
  return ((listRes.data || []) as any[]).map((r) => hydrateListingRow(r, offersMap));
}

export async function fetchAdminAllListings(limitCount = 120): Promise<MarketListing[]> {
  const { data, error } = await supabase
    .from('market_listings')
    .select('*, businesses (id, name, slug, logo_url, city, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden), market_catalog_products(*), market_departments(*)')
    .order('created_at', { ascending: false })
    .limit(limitCount);
  if (error) throwArabic(error, 'تعذر تحميل إدراجات المنشآت');
  return ((data || []) as any[]).map((r) => hydrateListingRow(r, new Map()));
}

export async function adminUpdateListingStatus(
  id: string,
  publishStatus: MarketListing['publish_status'],
  rejectionReason?: string,
  isBanned?: boolean
): Promise<void> {
  const { error } = await supabase
    .from('market_listings')
    .update({
      publish_status: publishStatus,
      rejection_reason: rejectionReason || null,
      ...(typeof isBanned === 'boolean' ? { is_banned: isBanned, ban_reason: isBanned ? rejectionReason || 'مخالفة' : null } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwArabic(error, 'تعذر تحديث حالة الإدراج');
  invalidateMarketplaceCache();
}

export async function fetchAdminBusinessesForMarket(search = '', limitCount = 50) {
  let q = supabase
    .from('businesses')
    .select('id, name, slug, city, phone, is_verified, is_active, is_hidden, market_store_hidden, market_store_hidden_reason, status')
    .order('name', { ascending: true })
    .limit(limitCount);
  if (search.trim()) {
    const clean = search.trim().replace(/[%_,]/g, ' ');
    q = q.or(`name.ilike.%${clean}%,city.ilike.%${clean}%,phone.ilike.%${clean}%`);
  }
  const { data, error } = await q;
  if (error) throwArabic(error, 'تعذر تحميل المنشآت');
  return data || [];
}

export async function adminToggleBusinessMarketStore(businessId: string, hidden: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('admin_toggle_business_market_store', {
    p_business_id: businessId,
    p_hidden: hidden,
    p_reason: reason || null,
  });
  if (error) throwArabic(error, 'تعذر تحديث حالة متجر المنشأة');
  invalidateMarketplaceCache();
}

export async function fetchActiveOffers(departmentId?: string, query = ''): Promise<MarketOffer[]> {
  triggerOfferAutoExpiry();

  const { data, error } = await supabase
    .from('market_offers')
    .select(
      `
      *,
      market_listings (*, market_catalog_products(*), market_departments(*)),
      businesses (id, name, slug, logo_url, city, phone, whatsapp, is_verified, badge_type, rating, review_count, is_active, is_hidden, market_store_hidden)
    `
    )
    .eq('status', 'active')
    .gt('ends_at', new Date().toISOString())
    .order('is_sponsored', { ascending: false })
    .order('discount_percent', { ascending: false });

  if (error) throwArabic(error, 'تعذر تحميل العروض');
  const now = Date.now();
  let offers = ((data || []) as any[])
    .filter((o) => new Date(o.starts_at).getTime() <= now && new Date(o.ends_at).getTime() > now)
    .filter((o) => o.market_listings?.publish_status === 'published' && !o.market_listings?.is_banned && isBusinessVisibleInMarket(o.businesses))
    .map((o) => ({
      ...o,
      listing: o.market_listings ? hydrateListingRow({ ...o.market_listings, businesses: o.businesses }, new Map()) : undefined,
      business: o.businesses || undefined,
    })) as MarketOffer[];

  if (departmentId && departmentId !== 'all') {
    offers = offers.filter((o) => o.listing?.department_id === departmentId);
  }
  const nq = normalizeArabicText(query);
  if (nq) {
    offers = offers.filter((o) => {
      const hay = normalizeArabicText(`${o.title} ${o.listing?.title || ''} ${o.business?.name || ''} ${o.listing?.governorate || ''}`);
      return hay.includes(nq);
    });
  }
  return offers;
}

export async function createMarketOffer(params: {
  listingId: string;
  offerType: MarketOffer['offer_type'];
  title: string;
  previousPrice?: number | null;
  offerPrice?: number | null;
  startsAt: string;
  endsAt: string;
  quantityLimit?: number | null;
  terms?: string;
}): Promise<MarketOffer> {
  const { data, error } = await supabase.rpc('market_create_offer', {
    p_listing_id: params.listingId,
    p_offer_type: params.offerType,
    p_title: params.title,
    p_previous_price: params.previousPrice ?? null,
    p_offer_price: params.offerPrice ?? null,
    p_starts_at: params.startsAt,
    p_ends_at: params.endsAt,
    p_quantity_limit: params.quantityLimit ?? null,
    p_terms: params.terms ?? null,
  });
  if (error) throwArabic(error, 'تعذر إنشاء العرض');
  invalidateMarketplaceCache();
  return data as MarketOffer;
}

export async function updateMarketOfferStatus(offerId: string, status: MarketOffer['status'], reason?: string): Promise<void> {
  const { error } = await supabase
    .from('market_offers')
    .update({ status, moderation_reason: reason || null, updated_at: new Date().toISOString() })
    .eq('id', offerId);
  if (error) throwArabic(error, 'تعذر تحديث حالة العرض');
  invalidateMarketplaceCache();
}

export async function toggleOfferSponsored(offerId: string, isSponsored: boolean): Promise<void> {
  const { error } = await supabase
    .from('market_offers')
    .update({ is_sponsored: isSponsored, updated_at: new Date().toISOString() })
    .eq('id', offerId);
  if (error) throwArabic(error, 'تعذر تحديث تمييز العرض');
  invalidateMarketplaceCache();
}

export async function reportMarketOffer(offerId: string, reason: string, details?: string): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يجب تسجيل الدخول لإرسال بلاغ');
  const { error } = await supabase.from('market_offer_reports').insert({
    offer_id: offerId,
    reporter_id: authData.user.id,
    reason,
    details: details || null,
  });
  if (error) throwArabic(error, 'تعذر إرسال البلاغ');
}

export async function fetchAdminOfferReports(): Promise<MarketOfferReport[]> {
  const { data, error } = await supabase
    .from('market_offer_reports')
    .select('*, market_offers(*, businesses(id, name))')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throwArabic(error, 'تعذر تحميل بلاغات العروض');
  return ((data || []) as any[]).map((r) => ({ ...r, offer: r.market_offers || null }));
}

export async function reviewOfferReport(
  reportId: string,
  status: 'reviewed_valid' | 'dismissed',
  adminNotes?: string,
  pauseOfferId?: string
): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('market_offer_reports')
    .update({
      status,
      admin_notes: adminNotes || null,
      reviewed_by: authData?.user?.id || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', reportId);
  if (error) throwArabic(error, 'تعذر مراجعة البلاغ');
  if (pauseOfferId && status === 'reviewed_valid') {
    await updateMarketOfferStatus(pauseOfferId, 'rejected', adminNotes || 'تم إيقاف العرض بناءً على مراجعة البلاغ');
  }
}

export async function fetchMyFavorites(): Promise<MarketFavorite[]> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) return [];
  const { data, error } = await supabase
    .from('market_favorites')
    .select('*, market_catalog_products(*), market_listings(*, businesses(id, name, logo_url, is_verified, badge_type, city))')
    .eq('user_id', authData.user.id)
    .order('created_at', { ascending: false });
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({
    ...r,
    catalog_product: r.market_catalog_products || null,
    listing: r.market_listings ? hydrateListingRow(r.market_listings, new Map()) : null,
  }));
}

export async function toggleMarketFavorite(params: { catalogProductId?: string; listingId?: string }): Promise<boolean> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يجب تسجيل الدخول لحفظ المنتجات في المفضلة');
  let q = supabase.from('market_favorites').select('id').eq('user_id', authData.user.id);
  if (params.catalogProductId) q = q.eq('catalog_product_id', params.catalogProductId);
  else if (params.listingId) q = q.eq('listing_id', params.listingId);

  const { data: existing } = await q.maybeSingle();
  if (existing?.id) {
    await supabase.from('market_favorites').delete().eq('id', existing.id);
    return false;
  }
  const { error } = await supabase.from('market_favorites').insert({
    user_id: authData.user.id,
    catalog_product_id: params.catalogProductId || null,
    listing_id: params.listingId || null,
  });
  if (error) throwArabic(error, 'تعذر الحفظ في المفضلة');
  return true;
}

export async function fetchMyCartItems(): Promise<MarketCartItem[]> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) return [];
  const { data, error } = await supabase
    .from('market_cart_items')
    .select('*, market_listings(*, businesses(id, name, logo_url, city, phone, whatsapp, is_verified, badge_type), market_catalog_products(*), market_departments(*))')
    .eq('user_id', authData.user.id)
    .order('created_at', { ascending: false });
  if (error) return [];
  return ((data || []) as any[])
    .filter((r) => r.market_listings)
    .map((r) => ({ ...r, listing: hydrateListingRow(r.market_listings, new Map()) }));
}

export async function addToMarketCart(listingId: string, quantity = 1): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يرجى تسجيل الدخول لاستخدام سلة المشتريات');
  const { data: existing } = await supabase
    .from('market_cart_items')
    .select('id, quantity')
    .eq('user_id', authData.user.id)
    .eq('listing_id', listingId)
    .maybeSingle();
  if (existing?.id) {
    const { error } = await supabase
      .from('market_cart_items')
      .update({ quantity: existing.quantity + Math.max(1, quantity), updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (error) throwArabic(error, 'تعذر تحديث السلة');
  } else {
    const { error } = await supabase.from('market_cart_items').insert({
      user_id: authData.user.id,
      listing_id: listingId,
      quantity: Math.max(1, quantity),
    });
    if (error) throwArabic(error, 'تعذر الإضافة إلى السلة');
  }
}

export async function updateCartItemQty(cartItemId: string, quantity: number): Promise<void> {
  if (quantity <= 0) {
    await supabase.from('market_cart_items').delete().eq('id', cartItemId);
    return;
  }
  const { error } = await supabase
    .from('market_cart_items')
    .update({ quantity, updated_at: new Date().toISOString() })
    .eq('id', cartItemId);
  if (error) throwArabic(error, 'تعذر تحديث الكمية');
}

export async function checkoutMarketCart(params: {
  items: MarketCartItem[];
  customerName: string;
  customerPhone: string;
  governorate?: string;
  city?: string;
  deliveryAddress?: string;
  fulfillmentMethod?: 'delivery' | 'pickup';
  notes?: string;
}): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يرجى تسجيل الدخول لإتمام الطلب');
  const orderGroupId = crypto.randomUUID();

  const rows = params.items
    .filter((it) => it.listing)
    .map((it) => {
      const l = it.listing!;
      const qty = Math.max(l.min_order_qty || 1, it.quantity);
      const calc = getVariantAndTierPrice(l, null, qty);
      return {
        listing_id: l.id,
        business_id: l.business_id || null,
        user_id: authData.user.id,
        order_group_id: orderGroupId,
        unit_price: calc.unitPrice,
        currency: l.currency,
        governorate: params.governorate || l.governorate || '',
        city: params.city || l.city || '',
        delivery_address: params.deliveryAddress || null,
        fulfillment_method: params.fulfillmentMethod || 'delivery',
        request_type: l.listing_kind === 'product' ? 'product_order' : 'service_inquiry',
        customer_name: params.customerName.trim(),
        customer_phone: params.customerPhone.trim(),
        quantity: qty,
        notes: params.notes?.trim() || null,
      };
    });

  if (rows.length === 0) throw new Error('السلة فارغة');
  const { error } = await supabase.from('market_requests').insert(rows);
  if (error) throwArabic(error, 'تعذر إرسال الطلب');

  await supabase.from('market_cart_items').delete().in('id', params.items.map((i) => i.id));
  for (const r of rows) {
    void supabase.rpc('market_record_listing_interaction', { p_listing_id: r.listing_id, p_kind: 'inquiry' });
  }
}

export async function fetchEligiblePromotionOrders(businessId: string): Promise<any[]> {
  const { data: authData } = await supabase.auth.getUser();
  const uid = authData?.user?.id;
  if (!uid) return [];
  const { data, error } = await supabase
    .from('ad_subscription_orders')
    .select('*, ad_packages(id, name, tier_key, visual_tier)')
    .in('ad_type', ['phone_feed', 'market_feed'])
    .eq('status', 'active')
    .gt('remaining_posts', 0)
    .or(`user_id.eq.${uid},business_id.eq.${businessId}`)
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data || []).filter((o: any) => !o.ends_at || new Date(o.ends_at).getTime() > Date.now());
}

export async function promoteListingWithOrder(listingId: string, orderId: string): Promise<MarketListing> {
  const { data, error } = await supabase.rpc('market_promote_listing', {
    p_listing_id: listingId,
    p_order_id: orderId,
  });
  if (error) throwArabic(error, 'تعذر ترويج الإدراج');
  invalidateMarketplaceCache();
  return data as MarketListing;
}

export async function submitMarketRequest(params: {
  listing: MarketListing;
  requestType: MarketRequest['request_type'];
  customerName: string;
  customerPhone: string;
  quantity?: number;
  preferredDate?: string;
  variantLabel?: string;
  fulfillmentMethod?: 'delivery' | 'pickup';
  deliveryAddress?: string;
  unitPriceOverride?: number | null;
  notes?: string;
}): Promise<MarketRequest> {
  const { data: authData } = await supabase.auth.getUser();
  const eff = getEffectivePrice(params.listing);
  const { data, error } = await supabase
    .from('market_requests')
    .insert({
      listing_id: params.listing.id,
      business_id: params.listing.business_id || null,
      user_id: authData?.user?.id || null,
      unit_price: params.unitPriceOverride !== undefined ? params.unitPriceOverride : eff.price,
      currency: params.listing.currency,
      request_type: params.requestType,
      customer_name: params.customerName.trim(),
      customer_phone: params.customerPhone.trim(),
      quantity: Math.max(params.listing.min_order_qty || 1, params.quantity || 1),
      preferred_date: params.preferredDate?.trim() || null,
      variant_label: params.variantLabel?.trim() || null,
      fulfillment_method: params.fulfillmentMethod || 'delivery',
      delivery_address: params.deliveryAddress?.trim() || null,
      notes: params.notes?.trim() || null,
    })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر إرسال الطلب');

  void supabase.rpc('market_record_listing_interaction', { p_listing_id: params.listing.id, p_kind: 'inquiry' });
  void trackMarketEvent({
    eventType: 'order_intent',
    sectionSlug: 'market',
    categorySlug: params.listing.department?.slug || null,
    entityType: 'market_listing',
    entityId: params.listing.id,
    productKey: params.listing.catalog_product?.model_number || params.listing.title,
    governorate: params.listing.governorate || params.listing.business?.city || null,
    priceAmount: eff.price,
    currency: params.listing.currency as any,
  });

  return data as MarketRequest;
}

export async function fetchBusinessMarketRequests(businessId: string): Promise<MarketRequest[]> {
  const { data, error } = await supabase
    .from('market_requests')
    .select('*, market_listings(id, title, listing_kind, price, currency)')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throwArabic(error, 'تعذر تحميل طلبات العملاء');
  return ((data || []) as any[]).map((r) => ({ ...r, listing: r.market_listings || null }));
}

export async function updateMarketRequestStatus(
  requestId: string,
  status: MarketRequest['status'],
  businessNotes?: string
): Promise<void> {
  const { error } = await supabase
    .from('market_requests')
    .update({ status, business_notes: businessNotes || null, updated_at: new Date().toISOString() })
    .eq('id', requestId);
  if (error) throwArabic(error, 'تعذر تحديث حالة الطلب');
}

export async function submitProductCatalogRequest(payload: {
  businessId: string;
  departmentId: string;
  productTypeKey?: string;
  title: string;
  brandName: string;
  modelNumber: string;
  gtin?: string;
  description: string;
  specs: Record<string, any>;
  images: string[];
  suggestedPrice?: number | null;
  currency: MarketCurrency;
}): Promise<MarketProductRequest> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يجب تسجيل الدخول أولاً');
  const { data, error } = await supabase
    .from('market_product_requests')
    .insert({
      business_id: payload.businessId,
      requested_by: authData.user.id,
      department_id: payload.departmentId,
      product_type_key: payload.productTypeKey || null,
      title: payload.title.trim(),
      brand_name: payload.brandName.trim(),
      model_number: payload.modelNumber.trim(),
      gtin: payload.gtin?.trim() || null,
      description: payload.description.trim(),
      specs: payload.specs || {},
      images: payload.images || [],
      suggested_price: payload.suggestedPrice ?? null,
      currency: payload.currency,
    })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر إرسال طلب إضافة المنتج');
  return data as MarketProductRequest;
}

export async function fetchProductCatalogRequests(businessId?: string): Promise<MarketProductRequest[]> {
  let q = supabase
    .from('market_product_requests')
    .select('*, businesses(id, name, logo_url, city)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (businessId) q = q.eq('business_id', businessId);
  const { data, error } = await q;
  if (error) throwArabic(error, 'تعذر تحميل طلبات المنتجات');
  return ((data || []) as any[]).map((r) => ({ ...r, business: r.businesses || null }));
}

export async function approveProductCatalogRequest(req: MarketProductRequest, adminNotes?: string): Promise<MarketCatalogProduct> {
  const prod = await upsertCatalogProduct({
    department_id: req.department_id,
    product_type_key: req.product_type_key || null,
    title: req.title,
    brand_name: req.brand_name,
    model_number: req.model_number,
    gtin: req.gtin || null,
    description: req.description,
    images: req.images || [],
    specs: req.specs || {},
    publish_status: 'published',
  });

  await supabase
    .from('market_product_requests')
    .update({
      status: 'approved',
      admin_notes: adminNotes || null,
      approved_catalog_product_id: prod.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', req.id);

  invalidateMarketplaceCache();
  return prod;
}

export async function rejectProductCatalogRequest(requestId: string, adminNotes: string): Promise<void> {
  const { error } = await supabase
    .from('market_product_requests')
    .update({ status: 'rejected', admin_notes: adminNotes, updated_at: new Date().toISOString() })
    .eq('id', requestId);
  if (error) throwArabic(error, 'تعذر رفض الطلب');
}

export async function submitMarketTaxonomyRequest(payload: {
  businessId?: string;
  requestKind: MarketTaxonomyRequest['request_kind'];
  departmentId?: string;
  productTypeKey?: string;
  labelAr: string;
  labelEn?: string;
  fieldType?: string;
  unitAr?: string;
  notes?: string;
}): Promise<MarketTaxonomyRequest> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يجب تسجيل الدخول أولاً');
  const { data, error } = await supabase
    .from('market_taxonomy_requests')
    .insert({
      business_id: payload.businessId || null,
      requested_by: authData.user.id,
      request_kind: payload.requestKind,
      department_id: payload.departmentId || null,
      product_type_key: payload.productTypeKey || null,
      label_ar: payload.labelAr.trim(),
      label_en: payload.labelEn?.trim() || null,
      field_type: payload.fieldType || 'text',
      unit_ar: payload.unitAr?.trim() || null,
      notes: payload.notes?.trim() || null,
    })
    .select()
    .single();
  if (error) throwArabic(error, 'تعذر إرسال طلب الإضافة اليدوية');
  return data as MarketTaxonomyRequest;
}

export async function fetchMarketTaxonomyRequests(businessId?: string): Promise<MarketTaxonomyRequest[]> {
  let q = supabase
    .from('market_taxonomy_requests')
    .select('*, businesses(id, name, city)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (businessId) q = q.eq('business_id', businessId);
  const { data, error } = await q;
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({ ...r, business: r.businesses || null }));
}

export async function approveMarketTaxonomyRequest(req: MarketTaxonomyRequest, adminNotes?: string): Promise<void> {
  const slugSafe = (req.label_en || req.label_ar)
    .toLowerCase()
    .replace(/[^a-z0-9\u0621-\u064A]+/g, '_')
    .replace(/^_+|_+$/g, '') || `custom_${Date.now().toString(36)}`;

  if (req.request_kind === 'department') {
    await upsertMarketDepartment({
      slug: `custom_${slugSafe}_${Date.now().toString(36).slice(-3)}`,
      name_ar: req.label_ar,
      parent_id: req.department_id || null,
      listing_mode: 'hybrid',
      is_active: true,
    });
  } else if (req.request_kind === 'brand') {
    await upsertMarketBrand({
      name_ar: req.label_ar,
      name_en: req.label_en || undefined,
      slug: slugSafe,
    });
  } else if (req.request_kind === 'unit') {
    await upsertMarketUnit({
      code: slugSafe,
      label_ar: req.label_ar,
    });
  } else if ((req.request_kind === 'attribute' || req.request_kind === 'product_type') && req.department_id) {
    await upsertMarketAttributeSchema({
      department_id: req.department_id,
      product_type_key: req.request_kind === 'product_type' ? slugSafe : req.product_type_key || null,
      product_type_label: req.request_kind === 'product_type' ? req.label_ar : null,
      field_key: req.request_kind === 'product_type' ? 'specs_note' : slugSafe,
      label_ar: req.request_kind === 'product_type' ? 'مواصفات إضافية' : req.label_ar,
      field_type: (req.field_type as any) || 'text',
      unit_ar: req.unit_ar || null,
      is_filterable: true,
      is_comparable: true,
      show_on_card: true,
      is_active: true,
    });
  }

  const { data: authData } = await supabase.auth.getUser();
  await supabase
    .from('market_taxonomy_requests')
    .update({
      status: 'approved',
      admin_notes: adminNotes || null,
      reviewed_by: authData?.user?.id || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', req.id);

  invalidateMarketplaceCache();
}

export async function rejectMarketTaxonomyRequest(id: string, adminNotes: string): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('market_taxonomy_requests')
    .update({
      status: 'rejected',
      admin_notes: adminNotes,
      reviewed_by: authData?.user?.id || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throwArabic(error, 'تعذر رفض الطلب');
}

export async function fetchMarketplaceIntelligenceSummary() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [searchesRes, listingsRes, priceHistRes, requestsRes, offersRes] = await Promise.all([
    supabase.from('mi_search_logs').select('raw_query, category_slug, governorate, results_count').gte('created_at', since).limit(500),
    supabase.from('market_listings').select('id, title, price, currency, governorate, views_count, clicks_count, inquiries_count, ad_tier, business_id, businesses(name), market_departments(name_ar)').eq('publish_status', 'published').limit(500),
    supabase.from('market_price_history').select('listing_id, old_price, new_price, currency, changed_at').gte('changed_at', since).order('changed_at', { ascending: false }).limit(200),
    supabase.from('market_requests').select('listing_id, business_id, status').gte('created_at', since).limit(500),
    supabase.from('market_offers').select('id, title, discount_percent, status, is_sponsored').limit(200),
  ]);

  const searchMap = new Map<string, number>();
  const deptSearchMap = new Map<string, number>();
  for (const s of searchesRes.data || []) {
    const q = String((s as any).raw_query || '').trim();
    if (q) searchMap.set(q, (searchMap.get(q) || 0) + 1);
    const cat = String((s as any).category_slug || '').trim();
    if (cat && cat !== 'all') deptSearchMap.set(cat, (deptSearchMap.get(cat) || 0) + 1);
  }
  const topSearches = Array.from(searchMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([query, count]) => ({ query, count }));

  const topSearchedCategories = Array.from(deptSearchMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([category, count]) => ({ category, count }));

  const listings = (listingsRes.data || []) as any[];
  const mostViewed = [...listings].sort((a, b) => (b.views_count || 0) - (a.views_count || 0)).slice(0, 10);
  const mostOrdered = [...listings].sort((a, b) => (b.inquiries_count || 0) - (a.inquiries_count || 0)).slice(0, 10);
  const zeroDemand = listings.filter((l) => (l.views_count || 0) <= 2 && (l.inquiries_count || 0) === 0).slice(0, 10);
  const promotedPerformance = listings.filter((l) => l.ad_tier && l.ad_tier !== 'free');

  const merchantMap = new Map<string, { name: string; listings: number; views: number; inquiries: number }>();
  for (const l of listings) {
    const key = l.business_id || 'individual';
    const cur = merchantMap.get(key) || { name: l.businesses?.name || 'بائع فرد', listings: 0, views: 0, inquiries: 0 };
    cur.listings += 1;
    cur.views += l.views_count || 0;
    cur.inquiries += l.inquiries_count || 0;
    merchantMap.set(key, cur);
  }
  const topMerchants = Array.from(merchantMap.values())
    .sort((a, b) => b.inquiries * 3 + b.views - (a.inquiries * 3 + a.views))
    .slice(0, 10);

  return {
    topSearches,
    topSearchedCategories,
    mostViewed,
    mostOrdered,
    topMerchants,
    zeroDemand,
    promotedPerformance,
    priceChanges: priceHistRes.data || [],
    requestsCount: (requestsRes.data || []).length,
    activeOffersCount: (offersRes.data || []).filter((o: any) => o.status === 'active').length,
  };
}

export function getAdTierBadgeLabel(tier?: MarketAdTier | string): string | null {
  if (tier === 'vip') return 'VIP';
  if (tier === 'pro') return 'مميز';
  if (tier === 'basic') return 'ممول';
  return null;
}

// ==================== المرحلة 3-5: المخزون المتزامن، تتبع الطلبات، الشكاوى، الاستيراد الجماعي والباقات ====================

export const FULFILLMENT_STAGE_LABELS: Record<string, string> = {
  pending: 'بانتظار التأكيد',
  confirmed: 'تم التأكيد',
  preparing: 'قيد التجهيز',
  ready_for_pickup: 'جاهز للاستلام',
  shipped: 'تم الشحن / في الطريق',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${file.name}_${file.size}_${file.lastModified}`;
}

export async function uploadMarketImageDedup(
  file: File,
  existingHashes: string[] = [],
  folder = 'listings'
): Promise<{ url: string; hash: string; isDuplicate: boolean }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح فقط');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز الحد المسموح (12MB)');
  }
  const hash = await computeFileSha256(file);
  if (existingHashes.includes(hash)) {
    return { url: '', hash, isDuplicate: true };
  }
  const url = await uploadMarketImage(file, folder);
  return { url, hash, isDuplicate: false };
}

export async function fetchMyMarketOrders(): Promise<MarketRequest[]> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) return [];
  const { data, error } = await supabase
    .from('market_requests')
    .select('*, market_listings(id, title, images, price, currency, catalog_product_id, businesses(id, name, phone, whatsapp))')
    .eq('user_id', authData.user.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({
    ...r,
    listing: r.market_listings
      ? {
          ...r.market_listings,
          business: r.market_listings.businesses || null,
        }
      : null,
  }));
}

export async function updateMarketOrderStage(params: {
  requestId: string;
  status: MarketRequest['status'];
  fulfillmentStage?: string;
  businessNotes?: string;
}): Promise<MarketRequest> {
  const { data, error } = await supabase.rpc('market_update_order_stage', {
    p_request_id: params.requestId,
    p_status: params.status,
    p_fulfillment_stage: params.fulfillmentStage || null,
    p_business_notes: params.businessNotes || null,
  });
  if (error) throwArabic(error, 'تعذر تحديث حالة الطلب والمخزون');
  invalidateMarketplaceCache();
  return data as MarketRequest;
}

export async function submitMarketOrderComplaint(params: {
  requestId: string;
  businessId?: string | null;
  reason: string;
  details?: string;
}): Promise<void> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) throw new Error('يجب تسجيل الدخول لتقديم شكوى');
  const { error } = await supabase.from('market_order_complaints').insert({
    request_id: params.requestId,
    user_id: authData.user.id,
    business_id: params.businessId || null,
    reason: params.reason.trim(),
    details: params.details?.trim() || null,
  });
  if (error) throwArabic(error, 'تعذر إرسال الشكوى');
}

export async function fetchAdminOrderComplaints() {
  const { data, error } = await supabase
    .from('market_order_complaints')
    .select('*, market_requests(id, customer_name, customer_phone, quantity, fulfillment_stage, status, created_at), businesses(id, name)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({
    ...r,
    request: r.market_requests || null,
    business: r.businesses || null,
  }));
}

export async function reviewAdminOrderComplaint(
  id: string,
  status: 'investigating' | 'resolved' | 'dismissed',
  adminNotes?: string
): Promise<void> {
  const { error } = await supabase
    .from('market_order_complaints')
    .update({ status, admin_notes: adminNotes || null, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throwArabic(error, 'تعذر تحديث الشكوى');
}

export async function fetchBusinessInventoryLogs(businessId: string) {
  const { data, error } = await supabase
    .from('market_inventory_logs')
    .select('*, market_listings(id, title)')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(80);
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({ ...r, listing: r.market_listings || null }));
}

export async function adjustListingStock(params: {
  listingId: string;
  businessId: string;
  oldQty: number | null;
  newQty: number;
  lowStockThreshold?: number;
  reason?: 'manual_update' | 'bulk_edit' | 'import';
  notes?: string;
}): Promise<void> {
  const avail =
    params.newQty <= 0
      ? 'out_of_stock'
      : params.newQty <= (params.lowStockThreshold ?? 3)
        ? 'low_stock'
        : 'in_stock';

  const { error } = await supabase
    .from('market_listings')
    .update({ stock_qty: params.newQty, availability_status: avail, updated_at: new Date().toISOString() })
    .eq('id', params.listingId);
  if (error) throwArabic(error, 'تعذر تحديث المخزون');

  const { data: authData } = await supabase.auth.getUser();
  await supabase.from('market_inventory_logs').insert({
    listing_id: params.listingId,
    business_id: params.businessId,
    old_qty: params.oldQty,
    new_qty: params.newQty,
    change_delta: params.newQty - (params.oldQty || 0),
    reason: params.reason || 'manual_update',
    changed_by: authData?.user?.id || null,
    notes: params.notes || null,
  });
  invalidateMarketplaceCache();
}

export async function bulkUpdateBusinessListings(
  businessId: string,
  items: MarketListing[],
  updates: {
    priceDeltaPercent?: number;
    fixedPrice?: number | null;
    stockQty?: number | null;
    publishStatus?: MarketListing['publish_status'];
    departmentId?: string;
  }
): Promise<number> {
  let updatedCount = 0;
  for (const item of items) {
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (updates.fixedPrice !== undefined && updates.fixedPrice !== null) {
      patch.price = updates.fixedPrice;
    } else if (updates.priceDeltaPercent && item.price !== null) {
      patch.price = Math.max(0, Number((item.price * (1 + updates.priceDeltaPercent / 100)).toFixed(2)));
    }
    if (updates.stockQty !== undefined && updates.stockQty !== null) {
      patch.stock_qty = updates.stockQty;
      patch.availability_status =
        updates.stockQty <= 0 ? 'out_of_stock' : updates.stockQty <= (item.low_stock_threshold ?? 3) ? 'low_stock' : 'in_stock';
    }
    if (updates.publishStatus) patch.publish_status = updates.publishStatus;
    if (updates.departmentId) patch.department_id = updates.departmentId;

    const { error } = await supabase.from('market_listings').update(patch).eq('id', item.id).eq('business_id', businessId);
    if (!error) {
      updatedCount++;
      if (updates.stockQty !== undefined && updates.stockQty !== null && updates.stockQty !== item.stock_qty) {
        await supabase.from('market_inventory_logs').insert({
          listing_id: item.id,
          business_id: businessId,
          old_qty: item.stock_qty,
          new_qty: updates.stockQty,
          change_delta: updates.stockQty - (item.stock_qty || 0),
          reason: 'bulk_edit',
          notes: 'تعديل جماعي',
        });
      }
    }
  }
  invalidateMarketplaceCache();
  return updatedCount;
}

export async function fetchBusinessMarketPackageLimits(businessId: string) {
  try {
    const { data, error } = await supabase.rpc('market_get_business_limits', { p_business_id: businessId });
    if (error || !data) return {};
    return data as Record<string, any>;
  } catch {
    return {};
  }
}

export async function fetchAdminMarketPackages() {
  const { data, error } = await supabase
    .from('ad_packages')
    .select('id, code, name, ad_type, tier_key, duration_days, post_quota, default_price_yer, default_price_usd, is_active, market_limits')
    .order('sort_order', { ascending: true });
  if (error) return [];
  return data || [];
}

export async function updatePackageMarketLimits(packageId: string, limits: Record<string, any>): Promise<void> {
  const { error } = await supabase
    .from('ad_packages')
    .update({ market_limits: limits, updated_at: new Date().toISOString() })
    .eq('id', packageId);
  if (error) throwArabic(error, 'تعذر تحديث حدود الباقة');
}

export async function deleteBusinessMarketListing(listingId: string, businessId: string): Promise<void> {
  const { error } = await supabase
    .from('market_listings')
    .delete()
    .eq('id', listingId)
    .eq('business_id', businessId);
  if (error) throwArabic(error, 'تعذر حذف المنتج من متجرك');
}

export async function fetchMarketGeneralSettings() {
  try {
    const { data } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', 'market_general_settings')
      .maybeSingle();
    if (data?.value) return JSON.parse(data.value);
  } catch {}
  return {
    allow_platform_orders: true,
    allow_direct_orders: true,
    require_product_review: false,
    default_delivery_note: 'يتم تحديد رسوم وتفاصيل التوصيل مع التاجر حسب المنطقة',
    allow_owner_direct_add: false,
    allow_owner_product_edit: false,
    allow_owner_product_delete: false,
  };
}

export async function saveMarketGeneralSettings(settings: Record<string, any>): Promise<void> {
  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: 'market_general_settings',
      value: JSON.stringify(settings),
      description: 'الإعدادات العامة للسوق وطرق البيع ومراجعة المنتجات',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) throwArabic(error, 'تعذر حفظ إعدادات السوق العامة');
}

export async function fetchAdminAllOrders(limitCount = 120) {
  const { data, error } = await supabase
    .from('market_requests')
    .select('*, market_listings(id, title, currency), businesses(id, name)')
    .order('created_at', { ascending: false })
    .limit(limitCount);
  if (error) return [];
  return ((data || []) as any[]).map((r) => ({
    ...r,
    listing: r.market_listings || null,
    business: r.businesses || null,
  }));
}
