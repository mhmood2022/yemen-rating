import { supabase } from '../lib/supabase';
import type { OfferScope, OfferStatusV2 } from '../types/commercePhase2';

export interface OfferV2Record {
  id: string;
  business_id: string;
  listing_id?: string | null;
  service_id?: string | null;
  offer_scope: OfferScope;
  offer_type: 'price_discount' | 'bundle' | 'special_benefit';
  title: string;
  description?: string;
  images?: string[];
  previous_price?: number | null;
  offer_price?: number | null;
  currency: 'YER' | 'USD' | 'SAR';
  discount_percent: number;
  quantity_limit?: number | null;
  is_flash_deal?: boolean;
  coupon_code?: string | null;
  terms?: string | null;
  starts_at: string;
  ends_at: string;
  status: OfferStatusV2;
  is_sponsored?: boolean;
  bundle_items?: any[];
  created_at: string;
  business?: { id: string; name: string; slug?: string | null; city?: string | null; logo_url?: string | null; is_verified?: boolean; badge_type?: string } | null;
  listing?: { id: string; title: string; department_id?: string; governorate?: string; images?: string[]; price?: number | null; currency?: string; catalog_product_id?: string | null; listing_kind?: string } | null;
  service?: { id: string; name_ar?: string; name?: string; price?: number | null; currency?: string } | null;
  targets?: Array<{ id: string; target_type: 'listing' | 'service'; target_id: string }>;
}

export interface MarketCouponRecord {
  id: string;
  code: string;
  business_id?: string | null;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  currency: 'YER' | 'USD' | 'SAR';
  min_order_amount: number;
  max_uses?: number | null;
  used_count: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  business?: { id: string; name: string; logo_url?: string | null } | null;
}

let lastOfferSyncAt = 0;
export async function syncOfferLifecycleThrottled(): Promise<void> {
  const now = Date.now();
  if (now - lastOfferSyncAt < 60000) return;
  lastOfferSyncAt = now;
  try {
    await supabase.rpc('market_sync_offer_lifecycle');
  } catch {
    // آمن قبل تشغيل migration 20261228
  }
}

function isSchemaMissingError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST200' ||
    code === 'PGRST204' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find')
  );
}

export async function fetchBusinessOffersV2(businessId: string): Promise<OfferV2Record[]> {
  await syncOfferLifecycleThrottled();
  const { data, error } = await supabase
    .from('market_offers')
    .select(`
      *,
      listing:market_listings(id, title, department_id, images, price, currency, catalog_product_id, listing_kind),
      service:business_services(id, name_ar, name, price, currency),
      targets:market_offer_targets(id, target_type, target_id)
    `)
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (!error) return (data || []) as OfferV2Record[];

  if (isSchemaMissingError(error)) {
    const { data: v1, error: v1Err } = await supabase
      .from('market_offers')
      .select('*, listing:market_listings(id, title, department_id, images, price, currency, catalog_product_id, listing_kind)')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });
    if (v1Err) throw new Error(v1Err.message);
    return (v1 || []) as OfferV2Record[];
  }

  throw new Error(error.message);
}

export async function fetchPublicActiveOffersV2(params?: {
  departmentId?: string;
  query?: string;
  governorate?: string;
}): Promise<OfferV2Record[]> {
  await syncOfferLifecycleThrottled();
  const nowIso = new Date().toISOString();

  let rawRows: any[] | null = null;
  const v2Res = await supabase
    .from('market_offers')
    .select(`
      *,
      business:businesses(id, name, slug, city, logo_url, is_verified, badge_type, is_hidden, status),
      listing:market_listings(id, title, department_id, images, price, currency, catalog_product_id, listing_kind),
      service:business_services(id, name_ar, name, price, currency),
      targets:market_offer_targets(id, target_type, target_id)
    `)
    .eq('status', 'active')
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .order('is_sponsored', { ascending: false })
    .order('created_at', { ascending: false });

  if (!v2Res.error) {
    rawRows = v2Res.data || [];
  } else if (isSchemaMissingError(v2Res.error)) {
    const v1Res = await supabase
      .from('market_offers')
      .select(`
        *,
        business:businesses(id, name, slug, city, logo_url, is_verified, badge_type, is_hidden, status),
        listing:market_listings(id, title, department_id, images, price, currency, catalog_product_id, listing_kind)
      `)
      .eq('status', 'active')
      .lte('starts_at', nowIso)
      .gt('ends_at', nowIso)
      .order('created_at', { ascending: false });

    if (v1Res.error) throw new Error(v1Res.error.message);
    rawRows = v1Res.data || [];
  } else {
    throw new Error(v2Res.error.message);
  }

  let items = (rawRows || []).filter((o) => {
    const b = o.business;
    return !b || (!b.is_hidden && String(b.status || '').toLowerCase() !== 'hidden');
  }) as OfferV2Record[];

  if (params?.departmentId && params.departmentId !== 'all') {
    items = items.filter((o) => !o.listing || o.listing.department_id === params.departmentId);
  }
  if (params?.governorate && params.governorate !== 'all') {
    items = items.filter((o) => {
      const hay = `${o.listing?.governorate || ''} ${o.business?.city || ''}`;
      return hay.includes(params.governorate!);
    });
  }
  if (params?.query?.trim()) {
    const q = params.query.trim().toLowerCase();
    items = items.filter((o) =>
      `${o.title} ${o.description || ''} ${o.business?.name || ''} ${o.listing?.title || ''}`.toLowerCase().includes(q)
    );
  }

  return items;
}

