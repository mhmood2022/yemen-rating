import { supabase } from '../../lib/supabase';
import { ImportEntityType } from './excelTemplates';
import { slugifySafe, ValidatedRowItem, normalizeArabic } from './bulkImportValidator';
import { resolveImageRef, ZipImageIndex } from './zipImageService';


let cachedBizCols: Set<string> | null = null;
async function getLiveBusinessColumns(): Promise<Set<string>> {
  if (cachedBizCols) return cachedBizCols;
  const { data } = await supabase.from('businesses').select('*').limit(1);
  if (data && data.length > 0) {
    cachedBizCols = new Set(Object.keys(data[0]));
    return cachedBizCols;
  }
  return new Set();
}

let cachedSvcCols: Set<string> | null = null;
async function getLiveServiceColumns(): Promise<Set<string>> {
  if (cachedSvcCols) return cachedSvcCols;
  const { data } = await supabase.from('business_services').select('*').limit(1);
  if (data && data.length > 0) {
    cachedSvcCols = new Set(Object.keys(data[0]));
    return cachedSvcCols;
  }
  return new Set();
}

export interface ImportJobOptions {
  defaultPublishStatus: 'pending' | 'active';
  approveNeedsReview: boolean;
  replaceExistingImages: boolean;
  batchSize: number;
}

export interface BulkImportJobRecord {
  id: string;
  import_type: ImportEntityType;
  file_name: string;
  status: string;
  total_rows: number;
  ready_count: number;
  review_count: number;
  duplicate_count: number;
  invalid_count: number;
  processed_rows: number;
  success_count: number;
  skipped_count: number;
  failed_count: number;
  batch_size: number;
  last_batch_index: number;
  created_at: string;
  completed_at?: string | null;
}

export async function createImportJob(
  importType: Exclude<ImportEntityType, 'unified'>,
  fileName: string,
  items: ValidatedRowItem[],
  mapping: Record<string, string>,
  options: ImportJobOptions
): Promise<string> {
  const activeItems = items.filter((i) => !i.excluded);
  const { data: userData } = await supabase.auth.getUser();

  const { data: job, error: jobErr } = await supabase
    .from('bulk_import_jobs')
    .insert({
      import_type: importType,
      file_name: fileName,
      status: 'validated',
      total_rows: activeItems.length,
      ready_count: activeItems.filter((i) => i.validation_status === 'ready').length,
      review_count: activeItems.filter((i) => i.validation_status === 'needs_review').length,
      duplicate_count: activeItems.filter((i) => i.validation_status === 'duplicate').length,
      invalid_count: activeItems.filter((i) => i.validation_status === 'invalid').length,
      batch_size: options.batchSize,
      column_mapping: mapping,
      options,
      created_by: userData?.user?.id || null,
    })
    .select('id')
    .single();

  if (jobErr || !job) throw new Error(jobErr?.message || 'تعذر إنشاء مهمة الاستيراد');

  // حفظ الصفوف على دفعات في Supabase لدعم الاستئناف عند انقطاع الاتصال دون localStorage
  for (let i = 0; i < activeItems.length; i += 200) {
    const slice = activeItems.slice(i, i + 200).map((item) => {
      const canImport =
        item.validation_status === 'ready' ||
        (item.validation_status === 'needs_review' && options.approveNeedsReview);

      return {
        job_id: job.id,
        row_index: item.row_index,
        validation_status: item.validation_status,
        execution_status: canImport ? 'pending' : 'skipped',
        raw_data: item.raw_data,
        normalized_data: item.normalized_data,
        validation_messages: item.validation_messages,
        error_message: canImport ? null : item.validation_messages.join(' | '),
      };
    });
    const { error: rowErr } = await supabase.from('bulk_import_job_rows').insert(slice);
    if (rowErr) throw new Error(rowErr.message);
  }

  return job.id;
}

