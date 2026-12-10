import {
  sendSubscriptionNotification } from '../../../../utils/notifySubscription';
import React,
  { useEffect,
  useMemo,
  useState } from 'react';
import {
  Megaphone,
  CheckCircle2,
  XCircle,
  PauseCircle,
  CalendarClock,
  Eye,
  AlertTriangle,
  RefreshCw,
  Search,
  DollarSign,
  Gift,
  Sparkles,
  X,
  Trash2,
  Pencil,
  Save,
} from 'lucide-react';
import {
  adSubscriptionsService,
  AdOrderStatus,
  AdProductType,
  AdSubscriptionOrder,
} from '../../../../services/adSubscriptionsService';
import {
  getDynamicMarketSections,
  getDynamicSectionLabel,
} from '../../../../utils/adGeneratorEngine';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  type CommunitySection,
} from '../../../../services/sectionsService';
import { supabase } from '../../../../lib/supabase';
import { AdminSelect } from '../../../../components/admin/accounts-pages/AndroidAdminKit';

const TYPE_LABELS: Record<AdProductType, string> = {
  phone_feed: 'باقة إعلانات سوق',
  sponsor: 'إعلان راعي',
  banner: 'إعلان بانر',
};

const SLOT_AR_LABELS: Record<string, string> = {
  header_sponsor: 'رأس القسم (إعلان الراعي)',
  slot_1: 'الوحدة الأولى (أعلى القسم)',
  slot_2: 'الوحدة الثانية (وسط أو أسفل)',
  all: 'إعلانات السوق',
};

const currencyAr = (c?: string) => (c === 'USD' ? '$' : c === 'SAR' ? 'ر.س' : 'ر.ي');

