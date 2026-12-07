import React, { useEffect, useState } from 'react';
import {
  FileText, Eye, Download, AlertTriangle, CheckCircle2,
  ShieldAlert, RefreshCw, SlidersHorizontal, Save, Plus, X,
} from 'lucide-react';
import { YRSelect } from '../../../../components/common/YRSelect';
import { YEMEN_GOVS_21 } from '../../../../components/common/XMarketUI';
import { useAuth } from '../../../../context/AuthContext';
import type { LiveMarketSector } from '../../../../services/marketIntelligenceService';
import {
  commercialReportsService, buildCommercialDocument,
  REPORT_TYPE_CATALOG, REPORT_TIER_CATALOG, READINESS_META,
  type BuiltCommercialDocument, type CommercialReportConfig,
  type CommercialReportTier, type CommercialReportType,
} from '../../../../services/commercialReportsService';
import { downloadPdfBlob, generateCommercialReportPdfBlob } from '../../../../services/commercialPdfGenerator';

const OPTIONAL_SECTIONS = [
  { id: 'prices', label: 'تحليل الأسعار (مفصل بالعملات)' },
  { id: 'competition', label: 'تحليل المنافسة المجهول' },
  { id: 'geo', label: 'التحليل الجغرافي والمحافظات' },
  { id: 'trends', label: 'التغيرات والاتجاهات الزمنية' },
  { id: 'gaps', label: 'فجوات العرض المحتملة' },
  { id: 'opportunities', label: 'الفرص التجارية والاستثمارية' },
];

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

export interface BuilderSeedReport {
  id: string;
  report_number: string;
  title: string;
  report_type: CommercialReportType;
  classification?: 'commercial' | 'custom';
  report_tier?: CommercialReportTier;
  period_start: string;
  period_end: string;
  section_slug?: string | null;
  product_keys?: string[];
  governorates?: string[];
  currencies?: Array<'YER' | 'USD' | 'SAR'>;
  admin_notes?: string | null;
  client_id?: string | null;
  client_name?: string | null;
  client_company?: string | null;
  sale_price?: number | null;
  sale_currency?: 'USD' | 'YER' | 'SAR';
  payment_status?: 'not_for_sale' | 'unpaid' | 'pending' | 'paid' | 'waived';
  current_version?: number;
}

