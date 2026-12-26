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

export function getAnonymousSessionHash(): string {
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

function isAlreadySentInSession(dedupKey: string): boolean {
  try {
    const raw = sessionStorage.getItem(SENT_CACHE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return list.includes(dedupKey);
  } catch {
    return false;
  }
}

function markSentInSession(dedupKey: string): void {
  try {
    const raw = sessionStorage.getItem(SENT_CACHE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (list.includes(dedupKey)) return;
    const next = [...list.slice(-120), dedupKey];
    sessionStorage.setItem(SENT_CACHE_KEY, JSON.stringify(next));
  } catch {}
}

function sanitizeText(val?: string | null, max = 140): string | null {
  if (!val) return null;
  const cleaned = String(val).trim().slice(0, max);
  if (!cleaned || /\d{7,}|@/.test(cleaned)) return null;
  return cleaned;
}

export function resolveSectionSlug(sectionOrLabel?: string | null): string {
  const raw = String(sectionOrLabel || '').trim();
  if (!raw) return 'markets';
  const low = raw.toLowerCase();
  if (['all', 'top', 'latest', 'businesses', 'people', 'media', 'phones', 'real-estate', 'auctions', 'jobs', 'community', 'energy', 'factories', 'workshops'].includes(low)) {
    return low;
  }
  if (raw.includes('هواتف') || raw.includes('أجهزة') || low.includes('phone')) return 'phones';
  if (raw.includes('عقار') || low.includes('real')) return 'real-estate';
  if (raw.includes('مزاد') || low.includes('auction')) return 'auctions';
  if (raw.includes('وظائف') || raw.includes('وظيف') || low.includes('job')) return 'jobs';
  if (raw.includes('منشآت') || raw.includes('منشأة') || raw.includes('أعمال') || low.includes('biz')) return 'businesses';
  if (raw.includes('طاقة') || raw.includes('شمسي')) return 'energy';
  return raw.slice(0, 80);
}

export async function trackMarketSearch(params: {
  rawQuery: string;
  sectionSlug?: string | null;
  categorySlug?: string | null;
  governorate?: string | null;
  resultsCount: number;
  source?: string;
}): Promise<boolean> {
  try {
    const q = sanitizeText(params.rawQuery, 140);
    if (!q || q.length < 2) return false;
    const sessionHash = getAnonymousSessionHash();
    const sec = resolveSectionSlug(params.sectionSlug || 'all');
    const gov = sanitizeText(params.governorate, 60);
    const cat = sanitizeText(params.categorySlug, 80);
    const dedupKey = `srch:${sessionHash}:${getHourBucket()}:${sec}:${cat || 'all'}:${gov || 'all'}:${q.toLowerCase()}`;
    if (isAlreadySentInSession(dedupKey)) return false;

    const { data, error } = await supabase.rpc('mi_track_search', {
      p_raw_query: q,
      p_section_slug: sec,
      p_category_slug: cat,
      p_governorate: gov,
      p_results_count: Math.max(0, Math.floor(params.resultsCount ?? 0)),
      p_source: params.source || 'search_page',
      p_session_hash: sessionHash,
      p_dedup_key: dedupKey,
    });
    if (error || data === false) return false;
    markSentInSession(dedupKey);
    return true;
  } catch {
    return false;
  }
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
}): Promise<boolean> {
  try {
    const sessionHash = getAnonymousSessionHash();
    const win = params.dedupWindow ?? 'hour';
    const dedupKey =
      win === 'none'
        ? null
        : `${params.eventType}:${sessionHash}:${win === 'hour' ? getHourBucket() : 'once'}:${params.entityType || 'x'}:${params.entityId || params.productKey || '0'}`;

    if (dedupKey && isAlreadySentInSession(dedupKey)) return false;

    const { data, error } = await supabase.rpc('mi_track_event', {
      p_event_type: params.eventType,
      p_section_slug: params.sectionSlug ? resolveSectionSlug(params.sectionSlug) : null,
      p_category_slug: sanitizeText(params.categorySlug, 80),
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
    if (error || data === false) return false;
    if (dedupKey) markSentInSession(dedupKey);
    return true;
  } catch {
    return false;
  }
}
