import React, { useEffect, useState } from 'react';
import { BadgePercent, Pause, Play, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { createOfferV2, fetchBusinessOffersV2, OfferV2Record, updateOfferStatusV2 } from '../../services/offersV2Service';
import { fetchBusinessMarketListings } from '../../services/marketplaceService';
import { BusinessServiceItem, fetchBusinessServices } from '../../services/categoryPoliciesService';
import type { OfferScope } from '../../types/commercePhase2';

interface Props {
  businessId: string;
}

const SCOPE_LABELS: Record<OfferScope, string> = {
  business_wide: 'عرض عام للمنشأة',
  listing: 'عرض على منتج واحد',
  multi_listing: 'عرض على عدة منتجات',
  service: 'عرض على خدمة محددة',
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  pending_review: 'قيد المراجعة',
  scheduled: 'مجدول',
  active: 'نشط',
  paused: 'موقوف',
  expired: 'منتهي',
  rejected: 'مرفوض',
};

export const OwnerOffersManagerTab: React.FC<Props> = ({ businessId }) => {
  const [offers, setOffers] = useState<OfferV2Record[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [services, setServices] = useState<BusinessServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<OfferScope>('business_wide');
  const [offerType, setOfferType] = useState<'price_discount' | 'bundle' | 'special_benefit'>('price_discount');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedListingIds, setSelectedListingIds] = useState<string[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [prevPrice, setPrevPrice] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [currency, setCurrency] = useState<'YER' | 'USD' | 'SAR'>('YER');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16));
  const [terms, setTerms] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [oList, lList, sList] = await Promise.all([
        fetchBusinessOffersV2(businessId),
        fetchBusinessMarketListings(businessId).catch(() => []),
        fetchBusinessServices(businessId, false),
      ]);
      setOffers(oList);
      setListings(lList || []);
      setServices(sList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [businessId]);

  const handleSubmit = async (asDraft = false) => {
    try {
      await createOfferV2({
        businessId,
        offerScope: scope,
        offerType,
        title,
        description,
        listingIds: selectedListingIds,
        serviceId: selectedServiceId || null,
        previousPrice: prevPrice.trim() ? Number(prevPrice) : null,
        offerPrice: offerPrice.trim() ? Number(offerPrice) : null,
        currency,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        terms,
        status: asDraft ? 'draft' : 'active',
      });
      setTitle('');
      setDescription('');
      setPrevPrice('');
      setOfferPrice('');
      setTerms('');
      setSelectedListingIds([]);
      toast.success(asDraft ? 'تم حفظ العرض كمسودة' : 'تم إنشاء العرض وتفعيله');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إنشاء العرض');
    }
  };

  return (
    <div className="space-y-5 text-right" dir="rtl">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-black text-slate-900">
          <BadgePercent className="w-5 h-5 text-red-600" />
          <span>إنشاء عرض ترويجي مستقل</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select value={scope} onChange={(e) => setScope(e.target.value as OfferScope)} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold">
            {Object.entries(SCOPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select value={offerType} onChange={(e) => setOfferType(e.target.value as any)} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold">
            <option value="price_discount">تخفيض سعر حقيقي</option>
            <option value="bundle">باقة أو عرض مجمع</option>
            <option value="special_benefit">ميزة إضافية أو هدية</option>
          </select>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="عنوان العرض الترويجي"
          className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
        />

        {(scope === 'listing' || scope === 'multi_listing') && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="text-xs font-bold text-slate-700">اختر المنتجات المرتبطة بالعرض:</p>
            {listings.length === 0 ? (
              <p className="text-[11px] text-slate-500">لا توجد منتجات مضافة لهذه المنشأة بعد.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {listings.map((l: any) => {
                  const active = selectedListingIds.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() =>
                        setSelectedListingIds((prev) =>
                          scope === 'listing'
                            ? [l.id]
                            : active
                            ? prev.filter((x) => x !== l.id)
                            : [...prev, l.id]
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        active ? 'bg-red-600 text-white border-red-600' : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {l.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {scope === 'service' && (
          <select
            value={selectedServiceId}
            onChange={(e) => setSelectedServiceId(e.target.value)}
            className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="">-- اختر الخدمة المرتبطة --</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.name_ar}</option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input value={prevPrice} onChange={(e) => setPrevPrice(e.target.value)} type="number" min="0" placeholder="السعر الأصلي" className="p-2.5 rounded-xl border border-slate-200 text-xs" />
          <input value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} type="number" min="0" placeholder="السعر الترويجي" className="p-2.5 rounded-xl border border-slate-200 text-xs" />
          <select value={currency} onChange={(e) => setCurrency(e.target.value as any)} className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs">
            <option value="YER">ريال يمني</option>
            <option value="USD">دولار أمريكي</option>
            <option value="SAR">ريال سعودي</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="text-[11px] font-bold text-slate-600">
            تاريخ البداية:
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full mt-1 p-2 rounded-xl border border-slate-200 text-xs" />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            تاريخ الانتهاء:
            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-full mt-1 p-2 rounded-xl border border-slate-200 text-xs" />
          </label>
        </div>

        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="تفاصيل وشروط العرض..." className="w-full p-2.5 rounded-xl border border-slate-200 text-xs" />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSubmit(false)}
            className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>نشر / جدولة العرض</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit(true)}
            className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
          >
            حفظ كمسودة
          </button>
        </div>
      </div>

      {/* العروض الحالية */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
        <h3 className="text-sm font-black text-slate-900">عروض المنشأة ({offers.length})</h3>
        {loading ? (
          <p className="text-xs text-slate-500">جارٍ التحميل...</p>
        ) : offers.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">لا توجد عروض مسجلة بعد.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {offers.map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900">{o.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 text-[10px] font-bold">
                      {SCOPE_LABELS[o.offer_scope] || o.offer_scope}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {STATUS_LABELS[o.status] || o.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    ينتهي في: {new Date(o.ends_at).toLocaleDateString('ar-YE')}
                    {o.discount_percent > 0 ? ` • خصم ${o.discount_percent}%` : ''}
                  </p>
                </div>
                {(o.status === 'active' || o.status === 'paused') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateOfferStatusV2(o.id, o.status === 'active' ? 'paused' : 'active');
                      void load();
                    }}
                    className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    {o.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{o.status === 'active' ? 'إيقاف' : 'تفعيل'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
