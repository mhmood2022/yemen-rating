import { supabase } from '../lib/supabase';

export type CommercialReportType =
  | 'sector'
  | 'product'
  | 'governorate'
  | 'pricing'
  | 'demand_gaps'
  | 'gov_comparison'
  | 'opportunities'
  | 'custom';

export type CommercialReportTier =
  | 'quick'
  | 'product'
  | 'governorate'
  | 'pricing_competition'
  | 'comprehensive'
  | 'custom';

export type ReadinessStatus = 'ready' | 'ready_with_caveats' | 'needs_more_data' | 'unavailable';

export const REPORT_TYPE_CATALOG: Array<{ value: CommercialReportType; label: string; desc: string }> = [
  { value: 'sector', label: '1. تقرير دراسة قطاع كامل', desc: 'صورة شاملة للقطاع والطلب والعرض والأسعار والمنافسة والتوزيع الجغرافي' },
  { value: 'product', label: '2. تقرير منتج محدد', desc: 'تحليل منتج بعينه ومقارنته بالبدائل والأسعار والمحافظات المهتمة' },
  { value: 'governorate', label: '3. تقرير محافظة أو منطقة', desc: 'المنتجات الأكثر اهتماماً والإعلانات والتجار والأسعار في محافظة محددة' },
  { value: 'pricing', label: '4. تقرير الأسعار والمنافسين', desc: 'الحد الأدنى والمتوسط والوسيط والأعلى بفصل العملات وتوزيع المنافسة' },
  { value: 'demand_gaps', label: '5. تقرير الطلب والفجوات التجارية', desc: 'الأكثر بحثاً والبحث بلا نتائج وفجوات العرض المحتملة' },
  { value: 'gov_comparison', label: '6. تقرير المقارنة بين المحافظات', desc: 'مقارنة محافظتين أو أكثر في البحث والمشاهدات والتواصل والعرض' },
  { value: 'opportunities', label: '7. تقرير الفرص التجارية والاستثمارية', desc: 'فرص مستنتجة من الأدلة المرصودة مع المخاطر ودرجة الثقة' },
  { value: 'custom', label: '8. تقرير مخصص لعميل معين', desc: 'تخصيص كامل للقطاع والمنتجات والمحافظات والعملات ومستوى التفاصيل' },
];

export const REPORT_TIER_CATALOG: Array<{ value: CommercialReportTier; label: string }> = [
  { value: 'quick', label: 'التقرير السريع' },
  { value: 'product', label: 'تقرير المنتج' },
  { value: 'governorate', label: 'تقرير المحافظة' },
  { value: 'pricing_competition', label: 'تقرير الأسعار والمنافسين' },
  { value: 'comprehensive', label: 'التقرير الشامل' },
  { value: 'custom', label: 'التقرير المخصص' },
];

