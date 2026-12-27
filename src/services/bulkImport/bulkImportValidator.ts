import * as XLSX from 'xlsx';
import { supabase } from '../../lib/supabase';
import { ImportEntityType } from './excelTemplates';

export type ValidationStatus = 'ready' | 'needs_review' | 'duplicate' | 'invalid';

export interface ParsedSheetData {
  headers: string[];
  rows: Record<string, any>[];
}

export interface ReferenceCatalog {
  categoriesBySlug: Map<string, any>;
  categoriesByName: Map<string, any>;
  citiesByName: Map<string, any>;
  businessesById: Map<string, any>;
  businessesBySlug: Map<string, any>;
  businessesByNameCity: Map<string, any>;
  businessesByName: Map<string, any[]>;
  departmentsBySlug: Map<string, any>;
  existingListingPairs: Set<string>;
  weddingCatsBySlug: Map<string, any>;
}

export interface ValidatedRowItem {
  row_index: number;
  validation_status: ValidationStatus;
  raw_data: Record<string, any>;
  normalized_data: Record<string, any>;
  validation_messages: string[];
  excluded: boolean;
}

// حقول محظور استيرادها نهائياً عبر Excel
export const FORBIDDEN_IMPORT_FIELDS = new Set([
  'rating', 'avg_rating', 'review_count', 'reviews_count', 'views_count',
  'is_verified', 'badge_type', 'verified_badge_type', 'role_id', 'permissions',
  'is_admin', 'boost_score', 'subscription_tier', 'subscription_status'
]);

const PUBLIC_ENTITY_RE = /(وزارة|حكوم[ية]|رئاسة|مجلس الوزراء|البرلمان|مجلس النواب|محكمة|نيابة|شرطة|أمن |مرور|جوازات|مصلحة الضرائب|مصلحة الجمارك|البلدية|المجلس المحلي|مؤسسة عامة|الهيئة العامة|البنك المركزي|البنك الأهلي اليمني|البنك الاهلي اليمني|بنك التسليف|كاك بنك|الإنشاء والتعمير|مصرف الرافدين|يمن موبايل|يمن نت|المؤسسة العامة للاتصالات|المؤسسة العامة للكهرباء|المؤسسة العامة للمياه|جامعة صنعاء|جامعة عدن|جامعة تعز|جامعة حضرموت|جامعة إب|جامعة ذمار|جامعة الحديدة|المستشفى السعودي|مستشفى الثورة|المستشفى الجمهوري|مستشفى الصداقة|ministry of|government|police|municipality|central bank)/i;
const AMBIGUOUS_OWNERSHIP_RE = /(المؤسسة|الهيئة|صندوق |شركة حكومية|قطاع عام|مختلط)/i;

