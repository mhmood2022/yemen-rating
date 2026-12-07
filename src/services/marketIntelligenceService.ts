import { supabase } from '../lib/supabase';
import { fetchCommunitySections } from './sectionsService';

export interface MiDashboardData {
  data_collection_started_at: string | null;
  period_days: number;
  kpis: {
    total_searches: number;
    prev_searches: number;
    unique_products_searched: number;
    zero_result_searches: number;
    total_views: number;
    prev_views: number;
    total_contacts: number;
    prev_contacts: number;
    whatsapp_contacts?: number;
    phone_contacts?: number;
    dm_contacts?: number;
    total_bookmarks: number;
    search_clicks_count?: number;
    published_ads_count?: number;
    unique_sessions?: number;
    active_ads_count: number;
    active_merchants_count: number;
  };
  timeline: Array<{ day: string; searches: number; views: number; contacts: number; bookmarks: number }>;
  top_searches: Array<{ topic: string; current_count: number; prev_count: number; zero_results_count: number }>;
  zero_result_queries: Array<{ topic: string; count: number; last_seen: string }>;
  top_products: Array<{ item_name: string; section_slug: string | null; views_count: number; bookmarks_count: number; contacts_count: number }>;
  price_stats: Array<{
    section_slug: string;
    item_name: string;
    currency: string;
    avg_declared_price: number;
    min_declared_price: number;
    max_declared_price: number;
    observations_count: number;
    last_updated?: string;
  }>;
  governorates: Array<{
    governorate: string;
    privacy_suppressed: boolean;
    searches: number | null;
    views: number | null;
    contacts: number | null;
    active_merchants: number;
  }>;
}

export interface MiMetricDetailRow {
  label: string;
  section_slug?: string;
  channel?: string;
  source?: string;
  total_count: number;
  zero_count?: number;
  last_at?: string;
}

export interface MiMetricDetailResponse {
  metric: string;
  period_days: number;
  section: string;
  governorate: string;
  rows: MiMetricDetailRow[];
}

export interface LiveMarketSector {
  slug: string;
  label: string;
  isOpen: boolean;
  isBuiltIn: boolean;
  businessesCount: number;
  activeAdsCount: number;
}

export interface MiOpportunity {
  id: string;
  kind: 'unmet_demand' | 'rising_interest' | 'geo_gap' | 'falling_interest';
  title: string;
  reason: string;
  source: string;
  periodLabel: string;
  confidence: 'مرتفعة' | 'متوسطة' | 'أولية (عينة صغيرة)';
}

export interface MiExportSection {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function buildRealOpportunities(data: MiDashboardData): MiOpportunity[] {
  const list: MiOpportunity[] = [];
  const periodLabel = `آخر ${data.period_days} يوماً`;

  data.zero_result_queries.slice(0, 5).forEach((z, i) => {
    list.push({
      id: `zero-${i}`,
      kind: 'unmet_demand',
      title: `طلب غير ملبى على: ${z.topic}`,
      reason: `سُجلت ${z.count} عملية بحث حقيقية بدون ظهور نتائج مطابقة في المنصة.`,
      source: 'سجل البحث الفعلي (mi_search_logs)',
      periodLabel,
      confidence: z.count >= 5 ? 'مرتفعة' : z.count >= 2 ? 'متوسطة' : 'أولية (عينة صغيرة)',
    });
  });