export const READINESS_META: Record<ReadinessStatus, { label: string; cls: string; canExport: boolean }> = {
  ready: { label: 'جاهز للبيع', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', canExport: true },
  ready_with_caveats: { label: 'جاهز مع تحفظات', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', canExport: true },
  needs_more_data: { label: 'يحتاج بيانات إضافية', cls: 'bg-orange-500/15 text-orange-300 border-orange-500/30', canExport: true },
  unavailable: { label: 'غير متاح', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30', canExport: false },
};

export interface CommercialReportConfig {
  reportId?: string | null;
  title: string;
  reportType: CommercialReportType;
  classification: 'commercial' | 'custom';
  reportTier: CommercialReportTier;
  periodStart: string;
  periodEnd: string;
  sectionSlug: string;
  sectionLabel: string;
  products: string[];
  governorates: string[];
  currencies: Array<'YER' | 'USD' | 'SAR'>;
  analysisType: 'full' | 'demand_only' | 'pricing_competition' | 'geo_focus';
  detailLevel: 'executive' | 'standard' | 'deep';
  comparePrevious: boolean;
  includeCharts: boolean;
  enabledSections: string[];
  clientId?: string | null;
  clientName?: string;
  clientCompany?: string;
  salePrice?: number | null;
  saleCurrency?: 'USD' | 'YER' | 'SAR';
  paymentStatus?: 'not_for_sale' | 'unpaid' | 'pending' | 'paid' | 'waived';
  workflowStatus?: 'draft' | 'ready' | 'issued' | 'sold' | 'archived';
  adminNotes: string;
  changeSummary?: string;
}

export interface MiCommercialReportRaw {
  scope: {
    report_type: string; period_start: string; period_end: string; period_days: number;
    section_slug: string; products: string[]; governorates: string[]; currencies: string[];
  };
  readiness: {
    status: ReadinessStatus; quality_score: number; available_records: number;
    excluded_records: number; excluded_invalid_prices: number; excluded_outlier_prices: number;
    active_days_with_data: number; last_updated_at: string | null; data_collection_started_at: string | null;
    available_indicators: string[]; unavailable_indicators: string[]; warnings: string[];
  };
  kpis: {
    searches: number; prev_searches: number; zero_result_searches: number;
    views: number; prev_views: number; contacts: number; prev_contacts: number;
    bookmarks: number; unique_sessions: number; supply_listings: number; active_merchants: number;
  };
  products_demand: Array<{
    product_name: string; section_slug: string; searches_count: number; views_count: number;
    listings_count: number; merchants_count: number; contacts_count: number; bookmarks_count: number;
    zero_results_count: number; prev_searches_count: number;
  }>;
  prices_by_currency: Array<{
    item_name: string; spec_group: string; section_slug: string; currency: string;
    min_price: number; avg_price: number; median_price: number | null; max_price: number;
    listings_count: number; merchants_count: number; latest_observed_at: string; specs_matched: boolean;
  }>;
  competition: {
    active_merchants_total: number; merchants_with_active_listings: number; active_listings_count: number;
    avg_listings_per_merchant: number; top_merchant_share_pct: number; concentration_level: string;
  };
  geo_analysis: Array<{
    governorate: string; privacy_suppressed: boolean; sample_sessions: number;
    searches: number | null; views: number | null; contacts: number | null;
    zero_result_searches: number | null; supply_listings: number; active_merchants: number;
  }>;
  trends_comparison: {
    comparison_enabled: boolean;
    current_period: { start: string; end: string; days: number };
    previous_period: { start: string; end: string; days: number };
    has_previous_data: boolean;
    searches_change_pct: number | null; views_change_pct: number | null; contacts_change_pct: number | null;
  };
  supply_gaps: Array<{
    product_name: string; section_slug: string; search_zero_count: number;
    observed_supply_count: number; confidence: string; evidence: string;
  }>;
  external: {
    google_trends_connected: boolean;
    sources: Array<{ code: string; name: string; provider_type: string; connection_status: string; data_status: string; is_active: boolean; last_success_at: string | null }>;
    trends: Array<{ keyword: string; region_code: string; timeframe: string; interest_index: number | null; price_value: number | null; currency: string | null; period_date: string; fetched_at: string; source_code: string }>;
  };
}

export interface BuiltCommercialDocument {
  reportNumber: string;
  versionNumber: number;
  preparedAt: string;
  config: CommercialReportConfig;
  raw: MiCommercialReportRaw;
  executiveAnswers: Array<{ question: string; answer: string }>;
  keyFindings: Array<{ text: string; source: string }>;
  opportunities: Array<{
    opportunity: string; evidence: string; region: string;
    competition: string; risks: string; confidence: string; verificationNeeded: string;
  }>;
  importerRecommendations: string[];
  methodologyDefinitions: Array<{ term: string; def: string }>;
  limitations: string[];
}

export function buildCommercialDocument(
  config: CommercialReportConfig,
  raw: MiCommercialReportRaw,
  reportNumber = 'مسودة-معاينة',
  versionNumber = 1
): BuiltCommercialDocument {
  const k = raw.kpis;
  const topProd = raw.products_demand[0];
  const topGov = raw.geo_analysis.find((g) => !g.privacy_suppressed) || raw.geo_analysis[0];
  const firstPrice = raw.prices_by_currency[0];
  const topGap = raw.supply_gaps[0];

  const opportunities: BuiltCommercialDocument['opportunities'] = [];
  raw.supply_gaps.slice(0, 5).forEach((g) => {
    opportunities.push({
      opportunity: `فجوة عرض محتملة على: ${g.product_name}`,
      evidence: g.evidence,
      region: config.governorates.length ? config.governorates.join('، ') : 'عموم النطاق المرصود',
      competition: g.observed_supply_count === 0 ? 'عرض مرصود منخفض/غير مفهرس' : `${g.observed_supply_count} عروض مرصودة`,
      risks: 'قد يعود غياب النتائج لاختلاف تسميات المنتجات أو نقص الفهرسة وليس لانعدام السلعة في السوق الفعلي.',
      confidence: g.confidence,
      verificationNeeded: 'التحقق الميداني من توفر السلعة لدى الموردين المحليين وأسعار الجملة قبل التعاقد.',
    });
  });

  raw.products_demand.forEach((p) => {
    if (p.prev_searches_count >= 2 && p.searches_count > p.prev_searches_count) {
      const pct = Math.round(((p.searches_count - p.prev_searches_count) / p.prev_searches_count) * 100);
      if (pct >= 20) {
        opportunities.push({
          opportunity: `تنامي الاهتمام البحثي بمنتج: ${p.product_name} (+${pct}%)`,
          evidence: `ارتفعت عمليات البحث من ${p.prev_searches_count} إلى ${p.searches_count} مع ${p.listings_count} عرضاً مرصوداً و${p.contacts_count} تواصل.`,
          region: config.governorates.length ? config.governorates.join('، ') : 'المناطق المرصودة',
          competition: `${p.merchants_count} تاجر يعرضون المنتج`,
          risks: 'زيادة البحث تعبر عن اهتمام استكشافي ولا تساوي مبيعات فعلية مؤكدة.',
          confidence: p.searches_count >= 10 ? 'مرتفع' : 'متوسط',
          verificationNeeded: 'مقارنة تكلفة الاستيراد والشحن والجمارك مع مستويات الأسعار المعلنة في السوق.',
        });
      }
    }
  });

  const executiveAnswers = [
    {
      question: 'ماذا يحدث في السوق المرصود؟',
      answer: `تم رصد ${k.searches} عملية بحث و${k.views} مشاهدة و${k.contacts} نقرة تواصل عبر ${k.supply_listings} عرضاً من ${k.active_merchants} تاجراً/منشأة خلال الفترة (${config.periodStart} إلى ${config.periodEnd}).`,
    },
    {
      question: 'ما المنتجات الأكثر اهتماماً؟',
      answer: topProd ? `يتصدر «${topProd.product_name}» بـ ${topProd.searches_count} بحثاً و${topProd.views_count} مشاهدة و${topProd.contacts_count} تواصلاً.` : 'لا توجد منتجات كافية للترتيب في هذا النطاق.',
    },
    {
      question: 'أين يتركز الاهتمام جغرافياً؟',
      answer: topGov
        ? (topGov.privacy_suppressed ? `أبرز منطقة هي ${topGov.governorate} (${topGov.active_merchants} منشأة)، لكن مؤشرات التفاعل محجوبة لصغر العينة (< 3 جلسات).` : `تتصدر محافظة ${topGov.governorate} بـ ${topGov.searches ?? 0} بحثاً و${topGov.views ?? 0} مشاهدة و${topGov.active_merchants} تاجراً.`)
        : 'لا توجد بيانات جغرافية محددة في الفترة.',
    },
    {
      question: 'ما أبرز مستويات الأسعار؟',
      answer: firstPrice ? `بالنسبة لـ «${firstPrice.item_name}» (${firstPrice.currency}): الأدنى ${Number(firstPrice.min_price).toLocaleString()}، المتوسط ${Number(firstPrice.avg_price).toLocaleString()}، الأعلى ${Number(firstPrice.max_price).toLocaleString()} من ${firstPrice.listings_count} إعلان.` : 'لم تتوفر أسعار معلنة كافية بعد استبعاد القيم غير المكتملة.',
    },
    {
      question: 'أين تظهر الفجوات المحتملة وأهم فرصة؟',
      answer: topGap ? `أبرز فجوة محتملة: «${topGap.product_name}» (${topGap.search_zero_count} بحث بلا نتائج مقابل ${topGap.observed_supply_count} عرض، ثقة ${topGap.confidence}).` : 'لم تُسجل فجوات بحث بلا نتائج واضحة في هذا النطاق.',
    },
    {
      question: 'ما أهم المخاطر ومدى موثوقية البيانات؟',
      answer: `حالة جاهزية البيانات: ${READINESS_META[raw.readiness.status].label} (${raw.readiness.available_records} سجل، ${raw.readiness.active_days_with_data} أيام نشاط). ${raw.readiness.warnings[0] || ''}`,
    },
  ];

  const keyFindings: Array<{ text: string; source: string }> = [
    { text: `إجمالي عمليات البحث المرصودة: ${k.searches} (منها ${k.zero_result_searches} بلا نتائج مطابقة).`, source: 'mi_search_logs' },
    { text: `المشاهدات المسجلة: ${k.views}، ونقرات التواصل المباشر: ${k.contacts}، والحفظ: ${k.bookmarks}.`, source: 'mi_events' },
    { text: `العروض النشطة في النطاق: ${k.supply_listings} عرضاً موزعة على ${raw.competition.merchants_with_active_listings} تاجراً عارضاً (${raw.competition.concentration_level}).`, source: 'جداول العروض والمنشآت' },
    { text: `عدد السجلات المستبعدة في تحليل الأسعار: ${raw.readiness.excluded_records} (غير مكتملة: ${raw.readiness.excluded_invalid_prices}، شاذة إحصائياً: ${raw.readiness.excluded_outlier_prices}).`, source: 'محرك تدقيق الأسعار' },
    { text: `حالة Google Trends: ${raw.external.google_trends_connected ? 'توجد بيانات مستوردة رسمياً ومفصولة عن أرقام المنصة.' : 'غير متصل / لا توجد بيانات مستوردة مطابقة لهذا النطاق.'}`, source: 'mi_external_sources' },
  ];

  const importerRecommendations: string[] = [];
  if (topProd) importerRecommendations.push(`دراسة جدوى توفير «${topProd.product_name}» مع التحقق من المواصفات الأكثر طلباً (${firstPrice?.spec_group || 'المواصفات القياسية'}).`);
  if (firstPrice) importerRecommendations.push(`مقارنة تكلفة الاستيراد والشحن والجمارك والتوزيع مع النطاق السعري المعلن (${Number(firstPrice.min_price).toLocaleString()} – ${Number(firstPrice.max_price).toLocaleString()} ${firstPrice.currency}) دون افتراض هامش ربح مسبق.`);
  if (topGov) importerRecommendations.push(`تركيز الاستطلاع التجاري وقنوات التوزيع الأولية في محافظة ${topGov.governorate} والمحافظات الأعلى تفاعلاً.`);
  if (topGap) importerRecommendations.push(`التحقق الميداني من أسباب نقص «${topGap.product_name}» (${topGap.search_zero_count} بحث بلا نتائج) لمعرفة هل هي فجوة حقيقية أم اختلاف مسميات.`);
  importerRecommendations.push('جمع عروض أسعار رسمية من 3 موردين على الأقل وتقدير التكلفة الواصلة للمخزن قبل اتخاذ قرار الاستيراد.');

  const methodologyDefinitions = [
    { term: 'عمليات البحث', def: 'عدد استعلامات البحث المسجلة في المنصة بعد توحيد النص العربي ومطابقة المرادفات ومنع التكرار.' },
    { term: 'المشاهدات', def: 'عدد زيارات صفحات المنتجات والمنشآت والإعلانات (مؤشر اهتمام مستقل ولا يُحسب كمبيعات).' },
    { term: 'التواصل', def: 'نقرات أزرار التواصل المباشر (واتساب، اتصال، رسائل) كمؤشر نية تواصل.' },
    { term: 'فجوات العرض المحتملة', def: 'كلمات بحث متكررة لم تجد نتائج مطابقة أو يقل معروضها المرصود؛ وقد تعكس نقص الفهرسة.' },
    { term: 'الوسيط السعري', def: 'القيمة الوسطى للأسعار المعلنة لكل عملة ومواصفة متطابقة عند توفر 3 عروض فأكثر بعد استبعاد القيم الشاذة.' },
  ];

  const limitations = [
    'لا تمثل بيانات مستخدمي المنصة بالضرورة إجمالي سكان اليمن أو جميع المعاملات خارج المنصة.',
    'الأسعار المعروضة هي أسعار معلنة من التجار وقد لا تشمل التوصيل أو التركيب أو خصومات الجملة ما لم يُذكر ذلك.',
    'حُجبت بيانات التفاعل في المحافظات ذات العينات الصغيرة (< 3 جلسات مستقلة) حمايةً للخصوصية ومنع كشف الأفراد.',
    'لا يحسب هذا التقرير هامش الربح المتوقع لعدم توفر تكاليف الشراء والشحن والجمارك والتخزين الخاصة بالعميل.',
    ...(raw.readiness.warnings || []),
  ];

  return {
    reportNumber, versionNumber, preparedAt: new Date().toISOString(),
    config, raw, executiveAnswers, keyFindings, opportunities,
    importerRecommendations, methodologyDefinitions, limitations,
  };
}

export const commercialReportsService = {
  async fetchCatalog(): Promise<{ products: Array<{ label: string; section_slug: string; occurrences: number }>; governorates: string[] }> {
    const { data, error } = await supabase.rpc('mi_get_filter_catalog');
    if (error || !data) return { products: [], governorates: [] };
    return data as { products: Array<{ label: string; section_slug: string; occurrences: number }>; governorates: string[] };
  },

  async buildReport(config: CommercialReportConfig): Promise<{ raw: MiCommercialReportRaw | null; error?: string }> {
    const { data, error } = await supabase.rpc('mi_build_commercial_report', {
      p_report_type: config.reportType,
      p_period_start: config.periodStart,
      p_period_end: config.periodEnd,
      p_section: config.sectionSlug && config.sectionSlug !== 'all' ? config.sectionSlug : null,
      p_products: config.products.length > 0 ? config.products : null,
      p_governorates: config.governorates.length > 0 ? config.governorates : null,
      p_currencies: config.currencies.length > 0 ? config.currencies : ['YER', 'USD', 'SAR'],
      p_compare_previous: config.comparePrevious,
    });
    if (error) return { raw: null, error: error.message };
    return { raw: data as MiCommercialReportRaw };
  },

  async saveReportVersion(doc: BuiltCommercialDocument, pdfStoragePath?: string | null): Promise<{ reportId?: string; reportNumber?: string; versionNumber?: number; error?: string }> {
    const { config: c, raw } = doc;
    const sourcesUsed = ['mi_search_logs', 'mi_events', 'businesses', 'community_tab_listings', 'properties', 'auctions', 'phone_ad_posts'];
    if (raw.external.google_trends_connected) sourcesUsed.push('mi_external_trends');

    const { data, error } = await supabase.rpc('mi_save_commercial_report_version', {
      p_report_id: c.reportId || null,
      p_title: c.title,
      p_report_type: c.reportType,
      p_classification: c.classification,
      p_report_tier: c.reportTier,
      p_period_start: c.periodStart,
      p_period_end: c.periodEnd,
      p_section_slug: c.sectionSlug && c.sectionSlug !== 'all' ? c.sectionSlug : null,
      p_product_keys: c.products,
      p_governorates: c.governorates,
      p_currencies: c.currencies,
      p_comparison_mode: c.comparePrevious ? 'previous_period' : 'none',
      p_detail_level: c.detailLevel,
      p_readiness_status: raw.readiness.status,
      p_data_quality_score: raw.readiness.quality_score,
      p_sample_stats: {
        available_records: raw.readiness.available_records,
        excluded_records: raw.readiness.excluded_records,
        active_days: raw.readiness.active_days_with_data,
        last_updated_at: raw.readiness.last_updated_at,
      },
      p_data_sources: sourcesUsed,
      p_report_payload: doc,
      p_admin_notes: c.adminNotes || null,
      p_change_summary: c.changeSummary || (c.reportId ? 'تحديث وإنشاء إصدار جديد' : 'إصدار أولي'),
      p_client_id: c.clientId || null,
      p_client_name: c.clientName || null,
      p_client_company: c.clientCompany || null,
      p_sale_price: c.salePrice ?? null,
      p_sale_currency: c.saleCurrency || 'USD',
      p_payment_status: c.paymentStatus || 'not_for_sale',
      p_workflow_status: c.workflowStatus || 'issued',
      p_pdf_storage_path: pdfStoragePath || null,
    });
    if (error) return { error: error.message };
    const r = data as { report_id: string; report_number: string; version_number: number };
    return { reportId: r.report_id, reportNumber: r.report_number, versionNumber: r.version_number };
  },

  async fetchReportsRegistry() {
    const { data, error } = await supabase.from('mi_reports').select('*').order('updated_at', { ascending: false }).limit(80);
    if (error) return [];
    return data || [];
  },

  async fetchReportVersions(reportId: string) {
    const { data, error } = await supabase.from('mi_report_versions').select('*').eq('report_id', reportId).order('version_number', { ascending: false });
    if (error) return [];
    return data || [];
  },

  async updateReportSalesMeta(reportId: string, patch: { client_id?: string | null; client_name?: string | null; client_company?: string | null; sale_price?: number | null; sale_currency?: string; payment_status?: string; workflow_status?: string }) {
    return supabase.from('mi_reports').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', reportId);
  },

  async fetchClients() {
    const { data } = await supabase.from('mi_commercial_clients').select('*').order('created_at', { ascending: false });
    return data || [];
  },

  async createClient(payload: { name: string; company_name?: string; client_type: string; city?: string; contact_note?: string }) {
    const { data: { user } } = await supabase.auth.getUser();
    return supabase.from('mi_commercial_clients').insert({ ...payload, created_by: user?.id || null }).select('*').single();
  },

  async uploadPdfToStorage(reportNumber: string, versionNumber: number, blob: Blob): Promise<{ path?: string; error?: string }> {
    const safeNum = reportNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    const path = `${safeNum}/v${versionNumber}-${Date.now()}.pdf`;
    const { error } = await supabase.storage.from('mi-commercial-reports').upload(path, blob, { contentType: 'application/pdf', upsert: true });
    if (error) return { error: error.message };
    return { path };
  },

  async downloadPdfFromStorage(path: string, filename: string): Promise<{ error?: string }> {
    const { data, error } = await supabase.storage.from('mi-commercial-reports').download(path);
    if (error || !data) return { error: error?.message || 'تعذر تنزيل الملف' };
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return {};
  },
};
