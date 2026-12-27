import { supabase } from '../lib/supabase';

export interface ProductQuestionRecord {
  id: string;
  listing_id?: string | null;
  catalog_product_id?: string | null;
  business_id?: string | null;
  seller_user_id?: string | null;
  asker_user_id: string;
  question_text: string;
  answer_text?: string | null;
  answered_at?: string | null;
  status: 'pending' | 'answered' | 'hidden';
  created_at: string;
}

export async function fetchProductQuestions(params: {
  catalogProductId?: string | null;
  listingId?: string | null;
}): Promise<ProductQuestionRecord[]> {
  let q = supabase
    .from('market_product_questions')
    .select('*')
    .neq('status', 'hidden')
    .order('created_at', { ascending: false })
    .limit(30);

  if (params.catalogProductId) {
    q = q.eq('catalog_product_id', params.catalogProductId);
  } else if (params.listingId) {
    q = q.eq('listing_id', params.listingId);
  } else {
    return [];
  }

  const { data, error } = await q;
  if (error) return [];
  return (data || []) as ProductQuestionRecord[];
}

export async function askProductQuestion(params: {
  catalogProductId?: string | null;
  listingId?: string | null;
  businessId?: string | null;
  sellerUserId?: string | null;
  questionText: string;
}): Promise<ProductQuestionRecord> {
  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id;
  if (!uid) throw new Error('يرجى تسجيل الدخول لإرسال سؤالك للبائع');

  const text = params.questionText.trim();
  if (text.length < 3) throw new Error('السؤال قصير جداً');

  const { data, error } = await supabase
    .from('market_product_questions')
    .insert({
      catalog_product_id: params.catalogProductId || null,
      listing_id: params.listingId || null,
      business_id: params.businessId || null,
      seller_user_id: params.sellerUserId || null,
      asker_user_id: uid,
      question_text: text,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'تعذر إرسال السؤال');
  return data as ProductQuestionRecord;
}

export async function answerProductQuestion(questionId: string, answerText: string): Promise<void> {
  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id;
  if (!uid) throw new Error('غير مصرح');

  const { error } = await supabase
    .from('market_product_questions')
    .update({
      answer_text: answerText.trim(),
      answered_by: uid,
      answered_at: new Date().toISOString(),
      status: 'answered',
    })
    .eq('id', questionId);

  if (error) throw new Error(error.message);
}

export interface VehicleSpecsInput {
  brand?: string;
  model?: string;
  year?: string;
  mileage_km?: string;
  transmission?: string;
  fuel_type?: string;
  customs_status?: string;
  inspection_available?: boolean;
}

export interface ClassifiedListingRecord {
  id: string;
  title: string;
  description: string;
  images: string[];
  price: number | null;
  currency: 'YER' | 'USD' | 'SAR';
  condition: 'new' | 'used' | 'refurbished' | 'service';
  governorate: string;
  contact_phone?: string | null;
  contact_whatsapp?: string | null;
  seller_scope: 'business' | 'individual';
  seller_user_id?: string | null;
  business_id?: string | null;
  listing_format: 'classified' | 'vehicle' | 'catalog_product' | 'service';
  vehicle_specs?: VehicleSpecsInput;
  publish_status: string;
  ad_tier: string;
  created_at: string;
  business?: { id: string; name: string; city?: string; is_verified?: boolean } | null;
  seller_profile?: { id: string; full_name?: string; seller_type?: string } | null;
}

export async function uploadClassifiedImage(file: File): Promise<string> {
  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id;
  if (!uid) throw new Error('يجب تسجيل الدخول لرفع الصور');

  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '');
  const path = `classifieds/${uid}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await supabase.storage.from('market-media').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from('market-media').getPublicUrl(path);
  return data.publicUrl;
}

export async function fetchClassifiedListings(params?: {
  format?: 'all' | 'classified' | 'vehicle';
  governorate?: string;
  condition?: string;
  query?: string;
}): Promise<ClassifiedListingRecord[]> {
  let q = supabase
    .from('market_listings')
    .select('*, businesses(id, name, city, is_verified)')
    .in('listing_format', params?.format && params.format !== 'all' ? [params.format] : ['classified', 'vehicle'])
    .eq('publish_status', 'published')
    .order('created_at', { ascending: false })
    .limit(60);

  if (params?.governorate && params.governorate !== 'all') {
    q = q.ilike('governorate', `%${params.governorate}%`);
  }
  if (params?.condition && params.condition !== 'all') {
    q = q.eq('condition', params.condition);
  }

  const { data, error } = await q;
  if (error) return [];

  let rows = ((data || []) as any[]).map((r) => ({
    ...r,
    images: Array.isArray(r.images) ? r.images : [],
    business: r.businesses || null,
  })) as ClassifiedListingRecord[];

  if (params?.query?.trim()) {
    const tq = params.query.trim().toLowerCase();
    rows = rows.filter((r) =>
      `${r.title} ${r.description} ${r.governorate} ${r.vehicle_specs?.brand || ''} ${r.vehicle_specs?.model || ''}`
        .toLowerCase()
        .includes(tq)
    );
  }
  return rows;
}

export async function fetchMyClassifieds(): Promise<ClassifiedListingRecord[]> {
  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id;
  if (!uid) return [];

  const { data, error } = await supabase
    .from('market_listings')
    .select('*')
    .eq('seller_user_id', uid)
    .in('listing_format', ['classified', 'vehicle'])
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data || []) as ClassifiedListingRecord[];
}

export async function createClassifiedOrVehicleListing(input: {
  listingFormat: 'classified' | 'vehicle';
  departmentSlug?: string;
  title: string;
  description: string;
  price: number | null;
  currency: 'YER' | 'USD' | 'SAR';
  condition: 'new' | 'used' | 'refurbished';
  governorate: string;
  contactPhone: string;
  contactWhatsapp?: string;
  images: string[];
  businessId?: string | null;
  vehicleSpecs?: VehicleSpecsInput;
}): Promise<ClassifiedListingRecord> {
  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id;
  if (!uid) throw new Error('يجب تسجيل الدخول لنشر إعلان');

  const targetDeptSlug =
    input.listingFormat === 'vehicle'
      ? 'auto_spare_parts'
      : input.departmentSlug || 'products_stores';

  let { data: dept } = await supabase
    .from('market_departments')
    .select('id')
    .eq('slug', targetDeptSlug)
    .maybeSingle();

  if (!dept?.id) {
    const { data: fallback } = await supabase
      .from('market_departments')
      .select('id')
      .limit(1)
      .maybeSingle();
    dept = fallback;
  }
  if (!dept?.id) throw new Error('تعذر تحديد قسم السوق');

  const payload = {
    listing_kind: 'product',
    listing_format: input.listingFormat,
    department_id: dept.id,
    catalog_product_id: null,
    business_id: input.businessId || null,
    owner_user_id: uid,
    seller_user_id: uid,
    seller_scope: input.businessId ? 'business' : 'individual',
    title: input.title.trim(),
    description: input.description.trim(),
    images: input.images,
    price: input.price,
    currency: input.currency,
    availability_status: 'available',
    condition: input.condition,
    governorate: input.governorate,
    contact_phone: input.contactPhone.trim() || null,
    contact_whatsapp: input.contactWhatsapp?.trim() || null,
    vehicle_specs: input.listingFormat === 'vehicle' ? input.vehicleSpecs || {} : {},
    publish_status: 'published',
  };

  const { data, error } = await supabase
    .from('market_listings')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'تعذر نشر الإعلان');
  return data as ClassifiedListingRecord;
}

export async function toggleClassifiedPublishStatus(id: string, status: 'published' | 'draft'): Promise<void> {
  const { error } = await supabase
    .from('market_listings')
    .update({ publish_status: status, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}