  data.top_searches.forEach((s, i) => {
    if (s.prev_count >= 2 && s.current_count > s.prev_count) {
      const pct = Math.round(((s.current_count - s.prev_count) / s.prev_count) * 100);
      if (pct >= 25) {
        list.push({
          id: `rise-${i}`,
          kind: 'rising_interest',
          title: `نمو البحث عن: ${s.topic} (+${pct}%)`,
          reason: `ارتفع من ${s.prev_count} إلى ${s.current_count} عملية بحث مقارنة بالفترة السابقة.`,
          source: 'مقارنة فترات البحث (mi_search_logs)',
          periodLabel,
          confidence: s.current_count >= 10 ? 'مرتفعة' : 'متوسطة',
        });
      }
    } else if (s.prev_count >= 4 && s.current_count < s.prev_count) {
      const drop = Math.round(((s.prev_count - s.current_count) / s.prev_count) * 100);
      if (drop >= 30) {
        list.push({
          id: `fall-${i}`,
          kind: 'falling_interest',
          title: `تراجع الاهتمام بـ: ${s.topic} (-${drop}%)`,
          reason: `انخفض البحث من ${s.prev_count} إلى ${s.current_count} مقارنة بالفترة السابقة.`,
          source: 'مقارنة فترات البحث (mi_search_logs)',
          periodLabel,
          confidence: s.prev_count >= 8 ? 'مرتفعة' : 'متوسطة',
        });
      }
    }
  });

  data.governorates.forEach((g, i) => {
    if (!g.privacy_suppressed && (g.searches || 0) >= 3 && g.active_merchants <= 2) {
      list.push({
        id: `geo-${i}`,
        kind: 'geo_gap',
        title: `فجوة معروض في محافظة ${g.governorate}`,
        reason: `يوجد ${g.searches} عملية بحث مقابل ${g.active_merchants} منشأة نشطة فقط مسجلة في المحافظة.`,
        source: 'التحليل الجغرافي + دليل المنشآت',
        periodLabel,
        confidence: (g.searches || 0) >= 10 ? 'مرتفعة' : 'أولية (عينة صغيرة)',
      });
    }
  });

