import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Minus, Package, Plus, ShoppingCart, Store, Tag, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { supabase } from '../lib/supabase';
import {
  checkoutMarketCart,
  fetchMyCartItems,
  formatMarketPrice,
  getEffectivePrice,
  updateCartItemQty,
} from '../services/marketplaceService';
import type { MarketCartItem } from '../types/marketplace';

const ORDER_STAGE_LABELS: Record<string, string> = {
  new: 'طلب جديد',
  pending: 'بانتظار التأكيد',
  accepted: 'مقبول',
  preparing: 'قيد التجهيز',
  ready_for_pickup: 'جاهز للتسليم',
  out_for_delivery: 'في طريق التوصيل',
  delivered: 'تم التسليم',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

const SHIPMENT_LABELS: Record<string, string> = {
  assigned: 'تم إسناد المندوب',
  picked_up: 'تم الاستلام من البائع',
  in_transit: 'في الطريق',
  out_for_delivery: 'خرج للتوصيل',
  delivered: 'تم التسليم بنجاح',
  failed: 'تعذر التسليم',
  returned: 'مرتجع',
};

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'cart' | 'orders'>(
    searchParams.get('tab') === 'orders' ? 'orders' : 'cart'
  );

  const [items, setItems] = useState<MarketCartItem[]>([]);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [governorate, setGovernorate] = useState('صنعاء');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentWay, setPaymentWay] = useState<'cod' | 'wallet_transfer'>('cod');
  const [transferRef, setTransferRef] = useState('');

  const loadCart = async () => {
    setLoading(true);
    try {
      const list = await fetchMyCartItems();
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  const loadOrders = async () => {
    setLoadingOrders(true);
    try {
      const { data: authRes } = await supabase.auth.getUser();
      const uid = authRes?.user?.id;
      if (!uid) {
        setMyOrders([]);
        return;
      }
      const { data: reqs } = await supabase
        .from('market_requests')
        .select('*, businesses(id, name, city), market_listings(id, title, images)')
        .eq('buyer_id', uid)
        .order('created_at', { ascending: false })
        .limit(30);

      const orderRows = (reqs || []) as any[];
      const ids = orderRows.map((o) => o.id);
      let shipMap = new Map<string, any>();
      if (ids.length > 0) {
        const { data: ships } = await supabase
          .from('order_shipments')
          .select('*, partner:delivery_partners(name, phone)')
          .in('request_id', ids);
        (ships || []).forEach((s: any) => shipMap.set(s.request_id, s));
      }

      setMyOrders(orderRows.map((o) => ({ ...o, shipment: shipMap.get(o.id) || null })));
    } catch {
      setMyOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    void loadCart();
    void loadOrders();
  }, []);

  const subtotal = useMemo(() => {
    return items.reduce((acc, it) => {
      if (!it.listing) return acc;
      const eff = getEffectivePrice(it.listing);
      return acc + Number(eff.price || 0) * (it.quantity || 1);
    }, 0);
  }, [items]);

  const primaryCurrency = items[0]?.listing?.currency || 'YER';

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || subtotal <= 0) return 0;
    if (appliedCoupon.min_order_amount && subtotal < Number(appliedCoupon.min_order_amount)) return 0;
    let d =
      appliedCoupon.discount_type === 'percent'
        ? (subtotal * Number(appliedCoupon.discount_value || 0)) / 100
        : Number(appliedCoupon.discount_value || 0);
    if (appliedCoupon.max_discount_amount) {
      d = Math.min(d, Number(appliedCoupon.max_discount_amount));
    }
    return Math.min(subtotal, Math.round(d));
  }, [appliedCoupon, subtotal]);

  const finalTotal = Math.max(0, subtotal - couponDiscount);

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('market_coupons')
      .select('*')
      .ilike('code', code)
      .eq('is_active', true)
      .lte('starts_at', nowIso)
      .gt('ends_at', nowIso)
      .maybeSingle();

    if (error || !data) {
      toast.error('الكوبون غير صالح أو منتهي الصلاحية');
      return;
    }
    const maxUses = data.max_uses ?? data.usage_limit;
    if (maxUses && Number(data.used_count || 0) >= Number(maxUses)) {
      toast.error('تم استهلاك الحد الأقصى لهذا الكوبون');
      return;
    }
    if (data.min_order_amount && subtotal < Number(data.min_order_amount)) {
      toast.error(`الحد الأدنى لتطبيق الكوبون هو ${Number(data.min_order_amount).toLocaleString()} ${data.currency}`);
      return;
    }
    setAppliedCoupon(data);
    toast.success(`تم تطبيق كوبون ${data.code}`);
  };

  const handleQtyChange = async (cartItemId: string, nextQty: number) => {
    await updateCartItemQty(cartItemId, nextQty);
    window.dispatchEvent(new Event('yr-cart-updated'));
    await loadCart();
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error('يرجى إدخال الاسم ورقم الهاتف');
      return;
    }
    if (fulfillmentMethod === 'delivery' && !deliveryAddress.trim()) {
      toast.error('يرجى إدخال عنوان التوصيل');
      return;
    }

    setSubmitting(true);
    try {
      const paymentNote =
        paymentWay === 'cod'
          ? 'الدفع عند الاستلام'
          : `تحويل مالي / محفظة يمنية${transferRef.trim() ? ` - مرجع السند: ${transferRef.trim()}` : ''}`;
      const couponNote = appliedCoupon ? ` | كوبون: ${appliedCoupon.code} (-${couponDiscount})` : '';

      await checkoutMarketCart({
        items,
        customerName,
        customerPhone,
        governorate,
        deliveryAddress: fulfillmentMethod === 'delivery' ? deliveryAddress : 'استلام من المنشأة',
        fulfillmentMethod,
        notes: `${paymentNote}${couponNote}`,
      });
      window.dispatchEvent(new Event('yr-cart-updated'));
      toast.success('تم إرسال طلباتك للتجار بنجاح');
      setItems([]);
      setAppliedCoupon(null);
      setCouponCode('');
      await loadOrders();
      setActiveTab('orders');
      setSearchParams({ tab: 'orders' });
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إرسال الطلب');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#333333] pb-20" dir="rtl">
      <header className="sticky top-0 z-30 bg-[#FFE600] shadow-[0_1px_2px_rgba(0,0,0,0.10)] px-3 py-2.5 space-y-2">
        <div className="max-w-[1000px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center">
              <ArrowRight size={20} />
            </button>
            <h1 className="text-base font-bold text-[#333333]">المشتريات والطلبات</h1>
          </div>
          <button onClick={() => navigate('/market')} className="text-xs font-semibold text-[#3483FA] bg-white px-3 py-1.5 rounded-full">
            متابعة التسوق
          </button>
        </div>

        <div className="max-w-[1000px] mx-auto flex gap-2">
          <button
            type="button"
            onClick={() => { setActiveTab('cart'); setSearchParams({}); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              activeTab === 'cart' ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'
            }`}
          >
            <ShoppingCart size={13} />
            <span>السلة ({items.length})</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('orders'); setSearchParams({ tab: 'orders' }); }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              activeTab === 'orders' ? 'bg-[#3483FA] text-white' : 'bg-white text-[#333333]'
            }`}
          >
            <Package size={13} />
            <span>طلباتي والشحنات ({myOrders.length})</span>
          </button>
        </div>
      </header>

      <main className="max-w-[1000px] mx-auto p-3 space-y-3">
        {activeTab === 'orders' ? (
          loadingOrders ? (
            <div className="bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">جارٍ تحميل طلباتك...</div>
          ) : myOrders.length === 0 ? (
            <div className="bg-white rounded-[8px] p-8 text-center space-y-3 shadow-xs">
              <Package size={36} className="mx-auto text-[#CCCCCC]" />
              <p className="text-sm font-bold">لا توجد طلبات شراء مسجلة بعد</p>
              <button onClick={() => navigate('/market')} className="px-5 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-bold">
                ابدأ التسوق
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {myOrders.map((ord) => (
                <div key={ord.id} className="bg-white rounded-[8px] p-3.5 shadow-xs space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-[#F0F0F0] pb-2">
                    <div>
                      <p className="text-xs font-bold text-[#333333]">{ord.market_listings?.title || 'طلب منتج'}</p>
                      <p className="text-[11px] text-[#666666]">{ord.businesses?.name || 'بائع معتمد'} · الكمية: {ord.quantity || 1}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#E3EDFB] text-[#3483FA] text-[10.5px] font-bold">
                      {ORDER_STAGE_LABELS[ord.order_stage || ord.status] || ord.order_stage || ord.status}
                    </span>
                  </div>

                  {ord.shipment ? (
                    <div className="rounded-[6px] bg-[#E6F7EE] p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-[#00A650]">
                        <span className="flex items-center gap-1"><Truck size={14} /> {SHIPMENT_LABELS[ord.shipment.shipment_status] || ord.shipment.shipment_status}</span>
                        <span dir="ltr">{ord.shipment.tracking_code}</span>
                      </div>
                      {ord.shipment.partner && (
                        <p className="text-[11px] text-[#333333]">
                          شركة/مندوب التوصيل: <b>{ord.shipment.partner.name}</b> ({ord.shipment.partner.phone})
                        </p>
                      )}
                      {ord.shipment.delivered_at && (
                        <p className="text-[10.5px] text-[#00A650] flex items-center gap-1">
                          <CheckCircle2 size={12} /> تم تأكيد التسليم
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#666666]">طريقة الاستلام: {ord.fulfillment_method === 'pickup' ? 'استلام من المنشأة' : 'توصيل للعنوان'} · {ord.notes || ''}</p>
                  )}
                </div>
              ))}
            </div>
          )
        ) : loading ? (
          <div className="bg-white rounded-[8px] p-8 text-center text-xs text-[#666666]">جارٍ تحميل السلة...</div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-8 text-center space-y-3">
            <ShoppingCart size={38} className="text-[#CCCCCC] mx-auto" />
            <h2 className="text-base font-bold text-[#333333]">سلتك فارغة حالياً</h2>
            <p className="text-xs text-[#666666]">اكتشف المنتجات والعروض اليومية وأضفها إلى السلة بنقرة واحدة.</p>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 rounded-[6px] bg-[#3483FA] text-white text-xs font-semibold"
            >
              تصفح المنتجات والعروض
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 space-y-2.5">
              {items.map((ci) => {
                const l = ci.listing;
                if (!l) return null;
                const eff = getEffectivePrice(l);
                const img = l.thumbnail_urls?.[0] || l.images?.[0] || l.catalog_product?.images?.[0] || '';
                return (
                  <div key={ci.id} className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-3 flex gap-3">
                    <div className="w-20 h-20 rounded bg-white border border-[#F0F0F0] p-1 shrink-0 flex items-center justify-center">
                      {img ? <img src={img} alt={l.title} className="w-full h-full object-contain" /> : <Store size={22} className="text-[#CCCCCC]" />}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[13px] font-medium text-[#333333] line-clamp-2">{l.title}</h3>
                        <button onClick={() => void handleQtyChange(ci.id, 0)} className="text-[#999999] hover:text-rose-600">
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <p className="text-[11px] text-[#666666]">{l.business?.name || 'بائع معتمد'}</p>
                      {l.delivery_available && (
                        <p className="text-[11px] font-semibold text-[#00A650] flex items-center gap-1">
                          <Truck size={12} /> توصيل متاح
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center border border-[#E6E6E6] rounded-[6px] bg-white">
                          <button type="button" onClick={() => void handleQtyChange(ci.id, (ci.quantity || 1) - 1)} className="px-2 py-1 text-[#3483FA]">
                            <Minus size={13} />
                          </button>
                          <span className="px-2.5 text-xs font-bold">{ci.quantity}</span>
                          <button type="button" onClick={() => void handleQtyChange(ci.id, (ci.quantity || 1) + 1)} className="px-2 py-1 text-[#3483FA]">
                            <Plus size={13} />
                          </button>
                        </div>
                        <span className="text-[15px] font-semibold text-[#333333] tabular-nums">
                          {formatMarketPrice(Number(eff.price || 0) * (ci.quantity || 1), l.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCheckout} className="bg-white rounded-[8px] shadow-[0_1px_2px_rgba(0,0,0,0.08)] p-4 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-[#333333] border-b border-[#F0F0F0] pb-2">ملخص الشراء</h2>

              <div className="flex gap-1.5">
                <div className="flex-1 flex items-center border border-[#CCCCCC] rounded-[6px] px-2.5 bg-white">
                  <Tag size={14} className="text-[#3483FA] ml-1.5 shrink-0" />
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="كود كوبون الخصم"
                    className="w-full h-9 text-xs bg-transparent outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  className="px-3 h-9 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] text-xs font-bold shrink-0"
                >
                  تطبيق
                </button>
              </div>

              <div className="space-y-1.5 text-xs border-b border-[#F0F0F0] pb-3">
                <div className="flex justify-between">
                  <span className="text-[#666666]">المجموع الفرعي</span>
                  <span className="font-semibold">{formatMarketPrice(subtotal, primaryCurrency)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-[#00A650] font-bold">
                    <span>خصم الكوبون ({appliedCoupon?.code})</span>
                    <span>-{formatMarketPrice(couponDiscount, primaryCurrency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1">
                  <span>الإجمالي التقديري</span>
                  <span className="text-[#333333]">{formatMarketPrice(finalTotal, primaryCurrency)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="الاسم الكامل" className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC]" />
                <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="رقم الهاتف / واتساب" className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC]" />
                <select value={governorate} onChange={(e) => setGovernorate(e.target.value)} className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC] bg-white">
                  {YEMEN_GOV_FILTER_OPTIONS.filter((g) => g.value !== 'all').map((g) => (
                    <option key={g.value} value={g.label}>{g.label}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => setFulfillmentMethod('delivery')} className={`py-2 rounded-[6px] border font-semibold ${fulfillmentMethod === 'delivery' ? 'bg-[#E3EDFB] border-[#3483FA] text-[#3483FA]' : 'border-[#E6E6E6]'}`}>
                    توصيل لعنواني
                  </button>
                  <button type="button" onClick={() => setFulfillmentMethod('pickup')} className={`py-2 rounded-[6px] border font-semibold ${fulfillmentMethod === 'pickup' ? 'bg-[#E3EDFB] border-[#3483FA] text-[#3483FA]' : 'border-[#E6E6E6]'}`}>
                    استلام من المنشأة
                  </button>
                </div>
                {fulfillmentMethod === 'delivery' && (
                  <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="العنوان التفصيلي للتوصيل" className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC]" />
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => setPaymentWay('cod')} className={`py-2 rounded-[6px] border font-semibold ${paymentWay === 'cod' ? 'bg-[#E6F7EE] border-[#00A650] text-[#00A650]' : 'border-[#E6E6E6]'}`}>
                    الدفع عند الاستلام
                  </button>
                  <button type="button" onClick={() => setPaymentWay('wallet_transfer')} className={`py-2 rounded-[6px] border font-semibold ${paymentWay === 'wallet_transfer' ? 'bg-[#E3EDFB] border-[#3483FA] text-[#3483FA]' : 'border-[#E6E6E6]'}`}>
                    تحويل محفظة/بنك
                  </button>
                </div>
                {paymentWay === 'wallet_transfer' && (
                  <input value={transferRef} onChange={(e) => setTransferRef(e.target.value)} placeholder="رقم الحوالة / السند (اختياري الآن)" className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC]" />
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-sm font-semibold transition"
              >
                {submitting ? 'جارٍ تأكيد الطلب...' : 'تأكيد وإرسال الطلب'}
              </button>
            </form>
          </div>
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