export const CommercialReportBuilder: React.FC<{
  sectors: LiveMarketSector[];
  seedReport?: BuilderSeedReport | null;
  onClearSeed?: () => void;
  onReportSaved?: () => void;
}> = ({ sectors, seedReport, onClearSeed, onReportSaved }) => {
  const { can } = useAuth();
  const [catalogProducts, setCatalogProducts] = useState<Array<{ label: string; section_slug: string; occurrences: number }>>([]);
  const [catalogGovs, setCatalogGovs] = useState<string[]>([]);
  const [clients, setClients] = useState<any[]>([]);

  const [reportId, setReportId] = useState<string | null>(null);
  const [title, setTitle] = useState('دراسة سوق تجارية — يمن ريتنج');
  const [reportType, setReportType] = useState<CommercialReportType>('sector');
  const [classification, setClassification] = useState<'commercial' | 'custom'>('commercial');
  const [reportTier, setReportTier] = useState<CommercialReportTier>('comprehensive');
  const [sectionSlug, setSectionSlug] = useState<string>('all');
  const [products, setProducts] = useState<string[]>([]);
  const [customProductInput, setCustomProductInput] = useState('');
  const [governorates, setGovernorates] = useState<string[]>([]);
  const [periodStart, setPeriodStart] = useState<string>(isoDaysAgo(30));
  const [periodEnd, setPeriodEnd] = useState<string>(isoDaysAgo(0));
  const [currencies, setCurrencies] = useState<Array<'YER' | 'USD' | 'SAR'>>(['YER', 'USD', 'SAR']);
  const [analysisType, setAnalysisType] = useState<'full' | 'demand_only' | 'pricing_competition' | 'geo_focus'>('full');
  const [detailLevel, setDetailLevel] = useState<'executive' | 'standard' | 'deep'>('standard');
  const [comparePrevious, setComparePrevious] = useState(true);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [enabledSections, setEnabledSections] = useState<string[]>(OPTIONAL_SECTIONS.map((s) => s.id));
  const [clientId, setClientId] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [saleCurrency, setSaleCurrency] = useState<'USD' | 'YER' | 'SAR'>('USD');
  const [adminNotes, setAdminNotes] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const [building, setBuilding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<BuiltCommercialDocument | null>(null);

  useEffect(() => {
    void (async () => {
      const [cat, cls] = await Promise.all([
        commercialReportsService.fetchCatalog(),
        commercialReportsService.fetchClients(),
      ]);
      setCatalogProducts(cat.products || []);
      setCatalogGovs(Array.from(new Set([...YEMEN_GOVS_21, ...(cat.governorates || [])])));
      setClients(cls || []);
    })();
  }, []);

  useEffect(() => {
    if (!seedReport) return;
    setReportId(seedReport.id);
    setTitle(seedReport.title);
    setReportType(seedReport.report_type || 'sector');
    setClassification(seedReport.classification || 'commercial');
    setReportTier(seedReport.report_tier || 'comprehensive');
    setSectionSlug(seedReport.section_slug || 'all');
    setProducts(seedReport.product_keys || []);
    setGovernorates(seedReport.governorates || []);
    setPeriodStart(seedReport.period_start || isoDaysAgo(30));
    setPeriodEnd(seedReport.period_end || isoDaysAgo(0));
    setCurrencies(seedReport.currencies?.length ? seedReport.currencies : ['YER', 'USD', 'SAR']);
    setAdminNotes(seedReport.admin_notes || '');
    setClientId(seedReport.client_id || '');
    setClientName(seedReport.client_name || '');
    setClientCompany(seedReport.client_company || '');
    setSalePrice(seedReport.sale_price !== null && seedReport.sale_price !== undefined ? String(seedReport.sale_price) : '');
    setSaleCurrency(seedReport.sale_currency || 'USD');
    setChangeSummary(`تحديث وإصدار نسخة جديدة (v${(seedReport.current_version || 1) + 1})`);
    setPreviewDoc(null);
  }, [seedReport]);

  const buildConfig = (): CommercialReportConfig => {
    const secObj = sectors.find((s) => s.slug === sectionSlug);
    return {
      reportId,
      title: title.trim() || 'تقرير ذكاء السوق التجاري — يمن ريتنج',
      reportType,
      classification,
      reportTier,
      periodStart,
      periodEnd,
      sectionSlug,
      sectionLabel: sectionSlug === 'all' ? 'جميع القطاعات والأسواق' : (secObj?.label || sectionSlug),
      products,
      governorates,
      currencies: currencies.length > 0 ? currencies : ['YER', 'USD', 'SAR'],
      analysisType,
      detailLevel,
      comparePrevious,
      includeCharts,
      enabledSections,
      clientId: clientId || null,
      clientName: clientName.trim() || undefined,
      clientCompany: clientCompany.trim() || undefined,
      salePrice: salePrice ? Number(salePrice) : null,
      saleCurrency,
      paymentStatus: salePrice && Number(salePrice) > 0 ? 'unpaid' : 'not_for_sale',
      workflowStatus: 'issued',
      adminNotes: adminNotes.trim(),
      changeSummary: changeSummary.trim() || undefined,
    };
  };

  const handleAnalyzeAndPreview = async () => {
    setBuilding(true);
    setStatusMsg(null);
    const cfg = buildConfig();
    const res = await commercialReportsService.buildReport(cfg);
    if (res.error || !res.raw) {
      setStatusMsg({ kind: 'err', text: res.error || 'تعذر تحليل البيانات من Supabase' });
      setBuilding(false);
      return;
    }
    const nextVer = seedReport?.id === reportId && seedReport?.current_version ? seedReport.current_version + 1 : 1;
    const doc = buildCommercialDocument(cfg, res.raw, seedReport?.report_number || 'معاينة-مسودة', nextVer);
    setPreviewDoc(doc);
    setBuilding(false);
  };

  const handleIssueAndPdf = async (downloadLocal: boolean) => {
    if (!previewDoc) return;
    if (previewDoc.raw.readiness.status === 'unavailable') {
      setStatusMsg({ kind: 'err', text: 'لا يجوز إصدار أو بيع تقرير حالته (غير متاح) لعدم توفر بيانات حقيقية كافية.' });
      return;
    }
    setExporting(true);
    setStatusMsg(null);
    try {
      const saveRes = await commercialReportsService.saveReportVersion(previewDoc, null);
      if (saveRes.error || !saveRes.reportId || !saveRes.reportNumber) {
        setStatusMsg({ kind: 'err', text: saveRes.error || 'فشل حفظ التقرير في القاعدة' });
        setExporting(false);
        return;
      }
      const finalizedDoc: BuiltCommercialDocument = {
        ...previewDoc,
        reportNumber: saveRes.reportNumber,
        versionNumber: saveRes.versionNumber || 1,
        config: { ...previewDoc.config, reportId: saveRes.reportId },
      };
      const { blob, filename } = await generateCommercialReportPdfBlob(finalizedDoc);
      const up = await commercialReportsService.uploadPdfToStorage(saveRes.reportNumber, finalizedDoc.versionNumber, blob);
      if (up.path) {
        await commercialReportsService.saveReportVersion(
          { ...finalizedDoc, config: { ...finalizedDoc.config, changeSummary: `ربط ملف PDF (${filename})` } },
          up.path
        );
      }
      if (downloadLocal) downloadPdfBlob(blob, filename);
      setPreviewDoc(finalizedDoc);
      setStatusMsg({
        kind: 'ok',
        text: `تم إصدار التقرير ${saveRes.reportNumber} (v${finalizedDoc.versionNumber}) وتوليد ملف PDF بنجاح${up.path ? ' وحفظه في التخزين السحابي.' : '.'}`,
      });
      onReportSaved?.();
    } catch (e: any) {
      setStatusMsg({ kind: 'err', text: String(e?.message || 'حدث خطأ أثناء توليد ملف PDF') });
    } finally {
      setExporting(false);
    }
  };

  const toggleArr = <T extends string>(arr: T[], val: T, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const sectionOptions = [
    { value: 'all', label: 'جميع القطاعات والأسواق' },
    ...sectors.map((s) => ({ value: s.slug, label: s.label })),
  ];
  const clientOptions = [
    { value: '', label: 'بدون ربط بعميل محدد (أو إدخال يدوي)' },
    ...clients.map((cl) => ({ value: cl.id, label: `${cl.name}${cl.company_name ? ` — ${cl.company_name}` : ''}` })),
  ];
  const productDropdownOptions = [
    { value: '', label: 'اختر منتجاً لإضافته من بيانات المنصة...' },
    ...catalogProducts
      .filter((p) => sectionSlug === 'all' || p.section_slug === sectionSlug || p.section_slug === 'all')
      .slice(0, 60)
      .map((p) => ({ value: p.label, label: `${p.label} (${p.occurrences})` })),
  ];

  return (
    <div className="space-y-4">
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F3336] pb-3">
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-[#FFC500]" />
              <span>منشئ التقارير التجارية — Commercial Report Builder</span>
            </h2>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">
              إنتاج دراسات سوقية حقيقية قابلة للبيع للمستوردين والتجار والمستثمرين مع فحص جودة البيانات قبل الإصدار.
            </p>
          </div>
          {reportId && (
            <button
              type="button"
              onClick={() => { setReportId(null); setChangeSummary(''); onClearSeed?.(); }}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <X size={12} /> إلغاء وضع التحديث (تقرير جديد)
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="lg:col-span-2">
            <label className="block text-[10px] text-[#9CA3AF] mb-1">عنوان التقرير التجاري</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">نوع التقرير</label>
            <YRSelect compact value={reportType} onChange={(v) => setReportType(v as CommercialReportType)} options={REPORT_TYPE_CATALOG.map((t) => ({ value: t.value, label: t.label }))} />
          </div>
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">مستوى المنتج التجاري</label>
            <YRSelect compact value={reportTier} onChange={(v) => setReportTier(v as CommercialReportTier)} options={REPORT_TIER_CATALOG} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">القطاع / السوق</label>
            <YRSelect compact searchable value={sectionSlug} onChange={setSectionSlug} options={sectionOptions} />
          </div>
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">من تاريخ</label>
            <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">إلى تاريخ</label>
            <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] text-[#9CA3AF] mb-1">تصنيف ومستوى التفاصيل</label>
            <div className="grid grid-cols-2 gap-1.5">
              <YRSelect compact value={classification} onChange={(v) => setClassification(v as 'commercial' | 'custom')} options={[{ value: 'commercial', label: 'تجاري' }, { value: 'custom', label: 'مخصص' }]} />
              <YRSelect compact value={detailLevel} onChange={(v) => setDetailLevel(v as any)} options={[{ value: 'executive', label: 'مختصر' }, { value: 'standard', label: 'قياسي' }, { value: 'deep', label: 'معمّق' }]} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-2">
            <div className="text-[11px] font-bold text-white">المنتجات المشمولة (اختياري — اتركه فارغاً لكامل القطاع)</div>
            <div className="flex gap-1.5">
              <div className="flex-1 min-w-0">
                <YRSelect compact searchable value="" onChange={(v) => { if (v && !products.includes(v)) setProducts([...products, v]); }} options={productDropdownOptions} />
              </div>
              <input value={customProductInput} onChange={(e) => setCustomProductInput(e.target.value)} placeholder="أو اكتب منتجاً (مثلاً 700 واط)" className="w-40 bg-[#0B0F17] border border-[#2F3336] rounded-xl px-2.5 py-1.5 text-xs text-white" />
              <button type="button" onClick={() => { if (customProductInput.trim() && !products.includes(customProductInput.trim())) { setProducts([...products, customProductInput.trim()]); setCustomProductInput(''); } }} className="px-2.5 rounded-xl bg-[#FFC500] text-black text-xs font-black cursor-pointer"><Plus size={14} /></button>
            </div>
            {products.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {products.map((p) => (
                  <span key={p} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFC500]/15 text-[#FFC500] text-[10px] font-bold">
                    {p} <button type="button" onClick={() => setProducts(products.filter((x) => x !== p))} className="cursor-pointer"><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-2">
            <div className="text-[11px] font-bold text-white">المحافظات (اختر واحدة أو أكثر للمقارنة — فارغ = الكل)</div>
            <YRSelect compact searchable value="" onChange={(v) => { if (v && !governorates.includes(v)) setGovernorates([...governorates, v]); }} options={[{ value: '', label: 'إضافة محافظة للنطاق أو المقارنة...' }, ...catalogGovs.map((g) => ({ value: g, label: g }))]} />
            {governorates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {governorates.map((g) => (
                  <span key={g} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                    {g} <button type="button" onClick={() => setGovernorates(governorates.filter((x) => x !== g))} className="cursor-pointer"><X size={11} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-2">
            <div className="text-[11px] font-bold text-white">العملات المفصولة والخيارات</div>
            <div className="flex flex-wrap gap-1.5">
              {(['YER', 'USD', 'SAR'] as const).map((cur) => (
                <button key={cur} type="button" onClick={() => toggleArr(currencies, cur, setCurrencies)} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${currencies.includes(cur) ? 'bg-[#FFC500] text-black border-[#FFC500]' : 'bg-[#0B0F17] text-zinc-400 border-[#2F3336]'}`}>{cur}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-zinc-300">
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={comparePrevious} onChange={(e) => setComparePrevious(e.target.checked)} /> مقارنة بالفترة السابقة</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={includeCharts} onChange={(e) => setIncludeCharts(e.target.checked)} /> تضمين الرسوم البيانية</label>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-1.5">
            <div className="text-[11px] font-bold text-white">الجداول التحليلية الاختيارية</div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-zinc-300">
              {OPTIONAL_SECTIONS.map((s) => (
                <label key={s.id} className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={enabledSections.includes(s.id)} onChange={() => toggleArr(enabledSections, s.id, setEnabledSections)} />
                  <span className="truncate">{s.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-2">
            <div className="text-[11px] font-bold text-white">العميل والتسعير التجاري (اختياري)</div>
            <YRSelect compact searchable value={clientId} onChange={(v) => { setClientId(v); const cl = clients.find((x) => x.id === v); if (cl) { setClientName(cl.name); setClientCompany(cl.company_name || ''); } }} options={clientOptions} />
            <div className="grid grid-cols-3 gap-1.5">
              <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="اسم العميل" className="col-span-2 bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2 py-1.5 text-[11px] text-white" />
              <input value={salePrice} onChange={(e) => setSalePrice(e.target.value)} type="number" placeholder="السعر" className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2 py-1.5 text-[11px] text-white" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <textarea rows={2} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} placeholder="ملاحظات وتوصيات إدارية مخصصة تظهر في التقرير..." className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
          <div className="flex flex-col justify-between gap-2">
            {reportId && <input value={changeSummary} onChange={(e) => setChangeSummary(e.target.value)} placeholder="ملخص التغيير لهذا الإصدار..." className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleAnalyzeAndPreview} disabled={building} className="px-4 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center gap-1.5 cursor-pointer">
                {building ? <RefreshCw size={14} className="animate-spin" /> : <Eye size={14} />}
                <span>فحص الجاهزية ومعاينة التقرير</span>
              </button>
              {previewDoc && can('intelligence.export') && (
                <>
                  <button type="button" onClick={() => handleIssueAndPdf(true)} disabled={exporting || !READINESS_META[previewDoc.raw.readiness.status].canExport} className="px-4 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
                    {exporting ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
                    <span>{reportId ? 'حفظ إصدار جديد + PDF' : 'إصدار وحفظ + تنزيل PDF'}</span>
                  </button>
                  <button type="button" onClick={() => handleIssueAndPdf(false)} disabled={exporting || !READINESS_META[previewDoc.raw.readiness.status].canExport} className="px-3 py-2 rounded-xl bg-black border border-[#2F3336] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
                    <Save size={14} /> حفظ فقط في السجل
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {statusMsg && (
          <div className={`p-3 rounded-xl text-xs border ${statusMsg.kind === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-300'}`}>
            {statusMsg.text}
          </div>
        )}
      </div>

      {previewDoc && (
        <div className="space-y-4">
          {/* بوابة تقييم جاهزية التقرير قبل البيع */}
          <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {previewDoc.raw.readiness.status === 'ready' ? <CheckCircle2 size={18} className="text-emerald-400" /> : previewDoc.raw.readiness.status === 'unavailable' ? <ShieldAlert size={18} className="text-rose-400" /> : <AlertTriangle size={18} className="text-amber-300" />}
                <h3 className="text-xs font-black text-white">تقييم جاهزية التقرير قبل البيع</h3>
              </div>
              <span className={`px-3 py-1 rounded-xl border text-xs font-black ${READINESS_META[previewDoc.raw.readiness.status].cls}`}>
                {READINESS_META[previewDoc.raw.readiness.status].label} ({previewDoc.raw.readiness.quality_score}/100)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-[#9CA3AF]">السجلات المتاحة</div><div className="font-black text-white mt-0.5">{previewDoc.raw.readiness.available_records}</div></div>
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-[#9CA3AF]">السجلات المستبعدة</div><div className="font-black text-white mt-0.5">{previewDoc.raw.readiness.excluded_records}</div></div>
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-[#9CA3AF]">أيام النشاط الفعلي</div><div className="font-black text-white mt-0.5">{previewDoc.raw.readiness.active_days_with_data}</div></div>
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-[#9CA3AF]">آخر تحديث للبيانات</div><div className="font-black text-white mt-0.5">{previewDoc.raw.readiness.last_updated_at ? new Date(previewDoc.raw.readiness.last_updated_at).toLocaleDateString('ar-YE') : '—'}</div></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]">
                <span className="text-emerald-400 font-bold">المؤشرات القابلة للحساب: </span>
                <span className="text-zinc-300">{previewDoc.raw.readiness.available_indicators.join(' • ') || 'لا يوجد'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-black border border-[#2F3336]">
                <span className="text-zinc-400 font-bold">المؤشرات غير المتاحة: </span>
                <span className="text-zinc-300">{previewDoc.raw.readiness.unavailable_indicators.join(' • ') || 'لا يوجد'}</span>
              </div>
            </div>
            {previewDoc.raw.readiness.warnings.length > 0 && (
              <ul className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 space-y-1 list-disc pr-5">
                {previewDoc.raw.readiness.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
          </div>

          {/* معاينة محتوى التقرير التجاري */}
          <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-4">
            <h3 className="text-xs font-black text-white flex items-center gap-1.5"><FileText size={15} className="text-[#FFC500]" /> معاينة التقرير التجاري ({previewDoc.reportNumber} — v{previewDoc.versionNumber})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {previewDoc.executiveAnswers.map((a, i) => (
                <div key={i} className="p-3 rounded-xl bg-black border border-[#2F3336] text-xs space-y-1">
                  <div className="font-bold text-[#FFC500]">{a.question}</div>
                  <div className="text-zinc-300 leading-relaxed">{a.answer}</div>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#2F3336] text-[#9CA3AF]">
                    <th className="py-2 px-2">المنتج</th><th className="py-2 px-2">البحث</th><th className="py-2 px-2">المشاهدات</th><th className="py-2 px-2">العروض</th><th className="py-2 px-2">التواصل</th><th className="py-2 px-2">بلا نتائج</th>
                  </tr>
                </thead>
                <tbody>
                  {previewDoc.raw.products_demand.slice(0, 10).map((p, i) => (
                    <tr key={i} className="border-b border-[#2F3336]/50 text-zinc-200">
                      <td className="py-1.5 px-2 font-bold">{p.product_name}</td>
                      <td className="py-1.5 px-2">{p.searches_count}</td>
                      <td className="py-1.5 px-2">{p.views_count}</td>
                      <td className="py-1.5 px-2">{p.listings_count}</td>
                      <td className="py-1.5 px-2">{p.contacts_count}</td>
                      <td className="py-1.5 px-2">{p.zero_results_count}</td>
                    </tr>
                  ))}
                  {previewDoc.raw.products_demand.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-zinc-500">لا توجد منتجات مرصودة في هذا النطاق.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#2F3336] text-[#9CA3AF]">
                    <th className="py-2 px-2">المنتج والمواصفات</th><th className="py-2 px-2">العملة</th><th className="py-2 px-2">أقل</th><th className="py-2 px-2">المتوسط</th><th className="py-2 px-2">الوسيط</th><th className="py-2 px-2">أعلى</th><th className="py-2 px-2">الإعلانات</th>
                  </tr>
                </thead>
                <tbody>
                  {previewDoc.raw.prices_by_currency.slice(0, 10).map((pr, i) => (
                    <tr key={i} className="border-b border-[#2F3336]/50 text-zinc-200">
                      <td className="py-1.5 px-2 font-bold">{pr.item_name} ({pr.spec_group})</td>
                      <td className="py-1.5 px-2 text-[#FFC500]">{pr.currency}</td>
                      <td className="py-1.5 px-2">{Number(pr.min_price).toLocaleString()}</td>
                      <td className="py-1.5 px-2">{Number(pr.avg_price).toLocaleString()}</td>
                      <td className="py-1.5 px-2">{pr.median_price !== null ? Number(pr.median_price).toLocaleString() : 'عينة < 3'}</td>
                      <td className="py-1.5 px-2">{Number(pr.max_price).toLocaleString()}</td>
                      <td className="py-1.5 px-2">{pr.listings_count}</td>
                    </tr>
                  ))}
                  {previewDoc.raw.prices_by_currency.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-zinc-500">لا توجد أسعار معلنة كافية في هذا النطاق.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
