import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud, Download, FileSpreadsheet, FolderArchive, CheckCircle2,
  AlertTriangle, XCircle, Copy, Play, Pause, RefreshCw, History, Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BUSINESS_TEMPLATE_PRESETS,
  DIRECTORIES_TEMPLATE,
  PRODUCTS_TEMPLATE,
  downloadErrorReportExcel,
  downloadSmartTemplate,
} from '../../../services/bulkImport/excelTemplates';
import {
  autoBuildColumnMapping,
  loadReferenceCatalog,
  parseSpreadsheetFile,
  ReferenceCatalog,
  validateImportRows,
  ValidatedRowItem,
} from '../../../services/bulkImport/bulkImportValidator';
import { indexZipImages, ZipImageIndex } from '../../../services/bulkImport/zipImageService';
import {
  BulkImportJobRecord,
  createImportJob,
  fetchImportJobs,
  fetchJobRowsForReport,
  runImportJobBatches,
} from '../../../services/bulkImport/bulkImportService';

type CenterTab = 'businesses' | 'products' | 'directories' | 'logs';

const PRESET_SHORT_LABELS: Record<string, string> = {
  general: 'قالب المنشآت العام (القطاع الخاص)',
  banks: 'قالب البنوك وشركات الصرافة',
  factories_workshops: 'قالب المصانع والورش الصناعية',
  healthcare_edu: 'قالب الصحة والجامعات والمدارس',
};

const FIELD_LABELS_AR: Record<string, string> = {
  name: 'اسم المنشأة',
  category_slug: 'التصنيف الرئيسي',
  sub_category: 'التصنيف الفرعي',
  business_type: 'نوع النشاط',
  directory_role: 'دور المنشأة في الدليل',
  page_kind: 'نوع الصفحة',
  city: 'المدينة / المحافظة',
  business_city: 'مدينة المنشأة',
  governorate: 'المحافظة',
  address: 'العنوان التفصيلي',
  description: 'الوصف',
  phone: 'رقم الهاتف',
  contact_phone: 'هاتف التواصل',
  whatsapp: 'رقم الواتساب',
  contact_whatsapp: 'واتساب التواصل',
  email: 'البريد الإلكتروني',
  official_website: 'الموقع الإلكتروني',
  map_url: 'رابط الخريطة',
  working_hours: 'ساعات العمل',
  services: 'الخدمات والأنشطة',
  logo_url: 'رابط الشعار',
  cover_url: 'رابط الغلاف',
  gallery_urls: 'روابط الصور الإضافية',
  extra_images: 'صور إضافية',
  x_account: 'حساب منصة إكس',
  facebook_page: 'صفحة فيسبوك',
  source_url: 'رابط المصدر',
  verification_status: 'حالة التحقق',
  data_collection_date: 'تاريخ الجمع',
  business_id: 'معرف المنشأة (اختياري)',
  business_name: 'اسم المنشأة المالكة',
  department_slug: 'قسم السوق المركزي',
  product_type_key: 'نوع المنتج الفرعي',
  title: 'اسم المنتج',
  brand_name: 'العلامة التجارية',
  model_number: 'رقم الموديل',
  gtin: 'الباركود / SKU',
  price: 'السعر',
  previous_price: 'السعر السابق',
  currency: 'العملة',
  stock_qty: 'الكمية المتوفرة',
  availability_status: 'حالة التوفر',
  condition: 'حالة المنتج',
  warranty_text: 'الضمان',
  delivery_available: 'توصيل متاح',
  installation_available: 'تركيب متاح',
  image_url: 'صورة المنتج الرئيسية',
  specs_json: 'المواصفات',
  directory_type: 'نوع الدليل',
  directory_mode: 'القسم في الدليل',
  sub_category_label: 'التصنيف الفرعي بالدليل',
  is_featured: 'تمييز في الدليل',
};

