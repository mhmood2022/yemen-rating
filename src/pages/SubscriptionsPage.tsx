import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ShieldCheck,
  Calendar,
  CreditCard,
  Megaphone,
  Building2,
  User as UserIcon,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  ActiveIdentityProfile,
  loadActiveIdentityProfile,
} from '../services/identityService';
import { adSubscriptionsService, AdSubscriptionOrder } from '../services/adSubscriptionsService';
import { getCachedCommunitySections, fetchCommunitySections } from '../services/sectionsService';
import { VerifiedBadge } from '../components/common/VerifiedBadge';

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
  medical: 'الصحة والعيادات',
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

export const SubscriptionsPage: React.FC = () => {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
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

  const [personalSubs, setPersonalSubs] = useState<any[]>([]);
  const [personalPayments, setPersonalPayments] = useState<any[]>([]);
  const [personalProfile, setPersonalProfile] = useState<any>(null);

  const [bizSubs, setBizSubs] = useState<any[]>([]);
  const [bizAdOrders, setBizAdOrders] = useState<AdSubscriptionOrder[]>([]);
  const [bizLegacyAds, setBizLegacyAds] = useState<any[]>([]);
  const [bizPayments, setBizPayments] = useState<any[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoading(false);
      navigate('/account');
      return;
    }

    const uid = session.user.id;
    const activeId = await loadActiveIdentityProfile(uid);
    setIdentity(activeId);

    const [profRes, subsRes, proofsRes, adOrdersRes, adsRes, sectionsRes] = await Promise.allSettled([
      supabase
        .from('profiles')
        .select('is_verified, verification_type, verified_at, verification_expires_at, subscription_tier, subscription_status, subscription_expires_at')
        .eq('id', uid)
        .maybeSingle(),
      supabase
        .from('subscriptions')
        .select('*, subscription_plans(name, price, currency, duration_days, badge_type)')
        .eq('user_id', uid)
        .order('created_at', { ascending: false }),
      supabase
        .from('payment_proofs')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false }),
      adSubscriptionsService.getMyOrders(uid),
      activeId?.businessId
        ? supabase.from('ads').select('*').eq('business_id', activeId.businessId).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      fetchCommunitySections().catch(() => []),
    ]);

    if (sectionsRes.status === 'fulfilled' && Array.isArray(sectionsRes.value)) {
      const nextMap: Record<string, string> = { ...sectionMap };
      sectionsRes.value.forEach((s: any) => {
        if (s?.id && s?.name) nextMap[String(s.id)] = String(s.name);
        if (s?.slug && s?.name) nextMap[String(s.slug)] = String(s.name);
      });
      setSectionMap(nextMap);
    }

    const prof = profRes.status === 'fulfilled' ? profRes.value?.data : null;
    const allSubs = subsRes.status === 'fulfilled' ? (subsRes.value?.data || []) : [];
    const allProofs = proofsRes.status === 'fulfilled' ? (proofsRes.value?.data || []) : [];
    const allAdOrders = adOrdersRes.status === 'fulfilled' ? (adOrdersRes.value || []) : [];
    const legacyAds = adsRes.status === 'fulfilled' ? ((adsRes.value as any)?.data || []) : [];

    let scopedMap: Record<string, { scope?: string; businessId?: string | null }> = {};
    try { scopedMap = JSON.parse(localStorage.getItem('yr_scoped_payments_v1') || '{}'); } catch {}

    setPersonalProfile(prof);
    setPersonalSubs(allSubs.filter((s: any) => !s.business_id));
    setPersonalPayments(
      allProofs.filter((p: any) => {
        const isBizNote = String(p.admin_notes || '').includes('[BIZ_VERIFY:');
        return scopedMap[p.id]?.scope !== 'business' && !isBizNote;
      })
    );

    if (activeId?.businessId) {
      const bizId = activeId.businessId;
      setBizSubs(allSubs.filter((s: any) => s.business_id === bizId));
      setBizAdOrders(allAdOrders.filter((o) => o.business_id === bizId));
      setBizLegacyAds(legacyAds);
      setBizPayments(
        allProofs.filter((p: any) => {
          const isBizNote = String(p.admin_notes || '').includes('[BIZ_VERIFY:');
          const isBizProof = scopedMap[p.id]?.scope === 'business' || isBizNote;
          return isBizProof && (!scopedMap[p.id]?.businessId || scopedMap[p.id]?.businessId === bizId || String(p.admin_notes || '').includes(bizId));
        })
      );
    }

    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    loadData();
    const onIdChange = () => loadData();
    window.addEventListener('yr-identity-change', onIdChange);
    return () => window.removeEventListener('yr-identity-change', onIdChange);
  }, [loadData]);

  const fmtDate = (d?: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('ar-YE', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return '—';
    }
  };

  const statusBadge = (raw?: string | null, endsAt?: string | null) => {
    const up = String(raw || '').toUpperCase();
    const isExpiredDate = endsAt ? new Date(endsAt).getTime() < Date.now() : false;
    if ((up === 'ACTIVE' || up === 'APPROVED') && !isExpiredDate) {
      return { label: 'نشط', cls: 'bg-emerald-500/15 text-emerald-400', icon: CheckCircle2 };
    }
    if (up === 'EXPIRED' || isExpiredDate) {
      return { label: 'منتهٍ', cls: 'bg-amber-500/15 text-[#C8102E]', icon: Clock };
    }
    if (up === 'REJECTED' || up === 'CANCELLED') {
      return { label: 'ملغي / مرفوض', cls: 'bg-rose-500/15 text-rose-400', icon: XCircle };
    }
    return { label: 'قيد المراجعة', cls: 'bg-white/10 text-[#374151]', icon: Clock };
  };

  const isBiz = identity?.scope === 'business' && Boolean(identity.businessPage);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="رجوع"
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-black text-[#171717] truncate">العضوية والاشتراكات</h1>
          {identity && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] truncate">
              {isBiz ? <Building2 size={11} /> : <UserIcon size={11} />}
              <span className="truncate">{identity.name}</span>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pt-2 space-y-6">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#6B7280]">جاري تحميل بيانات الاشتراك...</div>
        ) : !identity ? null : !isBiz ? (
          <>
            {/* 1. حالة التوثيق والاشتراك الشخصي (مسطح بدون بطاقة) */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                  <ShieldCheck size={16} className="text-[#171717]" />
                  <span>التوثيق والشارة الشخصية</span>
                </h2>
                {identity.verificationType !== 'none' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 text-[11px] font-bold">
                    <VerifiedBadge type={identity.verificationType as any} size={13} />
                    <span>موثّق</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1F2429] text-[#4B5563] text-[11px] font-bold">
                    غير موثّق
                  </span>
                )}
              </div>

              {personalProfile?.verified_at && (
                <div className="text-xs text-[#6B7280] flex justify-between">
                  <span>تاريخ التوثيق:</span>
                  <span className="text-[#171717]">{fmtDate(personalProfile.verified_at)}</span>
                </div>
              )}
              {personalProfile?.verification_expires_at && (
                <div className="text-xs text-[#6B7280] flex justify-between">
                  <span>انتهاء الشارة:</span>
                  <span className="text-[#171717]">{fmtDate(personalProfile.verification_expires_at)}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => navigate('/premium?scope=account')}
                className="w-full h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center transition active:scale-[0.98] cursor-pointer"
              >
                عرض باقات توثيق الحساب الشخصي
              </button>
            </section>

            {/* 2. اشتراكات الحساب الشخصي */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                <Calendar size={15} className="text-[#374151]" />
                <span>الاشتراك الشخصي ({personalSubs.length})</span>
              </h2>
              {personalSubs.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">لا يوجد اشتراك شخصي مسجل حالياً.</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB]/40">
                  {personalSubs.map((sub) => {
                    const st = statusBadge(sub.status, sub.end_date);
                    const Icon = st.icon;
                    return (
                      <div key={sub.id} className="py-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[#171717] text-sm">
                            {sub.subscription_plans?.name || 'اشتراك توثيق شخصي'}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                            <Icon size={12} />
                            {st.label}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#6B7280]">
                          <span>تاريخ البداية:</span>
                          <span className="text-[#374151]">{fmtDate(sub.start_date || sub.created_at)}</span>
                        </div>
                        <div className="flex justify-between text-[#6B7280]">
                          <span>تاريخ الانتهاء:</span>
                          <span className="text-[#374151]">{fmtDate(sub.end_date)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3. سجل المدفوعات الشخصية */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                  <CreditCard size={15} className="text-[#374151]" />
                  <span>سجل المدفوعات الشخصية ({personalPayments.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/my-payments')}
                  className="text-xs font-bold text-[#171717] hover:underline cursor-pointer"
                >
                  عرض الكل
                </button>
              </div>
              {personalPayments.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">لا توجد مدفوعات مسجلة للحساب الشخصي.</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB]/40">
                  {personalPayments.slice(0, 10).map((p) => {
                    const st = statusBadge(p.status);
                    return (
                      <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-black text-[#1D9BF0] tabular-nums">
                            {formatPriceAr(p.amount, p.currency)}
                          </div>
                          <div className="text-[11px] text-[#6B7280] mt-0.5">{fmtDate(p.created_at)}</div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            {/* 1. حالة التوثيق الذهبي واشتراك المنشأة (مسطح بدون بطاقة) */}
            <section className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                  <ShieldCheck size={16} className="text-[#171717]" />
                  <span>توثيق النشاط التجاري</span>
                </h2>
                {identity.verificationType !== 'none' ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1F2429] text-[#171717] text-[11px] font-bold">
                    <VerifiedBadge type={identity.verificationType as any} size={13} />
                    <span>موثّق</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1F2429] text-[#4B5563] text-[11px] font-bold">
                    غير موثّق
                  </span>
                )}
              </div>

              {bizSubs.length > 0 && (
                <div className="space-y-2 pt-1">
                  {bizSubs.map((sub) => {
                    const st = statusBadge(sub.status, sub.end_date);
                    return (
                      <div key={sub.id} className="text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-[#171717]">{sub.subscription_plans?.name || 'اشتراك المنشأة'}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="flex justify-between text-[#6B7280]">
                          <span>البداية / الانتهاء:</span>
                          <span className="text-[#374151]">{fmtDate(sub.start_date || sub.created_at)} — {fmtDate(sub.end_date)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => navigate(`/premium?scope=business&businessId=${encodeURIComponent(identity.businessId || '')}&businessName=${encodeURIComponent(identity.name)}`)}
                className="w-full h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs flex items-center justify-center transition active:scale-[0.98] cursor-pointer"
              >
                إدارة أو ترقية توثيق النشاط التجاري
              </button>
            </section>

            {/* 2. اشتراكات الإعلانات (بدون بطاقات وبأقسام عربية واضحة) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                  <Megaphone size={15} className="text-[#374151]" />
                  <span>اشتراكات الإعلانات ({bizAdOrders.length + bizLegacyAds.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(`/ads/subscribe?businessId=${encodeURIComponent(identity.businessId || '')}`)}
                  className="text-xs font-bold text-[#171717] hover:underline cursor-pointer"
                >
                  باقات الإعلانات
                </button>
              </div>

              {bizAdOrders.length === 0 && bizLegacyAds.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">لا توجد اشتراكات إعلانات مسجلة لهذا النشاط التجاري.</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB]/40">
                  {bizAdOrders.map((ord) => {
                    const st = statusBadge(ord.status, ord.ends_at);
                    const Icon = st.icon;
                    return (
                      <div key={ord.id} className="py-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[#171717]">{ord.package_name_snapshot}</span>
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                            <Icon size={12} />
                            {st.label}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#6B7280]">
                          <span>القسم:</span>
                          <span className="text-[#374151]">{formatSectionAr(ord.section_id, sectionMap)}</span>
                        </div>
                        <div className="flex justify-between text-[#6B7280]">
                          <span>البداية / الانتهاء:</span>
                          <span className="text-[#374151]">{fmtDate(ord.starts_at || ord.created_at)} — {fmtDate(ord.ends_at)}</span>
                        </div>
                      </div>
                    );
                  })}
                  {bizLegacyAds.map((ad) => {
                    const st = statusBadge(ad.status, ad.ends_at);
                    return (
                      <div key={ad.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-[#171717]">{ad.title || 'إعلان منشأة'}</div>
                          <div className="text-[11px] text-[#6B7280]">{fmtDate(ad.starts_at || ad.created_at)} — {fmtDate(ad.ends_at)}</div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${st.cls}`}>{st.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3. سجل مدفوعات النشاط التجاري */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#171717] flex items-center gap-2">
                  <CreditCard size={15} className="text-[#374151]" />
                  <span>سجل المدفوعات التجارية ({bizPayments.length + bizAdOrders.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate(`/my-payments?scope=business&businessId=${encodeURIComponent(identity.businessId || '')}&businessName=${encodeURIComponent(identity.name)}`)}
                  className="text-xs font-bold text-[#171717] hover:underline cursor-pointer"
                >
                  التفاصيل
                </button>
              </div>
              {bizPayments.length === 0 && bizAdOrders.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">لا توجد مدفوعات مسجلة لهذا النشاط التجاري.</p>
              ) : (
                <div className="divide-y divide-[#E5E7EB]/40">
                  {bizPayments.slice(0, 8).map((p) => {
                    const st = statusBadge(p.status);
                    return (
                      <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-black text-[#1D9BF0] tabular-nums">
                            {formatPriceAr(p.amount, p.currency)}
                          </div>
                          <div className="text-[11px] text-[#6B7280] mt-0.5">{fmtDate(p.created_at)}</div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                  {bizAdOrders.slice(0, 8).map((ord) => {
                    const st = statusBadge(ord.status, ord.ends_at);
                    return (
                      <div key={`pay-${ord.id}`} className="py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className={`font-black tabular-nums ${ord.is_free_order ? 'text-emerald-400' : 'text-[#1D9BF0]'}`}>
                            {formatPriceAr(ord.final_price, ord.currency, ord.is_free_order)}
                          </div>
                          <div className="text-[11px] text-[#6B7280] mt-0.5">{ord.package_name_snapshot} · {fmtDate(ord.created_at)}</div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};
