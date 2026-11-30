import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Crown,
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
  setSavedIdentityScope,
} from '../services/identityService';
import { adSubscriptionsService, AdSubscriptionOrder } from '../services/adSubscriptionsService';
import { VerifiedBadge } from '../components/common/VerifiedBadge';

export const SubscriptionsPage: React.FC = () => {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [loading, setLoading] = useState(true);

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

    const [profRes, subsRes, proofsRes, adOrdersRes, adsRes] = await Promise.allSettled([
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
    ]);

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
      return { label: 'نشط', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', icon: CheckCircle2 };
    }
    if (up === 'EXPIRED' || isExpiredDate) {
      return { label: 'منتهٍ', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: Clock };
    }
    if (up === 'REJECTED' || up === 'CANCELLED') {
      return { label: 'ملغي / مرفوض', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30', icon: XCircle };
    }
    return { label: 'قيد المراجعة', cls: 'bg-[#FFC500]/15 text-[#FFC500] border-[#FFC500]/30', icon: Clock };
  };

  const isBiz = identity?.scope === 'business' && Boolean(identity.businessPage);

  return (
    <div className="min-h-screen bg-black text-white pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336]/60 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center transition"
          >
            <ArrowRight size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-black text-white truncate">العضوية والاشتراكات</h1>
            <p className="text-[11px] text-[#71767B] truncate">
              {isBiz ? `بيانات النشاط التجاري: ${identity?.name}` : `بيانات الحساب الشخصي: ${identity?.name || ''}`}
            </p>
          </div>
        </div>
        <Crown size={18} className="text-[#FFC500] shrink-0" />
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-5">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#71767B]">جاري تحميل بيانات الاشتراك...</div>
        ) : !identity ? null : (
          <>
            {/* مؤشر الهوية النشطة مع تبديل سريع عند وجود نشاط تجاري */}
            <div className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#16181C] border border-[#2F3336] flex items-center justify-center shrink-0">
                  {isBiz ? <Building2 size={16} className="text-[#FFC500]" /> : <UserIcon size={16} className="text-[#FFC500]" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">
                    {isBiz ? 'وضع النشاط التجاري' : 'وضع الحساب الشخصي'}
                  </div>
                  <div className="text-[11px] text-[#71767B] truncate">{identity.name}</div>
                </div>
              </div>
              {identity.hasBusinessPage && (
                <button
                  type="button"
                  onClick={() => setSavedIdentityScope(isBiz ? 'personal' : 'business')}
                  className="px-3 py-1.5 rounded-full bg-[#16181C] border border-[#2F3336] hover:border-white text-[11px] font-bold text-white shrink-0 transition"
                >
                  {isBiz ? 'عرض الشخصي' : 'عرض التجاري'}
                </button>
              )}
            </div>

            {!isBiz ? (
              <>
                {/* 1. حالة التوثيق والاشتراك الشخصي */}
                <section className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <ShieldCheck size={17} className="text-[#FFC500]" />
                      <span>التوثيق والشارة الشخصية</span>
                    </h2>
                    {identity.verificationType !== 'none' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30 text-[11px] font-bold">
                        <VerifiedBadge type={identity.verificationType as any} size={13} />
                        <span>موثّق</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-900 text-[#71767B] border border-[#2F3336] text-[11px] font-bold">
                        غير موثّق
                      </span>
                    )}
                  </div>

                  {personalProfile?.verified_at && (
                    <div className="text-xs text-[#71767B] flex justify-between">
                      <span>تاريخ التوثيق:</span>
                      <span className="text-white">{fmtDate(personalProfile.verified_at)}</span>
                    </div>
                  )}
                  {personalProfile?.verification_expires_at && (
                    <div className="text-xs text-[#71767B] flex justify-between">
                      <span>انتهاء الشارة:</span>
                      <span className="text-white">{fmtDate(personalProfile.verification_expires_at)}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/premium?scope=account')}
                    className="w-full py-2.5 rounded-xl bg-[#FFC500] text-black font-black text-xs hover:opacity-90 transition"
                  >
                    عرض باقات توثيق الحساب الشخصي
                  </button>
                </section>

                {/* 2. اشتراكات الحساب الشخصي */}
                <section className="space-y-2.5">
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <Calendar size={16} className="text-[#FFC500]" />
                    <span>الاشتراك الشخصي ({personalSubs.length})</span>
                  </h2>
                  {personalSubs.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] text-xs text-[#71767B]">
                      لا يوجد اشتراك شخصي مسجل حالياً.
                    </div>
                  ) : (
                    personalSubs.map((sub) => {
                      const st = statusBadge(sub.status, sub.end_date);
                      const Icon = st.icon;
                      return (
                        <div key={sub.id} className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-white text-sm">
                              {sub.subscription_plans?.name || 'اشتراك توثيق شخصي'}
                            </span>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.cls}`}>
                              <Icon size={12} />
                              {st.label}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#71767B]">
                            <span>تاريخ البداية:</span>
                            <span className="text-white">{fmtDate(sub.start_date || sub.created_at)}</span>
                          </div>
                          <div className="flex justify-between text-[#71767B]">
                            <span>تاريخ الانتهاء:</span>
                            <span className="text-white">{fmtDate(sub.end_date)}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </section>

                {/* 3. سجل المدفوعات الشخصية */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <CreditCard size={16} className="text-[#FFC500]" />
                      <span>سجل المدفوعات الشخصية ({personalPayments.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('/my-payments')}
                      className="text-[11px] font-bold text-[#FFC500] hover:underline"
                    >
                      عرض الكل
                    </button>
                  </div>
                  {personalPayments.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] text-xs text-[#71767B]">
                      لا توجد مدفوعات مسجلة للحساب الشخصي.
                    </div>
                  ) : (
                    personalPayments.slice(0, 10).map((p) => {
                      const st = statusBadge(p.status);
                      return (
                        <div key={p.id} className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-black text-[#FFC500]">{p.amount} {p.currency}</div>
                            <div className="text-[11px] text-[#71767B] mt-0.5">{fmtDate(p.created_at)}</div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                      );
                    })
                  )}
                </section>
              </>
            ) : (
              <>
                {/* 1. حالة التوثيق الذهبي واشتراك المنشأة */}
                <section className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <ShieldCheck size={17} className="text-[#FFC500]" />
                      <span>توثيق النشاط التجاري</span>
                    </h2>
                    {identity.verificationType !== 'none' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFC500]/15 text-[#FFC500] border border-[#FFC500]/30 text-[11px] font-bold">
                        <VerifiedBadge type={identity.verificationType as any} size={13} />
                        <span>موثّق</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-zinc-900 text-[#71767B] border border-[#2F3336] text-[11px] font-bold">
                        غير موثّق
                      </span>
                    )}
                  </div>

                  {bizSubs.length > 0 && (
                    <div className="space-y-2 pt-1 border-t border-[#2F3336]/60">
                      {bizSubs.map((sub) => {
                        const st = statusBadge(sub.status, sub.end_date);
                        return (
                          <div key={sub.id} className="text-xs space-y-1">
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-white">{sub.subscription_plans?.name || 'اشتراك المنشأة'}</span>
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                            </div>
                            <div className="flex justify-between text-[#71767B]">
                              <span>البداية / الانتهاء:</span>
                              <span className="text-white">{fmtDate(sub.start_date || sub.created_at)} — {fmtDate(sub.end_date)}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate(`/premium?scope=business&businessId=${encodeURIComponent(identity.businessId || '')}&businessName=${encodeURIComponent(identity.name)}`)}
                    className="w-full py-2.5 rounded-xl bg-[#FFC500] text-black font-black text-xs hover:opacity-90 transition"
                  >
                    إدارة أو ترقية توثيق النشاط التجاري
                  </button>
                </section>

                {/* 2. اشتراكات الإعلانات النشطة والمنتهية */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <Megaphone size={16} className="text-[#FFC500]" />
                      <span>اشتراكات الإعلانات ({bizAdOrders.length + bizLegacyAds.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate(`/ads/subscribe?businessId=${encodeURIComponent(identity.businessId || '')}`)}
                      className="text-[11px] font-bold text-[#FFC500] hover:underline"
                    >
                      باقات الإعلانات
                    </button>
                  </div>

                  {bizAdOrders.length === 0 && bizLegacyAds.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] text-xs text-[#71767B]">
                      لا توجد اشتراكات إعلانات مسجلة لهذا النشاط التجاري.
                    </div>
                  ) : (
                    <>
                      {bizAdOrders.map((ord) => {
                        const st = statusBadge(ord.status, ord.ends_at);
                        const Icon = st.icon;
                        return (
                          <div key={ord.id} className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] space-y-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-white">{ord.package_name_snapshot}</span>
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.cls}`}>
                                <Icon size={12} />
                                {st.label}
                              </span>
                            </div>
                            <div className="flex justify-between text-[#71767B]">
                              <span>القسم:</span>
                              <span className="text-white">{ord.section_id}</span>
                            </div>
                            <div className="flex justify-between text-[#71767B]">
                              <span>البداية / الانتهاء:</span>
                              <span className="text-white">{fmtDate(ord.starts_at || ord.created_at)} — {fmtDate(ord.ends_at)}</span>
                            </div>
                          </div>
                        );
                      })}
                      {bizLegacyAds.map((ad) => {
                        const st = statusBadge(ad.status, ad.ends_at);
                        return (
                          <div key={ad.id} className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between text-xs">
                            <div>
                              <div className="font-bold text-white">{ad.title || 'إعلان منشأة'}</div>
                              <div className="text-[11px] text-[#71767B]">{fmtDate(ad.starts_at || ad.created_at)} — {fmtDate(ad.ends_at)}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </section>

                {/* 3. سجل مدفوعات النشاط التجاري */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <CreditCard size={16} className="text-[#FFC500]" />
                      <span>سجل المدفوعات التجارية ({bizPayments.length + bizAdOrders.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate(`/my-payments?scope=business&businessId=${encodeURIComponent(identity.businessId || '')}&businessName=${encodeURIComponent(identity.name)}`)}
                      className="text-[11px] font-bold text-[#FFC500] hover:underline"
                    >
                      التفاصيل
                    </button>
                  </div>
                  {bizPayments.length === 0 && bizAdOrders.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] text-xs text-[#71767B]">
                      لا توجد مدفوعات مسجلة لهذا النشاط التجاري.
                    </div>
                  ) : (
                    <>
                      {bizPayments.slice(0, 8).map((p) => {
                        const st = statusBadge(p.status);
                        return (
                          <div key={p.id} className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between text-xs">
                            <div>
                              <div className="font-black text-[#FFC500]">{p.amount} {p.currency}</div>
                              <div className="text-[11px] text-[#71767B] mt-0.5">{fmtDate(p.created_at)}</div>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                      {bizAdOrders.slice(0, 8).map((ord) => {
                        const st = statusBadge(ord.status, ord.ends_at);
                        return (
                          <div key={`pay-${ord.id}`} className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between text-xs">
                            <div>
                              <div className="font-black text-[#FFC500]">
                                {ord.is_free_order ? 'مجاني' : `${ord.final_price} ${ord.currency}`}
                              </div>
                              <div className="text-[11px] text-[#71767B] mt-0.5">{ord.package_name_snapshot} • {fmtDate(ord.created_at)}</div>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
};
