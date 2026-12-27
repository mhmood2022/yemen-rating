import React, { useEffect, useState } from 'react';
import {
  Car, CheckCircle2, EyeOff, Factory, PlaySquare, Plus, Sparkles, Tag, Ticket, Truck, XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../../lib/supabase';

export const CommerceOperationsHubPage: React.FC = () => {
  const [tab, setTab] = useState<'clips' | 'classifieds' | 'coupons' | 'delivery' | 'rfq'>('clips');
  const [loading, setLoading] = useState(true);

  const [clips, setClips] = useState<any[]>([]);
  const [classifieds, setClassifieds] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [rfqs, setRfqs] = useState<any[]>([]);

  // نموذج كوبون جديد
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('10');
  const [couponDays, setCouponDays] = useState('14');

  // نموذج شريك توصيل جديد
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [partnerType, setPartnerType] = useState<'courier' | 'shipping_company'>('shipping_company');
  const [partnerCities, setPartnerCities] = useState('صنعاء، عدن، تعز');
  const [partnerFee, setPartnerFee] = useState('1500');

  const [assignPartnerByOrder, setAssignPartnerByOrder] = useState<Record<string, string>>({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, clRes, cpRes, dpRes, ordRes, shRes, rfqRes] = await Promise.all([
        supabase
          .from('posts')
          .select('id, content, video_url, clip_status, is_sponsored, views_count, likes_count, created_at')
          .eq('is_commercial_clip', true)
          .order('created_at', { ascending: false })
          .limit(40),
        supabase
          .from('market_listings')
          .select('id, title, listing_format, governorate, price, currency, publish_status, is_banned, created_at')
          .in('listing_format', ['classified', 'vehicle'])
          .order('created_at', { ascending: false })
          .limit(50),
        supabase.from('market_coupons').select('*').order('created_at', { ascending: false }).limit(40),
        supabase.from('delivery_partners').select('*').order('created_at', { ascending: false }).limit(40),
        supabase
          .from('market_requests')
          .select('id, customer_name, customer_phone, governorate, order_stage, status, created_at, market_listings(title)')
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('order_shipments')
          .select('*, partner:delivery_partners(name, phone)')
          .order('created_at', { ascending: false })
          .limit(40),
        supabase
          .from('factory_rfq_requests')
          .select('*, businesses(name)')
          .order('created_at', { ascending: false })
          .limit(40),
      ]);

      setClips(!cRes.error && cRes.data ? cRes.data : []);
      setClassifieds(!clRes.error && clRes.data ? clRes.data : []);
      setCoupons(!cpRes.error && cpRes.data ? cpRes.data : []);
      setPartners(!dpRes.error && dpRes.data ? dpRes.data : []);
      setOrders(!ordRes.error && ordRes.data ? ordRes.data : []);
      setShipments(!shRes.error && shRes.data ? shRes.data : []);
      setRfqs(!rfqRes.error && rfqRes.data ? rfqRes.data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const updateClip = async (id: string, patch: any) => {
    const { error } = await supabase.from('posts').update(patch).eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('تم تحديث الفيديو');
    void loadAll();
  };

  const updateClassified = async (id: string, patch: any) => {
    const { error } = await supabase.from('market_listings').update(patch).eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('تم تحديث الإعلان');
    void loadAll();
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    if (!code) return toast.error('أدخل كود الكوبون');
    const endsAt = new Date(Date.now() + Number(couponDays || 14) * 86400000).toISOString();
    const { error } = await supabase.from('market_coupons').insert({
      code,
      discount_type: couponType,
      discount_value: Number(couponValue || 10),
      currency: 'YER',
      ends_at: endsAt,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success(`تم إنشاء الكوبون ${code}`);
    setCouponCode('');
    void loadAll();
  };

  const handleAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim() || !partnerPhone.trim()) return toast.error('أدخل اسم وهاتف شريك التوصيل');
    const cities = partnerCities.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
    const { error } = await supabase.from('delivery_partners').insert({
      name: partnerName.trim(),
      phone: partnerPhone.trim(),
      partner_type: partnerType,
      covered_cities: cities,
      base_fee_yer: Number(partnerFee || 0),
      is_verified: true,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success('تمت إضافة شريك التوصيل');
    setPartnerName('');
    setPartnerPhone('');
    void loadAll();
  };

  const handleAssignShipment = async (orderId: string) => {
    const partnerId = assignPartnerByOrder[orderId];
    if (!partnerId) return toast.error('اختر شركة أو مندوب توصيل أولاً');
    const track = `YR-${Math.floor(100000 + Math.random() * 900000)}`;
    const { error } = await supabase.from('order_shipments').insert({
      request_id: orderId,
      partner_id: partnerId,
      tracking_code: track,
      shipment_status: 'assigned',
    });
    if (error) return toast.error(error.message);
    toast.success(`تم إسناد الشحنة برقم تتبع ${track}`);
    void loadAll();
  };

  const updateShipmentStatus = async (shipmentId: string, status: string) => {
    const patch: any = { shipment_status: status, updated_at: new Date().toISOString() };
    if (status === 'delivered') patch.delivered_at = new Date().toISOString();
    const { error } = await supabase.from('order_shipments').update(patch).eq('id', shipmentId);
    if (error) return toast.error(error.message);
    toast.success('تم تحديث حالة الشحنة');
    void loadAll();
  };

  const updateRfq = async (id: string, status: string) => {
    const { error } = await supabase.from('factory_rfq_requests').update({ status }).eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('تم تحديث حالة طلب التسعير');
    void loadAll();
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 text-right" dir="rtl">
      <div>
        <h1 className="text-lg font-black text-slate-900">مركز التحكم التجاري واللوجستي (Mercado Libre Ops)</h1>
        <p className="text-xs text-slate-500">إدارة الفيديوهات (Clips)، الإعلانات المبوبة والسيارات، الكوبونات، التوصيل والشحنات، وطلبات المصانع B2B.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'clips', label: `كليبس (${clips.length})`, Icon: PlaySquare },
          { id: 'classifieds', label: `المبوبة والسيارات (${classifieds.length})`, Icon: Car },
          { id: 'coupons', label: `الكوبونات (${coupons.length})`, Icon: Ticket },
          { id: 'delivery', label: `التوصيل والشحنات (${shipments.length})`, Icon: Truck },
          { id: 'rfq', label: `طلبات المصانع RFQ (${rfqs.length})`, Icon: Factory },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
              tab === id ? 'bg-[#3483FA] text-white border-[#3483FA]' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl p-8 text-center text-xs text-slate-500">جارٍ التحميل...</div>
      ) : tab === 'clips' ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {clips.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">لا توجد فيديوهات تجارية مسجلة بعد.</div>
          ) : (
            clips.map((c) => (
              <div key={c.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">{c.content}</p>
                  <p className="text-[11px] text-slate-500">
                    الحالة: <b>{c.clip_status}</b> · المشاهدات: {c.views_count || 0} · {c.is_sponsored ? 'مموّل' : 'عضوي'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => void updateClip(c.id, { clip_status: 'approved' })} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px] font-bold flex items-center gap-1">
                    <CheckCircle2 size={12} /> اعتماد
                  </button>
                  <button onClick={() => void updateClip(c.id, { clip_status: 'hidden' })} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1">
                    <EyeOff size={12} /> إخفاء
                  </button>
                  <button onClick={() => void updateClip(c.id, { is_sponsored: !c.is_sponsored })} className="px-2.5 py-1 rounded bg-blue-50 text-[#3483FA] text-[11px] font-bold flex items-center gap-1">
                    <Sparkles size={12} /> {c.is_sponsored ? 'إلغاء الترويج' : 'ترويج'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'classifieds' ? (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {classifieds.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">لا توجد إعلانات مبوبة أو سيارات بعد.</div>
          ) : (
            classifieds.map((item) => (
              <div key={item.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.listing_format === 'vehicle' ? 'مركبة/سيارة' : 'إعلان مبوب'} · {item.governorate || 'اليمن'} · {item.publish_status} {item.is_banned ? '(محظور)' : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => void updateClassified(item.id, { publish_status: 'published', is_banned: false })} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                    نشر
                  </button>
                  <button onClick={() => void updateClassified(item.id, { publish_status: 'draft' })} className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 text-[11px] font-bold">
                    إيقاف
                  </button>
                  <button onClick={() => void updateClassified(item.id, { is_banned: true })} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1">
                    <XCircle size={12} /> حظر
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'coupons' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateCoupon} className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="كود مثل: YEMEN20" className="p-2 rounded border border-slate-200 text-xs" />
            <select value={couponType} onChange={(e) => setCouponType(e.target.value as any)} className="p-2 rounded border border-slate-200 text-xs bg-white">
              <option value="percent">نسبة %</option>
              <option value="fixed">مبلغ ثابت</option>
            </select>
            <input type="number" value={couponValue} onChange={(e) => setCouponValue(e.target.value)} placeholder="القيمة" className="p-2 rounded border border-slate-200 text-xs" />
            <input type="number" value={couponDays} onChange={(e) => setCouponDays(e.target.value)} placeholder="الصلاحية (أيام)" className="p-2 rounded border border-slate-200 text-xs" />
            <button type="submit" className="px-3 py-2 rounded bg-[#3483FA] text-white text-xs font-bold flex items-center justify-center gap-1">
              <Plus size={14} /> إنشاء كوبون
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {coupons.map((c) => (
              <div key={c.id} className="p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-black text-[#3483FA]">{c.code}</span>
                  <span className="mx-2 text-slate-500">
                    ({c.discount_type === 'percent' ? `${c.discount_value}%` : `${c.discount_value} ${c.currency}`})
                  </span>
                </div>
                <button
                  onClick={async () => {
                    await supabase.from('market_coupons').update({ is_active: !c.is_active }).eq('id', c.id);
                    void loadAll();
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold ${c.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
                >
                  {c.is_active ? 'نشط (اضغط للإيقاف)' : 'معطل (اضغط للتفعيل)'}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'delivery' ? (
        <div className="space-y-4">
          <form onSubmit={handleAddPartner} className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="اسم شركة/مندوب التوصيل" className="p-2 rounded border border-slate-200 text-xs" />
            <input value={partnerPhone} onChange={(e) => setPartnerPhone(e.target.value)} placeholder="رقم الهاتف" className="p-2 rounded border border-slate-200 text-xs" />
            <select value={partnerType} onChange={(e) => setPartnerType(e.target.value as any)} className="p-2 rounded border border-slate-200 text-xs bg-white">
              <option value="shipping_company">شركة شحن</option>
              <option value="courier">مندوب توصيل</option>
            </select>
            <input value={partnerCities} onChange={(e) => setPartnerCities(e.target.value)} placeholder="المدن المغطاة" className="p-2 rounded border border-slate-200 text-xs" />
            <button type="submit" className="px-3 py-2 rounded bg-[#00A650] text-white text-xs font-bold">إضافة شريك توصيل</button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
            <h3 className="text-xs font-bold text-slate-800">إسناد الطلبات للشحن ({orders.length})</h3>
            {orders.map((o) => (
              <div key={o.id} className="py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold">{o.market_listings?.title || 'طلب شراء'} — {o.customer_name}</p>
                  <p className="text-[11px] text-slate-500">{o.governorate} · {o.customer_phone} · {o.order_stage || o.status}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={assignPartnerByOrder[o.id] || ''}
                    onChange={(e) => setAssignPartnerByOrder((p) => ({ ...p, [o.id]: e.target.value }))}
                    className="p-1.5 rounded border border-slate-200 text-xs bg-white"
                  >
                    <option value="">-- اختر شركة توصيل --</option>
                    {partners.map((pt) => <option key={pt.id} value={pt.id}>{pt.name}</option>)}
                  </select>
                  <button onClick={() => void handleAssignShipment(o.id)} className="px-2.5 py-1.5 rounded bg-[#3483FA] text-white text-[11px] font-bold">
                    إسناد شحنة
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
            <h3 className="text-xs font-bold text-slate-800">تتبع الشحنات النشطة ({shipments.length})</h3>
            {shipments.map((sh) => (
              <div key={sh.id} className="py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold" dir="ltr">{sh.tracking_code}</p>
                  <p className="text-[11px] text-slate-500">{sh.partner?.name || 'مندوب'} · الحالة: {sh.shipment_status}</p>
                </div>
                <select
                  value={sh.shipment_status}
                  onChange={(e) => void updateShipmentStatus(sh.id, e.target.value)}
                  className="p-1.5 rounded border border-slate-200 text-xs bg-white"
                >
                  <option value="assigned">مسندة</option>
                  <option value="picked_up">تم الاستلام</option>
                  <option value="in_transit">في الطريق</option>
                  <option value="out_for_delivery">خرجت للتوصيل</option>
                  <option value="delivered">تم التسليم</option>
                  <option value="returned">مرتجع</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {rfqs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">لا توجد طلبات عروض أسعار B2B بعد.</div>
          ) : (
            rfqs.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold">{r.product_name} ({r.quantity_text})</p>
                  <p className="text-[11px] text-slate-500">
                    المنشأة: {r.businesses?.name || 'مصنع'} · الطالب: {r.requester_name} ({r.requester_phone}) · الحالة: {r.status}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => void updateRfq(r.id, 'quoted')} className="px-2.5 py-1 rounded bg-blue-50 text-[#3483FA] font-bold">تم التسعير</button>
                  <button onClick={() => void updateRfq(r.id, 'closed')} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-bold">إغلاق</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