const STATUS_BADGE: Record<AdOrderStatus, { label: string; cls: string }> = {
  draft: { label: 'مسودة', cls: 'bg-zinc-900 text-zinc-300 border border-[#2F3336]' },
  pending_payment: { label: 'بانتظار الدفع', cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/30' },
  pending_review: { label: 'بانتظار المراجعة', cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/30' },
  approved: { label: 'مقبول / موقوف', cls: 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30' },
  active: { label: 'نشط الآن', cls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' },
  rejected: { label: 'مرفوض', cls: 'bg-rose-500/15 text-rose-300 border border-rose-500/30' },
  expired: { label: 'منتهي', cls: 'bg-zinc-900 text-zinc-400 border border-[#2F3336]' },
  cancelled: { label: 'ملغي', cls: 'bg-zinc-950 text-zinc-500 border border-[#2F3336]' },
};

interface AdsManagerTabProps {
  initialOrderId?: string | null;
}

export const AdsManagerTab: React.FC<AdsManagerTabProps> = ({ initialOrderId }) => {
  const [orders, setOrders] = useState<AdSubscriptionOrder[]>([]);
  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | AdProductType>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AdOrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<AdSubscriptionOrder | null>(null);
  const [resolvedProofUrl, setResolvedProofUrl] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const marketSections = useMemo(() => getDynamicMarketSections(sections), [sections]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      fetchCommunitySections().then(setSections).catch(() => {});
      const list = await adSubscriptionsService.adminGetAllOrders();
      setOrders(list);
    } catch (err: any) {
      showToast(err?.message || 'تعذر تحميل الاشتراكات الإعلانية', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    if (!initialOrderId || orders.length === 0) return;
    const target = orders.find((o) => o.id === initialOrderId);
    if (target) {
      setSelectedOrder(target);
      setAdminNotes(target.admin_notes || '');
      setCustomEndDate(target.ends_at ? target.ends_at.slice(0, 10) : '');
    }
  }, [initialOrderId, orders]);

  useEffect(() => {
    if (!selectedOrder?.payment_proof_url) {
      setResolvedProofUrl(null);
      return;
    }
    adSubscriptionsService
      .resolveProofUrl(selectedOrder.payment_proof_url)
      .then(setResolvedProofUrl)
      .catch(() => setResolvedProofUrl(null));
  }, [selectedOrder?.id, selectedOrder?.payment_proof_url]);

  const stats = useMemo(() => {
    const total = orders.length;
    const paid = orders.filter((o) => !o.is_free_order && o.final_price > 0).length;
    const free = orders.filter((o) => o.is_free_order || o.final_price === 0).length;
    const active = orders.filter((o) => o.status === 'active').length;
    const pendingReview = orders.filter((o) => o.status === 'pending_review').length;
    const revenueYer = orders
      .filter((o) => o.currency === 'YER' && ['active', 'approved', 'expired'].includes(o.status))
      .reduce((acc, o) => acc + Number(o.final_price || 0), 0);
    const revenueUsd = orders
      .filter((o) => o.currency === 'USD' && ['active', 'approved', 'expired'].includes(o.status))
      .reduce((acc, o) => acc + Number(o.final_price || 0), 0);

    const pkgCounts = new Map<string, number>();
    for (const o of orders) {
      pkgCounts.set(o.package_name_snapshot, (pkgCounts.get(o.package_name_snapshot) || 0) + 1);
    }
    let topPackage = '—';
    let topCount = 0;
    pkgCounts.forEach((cnt, name) => {
      if (cnt > topCount) {
        topCount = cnt;
        topPackage = name;
      }
    });

    const reservedSlots = orders.filter(
      (o) => o.ad_type !== 'phone_feed' && o.status === 'active'
    ).length;

    return { total, paid, free, active, pendingReview, revenueYer, revenueUsd, topPackage, reservedSlots };
  }, [orders]);

  const conflictOrderIds = useMemo(() => {
    const ids = new Set<string>();
    const activeSlots = orders.filter(
      (o) =>
        o.ad_type !== 'phone_feed' &&
        ['active', 'approved', 'pending_review'].includes(o.status)
    );
    for (let i = 0; i < activeSlots.length; i++) {
      for (let j = i + 1; j < activeSlots.length; j++) {
        const a = activeSlots[i];
        const b = activeSlots[j];
        if (a.ad_type !== b.ad_type) continue;
        const sameSec = a.section_id === b.section_id || a.section_id === 'all' || b.section_id === 'all';
        const sameSlot =
          a.ad_type === 'sponsor' || a.slot_key === b.slot_key || a.slot_key === 'all' || b.slot_key === 'all';
        if (sameSec && sameSlot) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (typeFilter !== 'all' && o.ad_type !== typeFilter) return false;
      if (sectionFilter !== 'all' && o.section_id !== sectionFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.user_name || ''} ${o.business_name || ''} ${o.package_name_snapshot} ${o.payment_reference || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, typeFilter, sectionFilter, statusFilter, searchQuery]);

  const runAction = async (
    order: AdSubscriptionOrder,
    action: 'approve_activate' | 'approve_only' | 'reject' | 'pause' | 'cancel' | 'extend'
  ) => {
    if (action === 'extend' && !customEndDate) {
      showToast('اختر تاريخ الانتهاء الجديد أولاً', 'error');
      return;
    }
    setBusyId(order.id);
    try {
      const updatedOrd = await adSubscriptionsService.adminReviewOrder(
        order.id,
        action,
        adminNotes || undefined,
        action === 'extend' ? new Date(customEndDate).toISOString() : undefined
      );
      if (action === 'approve_activate' && (order.ad_type === 'sponsor' || order.ad_type === 'banner')) {
        const pubId = updatedOrd?.published_ad_id || order.published_ad_id || `ad_sub_${order.id.replace(/-/g, '')}`;
        const p = order.ad_payload || {};
        const { data: existingPub } = await supabase.from('published_ads').select('data').eq('id', pubId).maybeSingle();
        if (existingPub?.data) {
          const mergedData = {
            ...existingPub.data,
            headline: p.headline || p.title || existingPub.data.headline || '',
            title: p.title || p.headline || existingPub.data.title || '',
            description: p.description || existingPub.data.description || '',
            logoUrl: p.logoUrl || existingPub.data.logoUrl || '',
            actionType: p.actionType || (String(p.linkUrl || '').includes('wa.me') ? 'whatsapp' : 'link'),
            whatsappPhone: p.whatsappPhone || '',
            callPhone: p.callPhone || '',
            targetUrl: p.targetUrl || p.linkUrl || existingPub.data.linkUrl || '',
            linkUrl: p.linkUrl || p.targetUrl || existingPub.data.linkUrl || '',
            ctaText: p.ctaText || existingPub.data.ctaText || 'تواصل',
            showButton: p.showButton !== false && Boolean(p.ctaText || p.linkUrl || p.targetUrl),
            showHeadline: p.showHeadline !== undefined ? Boolean(p.showHeadline) : Boolean(p.headline || p.title),
            showDescription: p.showDescription !== undefined ? Boolean(p.showDescription) : Boolean(p.description),
            showTag: order.ad_type === 'sponsor' ? p.showTag !== false : false,
            showName: order.ad_type === 'sponsor' ? p.showName !== false : false,
            showPromoText: order.ad_type === 'sponsor' ? p.showPromoText !== false && Boolean(p.headline || p.title) : false,
            showLogo: order.ad_type === 'sponsor' ? p.showLogo !== false && Boolean(p.logoUrl) : false,
            showAdInfo: true,
            btnBgColor: p.btnBgColor || (order.ad_type === 'sponsor' ? '#16A34A' : '#FFFFFF'),
            btnTextColor: p.btnTextColor || (order.ad_type === 'sponsor' ? '#FFFFFF' : '#000000'),
            styles: {
              ...(existingPub.data.styles || {}),
              ...(p.styles || {}),
              showTag: order.ad_type === 'sponsor' ? p.showTag !== false : false,
              showButton: p.showButton !== false && Boolean(p.ctaText || p.linkUrl || p.targetUrl),
              showLogo: order.ad_type === 'sponsor' ? p.showLogo !== false && Boolean(p.logoUrl) : false,
              showName: order.ad_type === 'sponsor' ? p.showName !== false : false,
              showPromoText: order.ad_type === 'sponsor' ? p.showPromoText !== false && Boolean(p.headline || p.title) : false,
              showAdInfo: true,
              btnBgColor: p.btnBgColor || (order.ad_type === 'sponsor' ? '#16A34A' : '#FFFFFF'),
              btnTextColor: p.btnTextColor || (order.ad_type === 'sponsor' ? '#FFFFFF' : '#000000'),
            },
          };
          await supabase.from('published_ads').update({ data: mergedData, updated_at: new Date().toISOString() }).eq('id', pubId);
        }
      }
      if (action === 'approve_activate' || action === 'approve_only') {
        await sendSubscriptionNotification({
          userId: order.user_id,
          scope: order.business_id ? 'business' : 'account',
          businessId: order.business_id,
          entityName: order.business_name || order.user_name,
          serviceName: order.package_name_snapshot,
          status: 'approved',
        });
      } else if (action === 'reject') {
        await sendSubscriptionNotification({
          userId: order.user_id,
          scope: order.business_id ? 'business' : 'account',
          businessId: order.business_id,
          entityName: order.business_name || order.user_name,
          serviceName: order.package_name_snapshot,
          status: 'rejected',
          reason: adminNotes || null,
        });
      }
      showToast('تم تنفيذ الإجراء وتحديث الحالة بنجاح');
      setSelectedOrder(null);
      setAdminNotes('');
      setCustomEndDate('');
      loadOrders();
    } catch (err: any) {
      showToast(err?.message || 'فشل تنفيذ الإجراء', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const [editMode, setEditMode] = useState(false);
  const [editAdv, setEditAdv] = useState('');
  const [editTtl, setEditTtl] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLink, setEditLink] = useState('');
  const [editCta, setEditCta] = useState('');

  const handleDeleteOrder = async (orderId: string) => {
    try {
      setBusyId(orderId);
      await adSubscriptionsService.adminDeleteOrder(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      if (selectedOrder?.id === orderId) setSelectedOrder(null);
      showToast('تم حذف الطلب نهائياً.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'تعذر حذف الطلب', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExpiredRejected = async () => {
    try {
      const count = await adSubscriptionsService.adminDeleteExpiredAndRejectedOrders();
      showToast(count > 0 ? `تم حذف ${count} طلب منتهٍ/مرفوض.` : 'لا توجد طلبات منتهية أو مرفوضة للحذف.', 'success');
      await loadOrders();
    } catch (err: any) {
      showToast(err?.message || 'تعذر الحذف الجماعي', 'error');
    }
  };

  const handleSaveOrderEdit = async () => {
    if (!selectedOrder) return;
    try {
      setBusyId(selectedOrder.id);
      const nextPayload = {
        ...(selectedOrder.ad_payload || {}),
        advertiserName: editAdv.trim(),
        title: editTtl.trim(),
        description: editDesc.trim(),
        linkUrl: editLink.trim(),
        ctaText: editCta.trim(),
      };
      const updated = await adSubscriptionsService.adminUpdateOrder(selectedOrder.id, { ad_payload: nextPayload });
      setOrders((prev) => prev.map((o) => (o.id === selectedOrder.id ? { ...o, ad_payload: updated.ad_payload } : o)));
      setSelectedOrder({ ...selectedOrder, ad_payload: updated.ad_payload });
      setEditMode(false);
      showToast('تم حفظ تعديلات الإعلان بنجاح.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'تعذر حفظ التعديلات', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExpireElapsed = async () => {
    try {
      const cnt = await adSubscriptionsService.adminExpireElapsed();
      showToast(`تم فحص الاشتراكات وإغلاق ${cnt} اشتراكاً منتهياً`);
      loadOrders();
    } catch (err: any) {
      showToast(err?.message || 'تعذر تحديث المنتهية', 'error');
    }
  };

  return (
    <div className="space-y-5 text-white" dir="rtl">
      {toast && (
        <div
          className={`fixed top-4 left-4 right-4 md:left-auto md:right-4 md:w-96 z-[250] p-3.5 rounded-xl text-xs font-bold shadow-2xl border ${
            toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/95 border-rose-500/40 text-rose-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-white" />
            <span>إدارة الاشتراكات الإعلانية والحجوزات</span>
          </h2>
          <p className="text-xs text-[#71767B] mt-0.5">
            مراجعة الطلبات وإيصالات الدفع، تفعيل إعلانات المنشورات والراعي والبانر، ومتابعة الإيرادات.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExpireElapsed}
            className="px-4 py-2 rounded-full bg-white hover:bg-zinc-200 text-xs font-black text-black flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث الاشتراكات المنتهية</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteExpiredRejected}
            className="px-4 py-2 rounded-full bg-rose-500/15 border border-rose-500/30 hover:bg-rose-600 hover:text-white text-xs font-bold text-rose-300 flex items-center gap-1.5 cursor-pointer transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف المنتهية والمرفوضة</span>
          </button>
        </div>
      </div>

      {/* لوحة التقارير والإيرادات */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B]">إجمالي الطلبات</p>
          <p className="text-xl font-black text-white mt-0.5">{stats.total}</p>
        </div>
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B]">بانتظار المراجعة</p>
          <p className="text-xl font-black text-sky-400 mt-0.5">{stats.pendingReview}</p>
        </div>
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B]">إعلانات نشطة</p>
          <p className="text-xl font-black text-emerald-400 mt-0.5">{stats.active}</p>
        </div>
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B] flex items-center gap-1">
            <Gift className="w-3 h-3 text-emerald-400" /> مدفوعة / مجانية
          </p>
          <p className="text-base font-black text-white mt-0.5">
            {stats.paid} <span className="text-zinc-500 text-xs">/</span>{' '}
            <span className="text-emerald-400">{stats.free}</span>
          </p>
        </div>
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B] flex items-center gap-1">
            <DollarSign className="w-3 h-3 text-white" /> الإيرادات
          </p>
          <p className="text-sm font-black text-white mt-0.5" dir="ltr">
            {stats.revenueYer.toLocaleString()} YER
          </p>
          {stats.revenueUsd > 0 && (
            <p className="text-[10px] text-[#71767B]" dir="ltr">${stats.revenueUsd}</p>
          )}
        </div>
        <div className="p-3 rounded-xl bg-black border border-[#2F3336]">
          <p className="text-[10px] text-[#71767B] flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-white" /> الأكثر طلباً
          </p>
          <p className="text-xs font-black text-white mt-1 truncate">{stats.topPackage}</p>
          <p className="text-[10px] text-[#71767B]">مساحات محجوزة: {stats.reservedSlots}</p>
        </div>
      </div>

      {/* الفلاتر عبر AdminSelect */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[#71767B] absolute right-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالمعلن أو المرجع أو الباقة..."
            className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded pr-9 pl-3 text-xs text-white outline-none caret-white"
          />
        </div>

        <AdminSelect
          title="نوع الإعلان"
          value={typeFilter}
          onChange={(v) => setTypeFilter(v as any)}
          options={[
            { value: 'all', label: 'كل الأنواع' },
            { value: 'phone_feed', label: 'إعلانات المنشورات' },
            { value: 'sponsor', label: 'إعلانات الرعاة' },
            { value: 'banner', label: 'إعلانات البانر' },
          ]}
        />

        <AdminSelect
          title="القسم"
          value={sectionFilter}
          onChange={setSectionFilter}
          options={[
            { value: 'all', label: 'كل الأقسام' },
            ...marketSections.map((s) => ({ value: s.id, label: s.label })),
          ]}
        />

        <AdminSelect
          title="الحالة"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as any)}
          options={[
            { value: 'all', label: 'كل الحالات' },
            ...Object.entries(STATUS_BADGE).map(([k, v]) => ({ value: k, label: v.label })),
          ]}
        />
      </div>

      {/* قائمة الطلبات */}
      {loading ? (
        <div className="py-12 text-center text-[#71767B] text-xs bg-black border border-[#2F3336] rounded-xl">
          جاري تحميل الطلبات...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="py-12 text-center text-[#71767B] text-xs bg-black border border-[#2F3336] rounded-2xl">
          لا توجد اشتراكات إعلانية مطابقة للتصفية الحالية.
        </div>
      ) : (
        <div className="bg-black border-t border-b border-[#2F3336]/60 divide-y divide-[#2F3336]/60">
          {filteredOrders.map((order) => {
            const st = STATUS_BADGE[order.status] || STATUS_BADGE.pending_review;
            const hasConflict = conflictOrderIds.has(order.id);
            return (
              <div
                key={order.id}
                className="py-4 px-2 space-y-3 hover:bg-white/[0.015] transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-black text-[11px] font-black">
                      {TYPE_LABELS[order.ad_type]}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                    {order.is_free_order && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                        مجاني
                      </span>
                    )}
                    {hasConflict && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> تداخل مساحة/فترة
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-[#71767B]">
                    {new Date(order.created_at).toLocaleString('ar-YE')}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-[#71767B]">صاحب الطلب والمنشأة</p>
                    <div className="flex items-center gap-2 mt-1">
                      {order.user_avatar ? (
                        <img src={order.user_avatar} alt="" className="w-7 h-7 rounded-full object-cover border border-[#2F3336] shrink-0" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-[#16181C] border border-[#2F3336] flex items-center justify-center text-[10px] font-black text-white shrink-0">
                          {(order.user_name || 'م').charAt(0)}
                        </div>
                      )}
                      <p className="font-bold text-white truncate">
                        {order.user_name}
                        {order.business_name ? ` · ${order.business_name}` : ''}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#71767B]">
                      السوق/القسم: {getDynamicSectionLabel(order.section_id, sections)} · الموضع: {SLOT_AR_LABELS[order.slot_key] || order.slot_key}
                    </p>
                  </div>

                  <div>
                    <p className="text-[#71767B]">الباقة والتسعير</p>
                    <p className="font-bold text-white mt-0.5">
                      {order.package_name_snapshot} ({order.duration_days} يوم)
                    </p>
                    <p className="text-[11px] text-white font-bold">
                      {order.is_free_order
                        ? 'مجاني (0)'
                        : `${order.final_price.toLocaleString('en-US')} ${currencyAr(order.currency)}`}
                      {order.discount_amount > 0 ? ` (خصم ${order.discount_amount})` : ''}
                    </p>
                    {order.ad_type === 'phone_feed' && (
                      <p className="text-[11px] text-zinc-400">
                        الرصيد المتبقي: {order.remaining_posts}/{order.post_quota} منشور · إبراز:{' '}
                        {order.remaining_highlights}/{order.highlight_quota}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-[#71767B]">الدفع والصلاحية</p>
                    <p className="text-white mt-0.5">
                      {order.is_free_order
                        ? 'لا يتطلب إيصال تحويل'
                        : `${order.payment_method_name || 'دفع يدوي'} · مرجع: ${order.payment_reference || '—'}`}
                    </p>
                    {order.ends_at && (
                      <p className="text-[11px] text-[#71767B]">
                        ينتهي: {new Date(order.ends_at).toLocaleDateString('ar-YE')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#2F3336]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrder(order);
                      setEditMode(false);
                      setEditAdv(order.ad_payload?.advertiserName || order.business_name || '');
                      setEditTtl(order.ad_payload?.title || '');
                      setEditDesc(order.ad_payload?.description || '');
                      setEditLink(order.ad_payload?.linkUrl || '');
                      setEditCta(order.ad_payload?.ctaText || '');
                      setAdminNotes(order.admin_notes || '');
                      setCustomEndDate(order.ends_at ? order.ends_at.slice(0, 10) : '');
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-xs font-black text-black flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>معاينة الإعلان والإيصال والإجراءات</span>
                  </button>

                  {order.status !== 'active' && order.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => runAction(order, 'approve_activate')}
                      className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>اعتماد وتفعيل</span>
                    </button>
                  )}

                  {order.status === 'active' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => runAction(order, 'pause')}
                      className="px-3.5 py-1.5 rounded-full bg-black border border-[#2F3336] hover:border-white text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>إيقاف مؤقت</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleDeleteOrder(order.id)}
                    className="px-3.5 py-1.5 rounded-full bg-rose-600/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* مودال معاينة الإعلان والإيصال وإجراءات الإدارة */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-black border border-[#2F3336] rounded-2xl p-5 space-y-4 text-xs"
            dir="rtl"
          >
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-3">
              <h3 className="text-sm font-black text-white">
                تفاصيل الطلب: {selectedOrder.package_name_snapshot}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-8 h-8 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2">
              <p className="font-bold text-white">معاينة محتوى الإعلان</p>
              {selectedOrder.ad_payload?.mediaUrl && (
                <img
                  src={selectedOrder.ad_payload.mediaUrl}
                  alt="معاينة الإعلان"
                  className="w-full max-h-48 object-contain rounded-xl border border-[#2F3336] bg-black"
                />
              )}
              <div className="space-y-1 text-zinc-300">
                {selectedOrder.ad_payload?.advertiserName && (
                  <p>المعلن / الراعي: <strong>{selectedOrder.ad_payload.advertiserName}</strong></p>
                )}
                {selectedOrder.ad_payload?.title && (
                  <p>العنوان: <strong>{selectedOrder.ad_payload.title}</strong></p>
                )}
                {selectedOrder.ad_payload?.sponsorTag && (
                  <p>وسم الرعاية: <strong>{selectedOrder.ad_payload.sponsorTag}</strong></p>
                )}
                {selectedOrder.ad_payload?.description && (
                  <p>الوصف: {selectedOrder.ad_payload.description}</p>
                )}
                {selectedOrder.ad_payload?.linkUrl && (
                  <p dir="ltr" className="text-sky-400 truncate">
                    {selectedOrder.ad_payload.linkUrl}
                  </p>
                )}
              </div>
            </div>

            {!selectedOrder.is_free_order && (
              <div className="p-3.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2">
                <p className="font-bold text-white">بيانات الدفع والإيصال</p>
                <p>الطريقة: {selectedOrder.payment_method_name || '—'}</p>
                <p dir="ltr">المرجع: {selectedOrder.payment_reference || 'لم يُدخل بعد'}</p>
                {resolvedProofUrl ? (
                  <a href={resolvedProofUrl} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={resolvedProofUrl}
                      alt="إيصال التحويل"
                      className="w-full max-h-56 object-contain rounded-xl border border-[#2F3336]"
                    />
                  </a>
                ) : (
                  <p className="text-[#71767B]">لم يتم رفع صورة سند تحويل.</p>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-[#71767B] block mb-1">ملاحظات الإدارة (تظهر للمعلن عند الرفض)</label>
                <textarea
                  rows={2}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="w-full bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-xl p-2.5 text-white resize-none outline-none"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="text-[#71767B] block mb-1">تعديل/تمديد تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full h-10 bg-[#0B0B0B] border border-[#2F3336] focus:border-white rounded-xl px-3 text-white outline-none"
                    dir="ltr"
                  />
                </div>
                <button
                  type="button"
                  disabled={busyId === selectedOrder.id}
                  onClick={() => runAction(selectedOrder, 'extend')}
                  className="h-10 px-4 rounded-full bg-white hover:bg-zinc-200 text-black font-black flex items-center gap-1 cursor-pointer transition"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>تمديد</span>
                </button>
              </div>
            </div>

            {editMode && (
              <div className="p-3 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-2.5 text-xs">
                <p className="font-black text-white">تعديل محتوى إعلان العميل</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={editAdv} onChange={(e) => setEditAdv(e.target.value)} placeholder="اسم المعلن" className="h-9 px-2.5 rounded bg-black border border-[#2F3336] text-white" />
                  <input value={editTtl} onChange={(e) => setEditTtl(e.target.value)} placeholder="عنوان الإعلان" className="h-9 px-2.5 rounded bg-black border border-[#2F3336] text-white" />
                  <input dir="ltr" value={editLink} onChange={(e) => setEditLink(e.target.value)} placeholder="الرابط أو رقم الواتساب" className="h-9 px-2.5 rounded bg-black border border-[#2F3336] text-white" />
                  <input value={editCta} onChange={(e) => setEditCta(e.target.value)} placeholder="نص الزر" className="h-9 px-2.5 rounded bg-black border border-[#2F3336] text-white" />
                </div>
                <textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="الوصف" className="w-full p-2.5 rounded bg-black border border-[#2F3336] text-white resize-none" />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditMode(false)} className="px-3 py-1.5 rounded-full bg-black border border-[#2F3336] text-zinc-300 cursor-pointer">إلغاء</button>
                  <button type="button" disabled={busyId === selectedOrder.id} onClick={handleSaveOrderEdit} className="px-4 py-1.5 rounded-full bg-white text-black font-black flex items-center gap-1 cursor-pointer"><Save className="w-3.5 h-3.5" /><span>حفظ</span></button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-[#2F3336]">
              <button
                type="button"
                disabled={busyId === selectedOrder.id}
                onClick={() => runAction(selectedOrder, 'approve_activate')}
                className="py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black flex items-center justify-center gap-1 cursor-pointer transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>اعتماد وتفعيل</span>
              </button>
              <button
                type="button"
                disabled={busyId === selectedOrder.id}
                onClick={() => runAction(selectedOrder, 'pause')}
                className="py-2.5 rounded-full bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white font-bold cursor-pointer"
              >
                إيقاف مؤقت
              </button>
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className="py-2.5 rounded-full bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل</span>
              </button>
              <button
                type="button"
                disabled={busyId === selectedOrder.id}
                onClick={() => runAction(selectedOrder, 'reject')}
                className="py-2.5 rounded-full bg-rose-600/20 text-rose-300 border border-rose-500/30 font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>رفض</span>
              </button>
              <button
                type="button"
                disabled={busyId === selectedOrder.id}
                onClick={() => handleDeleteOrder(selectedOrder.id)}
                className="py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف نهائي</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
