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
    total_bookmarks: number;
    active_ads_count: number;
    active_merchants_count: number;
  };
  timeline: Array<{ day: string; searches: number; views: number; contacts: number; bookmarks: number }>;
  top_searches: Array<{ topic: string; current_count: number; prev_count: number; zero_results_count: number }>;
  zero_result_queries: Array<{ topic: string; count: number; last_seen: string }>;
  top_products: Array<{ item_name: string; section_slug: string | null; views_count: number; bookmarks_count: number; contacts_count: number }>;
  price_stats: Array<{ section_slug: string; item_name: string; currency: string; avg_declared_price: number; min_declared_price: number; max_declared_price: number; observations_count: number }>;
  governorates: Array<{ governorate: string; privacy_suppressed: boolean; searches: number | null; views: number | null; contacts: number | null; active_merchants: number }>;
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

  async refreshDailyAggregations(days = 30): Promise<void> {
    try { await supabase.rpc('mi_refresh_daily_metrics', { p_days: days }); } catch {}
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

    return secs.filter((s) => !s.isArchived).map((s) => ({
      slug: s.id,
      label: s.label,
      isOpen: s.isOpen,
      isBuiltIn: s.isBuiltIn,
      businessesCount: s.id === 'businesses' ? bizRows.length : bizRows.filter((b: any) => String(b.sub_category || '').includes(s.label)).length,
      activeAdsCount: adRows.filter((a: any) => a.section_id === s.id).length,
    }));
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
      section_slug: sectionSlug || null,
      local_term_note: note || null,
    });
    return { error };
  },

  async fetchExternalSourcesAndTrends() {
    const [srcRes, trRes] = await Promise.all([
      supabase.from('mi_external_sources').select('*').order('created_at', { ascending: true }),
      supabase.from('mi_external_trends').select('*').order('fetched_at', { ascending: false }).limit(50),
    ]);
    return { sources: srcRes.data || [], trends: trRes.data || [] };
  },

  async addExternalTrend(payload: { source_id: string; keyword: string; region_code: string; timeframe: string; interest_index?: number | null; price_value?: number | null; currency?: string | null; unit?: string | null; raw_notes?: string }) {
    return supabase.from('mi_external_trends').insert({ ...payload, fetched_at: new Date().toISOString() });
  },

  async fetchReports() {
    const { data } = await supabase.from('mi_reports').select('*').order('created_at', { ascending: false }).limit(40);
    return data || [];
  },

  async saveReport(payload: { title: string; report_type: string; period_start: string; period_end: string; section_slug?: string | null; governorate?: string | null; data_collection_started_at?: string | null; data_sources: string[]; summary: Record<string, unknown> }) {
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

  exportExcelCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
    const lines = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['\uFEFF' + [headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  exportPrintablePdf(title: string, metaLine: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return;
    const ths = headers.map((h) => `<th>${h}</th>`).join('');
    const trs = rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? '—'}</td>`).join('')}</tr>`).join('');
    w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>
      <style>body{font-family:Tahoma,sans-serif;padding:24px;color:#111}h1{font-size:18px;margin-bottom:4px}p{font-size:12px;color:#555;margin-bottom:16px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:8px;text-align:right}th{background:#f5f5f5}</style>
      </head><body><h1>${title}</h1><p>${metaLine}</p><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  },
};
