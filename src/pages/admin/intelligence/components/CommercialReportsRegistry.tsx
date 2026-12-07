import React, { useEffect, useState } from 'react';
import {
  FileText, Download, History, RefreshCw, Users, Plus, Check, Edit3,
} from 'lucide-react';
import { YRSelect } from '../../../../components/common/YRSelect';
import { useAuth } from '../../../../context/AuthContext';
import {
  commercialReportsService, READINESS_META, REPORT_TYPE_CATALOG, REPORT_TIER_CATALOG,
  type BuiltCommercialDocument, type ReadinessStatus,
} from '../../../../services/commercialReportsService';
import { downloadPdfBlob, generateCommercialReportPdfBlob } from '../../../../services/commercialPdfGenerator';
import type { BuilderSeedReport } from './CommercialReportBuilder';

const CLIENT_TYPES = [
  { value: 'importer', label: 'مستورد من الخارج' },
  { value: 'wholesaler', label: 'تاجر جملة' },
  { value: 'retailer', label: 'تاجر تجزئة' },
  { value: 'distributor', label: 'موزع منتجات' },
  { value: 'company', label: 'شركة / مصنع' },
  { value: 'investor', label: 'مستثمر' },
  { value: 'brand_owner', label: 'صاحب علامة تجارية' },
];

const PAYMENT_LABELS: Record<string, string> = {
  not_for_sale: 'داخلي / غير مسعر',
  unpaid: 'غير مدفوع',
  pending: 'بانتظار التأكيد',
  paid: 'مدفوع',
  waived: 'معفى / عينة',
};

const WORKFLOW_LABELS: Record<string, string> = {
  draft: 'مسودة',
  ready: 'جاهز',
  issued: 'صادر',
  sold: 'مباع',
  archived: 'مؤرشف',
};

