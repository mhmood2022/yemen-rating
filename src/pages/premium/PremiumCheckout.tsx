import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Upload,
  CheckCircle2,
  CreditCard,
  Copy,
  Check,
  X,
  ChevronDown,
  QrCode,
  FileText,
  Download,
  ClipboardPaste,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { sendSubscriptionNotification } from '../../utils/notifySubscription';
import { VerifiedBadge } from '../../components/common/VerifiedBadge';

interface Plan {
  id: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  duration_days: number;
  features: string[];
  badge_type: string;
}

interface PaymentMethod {
  id: string;
  name: string;
  type: string;
  icon_url: string | null;
  qr_code_url: string | null;
  phone_number: string | null;
  wallet_number: string | null;
  point_number: string | null;
  account_number: string | null;
  iban: string | null;
  account_name: string | null;
  bank_name: string | null;
  instructions: string | null;
  is_active: boolean;
  display_order: number;
}

const formatCurrencyAr = (curr?: string) => {
  const c = String(curr || 'YER').trim().toUpperCase();
  if (c === 'YER' || c === 'RY' || c === '') return 'ريال يمني';
  if (c === 'SAR') return 'ريال سعودي';
  if (c === 'USD') return 'دولار';
  return curr || 'ريال يمني';
};

const formatMethodTypeAr = (type?: string) => {
  const t = String(type || '').toLowerCase();
  if (t.includes('wallet') || t.includes('jawali') || t.includes('cash') || t.includes('flous')) return 'محفظة إلكترونية';
  if (t.includes('bank') || t.includes('kuraimi')) return 'حساب بنكي';
  if (t.includes('point') || t.includes('agent')) return 'نقطة / وكيل';
  return 'تحويل مالي';
};

const simulateProgress = (setProgress: (n: number) => void) => {
  let p = 0;
  const interval = setInterval(() => {
    p += Math.random() * 15 + 5;
    if (p >= 95) {
      p = 95;
      clearInterval(interval);
    }
    setProgress(Math.min(95, Math.round(p)));
  }, 150);
  return () => {
    clearInterval(interval);
    setProgress(100);
  };
};

const calculateSHA256 = async (file: File): Promise<string> => {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
};