export function normalizeArabic(text: unknown): string {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export function slugifySafe(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9\s-]/gi, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 70);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'biz'}-${suffix}`;
}

export async function parseSpreadsheetFile(file: File, sheetIndex = 0): Promise<ParsedSheetData> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[sheetIndex] || wb.SheetNames[0];
  if (!sheetName) return { headers: [], rows: [] };
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
  const headerSet = new Set<string>();
  rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
  return { headers: Array.from(headerSet), rows };
}

export const HEADER_SYNONYMS: Record<string, string[]> = {
  name: ['name', 'اسم المنشأة', 'الاسم', 'business_name_ar'],
  category_slug: ['category_slug', 'التصنيف', 'رمز التصنيف', 'category'],
  sub_category: ['sub_category', 'التصنيف الفرعي'],
  business_type: ['business_type', 'نوع المنشأة', 'نوع النشاط'],
  directory_role: ['directory_role', 'دور الدليل'],
  page_kind: ['page_kind', 'نوع الصفحة'],
  city: ['city', 'المدينة', 'المحافظة'],
  business_city: ['business_city', 'مدينة المنشأة'],
  governorate: ['governorate', 'المحافظة'],
  address: ['address', 'العنوان'],
  description: ['description', 'الوصف', 'وصف المنشأة', 'وصف المنتج'],
  phone: ['phone', 'الهاتف', 'رقم الهاتف'],
  contact_phone: ['contact_phone', 'هاتف التواصل', 'رقم الهاتف'],
  whatsapp: ['whatsapp', 'واتساب'],
  contact_whatsapp: ['contact_whatsapp', 'واتساب التواصل', 'واتساب'],
  email: ['email', 'البريد الإلكتروني'],
  official_website: ['official_website', 'website_url', 'website', 'الموقع الإلكتروني'],
  map_url: ['map_url', 'رابط الموقع الجغرافي'],
  working_hours: ['working_hours', 'ساعات العمل'],
  services: ['services', 'الخدمات', 'الخدمات والأنشطة'],
  logo_url: ['logo_url', 'رابط الشعار'],
  cover_url: ['cover_url', 'رابط الغلاف'],
  gallery_urls: ['gallery_urls', 'روابط الصور الإضافية'],
  extra_images: ['extra_images', 'صور إضافية'],
  x_account: ['x_account', 'حساب إكس', 'twitter'],
  facebook_page: ['facebook_page', 'صفحة فيسبوك', 'facebook'],
  source_url: ['source_url', 'رابط المصدر', 'المصدر'],
  verification_status: ['verification_status', 'حالة التحقق'],
  data_collection_date: ['data_collection_date', 'تاريخ الجمع'],
  business_id: ['business_id', 'معرف المنشأة'],
  business_name: ['business_name', 'اسم المنشأة المالكة', 'اسم المنشأة المرتبطة'],
  department_slug: ['department_slug', 'قسم السوق', 'التصنيف الرئيسي'],
  product_type_key: ['product_type_key', 'التصنيف الفرعي للمنتج'],
  title: ['title', 'product_name', 'اسم المنتج'],
  brand_name: ['brand_name', 'العلامة التجارية'],
  model_number: ['model_number', 'رقم الموديل', 'الموديل', 'رقم المنتج'],
  gtin: ['gtin', 'الباركود', 'barcode', 'SKU'],
  price: ['price', 'السعر'],
  previous_price: ['previous_price', 'السعر السابق'],
  currency: ['currency', 'العملة'],
  stock_qty: ['stock_qty', 'الكمية'],
  availability_status: ['availability_status', 'حالة التوفر'],
  condition: ['condition', 'حالة المنتج', 'الحالة'],
  warranty_text: ['warranty_text', 'الضمان'],
  delivery_available: ['delivery_available', 'توصيل متاح'],
  installation_available: ['installation_available', 'تركيب متاح'],
  image_url: ['image_url', 'رابط صورة المنتج', 'صورة المنتج'],
  specs_json: ['specs_json', 'المواصفات'],
  directory_type: ['directory_type', 'نوع الدليل'],
  directory_mode: ['directory_mode', 'القسم في الدليل', 'الدليل'],
  sub_category_label: ['sub_category_label', 'التصنيف الفرعي'],
  is_featured: ['is_featured', 'مميز'],
};

export function autoBuildColumnMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const [target, aliases] of Object.entries(HEADER_SYNONYMS)) {
    const found = headers.find((h) =>
      aliases.some((a) => normalizeArabic(a) === normalizeArabic(h))
    );
    if (found) mapping[target] = found;
  }
  return mapping;
}

export async function loadReferenceCatalog(): Promise<ReferenceCatalog> {
  const [catsRes, citiesRes, bizRes, deptRes, listRes, wgRes] = await Promise.all([
    supabase.from('categories').select('*'),
    supabase.from('cities').select('*'),
    supabase.from('businesses').select('id, name, slug, city, phone, directory_role, category_id'),
    supabase.from('market_departments').select('id, slug, name_ar'),
    supabase.from('market_listings').select('catalog_product_id, business_id').not('catalog_product_id', 'is', null),
    supabase.from('wedding_guide_categories').select('id, slug, name_ar'),
  ]);

  const categoriesBySlug = new Map<string, any>();
  const categoriesByName = new Map<string, any>();
  (catsRes.data || []).forEach((c: any) => {
    if (c.slug) categoriesBySlug.set(String(c.slug).toLowerCase(), c);
    const n = c.name || c.name_ar;
    if (n) categoriesByName.set(normalizeArabic(n), c);
  });

  const citiesByName = new Map<string, any>();
  (citiesRes.data || []).forEach((c: any) => {
    const n = c.name_ar || c.name;
    if (n) citiesByName.set(normalizeArabic(n), c);
  });

  const businessesById = new Map<string, any>();
  const businessesBySlug = new Map<string, any>();
  const businessesByNameCity = new Map<string, any>();
  const businessesByName = new Map<string, any[]>();
  (bizRes.data || []).forEach((b: any) => {
    businessesById.set(b.id, b);
    if (b.slug) businessesBySlug.set(String(b.slug).toLowerCase(), b);
    const nKey = normalizeArabic(b.name);
    const cKey = normalizeArabic(b.city);
    businessesByNameCity.set(`${nKey}::${cKey}`, b);
    const arr = businessesByName.get(nKey) || [];
    arr.push(b);
    businessesByName.set(nKey, arr);
  });

  const departmentsBySlug = new Map<string, any>();
  (deptRes.data || []).forEach((d: any) => {
    if (d.slug) departmentsBySlug.set(String(d.slug).toLowerCase(), d);
  });

  const existingListingPairs = new Set<string>();
  (listRes.data || []).forEach((l: any) => {
    existingListingPairs.add(`${l.catalog_product_id}::${l.business_id}`);
  });

  const weddingCatsBySlug = new Map<string, any>();
  (wgRes.data || []).forEach((w: any) => {
    if (w.slug) weddingCatsBySlug.set(String(w.slug).toLowerCase(), w);
  });

  return {
    categoriesBySlug,
    categoriesByName,
    citiesByName,
    businessesById,
    businessesBySlug,
    businessesByNameCity,
    businessesByName,
    departmentsBySlug,
    existingListingPairs,
    weddingCatsBySlug,
  };
}

function mapRowWithMapping(raw: Record<string, any>, mapping: Record<string, string>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [targetField, sourceCol] of Object.entries(mapping)) {
    if (!sourceCol || FORBIDDEN_IMPORT_FIELDS.has(targetField)) continue;
    if (Object.prototype.hasOwnProperty.call(raw, sourceCol)) {
      out[targetField] = typeof raw[sourceCol] === 'string' ? raw[sourceCol].trim() : raw[sourceCol];
    }
  }
  return out;
}

function resolveBusinessMatch(
  refs: ReferenceCatalog,
  businessId?: string,
  businessName?: string,
  city?: string
): { match: any | null; ambiguous: boolean } {
  if (businessId && refs.businessesById.has(businessId.trim())) {
    return { match: refs.businessesById.get(businessId.trim()), ambiguous: false };
  }
  const nKey = normalizeArabic(businessName);
  if (!nKey) return { match: null, ambiguous: false };
  const cKey = normalizeArabic(city);
  if (cKey && refs.businessesByNameCity.has(`${nKey}::${cKey}`)) {
    return { match: refs.businessesByNameCity.get(`${nKey}::${cKey}`), ambiguous: false };
  }
  const list = refs.businessesByName.get(nKey) || [];
  if (list.length === 1) return { match: list[0], ambiguous: false };
  if (list.length > 1) return { match: null, ambiguous: true };
  return { match: null, ambiguous: false };
}

export function validateImportRows(
  importType: Exclude<ImportEntityType, 'unified'>,
  rawRows: Record<string, any>[],
  mapping: Record<string, string>,
  refs: ReferenceCatalog
): ValidatedRowItem[] {
  const seenFileKeys = new Set<string>();

  return rawRows.map((raw, idx) => {
    const data = mapRowWithMapping(raw, mapping);
    const msgs: string[] = [];
    let status: ValidationStatus = 'ready';

    const setStatus = (next: ValidationStatus) => {
      const rank: Record<ValidationStatus, number> = { ready: 0, needs_review: 1, duplicate: 2, invalid: 3 };
      if (rank[next] > rank[status]) status = next;
    };

    if (importType === 'businesses') {
      const name = String(data.name || '').trim();
      const city = String(data.city || '').trim();
      const catInput = String(data.category_slug || '').trim();
      const website = String(data.official_website || '').trim();
      const phone = String(data.phone || '').trim();
      const verFlag = String(data.verification_status || '').toLowerCase();

      if (!name) {
        msgs.push('اسم المنشأة مفقود');
        setStatus('invalid');
      }
      if (!city) {
        msgs.push('المدينة/المحافظة مفقودة');
        setStatus('invalid');
      }
      if (PUBLIC_ENTITY_RE.test(`${name} ${data.sub_category || ''} ${data.description || ''}`)) {
        msgs.push('جهة حكومية أو عامة أو مختلطة — مستبعدة (النظام للقطاع الخاص فقط)');
        setStatus('invalid');
      } else if (AMBIGUOUS_OWNERSHIP_RE.test(name) && verFlag !== 'confirmed') {
        msgs.push('ملكية المنشأة غير واضحة — تحتاج مراجعة للتأكد من تبعيتها للقطاع الخاص');
        setStatus('needs_review');
      }

      const catMatch =
        refs.categoriesBySlug.get(catInput.toLowerCase()) ||
        refs.categoriesByName.get(normalizeArabic(catInput));
      if (!catMatch) {
        msgs.push(`التصنيف غير مطابق في المنصة (${catInput || 'فارغ'})`);
        setStatus('needs_review');
      } else {
        data.category_id = catMatch.id;
      }

      const cityRow = refs.citiesByName.get(normalizeArabic(city));
      if (cityRow) data.city_id = cityRow.id;

      if (website && !/^https?:\/\//i.test(website)) {
        msgs.push('صيغة الموقع الإلكتروني غير صالحة (يجب أن يبدأ بـ http/https)');
        setStatus('needs_review');
      }

      const dedupKey = `${normalizeArabic(name)}::${normalizeArabic(city)}`;
      if (name && seenFileKeys.has(dedupKey)) {
        msgs.push('سجل مكرر داخل ملف Excel نفسه');
        setStatus('duplicate');
      }
      seenFileKeys.add(dedupKey);

      const { match, ambiguous } = resolveBusinessMatch(refs, undefined, name, city);
      if (match || ambiguous) {
        msgs.push('المنشأة موجودة مسبقاً في قاعدة بيانات Supabase');
        setStatus('duplicate');
      }

      if (!phone && !website && !data.email) {
        msgs.push('تفتقر المنشأة لوسيلة تواصل مؤكدة');
        setStatus('needs_review');
      } else if (verFlag === 'needs_review') {
        msgs.push('موسومة في الملف كـ يحتاج مراجعة');
        setStatus('needs_review');
      }
    } else if (importType === 'products') {
      const title = String(data.title || '').trim();
      const deptSlug = String(data.department_slug || '').trim().toLowerCase();
      const currency = String(data.currency || 'YER').trim().toUpperCase();
      const priceStr = String(data.price ?? '').trim();
      const prevPriceStr = String(data.previous_price ?? '').trim();

      if (!title) {
        msgs.push('اسم المنتج مطلوب');
        setStatus('invalid');
      }

      const dept = refs.departmentsBySlug.get(deptSlug);
      if (!dept) {
        msgs.push(`قسم السوق غير موجود (${deptSlug || 'فارغ'})`);
        setStatus('invalid');
      } else {
        data.department_id = dept.id;
      }

      if (!['YER', 'USD', 'SAR'].includes(currency)) {
        msgs.push(`العملة غير معتمدة (${currency}) — المسموح YER/USD/SAR`);
        setStatus('invalid');
      } else {
        data.currency = currency;
      }

      if (priceStr !== '' && (Number.isNaN(Number(priceStr)) || Number(priceStr) < 0)) {
        msgs.push('قيمة السعر غير صالحة');
        setStatus('invalid');
      }
      if (prevPriceStr !== '' && (Number.isNaN(Number(prevPriceStr)) || Number(prevPriceStr) < 0)) {
        msgs.push('قيمة السعر السابق غير صالحة');
        setStatus('invalid');
      }

      const { match, ambiguous } = resolveBusinessMatch(
        refs,
        data.business_id,
        data.business_name,
        data.business_city || data.governorate
      );
      if (ambiguous) {
        msgs.push('تطابق أكثر من منشأة بنفس الاسم — حدد business_id أو المدينة');
        setStatus('invalid');
      } else if (!match) {
        msgs.push('لم يتم العثور على المنشأة المالكة في Supabase (لن يُنشأ منشأة وهمية)');
        setStatus('invalid');
      } else {
        data.resolved_business_id = match.id;
      }

      const prodKey = `${data.resolved_business_id || data.business_name}::${normalizeArabic(title)}`;
      if (seenFileKeys.has(prodKey)) {
        msgs.push('منتج مكرر لنفس المنشأة داخل الملف');
        setStatus('duplicate');
      }
      seenFileKeys.add(prodKey);

      if (priceStr === '') {
        msgs.push('السعر غير محدد (سيُضاف المنتج بدون سعر للمراجعة)');
        setStatus('needs_review');
      }
    } else if (importType === 'directories') {
      const dirType = String(data.directory_type || 'sector_directory').trim();
      const dirMode = String(data.directory_mode || '').trim().toLowerCase();

      if (!['sector_directory', 'wedding_guide'].includes(dirType)) {
        msgs.push('directory_type يجب أن يكون sector_directory أو wedding_guide');
        setStatus('invalid');
      }

      const { match, ambiguous } = resolveBusinessMatch(
        refs,
        data.business_id,
        data.business_name,
        data.business_city
      );
      if (ambiguous) {
        msgs.push('تطابق أكثر من منشأة بنفس الاسم — حدد business_id');
        setStatus('invalid');
      } else if (!match) {
        msgs.push('المنشأة غير موجودة في businesses (الدليل يربط ولا ينشئ منشآت مكررة)');
        setStatus('invalid');
      } else {
        data.resolved_business_id = match.id;
      }

      if (dirType === 'wedding_guide') {
        const wg = refs.weddingCatsBySlug.get(dirMode);
        if (!wg) {
          msgs.push(`تصنيف دليل العرسان غير موجود (${dirMode})`);
          setStatus('invalid');
        } else {
          data.wedding_category_id = wg.id;
        }
      } else {
        const allowedModes = [
          'factories', 'workshops', 'transport', 'restaurants',
          'universities', 'schools', 'hospitals', 'banks', 'education', 'auto-services'
        ];
        if (!allowedModes.includes(dirMode)) {
          msgs.push(`نوع الدليل غير معتمد (${dirMode})`);
          setStatus('invalid');
        }
      }

      const dirKey = `${dirType}::${dirMode}::${data.resolved_business_id || data.business_name}`;
      if (seenFileKeys.has(dirKey)) {
        msgs.push('سجل دليل مكرر داخل الملف');
        setStatus('duplicate');
      }
      seenFileKeys.add(dirKey);
    }

    return {
      row_index: idx,
      validation_status: status,
      raw_data: raw,
      normalized_data: data,
      validation_messages: msgs,
      excluded: false,
    };
  });
}
