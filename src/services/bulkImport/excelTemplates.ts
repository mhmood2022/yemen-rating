import * as XLSX from 'xlsx';

export type ImportEntityType = 'businesses' | 'products' | 'directories' | 'unified';

export interface TemplatePreset {
  key: string;
  label: string;
  headers: string[];
  required: string[];
  sample: Record<string, string>;
  guide: Array<[string, string, string, string]>;
}

export const BUSINESS_TEMPLATE_PRESETS: Record<string, TemplatePreset> = {
  general: {
    key: 'general',
    label: 'قالب المنشآت العام (كافة تصنيفات القطاع الخاص)',
    headers: [
      'name', 'category_slug', 'sub_category', 'business_type', 'directory_role', 'page_kind',
      'city', 'address', 'description', 'phone', 'whatsapp', 'email', 'official_website',
      'map_url', 'working_hours', 'services', 'logo_url', 'cover_url', 'gallery_urls',
      'x_account', 'facebook_page', 'source_url', 'verification_status', 'data_collection_date'
    ],
    required: ['name', 'category_slug', 'city'],
    sample: {
      name: 'شركة النور للتجارة والخدمات',
      category_slug: 'corporate-services',
      sub_category: 'خدمات تجارية',
      business_type: 'COMPANY',
      directory_role: 'service',
      page_kind: 'company',
      city: 'صنعاء',
      address: 'شارع حدة - جولة المصباحي',
      description: 'شركة قطاع خاص متخصصة في التوريدات والخدمات التجارية',
      phone: '01-123456',
      whatsapp: '967770000000',
      email: 'info@example.ye',
      official_website: 'https://example.ye',
      map_url: '',
      working_hours: '8 صباحاً - 4 عصراً',
      services: 'توريدات عامة|استشارات تجارية',
      logo_url: 'noor_logo.png',
      cover_url: 'noor_cover.jpg',
      gallery_urls: 'noor_1.jpg|noor_2.jpg',
      x_account: '',
      facebook_page: '',
      source_url: 'الموقع الرسمي',
      verification_status: 'confirmed',
      data_collection_date: '2026-12-26',
    },
    guide: [
      ['name', 'الاسم الرسمي للمنشأة (قطاع خاص فقط)', 'مطلوب', 'شركة النور للتجارة'],
      ['category_slug', 'رمز التصنيف في جدول categories', 'مطلوب', 'banks / factories / hospitals / shops / restaurants'],
      ['business_type', 'نوع النشاط المعتمد', 'اختياري', 'BANK | EXCHANGE | COMPANY | SHOP | RESTAURANT | HEALTHCARE | HOTEL | EDUCATION | TRANSPORT | TELECOM'],
      ['directory_role', 'دور المنشأة في الأدلة القطاعية', 'اختياري', 'factory | workshop | transport | restaurant | university | school | hospital | bank | auto | retail | service | general'],
      ['city', 'اسم المدينة/المحافظة اليمنية', 'مطلوب', 'صنعاء / عدن / تعز / حضرموت / الحديدة / إب / مأرب / ذمار'],
      ['services', 'القيم متعددة العناصر تُفصل بعلامة |', 'اختياري', 'خدمة 1|خدمة 2|خدمة 3'],
      ['logo_url / cover_url / gallery_urls', 'رابط مباشر أو اسم ملف الصورة داخل ملف ZIP', 'اختياري', 'logo.png أو https://...'],
    ],
  },
  banks: {
    key: 'banks',
    label: 'قالب البنوك وشركات الصرافة والمحافظ',
    headers: [
      'name', 'category_slug', 'sub_category', 'business_type', 'directory_role', 'page_kind',
      'city', 'address', 'description', 'phone', 'whatsapp', 'email', 'official_website',
      'working_hours', 'services', 'logo_url', 'cover_url', 'x_account', 'facebook_page', 'source_url'
    ],
    required: ['name', 'category_slug', 'business_type', 'city'],
    sample: {
      name: 'بنك مثال الإسلامي',
      category_slug: 'banks',
      sub_category: 'بنوك إسلامية',
      business_type: 'BANK',
      directory_role: 'bank',
      page_kind: 'company',
      city: 'صنعاء',
      address: 'شارع الزبيري',
      description: 'مصرف خاص مرخص',
      phone: '01-500000',
      whatsapp: '967770000001',
      email: 'info@bank.ye',
      official_website: 'https://bank.ye',
      working_hours: '9 صباحاً - 2 ظهراً',
      services: 'حسابات جارية|حوالات|تمويل شركات',
      logo_url: '',
      cover_url: '',
      x_account: '',
      facebook_page: '',
      source_url: 'الموقع الرسمي',
    },
    guide: [
      ['business_type', 'يجب أن يكون BANK أو EXCHANGE أو WALLET', 'مطلوب', 'BANK'],
      ['category_slug', 'banks أو exchanges أو wallets', 'مطلوب', 'banks'],
    ],
  },
  factories_workshops: {
    key: 'factories_workshops',
    label: 'قالب المصانع والورش الصناعية',
    headers: [
      'name', 'category_slug', 'sub_category', 'business_type', 'directory_role', 'page_kind',
      'city', 'address', 'description', 'phone', 'whatsapp', 'email', 'official_website',
      'working_hours', 'services', 'logo_url', 'cover_url', 'gallery_urls', 'source_url'
    ],
    required: ['name', 'category_slug', 'directory_role', 'city'],
    sample: {
      name: 'مصنع المثال للصناعات الغذائية',
      category_slug: 'factories-food',
      sub_category: 'مصانع الأغذية',
      business_type: 'COMPANY',
      directory_role: 'factory',
      page_kind: 'company',
      city: 'تعز',
      address: 'المنطقة الصناعية - الحوبان',
      description: 'مصنع وطني لإنتاج وتعبئة المواد الغذائية',
      phone: '04-200000',
      whatsapp: '967770000002',
      email: '',
      official_website: '',
      working_hours: '8 صباحاً - 4 عصراً',
      services: 'خط إنتاج وتعبئة|توريد جملة',
      logo_url: '',
      cover_url: '',
      gallery_urls: '',
      source_url: 'دليل المصانع',
    },
    guide: [
      ['directory_role', 'factory للمصانع أو workshop للورش', 'مطلوب', 'factory'],
      ['category_slug', 'factories / factories-food / workshops-auto-mechanic / workshops-carpentry...', 'مطلوب', 'factories-food'],
    ],
  },
  healthcare_edu: {
    key: 'healthcare_edu',
    label: 'قالب المستشفيات والعيادات والجامعات والمدارس الأهلية',
    headers: [
      'name', 'category_slug', 'sub_category', 'business_type', 'directory_role', 'page_kind',
      'city', 'address', 'description', 'phone', 'whatsapp', 'email', 'official_website',
      'working_hours', 'services', 'logo_url', 'cover_url', 'source_url'
    ],
    required: ['name', 'category_slug', 'directory_role', 'city'],
    sample: {
      name: 'مستشفى المثال التخصصي الخاص',
      category_slug: 'hospitals',
      sub_category: 'مستشفيات خاصة',
      business_type: 'HEALTHCARE',
      directory_role: 'hospital',
      page_kind: 'company',
      city: 'صنعاء',
      address: 'شارع الستين',
      description: 'مستشفى خاص متعدد التخصصات',
      phone: '01-300000',
      whatsapp: '',
      email: '',
      official_website: '',
      working_hours: '24 ساعة',
      services: 'طوارئ 24 ساعة|عيادات استشارية|مختبر',
      logo_url: '',
      cover_url: '',
      source_url: 'الموقع الرسمي',
    },
    guide: [
      ['directory_role', 'hospital أو university أو school', 'مطلوب', 'hospital'],
      ['business_type', 'HEALTHCARE أو EDUCATION', 'مطلوب', 'HEALTHCARE'],
    ],
  },
};

