import React, { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowUp, BarChart3, CheckCircle2, Layers, LayoutTemplate,
  Plus, RefreshCw, ShieldCheck, Sliders, XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CampaignRealMetrics,
  fetchAdminCampaignOrders,
  fetchCampaignRealMetrics,
  fetchCategoriesWithPolicies,
  fetchHomeLayoutSections,
  fetchInventorySlots,
  fetchSlotAvailability,
  SlotAvailabilityInfo,
  swapHomeSectionsOrder,
  updateCampaignOrderStatus,
  updateHomeLayoutSection,
  upsertInventorySlot,
} from '../../../services/advertisingInventoryService';
import { upsertCategoryPolicy } from '../../../services/categoryPoliciesService';
import type { AdInventorySlot, HomeLayoutSection } from '../../../types/commercePhase2';

type InvTab = 'slots' | 'home_layout' | 'campaigns' | 'policies';

const ORDER_STATUS_AR: Record<string, string> = {
  draft: 'مسودة',
  pending_payment: 'بانتظار الدفع',
  pending_review: 'قيد المراجعة',
  approved: 'معتمد',
  active: 'نشط',
  rejected: 'مرفوض',
  expired: 'منتهي',
  cancelled: 'ملغي',
};

export const AdvertisingInventoryManager: React.FC = () => {
  const [tab, setTab] = useState<InvTab>('slots');
  const [slots, setSlots] = useState<AdInventorySlot[]>([]);
  const [availMap, setAvailMap] = useState<Record<string, SlotAvailabilityInfo>>({});
  const [homeSections, setHomeSections] = useState<HomeLayoutSection[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [metricsMap, setMetricsMap] = useState<Record<string, CampaignRealMetrics>>({});
  const [catPolicies, setCatPolicies] = useState<Array<{ category: any; policy: any }>>([]);
  const [loading, setLoading] = useState(true);

  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newScope, setNewScope] = useState('home');
  const [newPos, setNewPos] = useState('slot_1');
  const [newDim, setNewDim] = useState('1200×320');
  const [newCap, setNewCap] = useState(4);
  const [newPriceYer, setNewPriceYer] = useState(50000);
  const [newExclusive, setNewExclusive] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sList, hList, oList, cpList] = await Promise.all([
        fetchInventorySlots(true),
        fetchHomeLayoutSections(false),
        fetchAdminCampaignOrders(50),
        fetchCategoriesWithPolicies(),
      ]);
      setSlots(sList);
      setHomeSections(hList);
      setOrders(oList);
      setCatPolicies(cpList);

      const avPairs = await Promise.all(
        sList.map(async (s) => [s.id, await fetchSlotAvailability(s.id)] as const)
      );
      const nextAv: Record<string, SlotAvailabilityInfo> = {};
      avPairs.forEach(([id, info]) => {
        if (info) nextAv[id] = info;
      });
      setAvailMap(nextAv);
    } catch (err: any) {
      toast.error(err?.message || 'تعذر تحميل بيانات المخزون الإعلاني');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) {
      toast.error('أدخل رمز المساحة واسمها');
      return;
    }
    try {
      await upsertInventorySlot({
        code: newCode,
        name_ar: newName,
        page_scope: newScope,
        position_key: newPos,
        dimensions_label: newDim,
        max_concurrent_ads: newCap,
        base_price_yer: newPriceYer,
        is_exclusive: newExclusive,
        allow_rotation: !newExclusive,
      });
      setNewCode('');
      setNewName('');
      toast.success('تمت إضافة المساحة الإعلانية');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ المساحة');
    }
  };

  const handleLoadOrderMetrics = async (orderId: string) => {
    try {
      const m = await fetchCampaignRealMetrics(orderId);
      setMetricsMap((prev) => ({ ...prev, [orderId]: m }));
    } catch (err: any) {
      toast.error(err?.message || 'تعذر جلب قياس الأداء');
    }
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden bg-slate-50 p-3 sm:p-6 space-y-5 text-right text-slate-900" dir="rtl">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0">
            <Layers className="w-6 h-6" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-900">إدارة المساحات الإعلانية والصفحة الاستثمارية</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              إدارة مخزون المساحات، ترتيب أقسام الرئيسية، مراجعة الحملات وتقارير الأداء الحقيقية، وسياسات التصنيفات.
            </p>
          </div>
        </div>
        <button
          onClick={loadAll}
          className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>تحديث</span>
        </button>
      </div>

      {/* التبويبات */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        {[
          { id: 'slots', label: '1. مخزون المساحات', icon: Layers },
          { id: 'home_layout', label: '2. هيكلة الرئيسية', icon: LayoutTemplate },
          { id: 'campaigns', label: '3. الحملات والتقارير', icon: BarChart3 },
          { id: 'policies', label: '4. سياسات التصنيفات', icon: Sliders },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as InvTab)}
              className={`px-3.5 py-2.5 rounded-full text-xs font-bold border flex items-center justify-center gap-1.5 transition ${
                tab === t.id
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-red-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">جارٍ التحميل...</div>
      ) : tab === 'slots' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateSlot} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-red-600" />
              <span>إضافة مساحة إعلانية جديدة</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="الرمز الفريد (مثل home_city_promo)" className="p-2.5 rounded-xl border border-slate-200" />
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="اسم المساحة بالعربية" className="p-2.5 rounded-xl border border-slate-200" />
              <select value={newScope} onChange={(e) => setNewScope(e.target.value)} className="p-2.5 rounded-xl border border-slate-200 bg-white">
                <option value="home">الصفحة الرئيسية</option>
                <option value="market">السوق المركزي</option>
                <option value="offers">صفحة العروض</option>
                <option value="phones">سوق الهواتف</option>
                <option value="energy">سوق الطاقة</option>
                <option value="cars">سوق السيارات</option>
                <option value="factories">دليل المصانع</option>
                <option value="transport">دليل النقل</option>
                <option value="wedding_guide">دليل الأعراس</option>
              </select>
              <input value={newPos} onChange={(e) => setNewPos(e.target.value)} placeholder="الموضع (مثل slot_1)" className="p-2.5 rounded-xl border border-slate-200" />
              <input value={newDim} onChange={(e) => setNewDim(e.target.value)} placeholder="الأبعاد (مثل 1200×320)" className="p-2.5 rounded-xl border border-slate-200" />
              <input type="number" min={1} value={newCap} onChange={(e) => setNewCap(Number(e.target.value) || 1)} placeholder="السعة القصوى" className="p-2.5 rounded-xl border border-slate-200" />
              <input type="number" min={0} value={newPriceYer} onChange={(e) => setNewPriceYer(Number(e.target.value) || 0)} placeholder="السعر الافتراضي (YER)" className="p-2.5 rounded-xl border border-slate-200" />
              <label className="flex items-center gap-2 font-bold p-2">
                <input type="checkbox" className="accent-red-600" checked={newExclusive} onChange={(e) => setNewExclusive(e.target.checked)} />
                <span>مساحة حصرية</span>
              </label>
              <button type="submit" className="px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold">
                حفظ المساحة
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {slots.map((s) => {
              const av = availMap[s.id];
              return (
                <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{s.name_ar}</h3>
                      <p className="text-[11px] text-slate-500">{s.page_scope} • {s.dimensions_label} • {s.is_exclusive ? 'حصري' : 'متناوب'}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await upsertInventorySlot({ ...s, is_active: !s.is_active });
                        void loadAll();
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                        s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s.is_active ? 'مفعّل' : 'موقوف'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <span className="font-bold text-red-600">{Number(s.base_price_yer).toLocaleString()} ر.ي / {s.default_duration_days} يوم</span>
                    <span className="text-slate-600">
                      المشغول: <b>{av?.active_bookings ?? 0}</b> / {s.max_concurrent_ads} • المتاح: <b className="text-emerald-600">{av?.available_spots ?? s.max_concurrent_ads}</b>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === 'home_layout' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <h2 className="text-sm font-black text-slate-900 mb-2">أقسام الصفحة الرئيسية الاستثمارية (الترتيب والتفعيل وعدد البطاقات)</h2>
          {homeSections.map((sec, idx) => (
            <div key={sec.id} className="p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-red-50 text-red-600 text-xs font-black flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="text-xs sm:text-sm font-black text-slate-900">{sec.title_ar}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">{sec.subtitle_ar}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1">
                  <span>الحد:</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    defaultValue={sec.max_items}
                    onBlur={async (e) => {
                      const val = Math.max(1, Math.min(24, Number(e.target.value) || 6));
                      if (val !== sec.max_items) {
                        await updateHomeLayoutSection(sec.id, { max_items: val });
                        toast.success('تم تحديث عدد البطاقات');
                      }
                    }}
                    className="w-14 p-1 rounded-lg border border-slate-200 text-center"
                  />
                </label>
                <button
                  disabled={idx === 0}
                  onClick={async () => {
                    await swapHomeSectionsOrder(sec, homeSections[idx - 1]);
                    void loadAll();
                  }}
                  className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-30"
                  title="أعلى"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={idx === homeSections.length - 1}
                  onClick={async () => {
                    await swapHomeSectionsOrder(sec, homeSections[idx + 1]);
                    void loadAll();
                  }}
                  className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-30"
                  title="أسفل"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={async () => {
                    await updateHomeLayoutSection(sec.id, { is_enabled: !sec.is_enabled });
                    void loadAll();
                  }}
                  className={`px-3 py-1 rounded-full font-bold ${
                    sec.is_enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {sec.is_enabled ? 'ظاهر' : 'مخفي'}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'campaigns' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-black text-slate-900">طلبات الحملات الإعلانية وتقارير الأداء الحقيقية</h2>
          {orders.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">لا توجد حملات مسجلة بعد.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.map((ord) => {
                const m = metricsMap[ord.id];
                return (
                  <div key={ord.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-slate-900">
                          {ord.campaign_title || ord.package_name_snapshot} • {ord.section_id} ({ord.slot_key})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          الحالة: <b>{ORDER_STATUS_AR[ord.status] || ord.status}</b> • المبلغ: {Number(ord.final_price || 0).toLocaleString()} {ord.currency}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {(ord.status === 'pending_review' || ord.status === 'pending_payment' || ord.status === 'approved') && (
                          <button
                            onClick={async () => {
                              await updateCampaignOrderStatus(ord.id, 'active');
                              toast.success('تم اعتماد وتفعيل الحملة');
                              void loadAll();
                            }}
                            className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>اعتماد وتفعيل</span>
                          </button>
                        )}
                        {ord.status === 'active' && (
                          <button
                            onClick={async () => {
                              await updateCampaignOrderStatus(ord.id, 'cancelled');
                              toast.success('تم إيقاف الحملة');
                              void loadAll();
                            }}
                            className="px-3 py-1 rounded-full bg-red-50 text-red-600 font-bold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>إيقاف</span>
                          </button>
                        )}
                        <button
                          onClick={() => handleLoadOrderMetrics(ord.id)}
                          className="px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>تقرير الأداء الفعلي</span>
                        </button>
                      </div>
                    </div>
                    {m && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-slate-50 p-2.5 rounded-xl text-[11px] font-bold">
                        <span>الظهور: {m.impressions}</span>
                        <span>النقرات: {m.clicks}</span>
                        <span>فتح المنشأة: {m.business_opens}</span>
                        <span>فتح المنتج: {m.product_opens}</span>
                        <span>نقرات التواصل: {m.contact_clicks}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900 mb-2">
            <ShieldCheck className="w-4 h-4 text-red-600" />
            <span>سياسات التصنيفات (تحديد الوحدات المتاحة لكل تصنيف)</span>
          </div>
          {catPolicies.map(({ category, policy }) => (
            <div key={category.id} className="p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-black text-slate-900">{category.name || category.name_ar}</p>
                <p className="text-[11px] text-slate-500">{category.slug}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {[
                  ['supports_products', 'منتجات'],
                  ['supports_services', 'خدمات'],
                  ['supports_offers', 'عروض'],
                  ['supports_bookings', 'حجوزات'],
                  ['supports_routes', 'مسارات نقل'],
                ].map(([field, label]) => {
                  const active = Boolean(policy?.[field]);
                  return (
                    <label key={field} className="flex items-center gap-1 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-red-600"
                        checked={active}
                        onChange={async (e) => {
                          await upsertCategoryPolicy(category.id, { [field]: e.target.checked } as any);
                          toast.success('تم تحديث السياسة');
                          void loadAll();
                        }}
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