export async function fetchActiveCoupons(): Promise<MarketCouponRecord[]> {
  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('market_coupons')
      .select('*, business:businesses(id, name, logo_url)')
      .eq('is_active', true)
      .lte('starts_at', nowIso)
      .gt('ends_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error || !data) return [];
    return data as MarketCouponRecord[];
  } catch {
    return [];
  }
}

export async function createOfferV2(input: {
  businessId: string;
  offerScope: OfferScope;
  offerType: 'price_discount' | 'bundle' | 'special_benefit';
  title: string;
  description?: string;
  listingIds?: string[];
  serviceId?: string | null;
  previousPrice?: number | null;
  offerPrice?: number | null;
  currency?: 'YER' | 'USD' | 'SAR';
  startsAt: string;
  endsAt: string;
  terms?: string;
  status?: OfferStatusV2;
  images?: string[];
}): Promise<OfferV2Record> {
  if (!input.title.trim()) throw new Error('عنوان العرض مطلوب');
  if (new Date(input.endsAt) <= new Date(input.startsAt)) {
    throw new Error('تاريخ نهاية العرض يجب أن يكون بعد تاريخ البداية');
  }

  if (input.previousPrice !== null && input.previousPrice !== undefined && input.offerPrice !== null && input.offerPrice !== undefined) {
    if (input.previousPrice <= 0 || input.offerPrice < 0) {
      throw new Error('الأسعار يجب أن تكون قيماً موجبة صحيحة');
    }
    if (input.offerType === 'price_discount' && input.offerPrice >= input.previousPrice) {
      throw new Error('السعر الترويجي يجب أن يكون أقل من السعر الأصلي الحقيقي');
    }
  }

  const primaryListingId =
    input.offerScope === 'listing' || input.offerScope === 'multi_listing'
      ? (input.listingIds && input.listingIds[0]) || null
      : null;

  // التحقق من السعر السابق الحقيقي عبر سجل الأسعار (market_price_history) لمنع التضخيم الوهمي
  if (primaryListingId && input.offerPrice !== null && input.offerPrice !== undefined) {
    const { data: hist } = await supabase
      .from('market_price_history')
      .select('new_price')
      .eq('listing_id', primaryListingId)
      .order('created_at', { ascending: false })
      .limit(5);
    const maxHistorical = (hist || []).reduce((mx: number, r: any) => Math.max(mx, Number(r.new_price || 0)), 0);
    if (maxHistorical > 0 && input.previousPrice && input.previousPrice > maxHistorical * 1.4) {
      throw new Error(`السعر السابق المُدخل (${input.previousPrice}) أعلى بكثير من السعر المسجل تاريخياً للمنتج (${maxHistorical})`);
    }
  }

  const discountPct =
    input.previousPrice && input.offerPrice !== null && input.offerPrice !== undefined && input.previousPrice > input.offerPrice
      ? Math.round(((input.previousPrice - input.offerPrice) / input.previousPrice) * 100)
      : 0;

  if ((input.offerScope === 'listing' || input.offerScope === 'multi_listing') && !primaryListingId) {
    throw new Error('يرجى اختيار منتج واحد على الأقل لهذا العرض');
  }
  if (input.offerScope === 'service' && !input.serviceId) {
    throw new Error('يرجى اختيار الخدمة المرتبطة بالعرض');
  }

  const startTime = new Date(input.startsAt).getTime();
  const resolvedStatus: OfferStatusV2 =
    input.status === 'draft'
      ? 'draft'
      : startTime > Date.now()
      ? 'scheduled'
      : input.status || 'active';

  const { data: userData } = await supabase.auth.getUser();

  const { data: created, error } = await supabase
    .from('market_offers')
    .insert({
      business_id: input.businessId,
      listing_id: primaryListingId,
      service_id: input.offerScope === 'service' ? input.serviceId : null,
      offer_scope: input.offerScope,
      offer_type: input.offerType,
      title: input.title.trim(),
      description: String(input.description || '').trim(),
      images: input.images || [],
      previous_price: input.previousPrice ?? null,
      offer_price: input.offerPrice ?? null,
      currency: input.currency || 'YER',
      discount_percent: discountPct,
      terms: input.terms?.trim() || null,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      status: resolvedStatus,
      created_by: userData?.user?.id || null,
    })
    .select('*')
    .single();

  if (error || !created) throw new Error(error?.message || 'تعذر حفظ العرض');

  try {
    if ((input.offerScope === 'multi_listing' || input.offerScope === 'listing') && input.listingIds && input.listingIds.length > 0) {
      const targets = input.listingIds.map((lid) => ({
        offer_id: created.id,
        target_type: 'listing' as const,
        target_id: lid,
      }));
      await supabase.from('market_offer_targets').upsert(targets, { onConflict: 'offer_id,target_type,target_id' });
    } else if (input.offerScope === 'service' && input.serviceId) {
      await supabase.from('market_offer_targets').upsert(
        { offer_id: created.id, target_type: 'service', target_id: input.serviceId },
        { onConflict: 'offer_id,target_type,target_id' }
      );
    }
  } catch {}

  return created as OfferV2Record;
}

export async function updateOfferStatusV2(offerId: string, status: OfferStatusV2): Promise<void> {
  const { error } = await supabase.from('market_offers').update({ status }).eq('id', offerId);
  if (error) throw new Error(error.message);
}
