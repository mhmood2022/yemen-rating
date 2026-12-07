import React, { useEffect, useState } from 'react';
import { Globe, FileText, Download, Printer, Plus, Briefcase, AlertCircle } from 'lucide-react';
import {
  marketIntelligenceService, buildRealOpportunities, type MiDashboardData
} from '../../../../services/marketIntelligenceService';
import { useAuth } from '../../../../context/AuthContext';

export const MiExternalAndReports: React.FC<{
  data: MiDashboardData;
  section: string;
  governorate: string;
}> = ({ data, section, governorate }) => {
  const { can } = useAuth();
  const [sources, setSources] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [subs, setSubs] = useState<any[]>([]);

  const [extSourceId, setExtSourceId] = useState('');
  const [extKeyword, setExtKeyword] = useState('');
  const [extIndex, setExtIndex] = useState('');
  const [repType, setRepType] = useState('monthly');
  const [planName, setPlanName] = useState('');
  const [planPriceYer, setPlanPriceYer] = useState('');
  const [busy, setBusy] = useState(false);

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

  useEffect(() => { loadAll(); }, []);

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extSourceId || !extKeyword.trim()) return;
    setBusy(true);
    await marketIntelligenceService.addExternalTrend({
      source_id: extSourceId,
      keyword: extKeyword.trim(),
      region_code: governorate !== 'all' ? governorate : 'YE',
      timeframe: `${data.period_days}d`,
      interest_index: extIndex ? Number(extIndex) : null,
      raw_notes: 'إدخال موثق منفصل عن بيانات يمن ريتنج',
    });
    setExtKeyword('');
    setExtIndex('');
    await loadAll();
    setBusy(false);
  };

  const handleGenerateReport = async () => {
    setBusy(true);
    const end = new Date();
    const start = new Date(Date.now() - data.period_days * 86400000);
    await marketIntelligenceService.saveReport({
      title: `تقرير ذكاء السوق (${repType}) — ${end.toLocaleDateString('ar-YE')}`,
      report_type: repType,
      period_start: start.toISOString().slice(0, 10),
      period_end: end.toISOString().slice(0, 10),
      section_slug: section !== 'all' ? section : null,
      governorate: governorate !== 'all' ? governorate : null,
      data_collection_started_at: data.data_collection_started_at,
      data_sources: ['mi_search_logs', 'mi_events', 'businesses', 'ad_subscription_orders'],
      summary: { kpis: data.kpis, opportunities_count: buildRealOpportunities(data).length },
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

  const exportRows = data.top_searches.map((s) => [s.topic, s.current_count, s.prev_count, s.zero_results_count]);
  const exportHeaders = ['الكلمة/المنتج', 'بحث حالي', 'بحث سابق', 'بدون نتائج'];
  const metaLine = `الفترة: آخر ${data.period_days} يوماً | بداية جمع البيانات: ${data.data_collection_started_at ? new Date(data.data_collection_started_at).toLocaleDateString('ar-YE') : 'غير متوفر بعد'} | المصدر: بيانات يمن ريتنج الحقيقية`;

  return (
    <div className="space-y-5">
      {/* 1. التقارير التجارية والتصدير */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5"><FileText size={15} className="text-[#FFC500]" /> التقارير التجارية وتصدير PDF / Excel</h3>
          {can('intelligence.export') && (
            <div className="flex flex-wrap gap-2">
              <select value={repType} onChange={(e) => setRepType(e.target.value)} className="bg-black border border-[#2F3336] rounded-xl px-2.5 py-1.5 text-xs text-white">
                <option value="daily">يومي</option><option value="weekly">أسبوعي</option><option value="monthly">شهري</option><option value="yearly">سنوي</option>
                <option value="sector">حسب القطاع</option><option value="governorate">حسب المحافظة</option><option value="pricing">حركة الأسعار</option>
                <option value="supply_demand">العرض والطلب</option><option value="search_trends">اتجاهات البحث</option><option value="opportunities">الفرص التجارية</option>
              </select>
              <button onClick={handleGenerateReport} disabled={busy} className="px-3 py-1.5 rounded-xl bg-[#FFC500] text-black text-xs font-black cursor-pointer">حفظ لقطة تقرير</button>
              <button onClick={() => marketIntelligenceService.exportExcelCsv(`yemen-mi-${data.period_days}d.csv`, exportHeaders, exportRows)} className="px-3 py-1.5 rounded-xl bg-black border border-[#2F3336] text-xs text-white flex items-center gap-1 cursor-pointer"><Download size={13} /> Excel/CSV</button>
              <button onClick={() => marketIntelligenceService.exportPrintablePdf('تقرير ذكاء السوق اليمني', metaLine, exportHeaders, exportRows)} className="px-3 py-1.5 rounded-xl bg-black border border-[#2F3336] text-xs text-white flex items-center gap-1 cursor-pointer"><Printer size={13} /> PDF</button>
            </div>
          )}
        </div>
        {reports.length === 0 ? (
          <div className="text-xs text-zinc-500">لا توجد تقارير محفوظة بعد.</div>
        ) : (
          <div className="space-y-1.5">
            {reports.slice(0, 6).map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex items-center justify-between text-xs">
                <span className="font-bold text-white">{r.title}</span>
                <span className="text-[10px] text-[#9CA3AF]">{r.period_start} → {r.period_end}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. مصادر البيانات الخارجية المنفصلة */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Globe size={15} className="text-sky-400" /> مصادر البيانات الخارجية (منفصلة تماماً عن بيانات المنصة)</h3>
        <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-200 flex items-start gap-2">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>ملاحظة Google Trends: لا توفر Google واجهة API مجانية رسمية غير مقيدة؛ يتم استيراد بياناتها أو البيانات الاقتصادية الرسمية بشكل منفصل وموثق بالتاريخ ولا تُخلط أبداً ببيانات يمن ريتنج.</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {sources.map((s) => (
            <div key={s.id} className="p-3 rounded-xl bg-black border border-[#2F3336] text-xs space-y-1">
              <div className="font-bold text-white">{s.name}</div>
              <div className="text-[10px] text-[#9CA3AF]">{s.collection_method}</div>
            </div>
          ))}
        </div>
        {can('intelligence.manage') && sources.length > 0 && (
          <form onSubmit={handleAddExternal} className="flex flex-col sm:flex-row gap-2">
            <select value={extSourceId} onChange={(e) => setExtSourceId(e.target.value)} className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white">
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input value={extKeyword} onChange={(e) => setExtKeyword(e.target.value)} placeholder="كلمة/مؤشر خارجي" className="flex-1 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={extIndex} onChange={(e) => setExtIndex(e.target.value)} type="number" placeholder="المؤشر (0-100)" className="w-full sm:w-32 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-sky-500 text-black text-xs font-black flex items-center justify-center gap-1 cursor-pointer"><Plus size={14} /> تسجيل</button>
          </form>
        )}
        {trends.length > 0 && (
          <div className="space-y-1.5">
            {trends.slice(0, 5).map((t) => (
              <div key={t.id} className="p-2 rounded-xl bg-black border border-[#2F3336] flex justify-between text-[11px] text-zinc-300">
                <span>{t.keyword} ({t.region_code})</span>
                <span className="text-sky-400 font-bold">مؤشر: {t.interest_index ?? '—'} • {new Date(t.fetched_at).toLocaleDateString('ar-YE')}</span>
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
        <p className="text-[11px] text-zinc-400">تتيح مستقبلاً إتاحة تقارير مجمعة مدفوعة دون بيع أو كشف أي بيانات شخصية أو سجلات مستخدمين.</p>
        {can('intelligence.manage') && (
          <form onSubmit={handleCreatePlan} className="flex flex-col sm:flex-row gap-2">
            <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="اسم الباقة التجارية (مثلاً: باقة تحليلات قطاع الهواتف)" className="flex-1 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={planPriceYer} onChange={(e) => setPlanPriceYer(e.target.value)} type="number" placeholder="السعر بالريال" className="w-full sm:w-36 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black cursor-pointer">إضافة مسودة باقة</button>
          </form>
        )}
        {plans.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {plans.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-black border border-[#2F3336] flex justify-between items-center text-xs">
                <span className="font-bold text-white">{p.name}</span>
                <span className="text-[#FFC500] font-black">{Number(p.price_yer).toLocaleString()} YER</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
