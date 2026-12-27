import { supabase } from '../lib/supabase';
import type { BusinessTransportRoute, CategoryPolicyRecord } from '../types/commercePhase2';

export interface CategoryServiceTemplate {
  id: string;
  category_id: string;
  service_key: string;
  name_ar: string;
  description?: string | null;
  icon_name?: string;
  sort_order: number;
  is_active: boolean;
}

export interface BusinessServiceItem {
  id: string;
  business_id: string;
  template_id?: string | null;
  service_key: string;
  name_ar: string;
  description?: string | null;
  price?: number | null;
  currency: string;
  price_label?: string | null;
  custom_fields?: Record<string, any>;
  is_enabled: boolean;
  sort_order: number;
}

export const DEFAULT_CATEGORY_POLICY: Omit<CategoryPolicyRecord, 'id' | 'category_id'> = {
  supports_products: false,
  supports_services: true,
  supports_offers: true,
  supports_bookings: false,
  supports_routes: false,
  supports_industrial_specs: false,
  priority_mode: 'services',
  visible_tabs: ['overview', 'services', 'offers', 'branches', 'reviews', 'contact'],
  owner_tools: ['overview', 'services', 'offers', 'ads', 'reviews', 'stats'],
  default_market_dept_slug: 'products_stores',
  is_active: true,
};

export async function fetchCategoryPolicy(categoryId?: string | null): Promise<Omit<CategoryPolicyRecord, 'id' | 'category_id'>> {
  if (!categoryId) return DEFAULT_CATEGORY_POLICY;
  const { data, error } = await supabase
    .from('category_policies')
    .select('*')
    .eq('category_id', categoryId)
    .maybeSingle();
  if (error || !data) return DEFAULT_CATEGORY_POLICY;
  return {
    supports_products: Boolean(data.supports_products),
    supports_services: Boolean(data.supports_services),
    supports_offers: Boolean(data.supports_offers),
    supports_bookings: Boolean(data.supports_bookings),
    supports_routes: Boolean(data.supports_routes),
    supports_industrial_specs: Boolean(data.supports_industrial_specs),
    priority_mode: (data.priority_mode as any) || 'services',
    visible_tabs: Array.isArray(data.visible_tabs) ? data.visible_tabs : DEFAULT_CATEGORY_POLICY.visible_tabs,
    owner_tools: Array.isArray(data.owner_tools) ? data.owner_tools : DEFAULT_CATEGORY_POLICY.owner_tools,
    default_market_dept_slug: data.default_market_dept_slug || 'products_stores',
    is_active: Boolean(data.is_active),
  };
}

export async function fetchAllCategoryPolicies(): Promise<CategoryPolicyRecord[]> {
  const { data, error } = await supabase.from('category_policies').select('*');
  if (error) return [];
  return (data || []) as CategoryPolicyRecord[];
}

export async function upsertCategoryPolicy(
  categoryId: string,
  patch: Partial<CategoryPolicyRecord>
): Promise<CategoryPolicyRecord> {
  const { data, error } = await supabase
    .from('category_policies')
    .upsert(
      {
        category_id: categoryId,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'category_id' }
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as CategoryPolicyRecord;
}

export async function fetchCategoryServiceTemplates(categoryId?: string | null): Promise<CategoryServiceTemplate[]> {
  if (!categoryId) return [];
  const { data, error } = await supabase
    .from('category_service_templates')
    .select('*')
    .eq('category_id', categoryId)
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) return [];
  return (data || []) as CategoryServiceTemplate[];
}