export const PremiumCheckout: React.FC = () => {
  const { planId } = useParams();
  const [sp] = useSearchParams();
  const scope = sp.get('scope') === 'business' ? 'business' : 'account';
  const isBiz = scope === 'business';
  const bizId = sp.get('businessId') || '';
  const bizName = sp.get('businessName') || '';
  const navigate = useNavigate();

  const [plan, setPlan] = useState<Plan | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentMethodOpen, setPaymentMethodOpen] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [success, setSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showQR, setShowQR] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!proofFile || !proofFile.type.startsWith('image/')) {
      setProofPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(proofFile);
    setProofPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [proofFile]);

  useEffect(() => {
    const fetchData = async () => {
      if (!planId) return;
      const { data: planData } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('id', planId)
        .single();

      if (planData) {
        let parsedFeatures: string[] = [];
        try {
          parsedFeatures = Array.isArray(planData.features)
            ? planData.features
            : JSON.parse(planData.features || '[]');
        } catch {}
        setPlan({ ...planData, features: parsedFeatures });
      }

      const { data: methodsData } = await supabase
        .from('payment_methods')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });

      if (methodsData) {
        setMethods(methodsData);
        if (methodsData.length > 0) setSelectedMethod(methodsData[0]);
      }
      setLoading(false);
    };
    fetchData();
  }, [planId]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const [savedQr, setSavedQr] = useState(false);
  const handleDownloadQr = async (qrUrl: string) => {
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `qr-${selectedMethod?.name || 'payment'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
      setSavedQr(true);
      setTimeout(() => setSavedQr(false), 2200);
    } catch {
      const a = document.createElement('a');
      a.href = qrUrl;
      a.download = 'payment-qr.png';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const handlePasteReference = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) {
        setReferenceNumber(txt.trim());
        if (formError) setFormError(null);
      } else {
        setFormError('الحافظة فارغة — انسخ رقم المرجع أولاً');
      }
    } catch {
      setFormError('يرجى الضغط مطولاً داخل الحقل لاختيار لصق');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!plan) return;
    if (!selectedMethod) {
      setFormError('يرجى اختيار وسيلة الدفع أولاً');
      return;
    }
    if (!proofFile) {
      setFormError('يرجى إرفاق صورة سند أو إشعار التحويل');
      return;
    }
    if (!referenceNumber.trim()) {
      setFormError('يرجى إدخال رقم عملية التحويل');
      return;
    }

    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/login');
        return;
      }

      const { data: subData, error: subError } = await supabase
        .from('subscriptions')
        .insert({
          user_id: user.id,
          plan_id: plan.id,
          status: 'PENDING',
          ...(isBiz && bizId ? { notes: `[BIZ_VERIFY:${bizId}|${bizName}]` } : {}),
        })
        .select()
        .single();
      if (subError) throw subError;

      let proofPath = null;
      let proofHash = null;
      if (proofFile) {
        setIsUploading(true);
        setUploadProgress(0);
        const finishProgress = simulateProgress(setUploadProgress);
        try {
          proofHash = await calculateSHA256(proofFile);
          const ext = proofFile.name.split('.').pop();
          const fileName = `${user.id}/${subData.id}-${Date.now()}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('payment-proofs')
            .upload(fileName, proofFile);
          if (!uploadError) {
            proofPath = fileName;
          }
          finishProgress();
        } catch (uploadErr) {
          finishProgress();
          throw uploadErr;
        } finally {
          setIsUploading(false);
        }
      }

      const { data: proofData } = await supabase
        .from('payment_proofs')
        .insert({
          subscription_id: subData.id,
          user_id: user.id,
          amount: plan.price,
          currency: plan.currency,
          payment_method: selectedMethod.type,
          proof_url: proofPath,
          proof_hash: proofHash,
          external_reference: referenceNumber.trim() || null,
          expected_amount: plan.price,
          expected_currency: plan.currency,
          reference_number: referenceNumber.trim(),
          status: 'PENDING',
          ...(isBiz && bizId ? { admin_notes: `[BIZ_VERIFY:${bizId}|${bizName}]` } : {}),
        })
        .select()
        .single();

      if (proofData?.id) {
        try {
          const prev = JSON.parse(localStorage.getItem('yr_scoped_payments_v1') || '{}');
          prev[proofData.id] = {
            scope,
            businessId: bizId || null,
            businessName: bizName || null,
            subId: subData.id,
          };
          localStorage.setItem('yr_scoped_payments_v1', JSON.stringify(prev));
        } catch {}
        await supabase.rpc('verify_payment_proof', { p_proof_id: proofData.id });
      }

      await sendSubscriptionNotification({
        userId: user.id,
        scope,
        businessId: isBiz ? bizId : null,
        entityName: isBiz ? bizName : null,
        serviceName: plan.name,
        status: 'pending',
      });
      setSuccess(true);
    } catch (err: any) {
      console.error(err);
      setFormError('حدث خطأ أثناء إرسال الطلب: ' + (err?.message || 'حاول مرة أخرى'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex items-center justify-center text-sm font-bold">
        جاري التحميل...
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex flex-col items-center justify-center gap-3 p-6 text-center" dir="rtl">
        <p className="text-sm font-bold">الباقة غير موجودة</p>
        <button
          onClick={() => navigate(-1)}
          className="px-5 py-2 rounded-full bg-[#C8102E] text-white text-xs font-black cursor-pointer"
        >
          رجوع
        </button>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] text-[#171717] flex flex-col items-center justify-center p-6 text-center" dir="rtl">
        <CheckCircle2 className="w-16 h-16 text-emerald-400 mb-3" />
        <h1 className="text-lg font-black mb-1.5">تم استلام طلبك بنجاح</h1>
        <p className="text-xs text-[#4B5563] max-w-xs leading-relaxed mb-6">
          سيتم مراجعة إثبات التحويل من قبل الإدارة وتفعيل التوثيق قريباً.
        </p>
        <button
          onClick={() => navigate(isBiz ? (bizId ? `/owner?id=${bizId}` : '/owner') : '/account')}
          className="px-6 py-2.5 bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs rounded-full transition cursor-pointer"
        >
          {isBiz ? 'العودة لإدارة المنشأة' : 'العودة للحساب'}
        </button>
      </div>
    );
  }

  const transferFields: { key: string; label: string; value: string; mono?: boolean }[] = selectedMethod
    ? [
        selectedMethod.wallet_number
          ? { key: 'wallet', label: 'رقم المحفظة', value: selectedMethod.wallet_number, mono: true }
          : null,
        selectedMethod.account_number
          ? {
              key: 'account',
              label: selectedMethod.bank_name ? `رقم الحساب · ${selectedMethod.bank_name}` : 'رقم الحساب',
              value: selectedMethod.account_number,
              mono: true,
            }
          : null,
        selectedMethod.phone_number
          ? { key: 'phone', label: 'رقم الهاتف / التحويل', value: selectedMethod.phone_number, mono: true }
          : null,
        selectedMethod.point_number
          ? { key: 'point', label: 'رقم النقطة', value: selectedMethod.point_number, mono: true }
          : null,
        selectedMethod.iban
          ? { key: 'iban', label: 'رقم الآيبان (IBAN)', value: selectedMethod.iban, mono: true }
          : null,
        selectedMethod.account_name
          ? { key: 'name', label: 'اسم المستفيد', value: selectedMethod.account_name, mono: false }
          : null,
      ].filter((x): x is { key: string; label: string; value: string; mono: boolean } => Boolean(x))
    : [];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] pb-16" dir="rtl">
      {/* رأس الصفحة بدون خط فاصل + زر رجوع دائري #1F2429 */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
          aria-label="رجوع"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <div className="min-w-0">
          <h1 className="font-black text-base text-[#171717] truncate">
            {isBiz ? 'إتمام توثيق المنشأة' : 'إتمام توثيق الحساب'}
          </h1>
          {isBiz && bizName && <p className="text-[11px] text-[#4B5563] truncate">{bizName}</p>}
        </div>
      </div>

      <div className="px-4 pt-1 max-w-md mx-auto space-y-5">
        {/* بطاقة الشارة فقط (#1F2429) */}
        <div className="rounded-2xl p-3.5 sm:p-4 bg-[#1F2429] border border-white/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-black text-[#171717] truncate">{plan.name}</h2>
              {plan.badge_type && (
                <VerifiedBadge type={plan.badge_type as any} size={19} className="shrink-0" />
              )}
            </div>
            <div className="flex items-baseline gap-1 shrink-0">
              <span className="text-sm font-extrabold text-[#1D9BF0] tabular-nums">
                {Number(plan.price || 0).toLocaleString('en-US')}
              </span>
              <span className="text-[10.5px] text-[#4B5563] font-bold">
                {formatCurrencyAr(plan.currency)}
              </span>
            </div>
          </div>
          {plan.description && (
            <p className="text-xs text-[#4B5563] mt-1.5 leading-snug">{plan.description}</p>
          )}
        </div>

        {/* نموذج التحويل على خلفية سوداء كاملة بدون بطاقات */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* اختيار المحفظة / وسيلة الدفع (صف مسطح + زر تحديد أخضر) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#6B7280] flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5" />
              <span>وسيلة الدفع</span>
            </label>

            {methods.length === 0 ? (
              <div className="py-4 text-center text-[#6B7280] text-xs border-b border-[#E5E7EB]/50">
                لا توجد وسائل دفع مفعلة حالياً من الإدارة.
              </div>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPaymentMethodOpen(!paymentMethodOpen)}
                  className="w-full flex items-center justify-between py-3 bg-[#FFFFFF] border-b border-[#E5E7EB]/60 hover:border-emerald-500/60 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {selectedMethod ? (
                      <>
                        {selectedMethod.icon_url ? (
                          <img
                            src={selectedMethod.icon_url}
                            alt=""
                            className="w-9 h-9 rounded-full object-contain bg-white p-0.5 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#F9FAFB] flex items-center justify-center shrink-0">
                            <CreditCard className="w-4 h-4 text-emerald-400" />
                          </div>
                        )}
                        <div className="text-right min-w-0">
                          <p className="text-[13px] font-black text-[#171717] truncate">{selectedMethod.name}</p>
                          <p className="text-[11px] text-[#6B7280]">{formatMethodTypeAr(selectedMethod.type)}</p>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-[#6B7280]">اختر المحفظة أو وسيلة الدفع</span>
                    )}
                  </div>

                  {/* زر تحديد المحفظة الأخضر */}
                  <span className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black flex items-center gap-1 shrink-0 transition">
                    <span>{selectedMethod ? 'تغيير' : 'تحديد'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        paymentMethodOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {paymentMethodOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setPaymentMethodOpen(false)} />
                    <div className="absolute top-full mt-1 inset-x-0 z-50 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-2xl max-h-64 overflow-y-auto divide-y divide-[#E5E7EB]/50">
                      {methods.map((m) => {
                        const isSelected = selectedMethod?.id === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedMethod(m);
                              setPaymentMethodOpen(false);
                              setFormError(null);
                            }}
                            className={`w-full flex items-center gap-3 px-3.5 py-3 transition text-right cursor-pointer ${
                              isSelected ? 'bg-emerald-500/[0.08]' : 'bg-[#FFFFFF] hover:bg-[#F3F4F6]'
                            }`}
                          >
                            {m.icon_url ? (
                              <img
                                src={m.icon_url}
                                alt=""
                                className="w-8 h-8 rounded-full object-contain bg-white p-0.5 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#F9FAFB] flex items-center justify-center shrink-0">
                                <CreditCard className="w-4 h-4 text-[#374151]" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-[#171717] truncate">{m.name}</p>
                              <p className="text-[10.5px] text-[#6B7280] truncate">
                                {m.bank_name || formatMethodTypeAr(m.type)}
                              </p>
                            </div>
                            {isSelected ? (
                              <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 text-black" strokeWidth={3} />
                              </div>
                            ) : (
                              <span className="text-[10.5px] font-bold text-emerald-400 shrink-0">اختر</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* بيانات التحويل مسطحة على الأسود الخالص بدون بطاقات */}
          {selectedMethod && (
            <div className="divide-y divide-[#E5E7EB]/50 border-b border-[#E5E7EB]/60">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-xs text-[#6B7280]">المبلغ المطلوب تحويله</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-sm font-black text-[#1D9BF0] tabular-nums">
                    {Number(plan.price || 0).toLocaleString('en-US')}
                  </span>
                  <span className="text-[10.5px] text-[#6B7280] font-bold">
                    {formatCurrencyAr(plan.currency)}
                  </span>
                </div>
              </div>

              {transferFields.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="text-[10.5px] text-[#6B7280] block">{field.label}</span>
                    <span
                      className={`text-xs font-bold text-[#171717] break-all ${
                        field.mono ? 'font-mono' : ''
                      }`}
                      dir={field.mono ? 'ltr' : 'rtl'}
                    >
                      {field.value}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(field.value, field.key)}
                    className="px-3 py-1 rounded-full bg-white/10 hover:bg-white hover:text-black text-[#171717] text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                  >
                    {copiedField === field.key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>نُسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>
              ))}

              {selectedMethod.qr_code_url && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setShowQR(selectedMethod.qr_code_url)}
                    className="bg-white p-2 rounded-xl shrink-0 hover:opacity-90 transition cursor-pointer"
                    title="اضغط للتكبير"
                  >
                    <img
                      src={selectedMethod.qr_code_url}
                      alt="باركود الدفع"
                      className="w-28 h-28 object-contain"
                    />
                  </button>
                  <div className="flex-1 min-w-0 space-y-2 text-right">
                    <p className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-[#1D9BF0] shrink-0" />
                      <span>امسح الباركود للتحويل</span>
                    </p>
                    <p className="text-[11px] text-[#6B7280] leading-snug">
                      احفظ الباركود لمسحه من تطبيق المحفظة ثم ألصق رقم المرجع بالأسفل.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDownloadQr(selectedMethod.qr_code_url!)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black transition cursor-pointer"
                    >
                      {savedQr ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>تم الحفظ</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>حفظ الباركود</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {transferFields.length === 0 && !selectedMethod.qr_code_url && (
                <p className="text-xs text-[#6B7280] py-3 text-center">
                  قم بالتحويل عبر {selectedMethod.name} ثم أرفق صورة الإشعار أدناه.
                </p>
              )}
            </div>
          )}

          {/* مكان رفع الصورة أبيض منقّط راقٍ على خلفية سوداء */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#374151] block">
              صورة إشعار التحويل <span className="text-rose-500">*</span>
            </label>
            {proofFile ? (
              <div className="rounded-2xl p-2.5 bg-[#FFFFFF] border-[1.5px] border-dotted border-white/70 flex items-center gap-3">
                {proofPreviewUrl ? (
                  <img
                    src={proofPreviewUrl}
                    alt="معاينة السند"
                    className="w-14 h-14 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-[#F9FAFB] flex items-center justify-center shrink-0">
                    <FileText className="w-6 h-6 text-[#171717]" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-[#171717] truncate">{proofFile.name}</p>
                  <p className="text-[10.5px] text-[#6B7280]">
                    {(proofFile.size / 1024).toFixed(0)} كيلوبايت
                  </p>
                  {isUploading && (
                    <div className="w-full h-1.5 bg-[#F9FAFB] rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setProofFile(null)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-rose-500/20 text-white hover:text-rose-400 flex items-center justify-center shrink-0 transition cursor-pointer"
                  title="إزالة"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-24 rounded-2xl bg-[#FFFFFF] border-[1.5px] border-dotted border-white/60 hover:border-[#C8102E] cursor-pointer transition">
                <Upload className="w-5 h-5 text-[#171717] mb-1.5" />
                <span className="text-xs font-bold text-[#171717]">إرفاق صورة الإشعار أو السند</span>
                <span className="text-[10px] text-[#6B7280] mt-0.5">JPG, PNG أو PDF</span>
                <input
                  type="file"
                  className="hidden"
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    setProofFile(e.target.files?.[0] || null);
                    setFormError(null);
                  }}
                />
              </label>
            )}
          </div>

          {/* حقل رقم الإشعار مسطح مع زر لصق سريع */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-[#374151] block">
              رقم إشعار / عملية التحويل <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] focus-within:border-white transition">
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => {
                  setReferenceNumber(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="أدخل أو الصق رقم المرجع"
                className="flex-1 bg-[#FFFFFF] py-2.5 px-1 text-xs text-[#171717] placeholder-[#6B7280] focus:outline-none"
                dir="ltr"
              />
              <button
                type="button"
                onClick={handlePasteReference}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white hover:text-black text-[#171717] text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>لصق</span>
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-center text-rose-400 font-bold">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting || methods.length === 0}
            className="w-full h-10 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-45 cursor-pointer"
          >
            {submitting ? 'جاري إرسال الطلب...' : 'تأكيد وإرسال الطلب'}
          </button>
        </form>
      </div>

      {/* نافذة الباركود */}
      {showQR && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
          onClick={() => setShowQR(null)}
        >
          <div className="relative bg-white p-4 rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowQR(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-[#1F2429] text-[#171717] flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={showQR} alt="QR" className="w-60 h-60 object-contain" />
          </div>
        </div>
      )}
    </div>
  );
};
