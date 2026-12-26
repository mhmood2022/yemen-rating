import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CreditCard, Clock, CheckCircle2, XCircle, Megaphone } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adSubscriptionsService, AdSubscriptionOrder } from '../../services/adSubscriptionsService';
import { getCachedCommunitySections, fetchCommunitySections } from '../../services/sectionsService';

const SECTION_FALLBACK_LABELS: Record<string, string> = {
  phones: 'سوق الهاتف',
  phone_market: 'سوق الهاتف',
  energy: 'سوق الطاقة',
  solar: 'سوق الطاقة',
  solar_energy: 'سوق الطاقة',
  power: 'سوق الطاقة',
  cars: 'سوق السيارات',
  jobs: 'الوظائف',
  real_estate: 'العقارات',
  realestate: 'العقارات',
  restaurants: 'المطاعم والمقاهي',
  food: 'المطاعم والأغذية',
  health: 'الصحة والعيادات',
  services: 'الخدمات',
  education: 'التعليم والتدريب',
  electronics: 'الإلكترونيات',
  shopping: 'المتاجر والتسوق',
  stores: 'المتاجر',
  travel: 'السفر والسياحة',
  home: 'المنزل والديكور',
  community: 'المجتمع',
  general: 'عام',
  all: 'جميع الأقسام',
};

function formatCurrencyAr(curr?: string | null): string {
  const c = String(curr || 'YER').trim().toUpperCase();
  if (c === 'YER' || c === 'RY' || c === '') return 'ر.ي';
  if (c === 'SAR') return 'ر.س';
  if (c === 'USD') return '$';
  return curr || 'ر.ي';
}

function formatPriceAr(amount: any, curr?: string | null, isFree?: boolean): string {
  if (isFree || Number(amount || 0) <= 0) return 'مجاني';
  return `${Number(amount).toLocaleString('en-US')} ${formatCurrencyAr(curr)}`;
}

function formatSectionAr(rawSection: string | null | undefined, sectionMap: Record<string, string>): string {
  const key = String(rawSection || '').trim();
  if (!key) return 'عام';
  if (sectionMap[key]) return sectionMap[key];
  const low = key.toLowerCase();
  if (SECTION_FALLBACK_LABELS[low]) return SECTION_FALLBACK_LABELS[low];
  if (key.startsWith('sec-')) {
    const parts = key.split('-').slice(2);
    if (parts.length > 0) return parts.join(' ').trim() || key;
  }
  return key.replace(/-/g, ' ');
}

function formatPaymentMethodAr(method?: string | null, isFree?: boolean): string {
  if (isFree) return 'طلب مجاني';
  const m = String(method || '').trim().toLowerCase();
  if (!m) return 'دفع إلكتروني / حوالة';
  if (m === 'wallet') return 'محفظة إلكترونية';
  if (m === 'bank') return 'حساب بنكي';
  if (m === 'cash') return 'دفع نقدي';
  if (m === 'free') return 'مجاني';
  return method || 'أخرى';
}