export async function fetchBusinessServices(businessId: string, includeDisabled = false): Promise<BusinessServiceItem[]> {
  const { data, error } = await supabase
    .from('business_services')
    .select('*')
    .eq('business_id', businessId);
  if (error || !data) return [];

  const mapped: BusinessServiceItem[] = data.map((row: any, idx: number) => ({
    id: row.id,
    business_id: row.business_id,
    template_id: row.template_id || null,
    service_key: row.service_key || `svc_${idx}`,
    name_ar: row.name_ar || row.name || '',
    description: row.description || '',
    price: row.price !== null && row.price !== undefined ? Number(row.price) : null,
    currency: row.currency || 'YER',
    price_label: row.price_label || null,
    custom_fields: row.custom_fields || {},
    is_enabled: row.is_enabled !== undefined ? Boolean(row.is_enabled) : row.status === 'active',
    sort_order: Number(row.sort_order ?? idx),
  }));

  return (includeDisabled ? mapped : mapped.filter((s) => s.is_enabled)).sort((a, b) => a.sort_order - b.sort_order);
}

let cachedSvcSchemaCols: Set<string> | null = null;
async function detectSvcCols(): Promise<Set<string>> {
  if (cachedSvcSchemaCols) return cachedSvcSchemaCols;
  const { data } = await supabase.from('business_services').select('*').limit(1);
  if (data && data.length > 0) {
    cachedSvcSchemaCols = new Set(Object.keys(data[0]));
    return cachedSvcSchemaCols;
  }
  return new Set(['name_ar', 'service_key', 'is_enabled', 'sort_order']);
}

export async function upsertBusinessService(input: {
  id?: string;
  businessId: string;
  templateId?: string | null;
  serviceKey?: string;
  nameAr: string;
  description?: string;
  price?: number | null;
  currency?: string;
  priceLabel?: string;
  isEnabled?: boolean;
}): Promise<void> {
  const cols = await detectSvcCols();
  const useNewSchema = cols.has('name_ar');
  const key = input.serviceKey || `svc_${Date.now().toString(36)}`;

  const payload: Record<string, any> = useNewSchema
    ? {
        business_id: input.businessId,
        template_id: input.templateId || null,
        service_key: key,
        name_ar: input.nameAr.trim(),
        description: input.description?.trim() || null,
        price: input.price ?? null,
        currency: input.currency || 'YER',
        price_label: input.priceLabel?.trim() || null,
        is_enabled: input.isEnabled ?? true,
        updated_at: new Date().toISOString(),
      }
    : {
        business_id: input.businessId,
        name: input.nameAr.trim(),
        description: input.description?.trim() || null,
        price: input.price ?? null,
        currency: input.currency || 'YER',
        status: (input.isEnabled ?? true) ? 'active' : 'inactive',
      };

  if (input.id) {
    const { error } = await supabase.from('business_services').update(payload).eq('id', input.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('business_services').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function deleteBusinessService(id: string): Promise<void> {
  const { error } = await supabase.from('business_services').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchTransportRoutes(businessId: string, activeOnly = true): Promise<BusinessTransportRoute[]> {
  let q = supabase.from('business_transport_routes').select('*').eq('business_id', businessId).order('created_at', { ascending: false });
  if (activeOnly) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) return [];
  return (data || []) as BusinessTransportRoute[];
}

export async function upsertTransportRoute(route: Partial<BusinessTransportRoute> & { business_id: string }): Promise<void> {
  const payload = {
    business_id: route.business_id,
    transport_type: route.transport_type || 'passengers',
    origin_city: String(route.origin_city || '').trim(),
    destination_city: String(route.destination_city || '').trim(),
    schedule_text: String(route.schedule_text || '').trim(),
    estimated_price: route.estimated_price ?? null,
    currency: route.currency || 'YER',
    notes: String(route.notes || '').trim(),
    is_active: route.is_active ?? true,
    updated_at: new Date().toISOString(),
  };
  if (route.id) {
    const { error } = await supabase.from('business_transport_routes').update(payload).eq('id', route.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('business_transport_routes').insert(payload);
    if (error) throw new Error(error.message);
  }
}

export async function deleteTransportRoute(id: string): Promise<void> {
  const { error } = await supabase.from('business_transport_routes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateBusinessCommercialProfile(
  businessId: string,
  profile: Record<string, any>
): Promise<void> {
  const { error } = await supabase
    .from('businesses')
    .update({ commercial_profile: profile, updated_at: new Date().toISOString() })
    .eq('id', businessId);
  if (error) throw new Error(error.message);
}
