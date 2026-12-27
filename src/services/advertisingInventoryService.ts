import { supabase } from '../lib/supabase';
import type { AdInventorySlot, CategoryPolicyRecord, HomeLayoutSection } from '../types/commercePhase2';

export interface SlotAvailabilityInfo {
  slot_id: string;
  code: string;
  max_concurrent_ads: number;
  active_bookings: number;
  available_spots: number;
  is_available: boolean;
}

export interface CampaignRealMetrics {
  impressions: number;
  clicks: number;
  business_opens: number;
  product_opens: number;
  contact_clicks: number;
}

export async function fetchInventorySlots(includeInactive = true): Promise<AdInventorySlot[]> {
  let q = supabase.from('ad_inventory_slots').select('*').order('sort_order', { ascending: true });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []) as AdInventorySlot[];
}

export async function upsertInventorySlot(slot: Partial<AdInventorySlot> & { code: string; name_ar: string; position_key: string }): Promise<AdInventorySlot> {
  const payload = {
    code: slot.code.trim(),
    name_ar: slot.name_ar.trim(),
    description: String(slot.description || '').trim(),
    page_scope: slot.page_scope || 'home',
    position_key: slot.position_key.trim(),
    allowed_content_types: Array.isArray(slot.allowed_content_types) && slot.allowed_content_types.length > 0
      ? slot.allowed_content_types
      : ['banner'],
    dimensions_label: String(slot.dimensions_label || 'متجاوب').trim(),
    aspect_ratio: String(slot.aspect_ratio || '16/5').trim(),
    max_concurrent_ads: Math.max(1, Number(slot.max_concurrent_ads || 3)),
    default_duration_days: Math.max(1, Number(slot.default_duration_days || 30)),
    base_price_yer: Math.max(0, Number(slot.base_price_yer || 0)),
    base_price_usd: Math.max(0, Number(slot.base_price_usd || 0)),
    is_exclusive: Boolean(slot.is_exclusive),
    allow_rotation: slot.allow_rotation !== false,
    supports_city_targeting: slot.supports_city_targeting !== false,
    is_active: slot.is_active !== false,
    sort_order: Number(slot.sort_order || 0),
    updated_at: new Date().toISOString(),
  };

  if (slot.id) {
    const { data, error } = await supabase
      .from('ad_inventory_slots')
      .update(payload)
      .eq('id', slot.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as AdInventorySlot;
  }

  const { data, error } = await supabase
    .from('ad_inventory_slots')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as AdInventorySlot;
}

export async function fetchSlotAvailability(slotId: string, city?: string): Promise<SlotAvailabilityInfo | null> {
  const { data, error } = await supabase.rpc('get_ad_inventory_availability', {
    p_slot_id: slotId,
    p_city: city || null,
  });
  if (error || !data || !Array.isArray(data) || data.length === 0) return null;
  return data[0] as SlotAvailabilityInfo;
}

export async function fetchCampaignRealMetrics(orderId: string): Promise<CampaignRealMetrics> {
  const { data, error } = await supabase.rpc('get_ad_campaign_metrics', { p_order_id: orderId });
  if (error || !data || !Array.isArray(data) || data.length === 0) {
    return { impressions: 0, clicks: 0, business_opens: 0, product_opens: 0, contact_clicks: 0 };
  }
  const row = data[0];
  return {
    impressions: Number(row.impressions || 0),
    clicks: Number(row.clicks || 0),
    business_opens: Number(row.business_opens || 0),
    product_opens: Number(row.product_opens || 0),
    contact_clicks: Number(row.contact_clicks || 0),
  };
}

export async function fetchHomeLayoutSections(enabledOnly = false): Promise<HomeLayoutSection[]> {
  let q = supabase.from('home_layout_sections').select('*').order('sort_order', { ascending: true });
  if (enabledOnly) q = q.eq('is_enabled', true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []) as HomeLayoutSection[];
}

export async function updateHomeLayoutSection(
  id: string,
  patch: Partial<Pick<HomeLayoutSection, 'title_ar' | 'subtitle_ar' | 'max_items' | 'sort_order' | 'is_enabled' | 'hide_when_empty' | 'inventory_slot_id' | 'config'>>
): Promise<void> {
  const { error } = await supabase
    .from('home_layout_sections')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function swapHomeSectionsOrder(a: HomeLayoutSection, b: HomeLayoutSection): Promise<void> {
  await Promise.all([
    updateHomeLayoutSection(a.id, { sort_order: b.sort_order }),
    updateHomeLayoutSection(b.id, { sort_order: a.sort_order }),
  ]);
}

export async function fetchAdminCampaignOrders(limit = 60) {
  const { data, error } = await supabase
    .from('ad_subscription_orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function updateCampaignOrderStatus(orderId: string, status: string): Promise<void> {
  const patch: Record<string, any> = { status, updated_at: new Date().toISOString() };
  if (status === 'active') {
    patch.starts_at = new Date().toISOString();
  }
  const { error } = await supabase.from('ad_subscription_orders').update(patch).eq('id', orderId);
  if (error) throw new Error(error.message);
}

export async function fetchCategoriesWithPolicies(): Promise<Array<{ category: any; policy: CategoryPolicyRecord | null }>> {
  const [catsRes, polRes] = await Promise.all([
    supabase.from('categories').select('*').order('sort_order', { ascending: true }),
    supabase.from('category_policies').select('*'),
  ]);
  const polMap = new Map<string, CategoryPolicyRecord>();
  (polRes.data || []).forEach((p: any) => polMap.set(p.category_id, p as CategoryPolicyRecord));
  return (catsRes.data || []).map((c: any) => ({
    category: c,
    policy: polMap.get(c.id) || null,
  }));
}