  return list;
}

function escapeHtml(val: unknown): string {
  return String(val ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRichReportSections(
  reportType: string,
  data: MiDashboardData,
  sectors: LiveMarketSector[] = []
): { reportTitle: string; kpiSummary: Array<{ label: string; value: string | number }>; sections: MiExportSection[] } {
  const k = data.kpis;
  const kpiSummary = [
    { label: 'عمليات البحث', value: k.total_searches.toLocaleString() },
    { label: 'المشاهدات', value: k.total_views.toLocaleString() },
    { label: 'التواصل الكلي', value: `${k.total_contacts.toLocaleString()} (واتساب: ${k.whatsapp_contacts ?? 0} | اتصال: ${k.phone_contacts ?? 0})` },
    { label: 'الحفظ', value: k.total_bookmarks.toLocaleString() },
    { label: 'الطلبات غير الملباة', value: k.zero_result_searches.toLocaleString() },
    { label: 'التجار النشطون', value: k.active_merchants_count.toLocaleString() },
    { label: 'الإعلانات النشطة', value: k.active_ads_count.toLocaleString() },
  ];

  const productsSection: MiExportSection = {
    title: '1. المنتجات والسلع والمنشآت الأكثر طلباً وتفاعلاً',
    subtitle: 'مرتبة حسب شدة الاهتمام الفعلي (التواصل والحفظ والمشاهدة، ولا تُحتسب المشاهدة كعملية شراء).',
    headers: ['المنتج / المنشأة', 'القسم', 'المشاهدات', 'الحفظ', 'نقرات التواصل'],
    rows: data.top_products.map((p) => [
      p.item_name,
      p.section_slug || 'عام',
      p.views_count,
      p.bookmarks_count,
      p.contacts_count,
    ]),
  };

  const pricesSection: MiExportSection = {
    title: '2. تحليل الأسعار المعلنة في السوق (مفصولة حسب العملة)',
    subtitle: 'آخر سعر معلن لكل إعلان مستقل بدون تكرار المشاهدات أو خلط العملات.',
    headers: ['السلعة / المنتج', 'القسم', 'العملة', 'متوسط السعر', 'أقل سعر', 'أعلى سعر', 'عدد الإعلانات', 'آخر تحديث'],
    rows: data.price_stats.map((p) => [
      p.item_name,
      p.section_slug,
      p.currency,
      Number(p.avg_declared_price).toLocaleString(),
      Number(p.min_declared_price).toLocaleString(),
      Number(p.max_declared_price).toLocaleString(),
      p.observations_count,
      p.last_updated ? new Date(p.last_updated).toLocaleDateString('ar-YE') : '—',
    ]),
  };

  const ops = buildRealOpportunities(data);
  const opportunitiesSection: MiExportSection = {
    title: '3. الفرص التجارية والطلبات غير الملباة',
    subtitle: 'منتجات يبحث عنها العملاء ولا يجدون معروضاً كافياً أو تشهد نمواً في الطلب.',
    headers: ['الفرصة / الطلب غير الملبى', 'التفاصيل والسبب', 'المصدر', 'مستوى الثقة'],
    rows: [
      ...ops.map((o) => [o.title, o.reason, o.source, o.confidence]),
      ...data.zero_result_queries
        .filter((z) => !ops.some((o) => o.title.includes(z.topic)))
        .map((z) => [`طلب بدون نتائج: ${z.topic}`, `سُجلت ${z.count} عملية بحث بلا نتائج مطابقة`, 'سجل البحث الفعلي', z.count >= 5 ? 'مرتفعة' : 'أولية']),
    ],
  };

  const searchesSection: MiExportSection = {
    title: '4. الكلمات والمواضيع الأكثر بحثاً في المنصة',
    headers: ['الكلمة / الموضوع', 'بحث الفترة الحالية', 'الفترة السابقة', 'نسبة التغير', 'بحث بلا نتائج'],
    rows: data.top_searches.map((s) => {
      const pct = s.prev_count > 0 ? `${Math.round(((s.current_count - s.prev_count) / s.prev_count) * 100)}%` : 'جديد';
      return [s.topic, s.current_count, s.prev_count, pct, s.zero_results_count];
    }),
  };

  const geoSection: MiExportSection = {
    title: '5. التوزيع الجغرافي والطلب حسب المحافظات',
    subtitle: 'تُحجب أرقام العينات الصغيرة (< 3 جلسات مستقلة) حمايةً للخصوصية.',
    headers: ['المحافظة', 'المنشآت النشطة', 'عمليات البحث', 'المشاهدات', 'التواصل', 'حالة الخصوصية'],
    rows: data.governorates.map((g) => [
      g.governorate,
      g.active_merchants,
      g.privacy_suppressed ? 'محجوب (<3 جلسات)' : (g.searches ?? 0),
      g.privacy_suppressed ? 'محجوب (<3 جلسات)' : (g.views ?? 0),
      g.privacy_suppressed ? 'محجوب (<3 جلسات)' : (g.contacts ?? 0),
      g.privacy_suppressed ? 'عينة صغيرة محجوبة' : 'متاحة',
    ]),
  };

  const sectorsSection: MiExportSection = {
    title: '6. أداء القطاعات والأسواق الحية',
    headers: ['القطاع / السوق', 'المعرف', 'الحالة', 'المنشآت المسجلة', 'الإعلانات النشطة'],
    rows: sectors.map((s) => [s.label, s.slug, s.isOpen ? 'مفتوح' : 'مغلق', s.businessesCount, s.activeAdsCount]),
  };

  const titleMap: Record<string, string> = {
    daily: 'التقرير التجاري اليومي الشامل — ذكاء السوق اليمني',
    weekly: 'التقرير التجاري الأسبوعي الشامل — ذكاء السوق اليمني',
    monthly: 'التقرير التجاري الشهري الشامل — ذكاء السوق اليمني',
    yearly: 'التقرير التجاري السنوي الشامل — ذكاء السوق اليمني',
    pricing: 'تقرير تحليل الأسعار والمنتجات — ذكاء السوق اليمني',
    governorate: 'تقرير التحليل الجغرافي للمحافظات — ذكاء السوق اليمني',
    sector: 'تقرير أداء القطاعات والأسواق — ذكاء السوق اليمني',
    opportunities: 'تقرير الفرص التجارية والفجوات السوقية — ذكاء السوق اليمني',
    supply_demand: 'تقرير العرض والطلب على المنتجات — ذكاء السوق اليمني',
    search_trends: 'تقرير اتجاهات البحث والطلبات غير الملباة — ذكاء السوق اليمني',
  };

  let selected: MiExportSection[];
  if (reportType === 'pricing') selected = [pricesSection, productsSection];
  else if (reportType === 'governorate') selected = [geoSection, productsSection];
  else if (reportType === 'sector') selected = [sectorsSection, productsSection];
  else if (reportType === 'opportunities') selected = [opportunitiesSection, productsSection];
  else if (reportType === 'supply_demand') selected = [productsSection, pricesSection, opportunitiesSection];
  else if (reportType === 'search_trends') selected = [searchesSection, opportunitiesSection, productsSection];
  else selected = [productsSection, pricesSection, opportunitiesSection, searchesSection, geoSection, sectorsSection];

  return {
    reportTitle: titleMap[reportType] || 'تقرير تحليل السوق التجاري — Yemen Rating',
    kpiSummary,
    sections: selected,
  };
}

export function buildReportExportDataset(
  reportType: string,
  data: MiDashboardData,
  sectors: LiveMarketSector[] = []
): { title: string; headers: string[]; rows: Array<Array<string | number>> } {
  const rich = buildRichReportSections(reportType, data, sectors);
  const rows: Array<Array<string | number>> = [];
  rich.kpiSummary.forEach((k) => {
    rows.push(['ملخص تنفيذي', k.label, String(k.value), '', '', '', '', '']);
  });
  rich.sections.forEach((sec) => {
    rows.push(['', '', '', '', '', '', '', '']);
    rows.push([sec.title, ...sec.headers]);
    if (sec.rows.length === 0) {
      rows.push(['—', 'لا توجد بيانات مسجلة في هذه الفترة بعد']);
    } else {
      sec.rows.forEach((r) => rows.push(['بيانات', ...r]));
    }
  });
  return {
    title: rich.reportTitle,
    headers: ['القسم', 'البند / الاسم', 'التفصيل 1', 'التفصيل 2', 'التفصيل 3', 'التفصيل 4', 'التفصيل 5', 'التفصيل 6'],
    rows,
  };
}

export const marketIntelligenceService = {
  async fetchDashboard(days: number, section?: string | null, governorate?: string | null): Promise<{ data: MiDashboardData | null; tableMissing: boolean; error?: string }> {
    const { data, error } = await supabase.rpc('mi_get_dashboard_data', {
      p_days: days,
      p_section: section && section !== 'all' ? section : null,
      p_governorate: governorate && governorate !== 'all' ? governorate : null,
    });
    if (error) {
      const msg = String(error.message || '');
      const missing = error.code === 'PGRST202' || msg.includes('mi_get_dashboard_data') || msg.includes('mi_events');
      return { data: null, tableMissing: missing, error: msg };
    }
    return { data: data as MiDashboardData, tableMissing: false };
  },

  async fetchMetricDetails(metric: string, days: number, section?: string | null, governorate?: string | null): Promise<{ data: MiMetricDetailResponse | null; error?: string }> {
    const { data, error } = await supabase.rpc('mi_get_metric_details', {
      p_metric: metric,
      p_days: days,
      p_section: section && section !== 'all' ? section : null,
      p_governorate: governorate && governorate !== 'all' ? governorate : null,
    });
    if (error) {
      const msg = String(error.message || '');
      if (error.code === 'PGRST202' || msg.includes('schema cache') || msg.includes('mi_get_metric_details')) {
        return { data: null, error: 'دالة التفاصيل (mi_get_metric_details) غير ظاهرة في كاش Supabase بعد؛ شغّل: NOTIFY pgrst, \'reload schema\'; في SQL Editor.' };
      }
      if (msg.includes('غير مصرح')) return { data: null, error: msg };
      return { data: null, error: 'تعذر جلب السجلات التفصيلية من القاعدة حالياً.' };
    }
    return { data: data as MiMetricDetailResponse };
  },

  async refreshDailyAggregations(days = 30): Promise<{ updatedRows: number; error?: string }> {
    const { data, error } = await supabase.rpc('mi_refresh_daily_metrics', { p_days: days });
    if (error) return { updatedRows: 0, error: error.message };
    return { updatedRows: Number(data || 0) };
  },

  async fetchLiveSectors(): Promise<LiveMarketSector[]> {
    const [sections, bizRes, adsRes] = await Promise.allSettled([
      fetchCommunitySections(),
      supabase.from('businesses').select('id, category_id, sub_category, is_hidden').eq('is_hidden', false),
      supabase.from('ad_subscription_orders').select('section_id, status').in('status', ['active', 'approved']),
    ]);

    const secs = sections.status === 'fulfilled' ? sections.value : [];
    const bizRows = bizRes.status === 'fulfilled' && !bizRes.value.error ? (bizRes.value.data || []) : [];
    const adRows = adsRes.status === 'fulfilled' && !adsRes.value.error ? (adsRes.value.data || []) : [];

    return secs.filter((s) => !s.isArchived).map((s) => {
      const labelLow = s.label.toLowerCase();
      const idLow = s.id.toLowerCase();
      const matchedBiz = s.id === 'businesses'
        ? bizRows.length
        : bizRows.filter((b: any) => {
            const sub = String(b.sub_category || '').toLowerCase();
            return sub.includes(labelLow) || sub.includes(idLow);
          }).length;
      return {
        slug: s.id,
        label: s.label,
        isOpen: s.isOpen,
        isBuiltIn: s.isBuiltIn,
        businessesCount: matchedBiz,
        activeAdsCount: adRows.filter((a: any) => a.section_id === s.id).length,
      };
    });
  },

  async fetchAliases() {
    const { data } = await supabase.from('mi_keyword_aliases').select('*').order('created_at', { ascending: false });
    return data || [];
  },

  async addAlias(aliasRaw: string, canonicalTopic: string, sectionSlug?: string, note?: string) {
    const { data: norm } = await supabase.rpc('mi_normalize_arabic', { p_text: aliasRaw });
    const { error } = await supabase.from('mi_keyword_aliases').insert({
      alias_normalized: norm || aliasRaw.trim().toLowerCase(),
      canonical_topic: canonicalTopic.trim(),
      section_slug: sectionSlug && sectionSlug !== 'all' ? sectionSlug : null,
      local_term_note: note?.trim() || null,
    });
    return { error };
  },

  async updateAlias(id: string, aliasRaw: string, canonicalTopic: string, sectionSlug?: string, note?: string) {
    const { data: norm } = await supabase.rpc('mi_normalize_arabic', { p_text: aliasRaw });
    return supabase
      .from('mi_keyword_aliases')
      .update({
        alias_normalized: norm || aliasRaw.trim().toLowerCase(),
        canonical_topic: canonicalTopic.trim(),
        section_slug: sectionSlug && sectionSlug !== 'all' ? sectionSlug : null,
        local_term_note: note?.trim() || null,
      })
      .eq('id', id);
  },

  async deleteAlias(id: string) {
    return supabase.from('mi_keyword_aliases').delete().eq('id', id);
  },

  async fetchExternalSourcesAndTrends() {
    const [srcRes, trRes] = await Promise.all([
      supabase.from('mi_external_sources').select('*').order('created_at', { ascending: true }),
      supabase.from('mi_external_trends').select('*').order('fetched_at', { ascending: false }).limit(60),
    ]);
    return { sources: srcRes.data || [], trends: trRes.data || [] };
  },

  async updateExternalSource(id: string, patch: {
    connection_status?: string;
    data_status?: string;
    source_url?: string | null;
    period_covered?: string | null;
    is_active?: boolean;
    last_synced_at?: string;
    last_success_at?: string;
  }) {
    return supabase.from('mi_external_sources').update(patch).eq('id', id);
  },

  async addExternalTrend(payload: {
    source_id: string;
    keyword: string;
    region_code: string;
    timeframe: string;
    interest_index?: number | null;
    price_value?: number | null;
    currency?: string | null;
    unit?: string | null;
    raw_notes?: string;
  }) {
    const nowIso = new Date().toISOString();
    const res = await supabase.from('mi_external_trends').insert({ ...payload, fetched_at: nowIso });
    if (!res.error) {
      await supabase.from('mi_external_sources').update({
        last_synced_at: nowIso,
        last_success_at: nowIso,
        data_status: 'actual',
        period_covered: payload.timeframe,
      }).eq('id', payload.source_id);
    }
    return res;
  },

  async importGoogleTrendsCsv(sourceId: string, csvText: string, regionCode = 'YE', timeframe = '30d'): Promise<{ inserted: number; error?: string }> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const headerIdx = lines.findIndex((l) => /^(Week|Day|Month|Date|Time|Region|Country|City|الأسبوع|اليوم|التاريخ|المنطقة),/i.test(l));
    if (headerIdx === -1 || headerIdx >= lines.length - 1) {
      return { inserted: 0, error: 'صيغة CSV غير مطابقة لتصدير Google Trends Explore' };
    }
    const headers = lines[headerIdx].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
    const keywords = headers.slice(1).map((h) => h.replace(/:\s*\([^)]+\)\s*$/g, '').trim()).filter(Boolean);
    if (keywords.length === 0) {
      return { inserted: 0, error: 'لم يتم العثور على أعمدة كلمات مفتاحية في الملف' };
    }

    const latestRow = lines[lines.length - 1].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const periodVal = latestRow[0] || new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const rowsToInsert = keywords.map((kw, idx) => {
      const rawScore = latestRow[idx + 1] || '0';
      const numScore = rawScore === '<1' ? 1 : Number(rawScore.replace(/[^\d.]/g, ''));
      return {
        source_id: sourceId,
        keyword: kw,
        region_code: regionCode || 'YE',
        timeframe,
        interest_index: Number.isFinite(numScore) ? Math.min(100, Math.max(0, numScore)) : null,
        period_date: /^\d{4}-\d{2}-\d{2}$/.test(periodVal) ? periodVal : new Date().toISOString().slice(0, 10),
        raw_notes: `استيراد رسمي من Google Trends Explore CSV (${periodVal}) — منفصل عن بيانات المنصة`,
        fetched_at: nowIso,
      };
    });

    const { error } = await supabase.from('mi_external_trends').insert(rowsToInsert);
    if (error) return { inserted: 0, error: error.message };

    await supabase.from('mi_external_sources').update({
      connection_status: 'manual_import',
      data_status: 'actual',
      is_active: true,
      period_covered: `${timeframe} (${periodVal})`,
      last_synced_at: nowIso,
      last_success_at: nowIso,
    }).eq('id', sourceId);

    return { inserted: rowsToInsert.length };
  },

  async fetchReports() {
    const { data } = await supabase.from('mi_reports').select('*').order('created_at', { ascending: false }).limit(40);
    return data || [];
  },

  async saveReport(payload: {
    title: string;
    report_type: string;
    period_start: string;
    period_end: string;
    section_slug?: string | null;
    governorate?: string | null;
    data_collection_started_at?: string | null;
    data_sources: string[];
    summary: Record<string, unknown>;
  }) {
    const { data: { user } } = await supabase.auth.getUser();
    return supabase.from('mi_reports').insert({ ...payload, created_by: user?.id || null });
  },

  async fetchCommercialPlansAndSubs() {
    const [plansRes, subsRes] = await Promise.all([
      supabase.from('mi_commercial_plans').select('*').order('created_at', { ascending: false }),
      supabase.from('mi_commercial_subscriptions').select('*').order('created_at', { ascending: false }).limit(50),
    ]);
    return { plans: plansRes.data || [], subscriptions: subsRes.data || [] };
  },

  async createCommercialPlan(payload: { code: string; name: string; description: string; price_yer: number; price_usd: number; duration_days: number; max_exports_per_month: number; is_active: boolean }) {
    return supabase.from('mi_commercial_plans').insert(payload);
  },

  async toggleCommercialPlanActive(id: string, is_active: boolean) {
    return supabase.from('mi_commercial_plans').update({ is_active }).eq('id', id);
  },

  async updateCommercialSubscriptionStatus(id: string, status: 'pending' | 'active' | 'expired' | 'cancelled') {
    const patch: Record<string, unknown> = { status };
    if (status === 'active') patch.starts_at = new Date().toISOString();
    return supabase.from('mi_commercial_subscriptions').update(patch).eq('id', id);
  },

  exportExcelCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>, metaComment?: string) {
    const metaRow = metaComment ? [`"# ${metaComment.replace(/"/g, '""')}"`] : [];
    const lines = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const allLines = [...metaRow, headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','), ...lines];
    const blob = new Blob(['\uFEFF' + allLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  exportRichPrintablePdf(
    title: string,
    metaLine: string,
    kpiSummary: Array<{ label: string; value: string | number }>,
    sections: MiExportSection[]
  ) {
    const safeTitle = escapeHtml(title);
    const safeMeta = escapeHtml(metaLine);
    const kpiHtml = kpiSummary
      .map((k) => `<div class="kpi"><div class="kpi-l">${escapeHtml(k.label)}</div><div class="kpi-v">${escapeHtml(k.value)}</div></div>`)
      .join('');
    const sectionsHtml = sections
      .map((sec) => {
        const ths = sec.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
        const trs = sec.rows.length > 0
          ? sec.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c ?? '—')}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${Math.max(1, sec.headers.length)}" style="text-align:center;color:#666">لا توجد بيانات مسجلة لهذا القسم في الفترة المحددة</td></tr>`;
        return `<section class="sec">
          <h2>${escapeHtml(sec.title)}</h2>
          ${sec.subtitle ? `<p class="sub">${escapeHtml(sec.subtitle)}</p>` : ''}
          <table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>
        </section>`;
      })
      .join('');

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${safeTitle}</title>
      <style>
        body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#111;background:#fff;line-height:1.5}
        .hdr{border-bottom:2px solid #FFC500;padding-bottom:12px;margin-bottom:16px}
        h1{font-size:19px;margin:0 0 4px;color:#111}
        .meta{font-size:11px;color:#555;margin:0}
        .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:18px}
        .kpi{border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;background:#fafafa}
        .kpi-l{font-size:10px;color:#666}.kpi-v{font-size:14px;font-weight:bold;color:#111;margin-top:2px}
        .sec{margin-bottom:18px;page-break-inside:avoid}
        h2{font-size:14px;margin:0 0 4px;color:#111;border-right:4px solid #FFC500;padding-right:8px}
        .sub{font-size:11px;color:#666;margin:0 0 8px}
        table{width:100%;border-collapse:collapse;font-size:11px}
        th,td{border:1px solid #ddd;padding:7px 8px;text-align:right}
        th{background:#f5f5f5;font-weight:bold}
        .ftr{margin-top:20px;padding-top:10px;border-top:1px solid #eee;font-size:10px;color:#777}
      </style>
      </head><body>
        <div class="hdr"><h1>${safeTitle}</h1><p class="meta">${safeMeta}</p></div>
        <div class="kpis">${kpiHtml}</div>
        ${sectionsHtml}
        <div class="ftr">تم توليد هذا التقرير من البيانات الحقيقية في Yemen Rating Market Intelligence — خالٍ من أي بيانات شخصية أو أرقام تجريبية.</div>
      </body></html>`;

    const w = window.open('', '_blank', 'width=960,height=740');
    if (w) {
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 300);
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '-9999px';
    iframe.style.width = '0';
    iframe.style.height = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {}
        setTimeout(() => iframe.remove(), 2500);
      }, 300);
    }
  },

  exportPrintablePdf(title: string, metaLine: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
    this.exportRichPrintablePdf(title, metaLine, [], [{ title, headers, rows: rows.map((r) => r.map((c) => c ?? '—')) as Array<Array<string | number>> }]);
  },
};