export const PRODUCTS_TEMPLATE: TemplatePreset = {
  key: 'products',
  label: 'قالب المنتجات (السوق المركزي)',
  headers: [
    'business_id', 'business_name', 'business_city', 'department_slug', 'product_type_key',
    'title', 'description', 'brand_name', 'model_number', 'gtin',
    'price', 'previous_price', 'currency', 'stock_qty', 'availability_status',
    'condition', 'warranty_text', 'delivery_available', 'installation_available',
    'governorate', 'image_url', 'extra_images', 'specs_json',
    'source_url', 'verification_status', 'data_collection_date'
  ],
  required: ['business_name', 'department_slug', 'title', 'currency'],
  sample: {
    business_id: '',
    business_name: 'الشركة اليمنية للصناعة والتجارة (YCIC)',
    business_city: 'تعز',
    department_slug: 'products_stores',
    product_type_key: 'food_biscuits',
    title: 'بسكويت أبو ولد',
    description: 'منتج غذائي وطني من مصانع YCIC',
    brand_name: 'أبو ولد',
    model_number: 'ABU-WALAD-40G',
    gtin: '',
    price: '150',
    previous_price: '180',
    currency: 'YER',
    stock_qty: '500',
    availability_status: 'in_stock',
    condition: 'new',
    warranty_text: '',
    delivery_available: 'true',
    installation_available: 'false',
    governorate: 'تعز',
    image_url: 'product_1.jpg',
    extra_images: 'product_1_alt.jpg|product_1_box.jpg',
    specs_json: '{"weight":"40g","pack":"24"}',
    source_url: 'https://www.hsagroup.com',
    verification_status: 'confirmed',
    data_collection_date: '2026-12-26',
  },
  guide: [
    ['business_id / business_name', 'يجب تطابق المنتج مع منشأة موجودة فعلاً في businesses (يُرفض إذا لم توجد)', 'مطلوب', 'اسم المنشأة أو UUID'],
    ['department_slug', 'قسم السوق في market_departments', 'مطلوب', 'products_stores / restaurants_food / hotels_stays'],
    ['price / previous_price', 'السعر رقم >= 0 (يُترك فارغاً إذا لم ينشر)', 'اختياري', '15000'],
    ['currency', 'العملة المعتمدة فقط: YER أو USD أو SAR', 'مطلوب', 'YER'],
    ['specs_json', 'كائن JSON للمواصفات الديناميكية', 'اختياري', '{"storage":"128GB","ram":"8GB"}'],
  ],
};