export const MyPaymentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const isBiz = sp.get('scope') === 'business';
  const bizId = sp.get('businessId') || '';
  const bizName = sp.get('businessName') || '';
  const [payments, setPayments] = useState<any[]>([]);
  const [adOrders, setAdOrders] = useState<AdSubscriptionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectionMap, setSectionMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    try {
      (getCachedCommunitySections() || []).forEach((s: any) => {
        if (s?.id && s?.name) map[String(s.id)] = String(s.name);
        if (s?.slug && s?.name) map[String(s.slug)] = String(s.name);
      });
    } catch {}
    return map;
  });

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login'); return; }
      const [{ data: proofsData }, ordersData, sectionsList] = await Promise.all([
        supabase.from('payment_proofs').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        adSubscriptionsService.getMyOrders(user.id).catch(() => [] as AdSubscriptionOrder[]),
        fetchCommunitySections().catch(() => [] as any[]),
      ]);
      if (Array.isArray(sectionsList) && sectionsList.length > 0) {
        const nextMap: Record<string, string> = { ...sectionMap };
        sectionsList.forEach((s: any) => {
          if (s?.id && s?.name) nextMap[String(s.id)] = String(s.name);
          if (s?.slug && s?.name) nextMap[String(s.slug)] = String(s.name);
        });
        setSectionMap(nextMap);
      }
      let map: Record<string, { scope?: string; businessId?: string | null }> = {};
      try { map = JSON.parse(localStorage.getItem('yr_scoped_payments_v1') || '{}'); } catch {}
      setPayments((proofsData || []).filter((p: any) => {
        const noteBiz = String(p.admin_notes || '').includes('[BIZ_VERIFY:');
        const isProofBiz = map[p.id]?.scope === 'business' || noteBiz;
        if (isBiz) return isProofBiz && (!bizId || map[p.id]?.businessId === bizId || String(p.admin_notes || '').includes(bizId));
        return !isProofBiz;
      }));
      setAdOrders((ordersData || []).filter((o) => isBiz ? (bizId ? o.business_id === bizId : Boolean(o.business_id)) : !o.business_id));
      setLoading(false);
    })();
  }, [navigate, isBiz, bizId]);

  const statusInfo = (s: string) => {
    const up = String(s || '').toUpperCase();
    if (up === 'APPROVED' || up === 'ACTIVE') return { label: 'مقبول', cls: 'bg-emerald-500/15 text-emerald-400', icon: CheckCircle2 };
    if (up === 'REJECTED' || up === 'CANCELLED') return { label: 'مرفوض', cls: 'bg-rose-500/15 text-rose-400', icon: XCircle };
    return { label: 'قيد المراجعة', cls: 'bg-white/10 text-[#374151]', icon: Clock };
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] pb-20" dir="rtl">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="رجوع"
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <h1 className="font-black text-base truncate">
          {isBiz ? `مدفوعات المنشأة${bizName ? `: ${bizName}` : ''}` : 'مدفوعات الحساب الشخصي'}
        </h1>
      </div>

      <div className="px-4 max-w-md mx-auto">
        {loading ? (
          <div className="text-center py-12 text-xs text-[#6B7280]">جاري التحميل...</div>
        ) : payments.length === 0 && adOrders.length === 0 ? (
          <div className="text-center py-14 text-[#6B7280]">
            <CreditCard className="w-11 h-11 mx-auto mb-3 text-[#6B7280]" strokeWidth={1.5} />
            <p className="text-xs">{isBiz ? 'لا توجد مدفوعات لهذه المنشأة.' : 'لا توجد مدفوعات للحساب الشخصي.'}</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]/45">
            {payments.map((p) => {
              const st = statusInfo(p.status);
              const Icon = st.icon;
              return (
                <div key={p.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-[#1D9BF0] tabular-nums">
                      {formatPriceAr(p.amount, p.currency)}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                      <Icon className="w-3 h-3" />
                      {st.label}
                    </span>
                  </div>
                  <div className="text-xs text-[#4B5563] space-y-0.5">
                    <p>نوع الدفع: <span className="text-[#374151]">{formatPaymentMethodAr(p.payment_method)}</span></p>
                    {p.reference_number && (
                      <p dir="ltr" style={{ textAlign: 'right' }}>رقم العملية: <span className="text-[#374151]">{p.reference_number}</span></p>
                    )}
                    <p>التاريخ: <span className="text-[#374151]">{new Date(p.created_at).toLocaleDateString('ar-YE')}</span></p>
                  </div>
                </div>
              );
            })}

            {adOrders.map((o) => {
              const st = statusInfo(o.status);
              const Icon = st.icon;
              return (
                <div key={o.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-[#171717] inline-flex items-center gap-1.5 min-w-0 truncate">
                      <Megaphone size={14} className="text-[#374151] shrink-0" />
                      <span className="truncate">{o.package_name_snapshot}</span>
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${st.cls}`}>
                      <Icon className="w-3 h-3" />
                      {st.label}
                    </span>
                  </div>
                  <div className="text-xs text-[#4B5563] space-y-0.5">
                    <p>
                      المبلغ:{' '}
                      <span className={`font-bold tabular-nums ${o.is_free_order ? 'text-emerald-400' : 'text-[#1D9BF0]'}`}>
                        {formatPriceAr(o.final_price, o.currency, o.is_free_order)}
                      </span>
                    </p>
                    <p>نوع الدفع: <span className="text-[#374151]">{formatPaymentMethodAr(o.payment_method_name, o.is_free_order)}</span></p>
                    {o.payment_reference && (
                      <p dir="ltr" style={{ textAlign: 'right' }}>رقم العملية: <span className="text-[#374151]">{o.payment_reference}</span></p>
                    )}
                    <p>القسم: <span className="text-[#374151]">{formatSectionAr(o.section_id, sectionMap)}</span></p>
                    <p>التاريخ: <span className="text-[#374151]">{new Date(o.created_at).toLocaleDateString('ar-YE')}</span></p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