export const CommercialReportsRegistry: React.FC<{
  onEditAsNewVersion?: (r: BuilderSeedReport) => void;
  refreshSignal?: number;
}> = ({ onEditAsNewVersion, refreshSignal = 0 }) => {
  const { can } = useAuth();
  const [reports, setReports] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [versionsFor, setVersionsFor] = useState<any | null>(null);
  const [versions, setVersions] = useState<any[]>([]);

  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [saleClientName, setSaleClientName] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [salePayment, setSalePayment] = useState('unpaid');
  const [saleWorkflow, setSaleWorkflow] = useState('issued');

  const [cName, setCName] = useState('');
  const [cCompany, setCCompany] = useState('');
  const [cType, setCType] = useState('importer');
  const [cCity, setCCity] = useState('');

  const loadData = async () => {
    setLoading(true);
    const [reps, cls] = await Promise.all([
      commercialReportsService.fetchReportsRegistry(),
      commercialReportsService.fetchClients(),
    ]);
    setReports(reps);
    setClients(cls);
    setLoading(false);
  };

  useEffect(() => { void loadData(); }, [refreshSignal]);

  const handleOpenVersions = async (rep: any) => {
    setVersionsFor(rep);
    const list = await commercialReportsService.fetchReportVersions(rep.id);
    setVersions(list);
  };

  const handleDownloadPdf = async (storagePath: string | null | undefined, payload: any, fallbackTitle: string, verNum = 1) => {
    setBusyId(fallbackTitle);
    setMsg(null);
    try {
      if (storagePath) {
        const res = await commercialReportsService.downloadPdfFromStorage(storagePath, `${fallbackTitle}-v${verNum}.pdf`);
        if (!res.error) { setBusyId(null); return; }
      }
      if (payload && payload.raw && payload.config) {
        const { blob, filename } = await generateCommercialReportPdfBlob(payload as BuiltCommercialDocument);
        downloadPdfBlob(blob, filename);
      } else {
        setMsg('هذا التقرير من الإصدارات القديمة قبل تفعيل حفظ PDF السحابي. يمكنك «تحديث / إصدار نسخة جديدة» لتوليد PDF تجاري له.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSale = async (repId: string) => {
    setBusyId(repId);
    const { error } = await commercialReportsService.updateReportSalesMeta(repId, {
      client_name: saleClientName.trim() || null,
      sale_price: salePrice ? Number(salePrice) : null,
      payment_status: salePayment,
      workflow_status: saleWorkflow,
    });
    if (error) setMsg(`تعذر التحديث: ${error.message}`);
    else { setEditingSaleId(null); await loadData(); }
    setBusyId(null);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    setBusyId('new-client');
    const { error } = await commercialReportsService.createClient({
      name: cName.trim(),
      company_name: cCompany.trim() || undefined,
      client_type: cType,
      city: cCity.trim() || undefined,
    });
    if (error) setMsg(`تعذر إضافة العميل: ${error.message}`);
    else { setCName(''); setCCompany(''); setCCity(''); await loadData(); }
    setBusyId(null);
  };

  const canManageSales = can('intelligence.sales') || can('intelligence.manage');

  return (
    <div className="space-y-4">
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black text-white flex items-center gap-1.5">
              <FileText size={15} className="text-[#FFC500]" /> سجل التقارير التجارية والإصدارات ({reports.length})
            </h3>
            <p className="text-[10px] text-[#9CA3AF] mt-0.5">
              يُحفظ كل إصدار برقم تسلسلي مستقل مع الاحتفاظ التام بالإصدارات السابقة لإعادة التنزيل والمقارنة.
            </p>
          </div>
          <button type="button" onClick={() => void loadData()} className="px-2.5 py-1.5 rounded-xl bg-black border border-[#2F3336] text-[11px] text-white flex items-center gap-1 cursor-pointer">
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> تحديث
          </button>
        </div>

        {msg && <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">{msg}</div>}

        {reports.length === 0 ? (
          <div className="text-xs text-zinc-500 py-4 text-center">لا توجد تقارير محفوظة في السجل بعد.</div>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => {
              const rMeta = READINESS_META[(r.readiness_status as ReadinessStatus) || 'needs_more_data'] || READINESS_META.needs_more_data;
              const tLabel = REPORT_TYPE_CATALOG.find((t) => t.value === r.report_type)?.label || r.report_type;
              const tierLbl = REPORT_TIER_CATALOG.find((t) => t.value === r.report_tier)?.label || r.report_tier || 'قياسي';
              const isEditing = editingSaleId === r.id;

              return (
                <div key={r.id} className="p-3 rounded-xl bg-black border border-[#2F3336] space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#FFC500]/15 text-[#FFC500] text-[10px] font-black" dir="ltr">{r.report_number || '—'}</span>
                        <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 text-[10px] font-bold" dir="ltr">v{r.current_version || 1}</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${rMeta.cls}`}>{rMeta.label}</span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-[10px] font-bold">{WORKFLOW_LABELS[r.workflow_status] || r.workflow_status || 'صادر'}</span>
                      </div>
                      <div className="font-bold text-white mt-1.5">{r.title}</div>
                      <div className="text-[10px] text-[#9CA3AF] mt-0.5">
                        {tLabel} • {tierLbl} • القطاع: {r.section_slug || 'الكل'} • الفترة: <span dir="ltr">{r.period_start} → {r.period_end}</span>
                      </div>
                      {(r.client_name || r.sale_price !== null) && (
                        <div className="text-[10px] text-emerald-300 mt-1">
                          العميل: {r.client_name || '—'} • السعر: {r.sale_price !== null && r.sale_price !== undefined ? `${Number(r.sale_price).toLocaleString()} ${r.sale_currency || 'USD'}` : 'غير مسعر'} • الدفع: {PAYMENT_LABELS[r.payment_status] || r.payment_status}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button type="button" disabled={busyId === (r.report_number || r.id)} onClick={() => void handleDownloadPdf(r.pdf_storage_path, r.summary, r.report_number || r.id, r.current_version || 1)} className="px-2.5 py-1.5 rounded-lg bg-[#FFC500] text-black text-[11px] font-black flex items-center gap-1 cursor-pointer">
                        <Download size={12} /> PDF
                      </button>
                      <button type="button" onClick={() => void handleOpenVersions(r)} className="px-2.5 py-1.5 rounded-lg bg-[#0B0F17] border border-[#2F3336] text-white text-[11px] flex items-center gap-1 cursor-pointer">
                        <History size={12} /> الإصدارات
                      </button>
                      {onEditAsNewVersion && can('intelligence.export') && (
                        <button type="button" onClick={() => onEditAsNewVersion(r as BuilderSeedReport)} className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer">
                          تحديث (إصدار جديد)
                        </button>
                      )}
                      {canManageSales && (
                        <button type="button" onClick={() => { setEditingSaleId(isEditing ? null : r.id); setSaleClientName(r.client_name || ''); setSalePrice(r.sale_price ?? ''); setSalePayment(r.payment_status || 'unpaid'); setSaleWorkflow(r.workflow_status || 'issued'); }} className="px-2 py-1.5 rounded-lg bg-[#0B0F17] border border-[#2F3336] text-zinc-300 text-[11px] cursor-pointer">
                          <Edit3 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-[#2F3336]">
                      <input value={saleClientName} onChange={(e) => setSaleClientName(e.target.value)} placeholder="اسم العميل" className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2.5 py-1.5 text-[11px] text-white" />
                      <input value={salePrice} onChange={(e) => setSalePrice(e.target.value)} type="number" placeholder="السعر" className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2.5 py-1.5 text-[11px] text-white" />
                      <YRSelect compact value={salePayment} onChange={setSalePayment} options={Object.entries(PAYMENT_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
                      <YRSelect compact value={saleWorkflow} onChange={setSaleWorkflow} options={Object.entries(WORKFLOW_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
                      <button type="button" onClick={() => void handleSaveSale(r.id)} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer">
                        <Check size={12} /> حفظ البيع
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {versionsFor && (
        <div className="bg-[#0B0F17] border border-[#FFC500]/40 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-white">تاريخ إصدارات التقرير: {versionsFor.report_number} — {versionsFor.title}</h4>
            <button type="button" onClick={() => setVersionsFor(null)} className="text-[11px] text-zinc-400 hover:text-white cursor-pointer">إغلاق</button>
          </div>
          <div className="space-y-1.5">
            {versions.map((v) => (
              <div key={v.id} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div>
                  <span className="font-black text-[#FFC500]">v{v.version_number}</span> • <span className="text-white">{v.change_summary || 'إصدار'}</span>
                  <div className="text-[10px] text-zinc-400">{new Date(v.created_at).toLocaleString('ar-YE')} • الحالة: {READINESS_META[(v.readiness_status as ReadinessStatus) || 'needs_more_data']?.label || v.readiness_status}</div>
                </div>
                <button type="button" onClick={() => void handleDownloadPdf(v.pdf_storage_path, v.report_payload, v.report_number, v.version_number)} className="px-2.5 py-1 rounded-lg bg-[#FFC500]/15 text-[#FFC500] font-bold flex items-center gap-1 cursor-pointer">
                  <Download size={12} /> تنزيل v{v.version_number}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {canManageSales && (
        <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Users size={15} className="text-sky-400" /> سجل العملاء التجاريين (المستوردون والتجار) ({clients.length})</h3>
          </div>
          <form onSubmit={handleCreateClient} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="اسم العميل / المسؤول" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={cCompany} onChange={(e) => setCCompany(e.target.value)} placeholder="الشركة / المؤسسة" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <YRSelect compact value={cType} onChange={setCType} options={CLIENT_TYPES} />
            <input value={cCity} onChange={(e) => setCCity(e.target.value)} placeholder="المحافظة" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={busyId === 'new-client'} className="px-3 py-2 rounded-xl bg-sky-500 text-black text-xs font-black flex items-center justify-center gap-1 cursor-pointer"><Plus size={14} /> إضافة عميل</button>
          </form>
          {clients.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {clients.slice(0, 9).map((c) => (
                <div key={c.id} className="p-2.5 rounded-xl bg-black border border-[#2F3336] text-[11px]">
                  <div className="font-bold text-white">{c.name}{c.company_name ? ` — ${c.company_name}` : ''}</div>
                  <div className="text-[10px] text-zinc-400">{CLIENT_TYPES.find((x) => x.value === c.client_type)?.label || c.client_type}{c.city ? ` • ${c.city}` : ''}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
