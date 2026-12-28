import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Factory, PlaySquare, Plus, Tag, Ticket, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';

interface Props {
  businessId: string;
}

export const OwnerCommerceToolsTab: React.FC<Props> = ({ businessId }) => {
  const navigate = useNavigate();
  const [subTab, setSubTab] = useState<'coupons' | 'shipments' | 'rfq'>('coupons');
  const [coupons, setCoupons] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [shipmentsByReq, setShipmentsByReq] = useState<Record<string, any>>({});
  const [rfqs, setRfqs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountVal, setDiscountVal] = useState('10');
  const [daysValid, setDaysValid] = useState('14');

  const [partnerPick, setPartnerPick] = useState<Record<string, string>>({});
  const [rfqReply, setRfqReply] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [cpRes, ordRes, dpRes, rfqRes] = await Promise.all([
        supabase.from('market_coupons').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
        supabase
          .from('market_requests')
          .select('id, customer_name, customer_phone, governorate, order_stage, status, created_at, market_listings(title)')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase.from('delivery_partners').select('id, name, phone').eq('is_active', true),
        supabase.from('factory_rfq_requests').select('*').eq('business_id', businessId).order('created_at', { ascending: false }).limit(30),
      ]);

      setCoupons(cpRes.data || []);
      const ordList = ordRes.data || [];
      setOrders(ordList);
      setPartners(dpRes.data || []);
      setRfqs(rfqRes.data || []);

      const reqIds = ordList.map((o: any) => o.id);
      if (reqIds.length > 0) {
        const { data: sh } = await supabase.from('order_shipments').select('*, partner:delivery_partners(name)').in('request_id', reqIds);
        const map: Record<string, any> = {};
        (sh || []).forEach((s: any) => { map[s.request_id] = s; });
        setShipmentsByReq(map);
      } else {
        setShipmentsByReq({});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [businessId]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean) return toast.error('أدخل كود الكوبون');
    const endsAt = new Date(Date.now() + Number(daysValid || 14) * 86400000).toISOString();
    const { error } = await supabase.from('market_coupons').insert({
      code: clean,
      business_id: businessId,
      discount_type: discountType,
      discount_value: Number(discountVal || 10),
      currency: 'YER',
      ends_at: endsAt,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success(`تم إنشاء الكوبون ${clean}`);
    setCode('');
    void loadData();
  };

  const handleAssignPartner = async (requestId: string) => {
    const pid = partnerPick[requestId];
    if (!pid) return toast.error('اختر شريك توصيل أولاً');
    const track = `YR-${Math.floor(100000 + Math.random() * 900000)}`;
    const { error } = await supabase.from('order_shipments').insert({
      request_id: requestId,
      partner_id: pid,
      tracking_code: track,
      shipment_status: 'assigned',
    });
    if (error) return toast.error(error.message);
    toast.success(`تم إسناد الشحنة (${track})`);
    void loadData();
  };

  const handleUpdateShipment = async (shipmentId: string, status: string) => {
    const patch: any = { shipment_status: status, updated_at: new Date().toISOString() };
    if (status === 'delivered') patch.delivered_at = new Date().toISOString();
    const { error } = await supabase.from('order_shipments').update(patch).eq('id', shipmentId);
    if (error) return toast.error(error.message);
    toast.success('تم تحديث حالة الشحنة');
    void loadData();
  };

  const handleReplyRfq = async (rfqId: string) => {
    const reply = (rfqReply[rfqId] || '').trim();
    if (!reply) return toast.error('اكتب التسعيرة أو الرد أولاً');
    const { error } = await supabase
      .from('factory_rfq_requests')
      .update({ seller_reply: reply, status: 'quoted' })
      .eq('id', rfqId);
    if (error) return toast.error(error.message);
    toast.success('تم إرسال الرد على طلب التسعير');
    void loadData();
  };

  return (
    <div className="space-y-4 text-right" dir="rtl">
      {/* أزرار سريعة لرفع فيديو تجاري أو إعلان مبوب */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => navigate('/clips')}
          className="bg-white border border-[#E5E5E5] rounded-xl p-3 flex items-center justify-center gap-2 text-xs font-bold text-[#333333] hover:border-[#3483FA]"
        >
          <PlaySquare size={16} className="text-[#E11D48]" />
          <span>رفع فيديو تجاري (Clip)</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/sell?tab=publish')}
          className="bg-white border border-[#E5E5E5] rounded-xl p-3 flex items-center justify-center gap-2 text-xs font-bold text-[#333333] hover:border-[#3483FA]"
        >
          <Tag size={16} className="text-[#00A650]" />
          <span>نشر إعلان مبوب / سيارة</span>
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar">
        {[
          { id: 'coupons', label: `كوبونات المتجر (${coupons.length})`, Icon: Ticket },
          { id: 'shipments', label: `الشحن والطلبات (${orders.length})`, Icon: Truck },
          { id: 'rfq', label: `طلبات التسعير RFQ (${rfqs.length})`, Icon: Factory },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as any)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 whitespace-nowrap ${
              subTab === id ? 'bg-[#3483FA] text-white' : 'bg-white border border-[#E5E5E5] text-[#333333]'
            }`}
          >
            <Icon size={13} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl p-6 text-center text-xs text-[#666666]">جارٍ التحميل...</div>
      ) : subTab === 'coupons' ? (
        <div className="space-y-3">
          <form onSubmit={handleCreateCoupon} className="bg-white rounded-xl border border-[#E5E5E5] p-3 grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="كود الخصم (مثال SAVE15)" className="p-2 rounded border border-[#CCCCCC] text-xs" />
            <select value={discountType} onChange={(e) => setDiscountType(e.target.value as any)} className="p-2 rounded border border-[#CCCCCC] text-xs bg-white">
              <option value="percent">نسبة %</option>
              <option value="fixed">مبلغ ثابت</option>
            </select>
            <input type="number" value={discountVal} onChange={(e) => setDiscountVal(e.target.value)} placeholder="القيمة" className="p-2 rounded border border-[#CCCCCC] text-xs" />
            <input type="number" value={daysValid} onChange={(e) => setDaysValid(e.target.value)} placeholder="أيام الصلاحية" className="p-2 rounded border border-[#CCCCCC] text-xs" />
            <button type="submit" className="col-span-2 sm:col-span-1 py-2 rounded bg-[#3483FA] text-white text-xs font-bold flex items-center justify-center gap-1">
              <Plus size={14} /> إنشاء
            </button>
          </form>

          <div className="bg-white rounded-xl border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
            {coupons.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#666666]">لا توجد كوبونات خاصة بمتجرك بعد.</div>
            ) : (
              coupons.map((c) => (
                <div key={c.id} className="p-3 flex items-center justify-between text-xs">
                  <div>
                    <b className="text-[#3483FA]">{c.code}</b>
                    <span className="mx-2 text-[#666666]">
                      ({c.discount_type === 'percent' ? `${c.discount_value}%` : `${c.discount_value} ${c.currency}`})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase.from('market_coupons').update({ is_active: !c.is_active }).eq('id', c.id);
                      void loadData();
                    }}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold ${c.is_active ? 'bg-[#E6F7EE] text-[#00A650]' : 'bg-[#F5F5F5] text-[#666666]'}`}
                  >
                    {c.is_active ? 'نشط' : 'موقوف'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : subTab === 'shipments' ? (
        <div className="bg-white rounded-xl border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
          {orders.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#666666]">لا توجد طلبات واردة للمتجر بعد.</div>
          ) : (
            orders.map((o) => {
              const sh = shipmentsByReq[o.id];
              return (
                <div key={o.id} className="p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#333333]">{o.market_listings?.title || 'طلب منتج'} — {o.customer_name}</p>
                      <p className="text-[11px] text-[#666666]">{o.governorate || 'اليمن'} · {o.customer_phone}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#E3EDFB] text-[#3483FA] text-[10.5px] font-bold">
                      {o.order_stage || o.status}
                    </span>
                  </div>
                  {sh ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] p-2 rounded-lg">
                      <span className="text-[11px] font-bold text-[#00A650]">شحنة #{sh.tracking_code} ({sh.partner?.name || 'مندوب'})</span>
                      <select
                        value={sh.shipment_status}
                        onChange={(e) => void handleUpdateShipment(sh.id, e.target.value)}
                        className="p-1.5 rounded border border-[#CCCCCC] text-xs bg-white"
                      >
                        <option value="assigned">مسندة للمندوب</option>
                        <option value="picked_up">تم الاستلام</option>
                        <option value="in_transit">في الطريق</option>
                        <option value="out_for_delivery">خرجت للتوصيل</option>
                        <option value="delivered">تم التسليم</option>
                      </select>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={partnerPick[o.id] || ''}
                        onChange={(e) => setPartnerPick((p) => ({ ...p, [o.id]: e.target.value }))}
                        className="flex-1 p-1.5 rounded border border-[#CCCCCC] text-xs bg-white"
                      >
                        <option value="">-- اختر شركة/مندوب شحن --</option>
                        {partners.map((pt) => <option key={pt.id} value={pt.id}>{pt.name}</option>)}
                      </select>
                      <button type="button" onClick={() => void handleAssignPartner(o.id)} className="px-3 py-1.5 rounded bg-[#3483FA] text-white text-[11px] font-bold">
                        إسناد شحنة
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
          {rfqs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#666666]">لا توجد طلبات عروض أسعار (RFQ) واردة بعد.</div>
          ) : (
            rfqs.map((r) => (
              <div key={r.id} className="p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-bold">{r.product_name} ({r.quantity_text})</p>
                  <span className="px-2 py-0.5 rounded bg-[#E3EDFB] text-[#3483FA] text-[10px] font-bold">{r.status}</span>
                </div>
                <p className="text-[11px] text-[#666666]">{r.requester_name} · {r.requester_phone} · {r.notes}</p>
                {r.seller_reply ? (
                  <p className="p-2 rounded bg-[#E6F7EE] text-[#00A650] text-[11px] font-bold">ردك: {r.seller_reply}</p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={rfqReply[r.id] || ''}
                      onChange={(e) => setRfqReply((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder="اكتب عرض السعر والتفاصيل..."
                      className="flex-1 p-1.5 rounded border border-[#CCCCCC] text-xs"
                    />
                    <button type="button" onClick={() => void handleReplyRfq(r.id)} className="px-3 py-1.5 rounded bg-[#3483FA] text-white text-xs font-bold">
                      إرسال الرد
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
