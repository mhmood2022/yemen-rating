import React, { useEffect, useRef, useState } from 'react';
import {
  Globe, FileText, Download, Printer, Plus, Briefcase,
  AlertCircle, Upload, ExternalLink, Power, ChevronLeft
} from 'lucide-react';
import { YRSelect } from '../../../../components/common/YRSelect';
import {
  marketIntelligenceService, buildRealOpportunities, buildReportExportDataset, buildRichReportSections,
  type LiveMarketSector, type MiDashboardData
} from '../../../../services/marketIntelligenceService';
import { useAuth } from '../../../../context/AuthContext';
import { MiMetricDetailModal, type MiDetailModalConfig } from './MiMetricDetailModal';
import { CommercialReportsRegistry } from './CommercialReportsRegistry';
import type { BuilderSeedReport } from './CommercialReportBuilder';

const REPORT_TYPE_OPTIONS = [
  { value: 'daily', label: 'تقرير يومي' },
  { value: 'weekly', label: 'تقرير أسبوعي' },
  { value: 'monthly', label: 'تقرير شهري' },
  { value: 'yearly', label: 'تقرير سنوي' },
  { value: 'sector', label: 'تقرير حسب القطاع' },
  { value: 'governorate', label: 'تقرير حسب المحافظة' },
  { value: 'pricing', label: 'تقرير حركة الأسعار' },
  { value: 'supply_demand', label: 'تقرير العرض والطلب' },
  { value: 'search_trends', label: 'تقرير اتجاهات البحث' },
  { value: 'opportunities', label: 'تقرير الفرص التجارية' },
];

const DATA_STATUS_LABELS: Record<string, { text: string; cls: string }> = {
  actual: { text: 'فعلية', cls: 'bg-emerald-500/15 text-emerald-400' },
  estimated: { text: 'تقديرية', cls: 'bg-amber-500/15 text-amber-300' },
  unavailable: { text: 'غير متوفرة', cls: 'bg-zinc-800 text-zinc-400' },
};