const VALIDATION_STATUS_AR: Record<string, { label: string; cls: string }> = {
  ready: { label: 'جاهز للاستيراد', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  needs_review: { label: 'يحتاج مراجعة', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  duplicate: { label: 'مكرر', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  invalid: { label: 'غير صالح', cls: 'bg-red-50 text-red-600 border-red-200' },
};

const IMPORT_TYPE_AR: Record<string, string> = {
  businesses: 'المنشآت',
  products: 'المنتجات',
  directories: 'الأدلة',
  unified: 'موحد',
};

const JOB_STATUS_AR: Record<string, string> = {
  draft: 'مسودة',
  validated: 'تم الفحص',
  running: 'قيد التنفيذ',
  paused: 'متوقف مؤقتاً',
  completed: 'مكتمل',
  failed: 'فشل',
  cancelled: 'ملغي',
};

export const BulkImportCenterPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<CenterTab>('businesses');
  const [presetKey, setPresetKey] = useState('general');
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [validated, setValidated] = useState<ValidatedRowItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [zipIndex, setZipIndex] = useState<ZipImageIndex | null>(null);
  const [refs, setRefs] = useState<ReferenceCatalog | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);

  const [defaultPublishStatus, setDefaultPublishStatus] = useState<'pending' | 'active'>('active');
  const [approveNeedsReview, setApproveNeedsReview] = useState(false);
  const [replaceExistingImages, setReplaceExistingImages] = useState(false);
  const [batchSize, setBatchSize] = useState(25);

  const [busy, setBusy] = useState(false);
  const [activeJob, setActiveJob] = useState<BulkImportJobRecord | null>(null);
  const [jobs, setJobs] = useState<BulkImportJobRecord[]>([]);
  const shouldPauseRef = useRef(false);

  const refreshRefsAndLogs = async () => {
    try {
      const r = await loadReferenceCatalog();
      setRefs(r);
    } catch (e: any) {
      setSchemaWarning('تعذر تحميل البيانات المرجعية: ' + (e?.message || ''));
    }
    try {
      const j = await fetchImportJobs();
      setJobs(j);
      setSchemaWarning(null);
    } catch (e: any) {
      const msg = String(e?.message || '');
      if (msg.includes('bulk_import_jobs')) {
        setSchemaWarning('جداول مركز الاستيراد غير مُطبَّقة بعد في قاعدة البيانات.');
      } else {
        setSchemaWarning('تنبيه سجل العمليات: ' + msg);
      }
    }
  };

  useEffect(() => {
    refreshRefsAndLogs();
  }, []);

  const resetPreview = () => {
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setValidated([]);
    setActiveJob(null);
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || activeTab === 'logs') return;
    setBusy(true);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const autoMap = autoBuildColumnMapping(parsed.headers);
      const catalog = refs || (await loadReferenceCatalog());
      if (!refs) setRefs(catalog);

      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoMap);
      setValidated(validateImportRows(activeTab, parsed.rows, autoMap, catalog));
      toast.success(`تمت قراءة ${parsed.rows.length} صف بنجاح`);
    } catch (err: any) {
      toast.error(err?.message || 'فشل قراءة الملف');
    } finally {
      setBusy(false);
    }
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const idx = await indexZipImages(file);
      setZipIndex(idx);
      toast.success(`تم فهرسة ${idx.totalImages} صورة من الملف المضغوط`);
    } catch (err: any) {
      toast.error(err?.message || 'فشل فك ضغط ملف الصور');
    } finally {
      setBusy(false);
    }
  };

  const handleRevalidate = async () => {
    if (activeTab === 'logs' || rawRows.length === 0) return;
    const catalog = refs || (await loadReferenceCatalog());
    setValidated(validateImportRows(activeTab, rawRows, mapping, catalog));
    toast.success('تم إعادة فحص الأعمدة والبيانات');
  };

  const updateRowField = (rowIndex: number, key: string, value: string) => {
    setValidated((prev) =>
      prev.map((item) =>
        item.row_index === rowIndex
          ? {
              ...item,
              normalized_data: { ...item.normalized_data, [key]: value },
              validation_status: item.validation_status === 'invalid' ? 'needs_review' : item.validation_status,
            }
          : item
      )
    );
  };

  const toggleExclude = (rowIndex: number) => {
    setValidated((prev) =>
      prev.map((item) => (item.row_index === rowIndex ? { ...item, excluded: !item.excluded } : item))
    );
  };

  const handleStartImport = async () => {
    if (activeTab === 'logs' || validated.length === 0) return;
    setBusy(true);
    shouldPauseRef.current = false;
    try {
      const jobId = await createImportJob(activeTab, fileName, validated, mapping, {
        defaultPublishStatus,
        approveNeedsReview,
        replaceExistingImages,
        batchSize,
      });
      const finalJob = await runImportJobBatches(
        jobId,
        zipIndex,
        (progress) => setActiveJob(progress),
        shouldPauseRef
      );
      setActiveJob(finalJob);
      await refreshRefsAndLogs();
      toast.success(`اكتمل الاستيراد: نجح ${finalJob.success_count} | متجاوز ${finalJob.skipped_count} | فشل ${finalJob.failed_count}`);
    } catch (err: any) {
      toast.error(err?.message || 'توقف الاستيراد بسبب خطأ');
      await refreshRefsAndLogs();
    } finally {
      setBusy(false);
    }
  };

  const handleResumeJob = async (jobId: string) => {
    setBusy(true);
    shouldPauseRef.current = false;
    try {
      const finalJob = await runImportJobBatches(
        jobId,
        zipIndex,
        (progress) => setActiveJob(progress),
        shouldPauseRef
      );
      setActiveJob(finalJob);
      await refreshRefsAndLogs();
      toast.success('تم استكمال العملية بنجاح');
    } catch (err: any) {
      toast.error(err?.message || 'فشل استكمال المهمة');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadErrors = async (job: BulkImportJobRecord) => {
    try {
      const rows = await fetchJobRowsForReport(job.id);
      const filtered = rows.filter((r: any) => r.execution_status !== 'imported');
      if (filtered.length === 0) {
        toast.info('لا توجد أخطاء أو صفوف متجاوزة في هذه العملية');
        return;
      }
      downloadErrorReportExcel(job.file_name, filtered);
    } catch (err: any) {
      toast.error(err?.message || 'تعذر تصدير تقرير الأخطاء');
    }
  };

  const targetFields =
    activeTab === 'businesses'
      ? (BUSINESS_TEMPLATE_PRESETS[presetKey] || BUSINESS_TEMPLATE_PRESETS.general).headers
      : activeTab === 'products'
      ? PRODUCTS_TEMPLATE.headers
      : DIRECTORIES_TEMPLATE.headers;

  const counts = {
    ready: validated.filter((v) => !v.excluded && v.validation_status === 'ready').length,
    needs_review: validated.filter((v) => !v.excluded && v.validation_status === 'needs_review').length,
    duplicate: validated.filter((v) => !v.excluded && v.validation_status === 'duplicate').length,
    invalid: validated.filter((v) => !v.excluded && v.validation_status === 'invalid').length,
  };

  const displayedRows = validated.filter((v) =>
    filterStatus === 'all' ? true : v.validation_status === filterStatus
  );

  return (
    <div className="w-full max-w-full overflow-x-hidden bg-slate-50 p-2.5 sm:p-6 space-y-4 sm:space-y-6 text-right text-slate-900" dir="rtl">
      {schemaWarning && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-3.5 text-xs font-bold leading-relaxed">
          {schemaWarning}
        </div>
      )}

      {/* الترويسة */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-red-600 text-white flex items-center justify-center shadow-sm">
            <UploadCloud className="w-6 h-6" strokeWidth={2.2} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 leading-snug">
              مركز الاستيراد الجماعي
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              استيراد منشآت القطاع الخاص، منتجات السوق المركزي، والأدلة عبر ملفات إكسل مع فحص التكرار ورفع الصور.
            </p>
          </div>
        </div>
        <button
          onClick={() => downloadSmartTemplate('unified')}
          className="w-full sm:w-auto shrink-0 px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition"
        >
          <Download className="w-4 h-4 shrink-0" strokeWidth={2.2} />
          <span>تحميل القالب الموحد الشامل</span>
        </button>
      </div>

      {/* التبويبات المستقلة */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        {[
          { id: 'businesses', label: '1. استيراد المنشآت' },
          { id: 'products', label: '2. استيراد المنتجات' },
          { id: 'directories', label: '3. استيراد الأدلة' },
          { id: 'logs', label: '4. سجل العمليات' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setActiveTab(t.id as CenterTab);
              if (t.id !== 'logs') resetPreview();
            }}
            className={`px-3 sm:px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition border text-center truncate ${
              activeTab === t.id
                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:border-red-300 hover:text-red-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(activeTab === 'products' || activeTab === 'directories') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3 text-xs text-slate-700 font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>
            تذكير مهم: يجب استيراد ملف المنشآت أولاً؛ لأن المنتجات والأدلة ترتبط تلقائياً بالمنشآت الموجودة في المنصة ولا تُنشئ منشآت وهمية أو مكررة.
          </span>
        </div>
      )}

      {activeTab === 'logs' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-200">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <History className="w-5 h-5 text-red-600 shrink-0" strokeWidth={2.2} />
              <span>سجل العمليات المركزي</span>
            </div>
            <button
              onClick={refreshRefsAndLogs}
              className="text-xs px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[680px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3 text-right">النوع</th>
                  <th className="p-3 text-right">اسم الملف</th>
                  <th className="p-3 text-right">التاريخ</th>
                  <th className="p-3 text-right">الحالة</th>
                  <th className="p-3 text-right">الإجمالي</th>
                  <th className="p-3 text-right">الناجحة</th>
                  <th className="p-3 text-right">المتجاوزة</th>
                  <th className="p-3 text-right">الفاشلة</th>
                  <th className="p-3 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-slate-500">
                      لا توجد عمليات استيراد مسجلة بعد.
                    </td>
                  </tr>
                ) : (
                  jobs.map((j) => (
                    <tr key={j.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                      <td className="p-3 font-bold text-slate-900">{IMPORT_TYPE_AR[j.import_type] || j.import_type}</td>
                      <td className="p-3 text-slate-700">{j.file_name}</td>
                      <td className="p-3 text-slate-500">{new Date(j.created_at).toLocaleString('ar-YE')}</td>
                      <td className="p-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
                          {JOB_STATUS_AR[j.status] || j.status}
                        </span>
                      </td>
                      <td className="p-3 font-bold">{j.total_rows}</td>
                      <td className="p-3 text-emerald-600 font-bold">{j.success_count}</td>
                      <td className="p-3 text-orange-600 font-bold">{j.skipped_count}</td>
                      <td className="p-3 text-red-600 font-bold">{j.failed_count}</td>
                      <td className="p-3 flex gap-2">
                        {(j.status === 'paused' || j.status === 'running' || j.status === 'failed') && (
                          <button
                            disabled={busy}
                            onClick={() => handleResumeJob(j.id)}
                            className="px-3 py-1 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold"
                          >
                            استكمال
                          </button>
                        )}
                        <button
                          onClick={() => handleDownloadErrors(j)}
                          className="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold border border-slate-200"
                        >
                          تنزيل تقرير الأخطاء
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* أدوات القالب والرفع */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="space-y-2 min-w-0">
              <label className="text-xs font-bold text-slate-700 block">1. القالب الذكي</label>
              {activeTab === 'businesses' && (
                <select
                  value={presetKey}
                  onChange={(e) => setPresetKey(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold truncate"
                >
                  {Object.values(BUSINESS_TEMPLATE_PRESETS).map((p) => (
                    <option key={p.key} value={p.key}>
                      {PRESET_SHORT_LABELS[p.key] || p.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => downloadSmartTemplate(activeTab, presetKey)}
                className="w-full py-2.5 px-3 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>تحميل قالب إكسل الذكي</span>
              </button>
            </div>

            <div className="space-y-2 min-w-0">
              <label className="text-xs font-bold text-slate-700 block">2. رفع ملف البيانات (XLSX / CSV)</label>
              <label className="flex items-center justify-center gap-2 p-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 cursor-pointer hover:border-red-500 text-xs font-bold text-slate-700 transition min-w-0">
                <UploadCloud className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2.2} />
                <span className="truncate">{fileName || 'اختر ملف البيانات'}</span>
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleExcelUpload} />
              </label>
            </div>

            <div className="space-y-2 min-w-0">
              <label className="text-xs font-bold text-slate-700 block">3. ملف الصور المضغوط (اختياري)</label>
              <label className="flex items-center justify-center gap-2 p-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 cursor-pointer hover:border-red-500 text-xs font-bold text-slate-700 transition min-w-0">
                <FolderArchive className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2.2} />
                <span className="truncate">{zipIndex ? `تم تجهيز ${zipIndex.totalImages} صورة` : 'اختر ملف صور مضغوط (ZIP)'}</span>
                <input type="file" accept=".zip" className="hidden" onChange={handleZipUpload} />
              </label>
            </div>
          </div>

          {/* مطابقة الأعمدة بالعربية */}
          {headers.length > 0 && (
            <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-black text-slate-900">مطابقة أعمدة الملف مع حقول المنصة</h3>
                <button
                  onClick={handleRevalidate}
                  className="px-4 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  تطبيق المطابقة وإعادة الفحص
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {targetFields.slice(0, 18).map((field) => (
                  <div key={field} className="text-xs min-w-0">
                    <span className="block text-slate-600 font-bold mb-1 truncate">
                      {FIELD_LABELS_AR[field] || field}
                    </span>
                    <select
                      value={mapping[field] || ''}
                      onChange={(e) => setMapping((m) => ({ ...m, [field]: e.target.value }))}
                      className="w-full p-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs"
                    >
                      <option value="">-- غير مربوط --</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* نتائج الفحص وخيارات الاعتماد */}
          {validated.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <button onClick={() => setFilterStatus('ready')} className="p-3 rounded-2xl bg-white border border-emerald-200 shadow-sm flex items-center justify-between hover:border-emerald-400">
                  <span className="text-xs font-bold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-4 h-4 shrink-0" /> جاهز</span>
                  <span className="text-base sm:text-lg font-black text-emerald-700">{counts.ready}</span>
                </button>
                <button onClick={() => setFilterStatus('needs_review')} className="p-3 rounded-2xl bg-white border border-orange-200 shadow-sm flex items-center justify-between hover:border-orange-400">
                  <span className="text-xs font-bold text-orange-700 flex items-center gap-1"><AlertTriangle className="w-4 h-4 shrink-0" /> مراجعة</span>
                  <span className="text-base sm:text-lg font-black text-orange-700">{counts.needs_review}</span>
                </button>
                <button onClick={() => setFilterStatus('duplicate')} className="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between hover:border-slate-400">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1"><Copy className="w-4 h-4 shrink-0" /> مكرر</span>
                  <span className="text-base sm:text-lg font-black text-slate-800">{counts.duplicate}</span>
                </button>
                <button onClick={() => setFilterStatus('invalid')} className="p-3 rounded-2xl bg-white border border-red-200 shadow-sm flex items-center justify-between hover:border-red-400">
                  <span className="text-xs font-bold text-red-600 flex items-center gap-1"><XCircle className="w-4 h-4 shrink-0" /> غير صالح</span>
                  <span className="text-base sm:text-lg font-black text-red-600">{counts.invalid}</span>
                </button>
              </div>

              <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                  {activeTab === 'businesses' && (
                    <label className="flex items-center gap-2 font-bold">
                      <span>حالة النشر:</span>
                      <select
                        value={defaultPublishStatus}
                        onChange={(e) => setDefaultPublishStatus(e.target.value as 'pending' | 'active')}
                        className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-800"
                      >
                        <option value="active">نشط ومعتمد مباشرة</option>
                        <option value="pending">بانتظار الاعتماد</option>
                      </select>
                    </label>
                  )}
                  <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                    <input type="checkbox" className="accent-red-600" checked={approveNeedsReview} onChange={(e) => setApproveNeedsReview(e.target.checked)} />
                    <span>اعتماد صفوف "يحتاج مراجعة"</span>
                  </label>
                  <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                    <input type="checkbox" className="accent-red-600" checked={replaceExistingImages} onChange={(e) => setReplaceExistingImages(e.target.checked)} />
                    <span>استبدال صور موجودة</span>
                  </label>
                  <label className="flex items-center gap-1.5 font-bold">
                    <span>حجم الدفعة:</span>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value) || 25)}
                      className="w-14 p-1 rounded-xl border border-slate-200 bg-white text-center"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setFilterStatus('all')}
                    className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    الكل ({validated.length})
                  </button>
                  {busy ? (
                    <button
                      onClick={() => { shouldPauseRef.current = true; }}
                      className="px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Pause className="w-4 h-4" /> إيقاف مؤقت
                    </button>
                  ) : (
                    <button
                      onClick={handleStartImport}
                      className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <Play className="w-4 h-4 shrink-0" />
                      <span>اعتماد وبدء الاستيراد</span>
                    </button>
                  )}
                </div>
              </div>

              {activeJob && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <span>
                    تقدم الدفعات: {activeJob.processed_rows} / {activeJob.total_rows} | نجح: {activeJob.success_count} | متجاوز: {activeJob.skipped_count} | فشل: {activeJob.failed_count}
                  </span>
                  <button
                    onClick={() => handleDownloadErrors(activeJob)}
                    className="px-4 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white"
                  >
                    تنزيل تقرير الأخطاء
                  </button>
                </div>
              )}

              {/* جدول المعاينة والتعديل قبل الاعتماد */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto max-h-[520px]">
                <table className="w-full text-xs min-w-[640px]">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0">
                    <tr>
                      <th className="p-2.5 text-right">#</th>
                      <th className="p-2.5 text-right">حالة الفحص</th>
                      <th className="p-2.5 text-right">الاسم / العنوان</th>
                      <th className="p-2.5 text-right">المدينة / القسم</th>
                      <th className="p-2.5 text-right">ملاحظات التحقق</th>
                      <th className="p-2.5 text-right">استبعاد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedRows.slice(0, 150).map((item) => {
                      const st = VALIDATION_STATUS_AR[item.validation_status] || {
                        label: item.validation_status,
                        cls: 'bg-slate-100 text-slate-700 border-slate-200',
                      };
                      return (
                        <tr key={item.row_index} className={`border-t border-slate-100 hover:bg-slate-50/70 ${item.excluded ? 'opacity-40' : ''}`}>
                          <td className="p-2.5 text-slate-500">{item.row_index + 1}</td>
                          <td className="p-2.5">
                            <span className={`px-2.5 py-0.5 rounded-full border font-bold whitespace-nowrap ${st.cls}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <input
                              value={item.normalized_data.name || item.normalized_data.title || item.normalized_data.business_name || ''}
                              onChange={(e) =>
                                updateRowField(
                                  item.row_index,
                                  activeTab === 'products' ? 'title' : activeTab === 'directories' ? 'business_name' : 'name',
                                  e.target.value
                                )
                              }
                              className="w-52 p-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              value={item.normalized_data.city || item.normalized_data.business_city || item.normalized_data.department_slug || item.normalized_data.directory_mode || ''}
                              onChange={(e) =>
                                updateRowField(
                                  item.row_index,
                                  activeTab === 'products' ? 'department_slug' : activeTab === 'directories' ? 'directory_mode' : 'city',
                                  e.target.value
                                )
                              }
                              className="w-28 p-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                            />
                          </td>
                          <td className="p-2.5 text-slate-500">{item.validation_messages.join(' | ') || 'جاهز للاستيراد'}</td>
                          <td className="p-2.5">
                            <button
                              onClick={() => toggleExclude(item.row_index)}
                              className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                              title="استبعاد / استعادة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