async function importBusinessRow(
  jobId: string,
  row: Record<string, any>,
  options: ImportJobOptions,
  zipIndex?: ZipImageIndex | null
): Promise<string> {
  const logoUrl = await resolveImageRef(row.logo_url, 'businesses', jobId, zipIndex);
  const coverUrl = await resolveImageRef(row.cover_url, 'businesses', jobId, zipIndex);

  const galleryParts = String(row.gallery_urls || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  const galleryUrls: string[] = [];
  for (const g of galleryParts) {
    const u = await resolveImageRef(g, 'businesses', jobId, zipIndex);
    if (u) galleryUrls.push(u);
  }

  const allowedDirRoles = new Set([
    'factory', 'workshop', 'transport', 'restaurant', 'university', 'school',
    'hospital', 'bank', 'education', 'auto', 'distributor', 'retail', 'service', 'general'
  ]);
  const dirRole = allowedDirRoles.has(String(row.directory_role || '').toLowerCase())
    ? String(row.directory_role).toLowerCase()
    : null;

  const allowedPageKinds = new Set(['business', 'company', 'businessman']);
  const pageKind = allowedPageKinds.has(String(row.page_kind || '').toLowerCase())
    ? String(row.page_kind).toLowerCase()
    : 'business';

  const insertPayload: Record<string, any> = {
    name: String(row.name).trim(),
    slug: slugifySafe(String(row.name)),
    category_id: row.category_id || null,
    city: String(row.city || '').trim() || null,
    city_id: row.city_id || null,
    address: row.address || null,
    description: row.description || null,
    phone: row.phone || null,
    whatsapp: row.whatsapp || null,
    email: row.email || null,
    website_url: row.official_website || null,
    map_url: row.map_url || null,
    logo_url: logoUrl,
    cover_url: coverUrl,
    gallery_urls: galleryUrls,
    directory_role: dirRole,
    page_kind: pageKind,
    business_type: row.business_type || null,
    sub_category: row.sub_category || null,
    is_verified: false, // ممنوع منح شارات التوثيق عبر الاستيراد
    badge_type: 'none',
    status: options.defaultPublishStatus,
    is_demo: false,
    sections_config: {
      working_hours: row.working_hours || '',
      import_meta: {
        x_account: row.x_account || null,
        facebook_page: row.facebook_page || null,
        source_url: row.source_url || null,
        verification_status: row.verification_status || 'needs_review',
        data_collection_date: row.data_collection_date || null,
      },
    },
  };

  const liveCols = await getLiveBusinessColumns();
  const safePayload: Record<string, any> = {};
  for (const [k, v] of Object.entries(insertPayload)) {
    if (liveCols.size === 0 || liveCols.has(k)) {
      safePayload[k] = v;
    }
  }
  if (!safePayload.website_url && liveCols.has('website') && row.official_website) {
    safePayload.website = row.official_website;
  }

  const { data: created, error } = await supabase
    .from('businesses')
    .insert(safePayload)
    .select('id')
    .single();

  if (error || !created) throw new Error(error?.message || 'فشل إدراج المنشأة');

  const services = String(row.services || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  if (services.length > 0) {
    const svcCols = await getLiveServiceColumns();
    const useNameAr = svcCols.size === 0 || svcCols.has('name_ar');
    const svcRows = services.map((svcName, i) =>
      useNameAr
        ? {
            business_id: created.id,
            service_key: `imp_${i + 1}_${Math.random().toString(36).slice(2, 6)}`,
            name_ar: svcName,
            is_enabled: true,
            sort_order: i + 1,
          }
        : {
            business_id: created.id,
            name: svcName,
            status: 'active',
          }
    );
    await supabase.from('business_services').insert(svcRows);
  }

  return created.id;
}

async function importProductRow(
  jobId: string,
  row: Record<string, any>,
  zipIndex?: ZipImageIndex | null
): Promise<string> {
  const businessId = row.resolved_business_id;
  if (!businessId) throw new Error('المنشأة المالكة غير محددة');

  const mainImg = await resolveImageRef(row.image_url, 'market-media', jobId, zipIndex);
  const extraParts = String(row.extra_images || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  const images: string[] = mainImg ? [mainImg] : [];
  for (const img of extraParts) {
    const u = await resolveImageRef(img, 'market-media', jobId, zipIndex);
    if (u) images.push(u);
  }

  // 1. البحث عن المنتج في الكتالوج المركزي أولاً لتجنب التكرار
  let catalogProductId: string | null = null;
  const gtin = String(row.gtin || '').trim();
  const brand = String(row.brand_name || '').trim();
  const model = String(row.model_number || '').trim();

  if (gtin) {
    const { data } = await supabase
      .from('market_catalog_products')
      .select('id')
      .eq('gtin', gtin)
      .maybeSingle();
    if (data?.id) catalogProductId = data.id;
  }

  if (!catalogProductId && brand && model) {
    const { data } = await supabase
      .from('market_catalog_products')
      .select('id')
      .ilike('brand_name', brand)
      .ilike('model_number', model)
      .maybeSingle();
    if (data?.id) catalogProductId = data.id;
  }

  let parsedSpecs: Record<string, any> = {};
  if (row.specs_json) {
    try {
      parsedSpecs = typeof row.specs_json === 'string' ? JSON.parse(row.specs_json) : row.specs_json;
    } catch {
      parsedSpecs = { raw: String(row.specs_json) };
    }
  }

  if (!catalogProductId) {
    const sku = `YR-IMP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const { data: catProd, error: catErr } = await supabase
      .from('market_catalog_products')
      .insert({
        sku_internal: sku,
        gtin: gtin || null,
        department_id: row.department_id,
        product_type_key: row.product_type_key || null,
        title: String(row.title).trim(),
        brand_name: brand,
        model_number: model,
        description: String(row.description || ''),
        images,
        specs: parsedSpecs,
        publish_status: 'published',
      })
      .select('id')
      .single();

    if (catErr || !catProd) throw new Error(catErr?.message || 'فشل إنشاء منتج الكتالوج');
    catalogProductId = catProd.id;
  }

  // 2. التحقق من عدم وجود إدراج مسبق لنفس المنتج لدى نفس المنشأة
  const { data: existingListing } = await supabase
    .from('market_listings')
    .select('id')
    .eq('catalog_product_id', catalogProductId)
    .eq('business_id', businessId)
    .maybeSingle();

  if (existingListing?.id) {
    throw new Error('DUPLICATE_SKIP: المنتج مدرج مسبقاً لهذه المنشأة');
  }

  const priceNum = String(row.price ?? '').trim() !== '' ? Number(row.price) : null;
  const prevPriceNum = String(row.previous_price ?? '').trim() !== '' ? Number(row.previous_price) : null;
  const stockNum = String(row.stock_qty ?? '').trim() !== '' ? Math.max(0, Math.floor(Number(row.stock_qty))) : null;

  const allowedAvail = new Set(['in_stock', 'low_stock', 'out_of_stock', 'available', 'limited', 'unavailable']);
  const availability = allowedAvail.has(String(row.availability_status || ''))
    ? String(row.availability_status)
    : 'available';

  const allowedCond = new Set(['new', 'used', 'refurbished', 'service']);
  const condition = allowedCond.has(String(row.condition || '')) ? String(row.condition) : 'new';

  const { data: listing, error: listErr } = await supabase
    .from('market_listings')
    .insert({
      listing_kind: 'product',
      department_id: row.department_id,
      catalog_product_id: catalogProductId,
      business_id: businessId,
      title: String(row.title).trim(),
      description: String(row.description || ''),
      images,
      price: priceNum,
      currency: row.currency || 'YER',
      stock_qty: stockNum,
      availability_status: availability,
      condition,
      warranty_text: row.warranty_text || null,
      delivery_available: String(row.delivery_available).toLowerCase() === 'true',
      installation_available: String(row.installation_available).toLowerCase() === 'true',
      governorate: String(row.governorate || row.business_city || ''),
      custom_specs: parsedSpecs,
      publish_status: 'published',
    })
    .select('id')
    .single();

  if (listErr || !listing) throw new Error(listErr?.message || 'فشل إدراج المنتج في السوق المركزي');

  if (priceNum !== null && prevPriceNum !== null && prevPriceNum > priceNum) {
    await supabase.from('market_price_history').insert({
      listing_id: listing.id,
      old_price: prevPriceNum,
      new_price: priceNum,
      currency: row.currency || 'YER',
    });
  }

  return listing.id;
}

async function importDirectoryRow(row: Record<string, any>): Promise<string> {
  const businessId = row.resolved_business_id;
  if (!businessId) throw new Error('المنشأة المرتبطة غير موجودة');

  if (row.directory_type === 'wedding_guide') {
    const { data: link, error } = await supabase
      .from('wedding_guide_business_links')
      .upsert(
        {
          category_id: row.wedding_category_id,
          business_id: businessId,
          is_featured: String(row.is_featured).toLowerCase() === 'true',
          status: 'approved',
        },
        { onConflict: 'category_id,business_id' }
      )
      .select('id')
      .single();
    if (error || !link) throw new Error(error?.message || 'فشل الربط بدليل العرسان');
    return link.id;
  }

  const modeToRole: Record<string, string> = {
    factories: 'factory',
    workshops: 'workshop',
    transport: 'transport',
    restaurants: 'restaurant',
    universities: 'university',
    schools: 'school',
    hospitals: 'hospital',
    banks: 'bank',
    education: 'education',
    'auto-services': 'auto',
  };

  const role = row.directory_role || modeToRole[row.directory_mode] || 'general';
  const { error: updErr } = await supabase
    .from('businesses')
    .update({ directory_role: role, updated_at: new Date().toISOString() })
    .eq('id', businessId);

  if (updErr) throw new Error(updErr.message);

  const services = String(row.services || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  if (services.length > 0) {
    const { data: existingSvcs } = await supabase
      .from('business_services')
      .select('name_ar')
      .eq('business_id', businessId);
    const existingSet = new Set((existingSvcs || []).map((s: any) => normalizeArabic(s.name_ar)));
    const newSvcs = services
      .filter((s) => !existingSet.has(normalizeArabic(s)))
      .map((s, idx) => ({
        business_id: businessId,
        service_key: `dir_${Date.now().toString(36)}_${idx}`,
        name_ar: s,
        is_enabled: true,
        sort_order: idx + 1,
      }));
    if (newSvcs.length > 0) {
      await supabase.from('business_services').insert(newSvcs);
    }
  }

  return businessId;
}

export async function runImportJobBatches(
  jobId: string,
  zipIndex: ZipImageIndex | null,
  onProgress: (job: BulkImportJobRecord) => void,
  shouldPauseRef: { current: boolean }
): Promise<BulkImportJobRecord> {
  const { data: job, error: jobErr } = await supabase
    .from('bulk_import_jobs')
    .select('*')
    .eq('id', jobId)
    .single();
  if (jobErr || !job) throw new Error(jobErr?.message || 'المهمة غير موجودة');

  const options: ImportJobOptions = job.options || {
    defaultPublishStatus: 'pending',
    approveNeedsReview: false,
    replaceExistingImages: false,
    batchSize: 25,
  };

  await supabase.from('bulk_import_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('id', jobId);

  let batchIndex = job.last_batch_index || 0;
  let successCount = job.success_count || 0;
  let skippedCount = job.skipped_count || 0;
  let failedCount = job.failed_count || 0;

  while (true) {
    if (shouldPauseRef.current) {
      const { data: paused } = await supabase
        .from('bulk_import_jobs')
        .update({ status: 'paused', last_batch_index: batchIndex, updated_at: new Date().toISOString() })
        .eq('id', jobId)
        .select('*')
        .single();
      if (paused) onProgress(paused);
      return paused;
    }

    const { data: pendingRows, error: fetchErr } = await supabase
      .from('bulk_import_job_rows')
      .select('*')
      .eq('job_id', jobId)
      .eq('execution_status', 'pending')
      .order('row_index', { ascending: true })
      .limit(options.batchSize || 25);

    if (fetchErr) throw new Error(fetchErr.message);
    if (!pendingRows || pendingRows.length === 0) break;

    for (const r of pendingRows) {
      try {
        let targetId: string | null = null;
        if (job.import_type === 'businesses') {
          targetId = await importBusinessRow(jobId, r.normalized_data, options, zipIndex);
        } else if (job.import_type === 'products') {
          targetId = await importProductRow(jobId, r.normalized_data, zipIndex);
        } else if (job.import_type === 'directories') {
          targetId = await importDirectoryRow(r.normalized_data);
        }

        await supabase
          .from('bulk_import_job_rows')
          .update({
            execution_status: 'imported',
            target_entity_id: targetId,
            error_message: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', r.id);
        successCount += 1;
      } catch (err: any) {
        const msg = String(err?.message || 'خطأ غير متوقع');
        const isSkip = msg.startsWith('DUPLICATE_SKIP:');
        await supabase
          .from('bulk_import_job_rows')
          .update({
            execution_status: isSkip ? 'skipped' : 'failed',
            error_message: msg.replace('DUPLICATE_SKIP:', '').trim(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', r.id);
        if (isSkip) skippedCount += 1;
        else failedCount += 1;
      }
    }

    batchIndex += 1;
    const { data: updatedJob } = await supabase
      .from('bulk_import_jobs')
      .update({
        last_batch_index: batchIndex,
        processed_rows: successCount + skippedCount + failedCount,
        success_count: successCount,
        skipped_count: skippedCount,
        failed_count: failedCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId)
      .select('*')
      .single();

    if (updatedJob) onProgress(updatedJob);
  }

  const { data: finalJob } = await supabase
    .from('bulk_import_jobs')
    .update({
      status: 'completed',
      processed_rows: successCount + skippedCount + failedCount,
      success_count: successCount,
      skipped_count: skippedCount,
      failed_count: failedCount,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .select('*')
    .single();

  if (finalJob) onProgress(finalJob);
  return finalJob;
}

export async function fetchImportJobs(): Promise<BulkImportJobRecord[]> {
  const { data, error } = await supabase
    .from('bulk_import_jobs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data || []) as BulkImportJobRecord[];
}

export async function fetchJobRowsForReport(jobId: string) {
  const { data, error } = await supabase
    .from('bulk_import_job_rows')
    .select('*')
    .eq('job_id', jobId)
    .order('row_index', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}