export const DIRECTORIES_TEMPLATE: TemplatePreset = {
  key: 'directories',
  label: 'قالب الأدلة التجارية (ربط بالمنشآت دون تكرار)',
  headers: [
    'directory_type', 'directory_mode', 'directory_role', 'business_id', 'business_name',
    'business_city', 'category_slug', 'sub_category_label', 'services', 'description',
    'contact_phone', 'contact_whatsapp', 'image_url', 'is_featured',
    'source_url', 'verification_status', 'data_collection_date'
  ],
  required: ['directory_type', 'directory_mode', 'business_name'],
  sample: {
    directory_type: 'sector_directory',
    directory_mode: 'factories',
    directory_role: 'factory',
    business_id: '',
    business_name: 'الشركة اليمنية للصناعة والتجارة (YCIC)',
    business_city: 'تعز',
    category_slug: 'factories-food',
    sub_category_label: 'مصانع الأغذية والبسكويت',
    services: 'تصنيع البسكويت|توريد جملة',
    description: 'ربط المنشأة بدليل المصانع',
    contact_phone: '',
    contact_whatsapp: '',
    image_url: '',
    is_featured: 'false',
    source_url: 'دليل المصانع',
    verification_status: 'confirmed',
    data_collection_date: '2026-12-26',
  },
  guide: [
    ['directory_type', 'sector_directory للأدلة القطاعية أو wedding_guide لدليل العرسان', 'مطلوب', 'sector_directory'],
    ['directory_mode', 'factories/workshops/transport/restaurants/universities/schools/hospitals/banks/auto-services أو slug فئة العرسان', 'مطلوب', 'factories'],
    ['business_name / business_id', 'اسم أو معرف المنشأة الموجودة في businesses (لا ينشئ منشأة مكررة)', 'مطلوب', 'اسم المنشأة'],
  ],
};

function appendPresetSheets(wb: XLSX.WorkBook, sheetName: string, preset: TemplatePreset) {
  const ws = XLSX.utils.json_to_sheet([preset.sample], { header: preset.headers });
  ws['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  const guideRows = [
    ['اسم العمود', 'الوصف', 'الإلزامية', 'مثال'],
    ...preset.guide,
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsGuide, `شرح_${sheetName}`.slice(0, 31));
}

export function downloadSmartTemplate(type: ImportEntityType, businessPresetKey = 'general') {
  const wb = XLSX.utils.book_new();
  if (type === 'businesses') {
    const preset = BUSINESS_TEMPLATE_PRESETS[businessPresetKey] || BUSINESS_TEMPLATE_PRESETS.general;
    appendPresetSheets(wb, 'المنشآت', preset);
    XLSX.writeFile(wb, `template_businesses_${preset.key}.xlsx`);
  } else if (type === 'products') {
    appendPresetSheets(wb, 'المنتجات', PRODUCTS_TEMPLATE);
    XLSX.writeFile(wb, 'template_market_products.xlsx');
  } else if (type === 'directories') {
    appendPresetSheets(wb, 'الأدلة', DIRECTORIES_TEMPLATE);
    XLSX.writeFile(wb, 'template_directories.xlsx');
  } else {
    appendPresetSheets(wb, 'المنشآت', BUSINESS_TEMPLATE_PRESETS.general);
    appendPresetSheets(wb, 'المنتجات', PRODUCTS_TEMPLATE);
    appendPresetSheets(wb, 'الأدلة', DIRECTORIES_TEMPLATE);
    XLSX.writeFile(wb, 'template_yemen_rating_unified.xlsx');
  }
}

export function downloadErrorReportExcel(
  jobFileName: string,
  rows: Array<{
    row_index: number;
    validation_status: string;
    execution_status: string;
    error_message?: string | null;
    validation_messages?: string[];
    raw_data: Record<string, any>;
  }>
) {
  const flat = rows.map((r) => ({
    row_number: r.row_index + 1,
    validation_status: r.validation_status,
    execution_status: r.execution_status,
    reasons: [
      ...(Array.isArray(r.validation_messages) ? r.validation_messages : []),
      r.error_message || '',
    ].filter(Boolean).join(' | '),
    ...r.raw_data,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(flat);
  ws['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير_الأخطاء');
  const base = jobFileName.replace(/\.(xlsx|xls|csv)$/i, '');
  XLSX.writeFile(wb, `${base}_error_report.xlsx`);
}
