import React, { useEffect, useState } from 'react';
import { Briefcase, Factory, MapPin, Plus, Route, Save, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  BusinessServiceItem,
  CategoryServiceTemplate,
  deleteBusinessService,
  deleteTransportRoute,
  fetchBusinessServices,
  fetchCategoryServiceTemplates,
  fetchTransportRoutes,
  updateBusinessCommercialProfile,
  upsertBusinessService,
  upsertTransportRoute,
} from '../../services/categoryPoliciesService';
import type { BusinessTransportRoute, CategoryPolicyRecord } from '../../types/commercePhase2';

interface Props {
  businessId: string;
  categoryId?: string | null;
  policy: Omit<CategoryPolicyRecord, 'id' | 'category_id'>;
  commercialProfile?: Record<string, any>;
}

const TRANSPORT_TYPE_LABELS: Record<BusinessTransportRoute['transport_type'], string> = {
  passengers: 'نقل الركاب',
  cargo: 'شحن البضائع',
  furniture: 'نقل الأثاث',
  commercial_logistics: 'النقل التجاري واللوجستي',
  parcel_delivery: 'توصيل الطرود',
};

export const OwnerServicesAndRoutesTab: React.FC<Props> = ({
  businessId,
  categoryId,
  policy,
  commercialProfile,
}) => {
  const [services, setServices] = useState<BusinessServiceItem[]>([]);
  const [templates, setTemplates] = useState<CategoryServiceTemplate[]>([]);
  const [routes, setRoutes] = useState<BusinessTransportRoute[]>([]);
  const [loading, setLoading] = useState(true);

  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcCurrency, setSvcCurrency] = useState('YER');

  const [routeType, setRouteType] = useState<BusinessTransportRoute['transport_type']>('passengers');
  const [originCity, setOriginCity] = useState('');
  const [destCity, setDestCity] = useState('');
  const [scheduleText, setScheduleText] = useState('');
  const [routePrice, setRoutePrice] = useState('');

  const [capacityText, setCapacityText] = useState(String(commercialProfile?.production_capacity || ''));
  const [coverageCities, setCoverageCities] = useState(String(commercialProfile?.distribution_cities || ''));

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sList, tList, rList] = await Promise.all([
        fetchBusinessServices(businessId, true),
        fetchCategoryServiceTemplates(categoryId),
        policy.supports_routes ? fetchTransportRoutes(businessId, false) : Promise.resolve([]),
      ]);
      setServices(sList);
      setTemplates(tList);
      setRoutes(rList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [businessId, categoryId, policy.supports_routes]);

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcName.trim()) {
      toast.error('اكتب اسم الخدمة');
      return;
    }
    try {
      await upsertBusinessService({
        businessId,
        nameAr: svcName,
        description: svcDesc,
        price: svcPrice.trim() ? Number(svcPrice) : null,
        currency: svcCurrency,
      });
      setSvcName('');
      setSvcDesc('');
      setSvcPrice('');
      toast.success('تمت إضافة الخدمة بنجاح');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ الخدمة');
    }
  };

  const handleQuickTemplate = async (tpl: CategoryServiceTemplate) => {
    try {
      await upsertBusinessService({
        businessId,
        templateId: tpl.id,
        serviceKey: tpl.service_key,
        nameAr: tpl.name_ar,
        description: tpl.description || '',
      });
      toast.success(`تم تفعيل خدمة "${tpl.name_ar}"`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إضافة الخدمة من القاموس');
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originCity.trim() || !destCity.trim()) {
      toast.error('أدخل مدينة الانطلاق ومدينة الوصول');
      return;
    }
    try {
      await upsertTransportRoute({
        business_id: businessId,
        transport_type: routeType,
        origin_city: originCity,
        destination_city: destCity,
        schedule_text: scheduleText,
        estimated_price: routePrice.trim() ? Number(routePrice) : null,
        currency: 'YER',
      });
      setOriginCity('');
      setDestCity('');
      setScheduleText('');
      setRoutePrice('');
      toast.success('تمت إضافة مسار النقل');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إضافة المسار');
    }
  };

  const handleSaveIndustrial = async () => {
    try {
      await updateBusinessCommercialProfile(businessId, {
        ...(commercialProfile || {}),
        production_capacity: capacityText.trim(),
        distribution_cities: coverageCities.trim(),
      });
      toast.success('تم حفظ البيانات الصناعية ومناطق التوزيع');
    } catch (err: any) {
      toast.error(err?.message || 'تعذر حفظ البيانات');
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-xs text-slate-500">جارٍ تحميل الخدمات...</div>;
  }

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* قاموس الخدمات المقترحة للتصنيف */}
      {templates.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Sparkles className="w-4 h-4 text-red-600" />
            <span>خدمات مقترحة لتصنيف منشأتك (إضافة بنقرة واحدة)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {templates.map((tpl) => {
              const alreadyAdded = services.some((s) => s.service_key === tpl.service_key || s.name_ar === tpl.name_ar);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => handleQuickTemplate(tpl)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    alreadyAdded
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-50 hover:bg-red-50 text-slate-700 hover:text-red-600 border-slate-200 hover:border-red-300'
                  }`}
                >
                  {alreadyAdded ? `✓ ${tpl.name_ar}` : `+ ${tpl.name_ar}`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* نموذج إضافة خدمة مستقلة */}
      <form onSubmit={handleAddService} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Briefcase className="w-4 h-4 text-red-600" />
          <span>إضافة خدمة جديدة للمنشأة</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            value={svcName}
            onChange={(e) => setSvcName(e.target.value)}
            placeholder="اسم الخدمة (مثال: تركيب منظومة طاقة)"
            className="p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900"
          />
          <input
            value={svcPrice}
            onChange={(e) => setSvcPrice(e.target.value)}
            type="number"
            min="0"
            placeholder="السعر (اختياري)"
            className="p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900"
          />
          <select
            value={svcCurrency}
            onChange={(e) => setSvcCurrency(e.target.value)}
            className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
          >
            <option value="YER">ريال يمني (YER)</option>
            <option value="USD">دولار (USD)</option>
            <option value="SAR">ريال سعودي (SAR)</option>
          </select>
        </div>
        <textarea
          value={svcDesc}
          onChange={(e) => setSvcDesc(e.target.value)}
          rows={2}
          placeholder="وصف مختصر للخدمة وتفاصيلها..."
          className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900"
        />
        <button
          type="submit"
          className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>حفظ الخدمة</span>
        </button>
      </form>

      {/* قائمة الخدمات الحالية */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
        <h3 className="text-sm font-black text-slate-900">الخدمات المسجلة ({services.length})</h3>
        {services.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">لم تُضف خدمات بعد؛ يمكنك التفعيل من القاموس أعلاه أو إضافة خدمة جديدة.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {services.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">{s.name_ar}</p>
                  {s.description && <p className="text-[11px] text-slate-500 mt-0.5">{s.description}</p>}
                  {s.price !== null && s.price !== undefined && (
                    <span className="inline-block mt-1 text-[11px] font-bold text-red-600">
                      {s.price.toLocaleString()} {s.currency}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteBusinessService(s.id);
                    toast.success('تم حذف الخدمة');
                    void loadAll();
                  }}
                  className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* مسارات النقل (يظهر لشركات النقل فقط) */}
      {policy.supports_routes && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Route className="w-4 h-4 text-red-600" />
            <span>مسارات وخطوط النقل والشحن</span>
          </div>
          <form onSubmit={handleAddRoute} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select
              value={routeType}
              onChange={(e) => setRouteType(e.target.value as any)}
              className="p-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {Object.entries(TRANSPORT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input value={originCity} onChange={(e) => setOriginCity(e.target.value)} placeholder="من مدينة" className="p-2 rounded-xl border border-slate-200 text-xs" />
            <input value={destCity} onChange={(e) => setDestCity(e.target.value)} placeholder="إلى مدينة" className="p-2 rounded-xl border border-slate-200 text-xs" />
            <input value={scheduleText} onChange={(e) => setScheduleText(e.target.value)} placeholder="المواعيد (مثال: يومياً 7 ص)" className="p-2 rounded-xl border border-slate-200 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold">
              إضافة مسار
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {routes.map((rt) => (
              <div key={rt.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-red-600" />
                  <span className="font-bold">{rt.origin_city} ← {rt.destination_city}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{TRANSPORT_TYPE_LABELS[rt.transport_type]}</span>
                  {rt.schedule_text && <span className="text-slate-500">({rt.schedule_text})</span>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteTransportRoute(rt.id);
                    void loadAll();
                  }}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* القدرات الإنتاجية ومناطق التوزيع (يظهر للمصانع فقط) */}
      {policy.supports_industrial_specs && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Factory className="w-4 h-4 text-red-600" />
            <span>القدرات الإنتاجية ومناطق التوزيع (دليل المصانع)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              value={capacityText}
              onChange={(e) => setCapacityText(e.target.value)}
              placeholder="القدرة الإنتاجية (مثال: 500 طن/شهر أو 5 خطوط إنتاج)"
              className="p-2.5 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={coverageCities}
              onChange={(e) => setCoverageCities(e.target.value)}
              placeholder="مناطق التوزيع (مثال: صنعاء، عدن، تعز، حضرموت)"
              className="p-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveIndustrial}
            className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            <span>حفظ ملف المصنع</span>
          </button>
        </div>
      )}
    </div>
  );
};