export const MiExternalAndReports: React.FC<{
  data: MiDashboardData;
  sectors?: LiveMarketSector[];
  section: string;
  governorate: string;
  onEditAsNewVersion?: (r: BuilderSeedReport) => void;
  refreshSignal?: number;
}> = ({ data, sectors = [], section, governorate, onEditAsNewVersion, refreshSignal = 0 }) => {
  const { can } = useAuth();
  const [sources, setSources] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);

  const [extSourceId, setExtSourceId] = useState('');
  const [extKeyword, setExtKeyword] = useState('');
  const [extIndex, setExtIndex] = useState('');
  const [extPrice, setExtPrice] = useState('');
  const [extCurrency, setExtCurrency] = useState('YER');
  const [extStatusMsg, setExtStatusMsg] = useState<string | null>(null);

  const [repType, setRepType] = useState('monthly');
  const [planName, setPlanName] = useState('');
  const [planPriceYer, setPlanPriceYer] = useState('');
  const [busy, setBusy] = useState(false);
  const [detailCfg, setDetailCfg] = useState<MiDetailModalConfig | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    const [ext, reps, comm] = await Promise.all([
      marketIntelligenceService.fetchExternalSourcesAndTrends(),
      marketIntelligenceService.fetchReports(),
      marketIntelligenceService.fetchCommercialPlansAndSubs(),
    ]);
    setSources(ext.sources);
    setTrends(ext.trends);
    if (!extSourceId && ext.sources[0]?.id) setExtSourceId(ext.sources[0].id);
    setReports(reps);
    setPlans(comm.plans);
    setSubs(comm.subscriptions);
  };

  useEffect(() => { void loadAll(); }, []);

  const richReport = buildRichReportSections(repType, data, sectors);
  const dataset = buildReportExportDataset(repType, data, sectors);
  const metaLine = `الفترة: آخر ${data.period_days} يوماً | القطاع: ${section === 'all' ? 'الكل' : section} | المحافظة: ${governorate === 'all' ? 'الكل' : governorate} | بداية جمع البيانات: ${data.data_collection_started_at ? new Date(data.data_collection_started_at).toLocaleDateString('ar-YE') : 'غير متوفر بعد'} | المصدر: بيانات يمن ريتنج الحقيقية (بدون بيانات شخصية)`;

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extSourceId || !extKeyword.trim()) return;
    setBusy(true);
    setExtStatusMsg(null);
    const { error } = await marketIntelligenceService.addExternalTrend({
      source_id: extSourceId,
      keyword: extKeyword.trim(),
      region_code: governorate !== 'all' ? governorate : 'YE',
      timeframe: `${data.period_days}d`,
      interest_index: extIndex ? Number(extIndex) : null,
      price_value: extPrice ? Number(extPrice) : null,
      currency: extPrice ? extCurrency : null,
      raw_notes: 'إدخال موثق منفصل عن بيانات يمن ريتنج',
    });
    if (error) {
      setExtStatusMsg(`تعذر الحفظ: ${error.message}`);
    } else {
      setExtKeyword('');
      setExtIndex('');
      setExtPrice('');
      setExtStatusMsg('تم تسجيل المؤشر الخارجي وتحديث حالة المصدر بنجاح.');
      await loadAll();
    }
    setBusy(false);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const gtSource = sources.find((s) => s.code === 'google_trends') || sources.find((s) => s.id === extSourceId) || sources[0];
    if (!gtSource) {
      setExtStatusMsg('لا يوجد مصدر خارجي مهيأ في القاعدة للاستيراد.');
      return;
    }
    setBusy(true);
    setExtStatusMsg(null);
    const text = await file.text();
    const res = await marketIntelligenceService.importGoogleTrendsCsv(
      gtSource.id,
      text,
      governorate !== 'all' ? governorate : 'YE',
      `${data.period_days}d`
    );
    if (res.error) {
      setExtStatusMsg(`فشل استيراد CSV: ${res.error}`);
    } else {
      setExtStatusMsg(`تم استيراد ${res.inserted} مؤشر من ملف Google Trends CSV بنجاح.`);
      await loadAll();
    }
    setBusy(false);
  };

  const handleGenerateReport = async () => {
    setBusy(true);
    const end = new Date();
    const start = new Date(Date.now() - data.period_days * 86400000);
    await marketIntelligenceService.saveReport({
      title: `${dataset.title} — ${end.toLocaleDateString('ar-YE')}`,
      report_type: repType,
      period_start: start.toISOString().slice(0, 10),
      period_end: end.toISOString().slice(0, 10),
      section_slug: section !== 'all' ? section : null,
      governorate: governorate !== 'all' ? governorate : null,
      data_collection_started_at: data.data_collection_started_at,
      data_sources: ['mi_search_logs', 'mi_events', 'businesses', 'ad_subscription_orders'],
      summary: {
        kpis: data.kpis,
        opportunities_count: buildRealOpportunities(data).length,
        rows_count: dataset.rows.length,
        headers: dataset.headers,
        rows_preview: dataset.rows.slice(0, 30),
      },
    });
    await loadAll();
    setBusy(false);
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    setBusy(true);
    await marketIntelligenceService.createCommercialPlan({
      code: `mi_${Date.now().toString(36)}`,
      name: planName.trim(),
      description: 'باقة تقارير ذكاء السوق المجمعة للتجار والشركات (بدون بيانات شخصية)',
      price_yer: Number(planPriceYer || 0),
      price_usd: 0,
      duration_days: 30,
      max_exports_per_month: 20,
      is_active: false,
    });
    setPlanName('');
    setPlanPriceYer('');
    await loadAll();
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <CommercialReportsRegistry onEditAsNewVersion={onEditAsNewVersion} refreshSignal={refreshSignal} />
      {/* 1. التقارير التجارية والتصدير الفعلي حسب نوع التقرير */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black text-white flex items-center gap-1.5"><FileText size={15} className="text-[#FFC500]" /> التقارير التجارية وتصدير PDF / Excel (CSV)</h3>
            <p className="text-[10px] text-[#9CA3AF] mt-0.5">التقرير: <strong className="text-white">{richReport.reportTitle}</strong> ({richReport.sections.length} جداول تحليلية للتجار)</p>
          </div>
          {can('intelligence.export') && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <YRSelect compact value={repType} onChange={setRepType} options={REPORT_TYPE_OPTIONS} />
              </div>
              <button type="button" onClick={handleGenerateReport} disabled={busy} className="px-3 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black cursor-pointer">حفظ لقطة تقرير</button>
              <button
                type="button"
                onClick={() => marketIntelligenceService.exportExcelCsv(`yemen-mi-${repType}-${data.period_days}d.csv`, dataset.headers, dataset.rows, metaLine)}
                className="px-3 py-2 rounded-xl bg-black border border-[#2F3336] text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <Download size={13} /> Excel/CSV
              </button>
              <button
                type="button"
                onClick={() => marketIntelligenceService.exportRichPrintablePdf(richReport.reportTitle, metaLine, richReport.kpiSummary, richReport.sections)}
                className="px-3 py-2 rounded-xl bg-black border border-[#2F3336] text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <Printer size={13} /> PDF
              </button>
            </div>
          )}
        </div>
        {reports.length === 0 ? (
          <div className="text-xs text-zinc-500">لا توجد تقارير محفوظة بعد.</div>
        ) : (
          <div className="space-y-1.5">
            {reports.slice(0, 8).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  const savedHeaders: string[] = Array.isArray(r.summary?.headers) ? r.summary.headers : ['المؤشر', 'القيمة'];
                  const savedRows: any[] = Array.isArray(r.summary?.rows_preview)
                    ? r.summary.rows_preview
                    : Object.entries(r.summary?.kpis || {}).map(([k, v]) => [k, String(v)]);
                  setDetailCfg({
                    title: r.title,
                    value: `${r.period_start} → ${r.period_end}`,
                    source: Array.isArray(r.data_sources) ? r.data_sources.join(' + ') : 'mi_reports',
                    periodLabel: `${r.period_start} إلى ${r.period_end}`,
                    sectionLabel: r.section_slug || 'جميع الأسواق',
                    governorateLabel: r.governorate || 'جميع المحافظات',
                    formula: 'لقطة تقرير محفوظة في قاعدة البيانات خالية من أي معلومات شخصية.',
                    localRows: savedRows.slice(0, 12).map((row: any) => ({
                      label: String(row[0] ?? '—'),
                      value: row.slice(1).join(' | '),
                    })),
                    actionLabel: can('intelligence.export') ? 'تصدير هذا التقرير المحفوظ CSV' : undefined,
                    onAction: can('intelligence.export')
                      ? () => marketIntelligenceService.exportExcelCsv(`saved-${r.report_type}-${r.period_end}.csv`, savedHeaders, savedRows, `تقرير محفوظ: ${r.title}`)
                      : undefined,
                  });
                }}
                className="w-full text-right p-2.5 rounded-xl bg-black border border-[#2F3336] hover:border-[#FFC500]/60 flex items-center justify-between text-xs cursor-pointer transition"
              >
                <span className="font-bold text-white truncate">{r.title}</span>
                <span className="text-[10px] text-[#9CA3AF] flex items-center gap-1 shrink-0">{r.period_start} → {r.period_end} <ChevronLeft size={12} /></span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. مصادر البيانات الخارجية المنفصلة وGoogle Trends */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Globe size={15} className="text-sky-400" /> مصادر البيانات الخارجية (منفصلة تماماً عن بيانات المنصة)</h3>
          {can('intelligence.manage') && (
            <>
              <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvUpload} />
              <button
                type="button"
                disabled={busy}
                onClick={() => csvInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[11px] font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Upload size={13} /> استيراد Google Trends CSV
              </button>
            </>
          )}
        </div>

        <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-200 flex items-start gap-2">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>ملاحظة Google Trends: توفر Google حالياً API رسمية في مرحلة Alpha بموافقة مسبقة فقط، بينما أوقفت مكتبات السحب غير الرسمية؛ لذا ندعم استيراد ملفات CSV الرسمية من Google Trends Explore (اليمن YE) وتوثيق المصادر الاقتصادية بشكل منفصل 100% عن أعداد البحث داخل يمن ريتنج.</span>
        </div>

        {extStatusMsg && (
          <div className="p-2.5 rounded-xl bg-black border border-sky-500/30 text-[11px] text-sky-300">{extStatusMsg}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {sources.map((s) => {
            const st = DATA_STATUS_LABELS[s.data_status || 'unavailable'] || DATA_STATUS_LABELS.unavailable;
            return (
              <div key={s.id} className="p-3 rounded-xl bg-black border border-[#2F3336] text-xs space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-white">{s.name}</div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${st.cls}`}>{st.text}</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF]">{s.collection_method}</div>
                <div className="text-[10px] text-zinc-400 space-y-0.5 pt-1 border-t border-[#2F3336]/60">
                  <div>النوع: {s.provider_type} • الاتصال: {s.connection_status || 'manual_import'}</div>
                  <div>الفترة: {s.period_covered || 'غير محدد'}</div>
                  <div>آخر تحديث ناجح: {s.last_success_at ? new Date(s.last_success_at).toLocaleDateString('ar-YE') : 'لم يتم بعد'}</div>
                  {s.source_url && (
                    <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sky-400 hover:underline pt-0.5">
                      <span>فتح المصدر الرسمي</span><ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {can('intelligence.manage') && sources.length > 0 && (
          <form onSubmit={handleAddExternal} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <div className="sm:col-span-2">
              <YRSelect compact value={extSourceId} onChange={setExtSourceId} options={sources.map((s) => ({ value: s.id, label: s.name }))} />
            </div>
            <input value={extKeyword} onChange={(e) => setExtKeyword(e.target.value)} placeholder="كلمة/مؤشر خارجي" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={extIndex} onChange={(e) => setExtIndex(e.target.value)} type="number" placeholder="المؤشر (0-100)" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <div className="flex gap-1.5">
              <input value={extPrice} onChange={(e) => setExtPrice(e.target.value)} type="number" placeholder="سعر رسمي" className="flex-1 min-w-0 bg-black border border-[#2F3336] rounded-xl px-2.5 py-2 text-xs text-white" />
              <button type="submit" disabled={busy} className="px-3 py-2 rounded-xl bg-sky-500 text-black text-xs font-black flex items-center justify-center gap-1 shrink-0 cursor-pointer"><Plus size={14} /> تسجيل</button>
            </div>
          </form>
        )}

        {trends.length > 0 && (
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {trends.slice(0, 10).map((t) => (
              <div key={t.id} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300">
                <div>
                  <span className="font-bold text-white">{t.keyword}</span>
                  <span className="text-zinc-500 mx-1">({t.region_code} • {t.timeframe})</span>
                  {t.raw_notes && <div className="text-[10px] text-zinc-500">{t.raw_notes}</div>}
                </div>
                <span className="text-sky-400 font-bold shrink-0">
                  {t.interest_index !== null && t.interest_index !== undefined ? `مؤشر: ${t.interest_index}` : ''}
                  {t.price_value ? ` • سعر: ${Number(t.price_value).toLocaleString()} ${t.currency || extCurrency}` : ''}
                  {' • '}{new Date(t.fetched_at).toLocaleDateString('ar-YE')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. البنية التجارية للاشتراكات المدفوعة */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Briefcase size={15} className="text-emerald-400" /> البنية التجارية لتقارير الشركات والتجار</h3>
          <span className="text-[11px] text-[#9CA3AF]">الخطط: {plans.length} | الاشتراكات: {subs.length}</span>
        </div>
        <p className="text-[11px] text-zinc-400">تتيح إتاحة تقارير مجمعة مدفوعة للتجار والشركات بدون بيع أو كشف أي بيانات شخصية أو سجلات بحث أفراد.</p>
        {can('intelligence.manage') && (
          <form onSubmit={handleCreatePlan} className="flex flex-col sm:flex-row gap-2">
            <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="اسم الباقة التجارية (مثلاً: باقة تحليلات قطاع الهواتف)" className="flex-1 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={planPriceYer} onChange={(e) => setPlanPriceYer(e.target.value)} type="number" placeholder="السعر بالريال" className="w-full sm:w-36 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black cursor-pointer">إضافة باقة</button>
          </form>
        )}
        {plans.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {plans.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-black border border-[#2F3336] flex justify-between items-center gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{p.name}</div>
                  <div className="text-[10px] text-zinc-400">{p.duration_days} يوماً • حد التصدير: {p.max_exports_per_month}/شهر</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[#FFC500] font-black">{Number(p.price_yer).toLocaleString()} YER</span>
                  {can('intelligence.manage') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await marketIntelligenceService.toggleCommercialPlanActive(p.id, !p.is_active);
                        await loadAll();
                        setBusy(false);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${p.is_active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'}`}
                    >
                      <Power size={11} />
                      <span>{p.is_active ? 'مفعلة' : 'مسودة'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <MiMetricDetailModal config={detailCfg} days={data.period_days} section={section} governorate={governorate} onClose={() => setDetailCfg(null)} />
    </div>
  );
};
