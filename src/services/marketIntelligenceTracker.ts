import { supabase } from '../lib/supabase';

export type MiEventType =
  | 'search'
  | 'search_click'
  | 'listing_view'
  | 'business_view'
  | 'ad_view'
  | 'bookmark'
  | 'contact_click'
  | 'ad_publish'
  | 'price_update'
  | 'order_intent';

const SESSION_KEY = 'yr_mi_session_v1';
const SENT_CACHE_KEY = 'yr_mi_dedup_v1';

function getAnonymousSessionHash(): string {
  try {
    let s = sessionStorage.getItem(SESSION_KEY);
    if (!s) {
      s = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, s);
    }
    return s;
  } catch {
    return 's_anon';
  }
}

function getHourBucket(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}-${d.getUTCHours()}`;
}

function alreadySentInSession(dedupKey: string): boolean {
  try {
    const raw = sessionStorage.getItem(SENT_CACHE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (list.includes(dedupKey)) return true;
    const next = [...list.slice(-120), dedupKey];
    sessionStorage.setItem(SENT_CACHE_KEY, JSON.stringify(next));
    return false;
  } catch {
    return false;
  }
}

function sanitizeText(val?: string | null, max = 140): string | null {
  if (!val) return null;
  const cleaned = String(val).trim().slice(0, max);
  if (!cleaned || /\d{7,}|@/.test(cleaned)) return null;
  return cleaned;
}

export async function trackMarketSearch(params: {
  rawQuery: string;
  sectionSlug?: string | null;
  categorySlug?: string | null;
  governorate?: string | null;
  resultsCount: number;
  source?: string;
}): Promise<void> {
  try {
    const q = sanitizeText(params.rawQuery, 140);
    if (!q || q.length < 2) return;
    const sessionHash = getAnonymousSessionHash();
    const dedupKey = `srch:${sessionHash}:${getHourBucket()}:${params.sectionSlug || 'all'}:${q.toLowerCase()}`;
    if (alreadySentInSession(dedupKey)) return;

    await supabase.rpc('mi_track_search', {
      p_raw_query: q,
      p_section_slug: params.sectionSlug || null,
      p_category_slug: params.categorySlug || null,
      p_governorate: sanitizeText(params.governorate, 60),
      p_results_count: Math.max(0, Math.floor(params.resultsCount || 0)),
      p_source: params.source || 'search_page',
      p_session_hash: sessionHash,
      p_dedup_key: dedupKey,
    });
  } catch {}
}

export async function trackMarketEvent(params: {
  eventType: MiEventType;
  sectionSlug?: string | null;
  categorySlug?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  productKey?: string | null;
  governorate?: string | null;
  priceAmount?: number | null;
  currency?: 'YER' | 'USD' | 'SAR' | null;
  source?: string;
  dedupWindow?: 'session' | 'hour' | 'none';
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const sessionHash = getAnonymousSessionHash();
    const win = params.dedupWindow ?? 'hour';
    const dedupKey =
      win === 'none'
        ? null
        : `${params.eventType}:${sessionHash}:${win === 'hour' ? getHourBucket() : 'once'}:${params.entityType || 'x'}:${params.entityId || params.productKey || '0'}`;

    if (dedupKey && alreadySentInSession(dedupKey)) return;

    await supabase.rpc('mi_track_event', {
      p_event_type: params.eventType,
      p_section_slug: params.sectionSlug || null,
      p_category_slug: params.categorySlug || null,
      p_entity_type: params.entityType || null,
      p_entity_id: params.entityId ? String(params.entityId).slice(0, 120) : null,
      p_product_key: sanitizeText(params.productKey, 160),
      p_governorate: sanitizeText(params.governorate, 60),
      p_price_amount: params.priceAmount && params.priceAmount > 0 ? params.priceAmount : null,
      p_currency: params.currency || null,
      p_source: params.source || 'web',
      p_session_hash: sessionHash,
      p_dedup_key: dedupKey,
      p_metadata: params.metadata || {},
    });
  } catch {}
}
