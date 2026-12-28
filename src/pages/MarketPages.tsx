import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgePercent,
  Check,
  ExternalLink,
  FileText,
  Heart,
  History,
  Info,
  MessageCircle,
  Phone,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { XBottomSheet } from '../components/ui/XBottomSheet';
import { AdBanner } from '../components/common/AdBanner';
import { XToast, XToastState, toArabicMarketError, toWaLink } from '../components/common/XMarketUI';
import { ComprehensiveMarketView } from '../components/market/ComprehensiveMarketView';
import { UnifiedOffersView } from '../components/market/UnifiedOffersView';
import { MarketListingCard } from '../components/market/MarketListingCard';
import { ProductQuestionsSection } from '../components/market/ProductQuestionsSection';
import { trackMarketEvent } from '../services/marketIntelligenceTracker';
import { fetchCommunitySections, getCachedCommunitySections, isSectionVisible, SECTIONS_UPDATED_EVENT } from '../services/sectionsService';
import {
  AVAILABILITY_LABELS,
  SALE_TYPE_LABELS,
  addToMarketCart,
  fetchListingDetails,
  fetchMarketSchemas,
  fetchMyFavorites,
  fetchProductComparisonDetails,
  formatMarketPrice,
  getEffectivePrice,
  getVariantAndTierPrice,
  recordRecentlyViewed,
  submitMarketRequest,
  toggleMarketFavorite,
} from '../services/marketplaceService';
import { supabase } from '../lib/supabase';
import type {
  MarketAttributeSchema,
  MarketCatalogProduct,
  MarketDepartment,
  MarketListing,
  MarketPriceHistoryEntry,
  MarketRequest,
  MarketVariantOption,
} from '../types/marketplace';

export const MarketPage: React.FC<{ initialDeptSlug?: string; customTitle?: string; sectionId?: string }> = ({
  initialDeptSlug,
  customTitle,
  sectionId = 'market',
}) => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(() => isSectionVisible(sectionId, getCachedCommunitySections()));
  useEffect(() => {
    fetchCommunitySections().then((list) => setVisible(isSectionVisible(sectionId, list))).catch(() => {});
    const onSec = () => setVisible(isSectionVisible(sectionId, getCachedCommunitySections()));
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, [sectionId]);
  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] pb-20" dir="rtl">
      {visible ? (
        <ComprehensiveMarketView
          initialDeptSlug={initialDeptSlug}
          customTitle={customTitle}
          onOpenOffers={() => navigate('/offers')}
        />
      ) : (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center gap-3">
          <ShoppingBag size={36} className="text-[#3483FA]" />
          <p className="text-sm font-black">{customTitle || 'السوق المركزي'} مخفي مؤقتاً من الإدارة العامة</p>
          <button onClick={() => navigate('/')} className="px-5 py-2 rounded-xl bg-[#3483FA] text-white text-xs font-extrabold">
            العودة للرئيسية
          </button>
        </div>
      )}
      <MobileBottomNav variant="light" />
    </div>
  );
};

export const OffersPage: React.FC = () => {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(() => isSectionVisible('offers', getCachedCommunitySections()));
  useEffect(() => {
    fetchCommunitySections().then((list) => setVisible(isSectionVisible('offers', list))).catch(() => {});
    const onSec = () => setVisible(isSectionVisible('offers', getCachedCommunitySections()));
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);
  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] pb-20" dir="rtl">
      {visible ? (
        <UnifiedOffersView onBackToMarket={() => navigate('/market')} />
      ) : (
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center gap-3">
          <BadgePercent size={36} className="text-[#3483FA]" />
          <p className="text-sm font-black">قسم العروض مخفي مؤقتاً من الإدارة العامة</p>
          <button onClick={() => navigate('/')} className="px-5 py-2 rounded-xl bg-[#3483FA] text-white text-xs font-extrabold">
            العودة للرئيسية
          </button>
        </div>
      )}
      <MobileBottomNav variant="light" />
    </div>
  );
};

const CONDITION_LABELS: Record<string, string> = {
  new: 'جديد',
  used: 'مستعمل',
  refurbished: 'مجدد',
  service: 'خدمة',
};

export const MarketProductDetailPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [product, setProduct] = useState<MarketCatalogProduct | null>(null);
  const [department, setDepartment] = useState<MarketDepartment | null>(null);
  const [sellers, setSellers] = useState<MarketListing[]>([]);
  const [similarProducts, setSimilarProducts] = useState<MarketListing[]>([]);
  const [schemas, setSchemas] = useState<MarketAttributeSchema[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [selectedSeller, setSelectedSeller] = useState<MarketListing | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<MarketVariantOption | null>(null);
  const [moreFromSelectedBiz, setMoreFromSelectedBiz] = useState<MarketListing[]>([]);
  const [isFav, setIsFav] = useState(false);
  const [toast, setToast] = useState<XToastState | null>(null);

  const [requestSeller, setRequestSeller] = useState<MarketListing | null>(null);
  const [reqKind, setReqKind] = useState<MarketRequest['request_type']>('product_order');
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqQty, setReqQty] = useState(1);
  const [reqFulfillment, setReqFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [reqAddress, setReqAddress] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!productId) return;
    let alive = true;
    setLoading(true);
    setActiveImageIdx(0);
    setImgError(false);

    Promise.all([fetchProductComparisonDetails(productId), fetchMyFavorites()])
      .then(async ([res, favs]) => {
        if (!alive) return;
        setIsFav(favs.some((f) => f.catalog_product_id === productId));
        if (!res) {
          setProduct(null);
          return;
        }
        setProduct(res.product);
        setDepartment(res.department);
        setSellers(res.sellers);
        setSimilarProducts(res.similarProducts);
        const primary = res.sellers[0] || null;
        setSelectedSeller(primary);
        setSelectedVariant(primary?.variants?.[0] || null);

        if (primary) {
          const eff = getEffectivePrice(primary);
          recordRecentlyViewed({
            id: res.product.id,
            kind: 'product',
            path: `/market/product/${res.product.id}`,
            title: res.product.title,
            image: res.product.images?.[0] || primary.images?.[0] || '',
            price: eff.price,
            previousPrice: eff.previousPrice,
            hasActiveOffer: eff.hasActiveOffer,
            currency: primary.currency,
            businessName: primary.business?.name,
          });
        }

        const sc = await fetchMarketSchemas(
          res.product.department_id,
          res.product.product_type_key || undefined,
          true
        );
        if (alive) setSchemas(sc);

        if (primary) {
          void supabase.rpc('market_record_listing_interaction', { p_listing_id: primary.id, p_kind: 'view' });
          void trackMarketEvent({
            eventType: 'listing_view',
            sectionSlug: 'market',
            categorySlug: res.department?.slug || 'products_stores',
            entityType: 'market_catalog_product',
            entityId: res.product.id,
            productKey: res.product.model_number || res.product.title,
            governorate: primary.governorate || primary.business?.city || null,
            priceAmount: getEffectivePrice(primary).price,
            currency: (['YER', 'USD', 'SAR'].includes(primary.currency) ? primary.currency : 'YER') as 'YER' | 'USD' | 'SAR',
          });
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [productId]);

  useEffect(() => {
    setSelectedVariant(selectedSeller?.variants?.[0] || null);
    if (!selectedSeller?.business_id) {
      setMoreFromSelectedBiz([]);
      return;
    }
    const bizId = selectedSeller.business_id;
    const selfId = selectedSeller.id;
    supabase
      .from('market_listings')
      .select('*, businesses (id, name, slug, logo_url, city, is_verified, badge_type, rating, review_count), market_catalog_products(*), market_departments(*)')
      .eq('business_id', bizId)
      .eq('publish_status', 'published')
      .eq('is_banned', false)
      .neq('id', selfId)
      .limit(4)
      .then(({ data }) =>
        setMoreFromSelectedBiz(
          ((data || []) as any[]).map((r) => ({
            ...r,
            images: Array.isArray(r.images) && r.images.length > 0 ? r.images : r.market_catalog_products?.images || [],
            business: r.businesses || null,
            catalog_product: r.market_catalog_products || null,
            department: r.market_departments || null,
          }))
        )
      );
  }, [selectedSeller]);

  const specRows = useMemo(() => {
    if (!product) return [];
    const mergedSpecs = { ...(product.specs || {}), ...(selectedSeller?.custom_specs || {}) };
    const schemaByKey = new Map(schemas.map((s) => [s.field_key, s]));
    return Object.entries(mergedSpecs)
      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
      .map(([k, val]) => {
        const sc = schemaByKey.get(k);
        return { key: k, label: sc?.label_ar || k, value: sc?.unit_ar ? `${val} ${sc.unit_ar}` : String(val) };
      });
  }, [product, schemas, selectedSeller?.custom_specs]);

  const openOrderModal = (seller: MarketListing, kind: MarketRequest['request_type']) => {
    setReqKind(kind);
    setReqQty(seller.min_order_qty || 1);
    setReqFulfillment(seller.delivery_available ? 'delivery' : 'pickup');
    setRequestSeller(seller);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestSeller) return;
    setSubmittingReq(true);
    try {
      const calc = getVariantAndTierPrice(requestSeller, selectedVariant, reqQty);
      await submitMarketRequest({
        listing: requestSeller,
        requestType: reqKind,
        customerName: reqName,
        customerPhone: reqPhone,
        quantity: reqQty,
        variantLabel: selectedVariant?.label,
        fulfillmentMethod: reqFulfillment,
        deliveryAddress: reqFulfillment === 'delivery' ? reqAddress : undefined,
        unitPriceOverride: reqKind === 'quote_request' ? null : calc.unitPrice,
        notes: reqNotes,
      });
      notify(reqKind === 'quote_request' ? 'تم إرسال طلب عرض السعر للتاجر' : 'تم إرسال طلبك للتاجر بنجاح');
      setRequestSeller(null);
      setReqName('');
      setReqPhone('');
      setReqQty(1);
      setReqAddress('');
      setReqNotes('');
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر إرسال الطلب'), 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  if (loading) {
    return (
      <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] p-4 space-y-3" dir="rtl">
        <div className="h-56 rounded-xl bg-[#F3F4F6] animate-pulse" />
        <div className="h-20 rounded-xl bg-[#F3F4F6] animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] flex flex-col items-center justify-center p-6 text-center gap-3" dir="rtl">
        <ShoppingBag size={32} className="text-[#6B7280]" />
        <p className="text-sm font-bold">المنتج غير موجود</p>
        <button onClick={() => navigate('/market')} className="px-5 py-2 rounded-full bg-[#3483FA] text-white text-xs font-black">
          العودة للسوق
        </button>
      </div>
    );
  }

  const gallery = product.images?.length > 0 ? product.images : selectedSeller?.images?.length ? selectedSeller.images : [];
  const activeImg = gallery[activeImageIdx] || gallery[0] || '';

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] pb-24" dir="rtl">
      <XToast toast={toast} />
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]/60 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/market'))}
            aria-label="رجوع"
            className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#171717] shrink-0"
          >
            <ArrowRight size={18} />
          </button>
          <h1 className="text-[13.5px] font-bold text-[#171717] truncate">{product.title}</h1>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              const added = await toggleMarketFavorite({ catalogProductId: product.id });
              setIsFav(added);
              notify(added ? 'تم الحفظ في المفضلة' : 'تمت الإزالة من المفضلة');
            } catch (err: any) {
              notify(toArabicMarketError(err, 'يرجى تسجيل الدخول'), 'error');
            }
          }}
          className="w-8 h-8 rounded-full border border-[#E5E7EB] flex items-center justify-center shrink-0"
        >
          <Heart size={15} className={isFav ? 'fill-rose-500 text-rose-500' : 'text-[#171717]'} />
        </button>
      </header>

      <div className="max-w-3xl mx-auto divide-y divide-[#E5E7EB]/50">
        <div className="bg-[#FFFFFF]">
          <div
            onClick={() => activeImg && !imgError && setLightboxOpen(true)}
            className="relative h-64 sm:h-80 bg-[#FFFFFF] flex items-center justify-center overflow-hidden cursor-pointer"
          >
            {activeImg && !imgError ? (
              <img src={activeImg} alt={product.title} loading="eager" onError={() => setImgError(true)} className="w-full h-full object-contain" />
            ) : (
              <Store size={42} className="text-[#6B7280]" />
            )}
            {selectedSeller && getEffectivePrice(selectedSeller).hasActiveOffer && (
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#3483FA] text-white text-[11px] font-black flex items-center gap-1 shadow">
                <BadgePercent size={12} />
                {getEffectivePrice(selectedSeller).discountPercent > 0
                  ? `عرض · خصم ${getEffectivePrice(selectedSeller).discountPercent}%`
                  : 'عرض خاص'}
              </span>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 py-2 border-t border-[#E5E7EB]/30">
              {gallery.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setImgError(false);
                    setActiveImageIdx(idx);
                  }}
                  className={`h-1 transition-all ${idx === activeImageIdx ? 'w-5 bg-white' : 'w-1.5 bg-[#D1D5DB]'}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="px-3.5 py-3 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B7280]">
            <span>{department?.name_ar || 'الكتالوج'}</span>
            <span>·</span>
            <span className="text-[#171717] font-bold">{product.brand_name}</span>
            {product.model_number && (
              <>
                <span>·</span>
                <span dir="ltr">{product.model_number}</span>
              </>
            )}
          </div>
          <h2 className="text-base font-black text-[#171717] leading-snug">{product.title}</h2>
          <p className="text-[10.5px] text-[#6B7280]" dir="ltr">
            SKU: {product.sku_internal} {product.gtin ? `· GTIN: ${product.gtin}` : ''}
          </p>
        </div>

        {selectedSeller && (() => {
          const calc = getVariantAndTierPrice(selectedSeller, selectedVariant, selectedSeller.min_order_qty || 1);
          const phone = selectedSeller.contact_phone || selectedSeller.business?.phone;
          const wa = selectedSeller.contact_whatsapp || selectedSeller.business?.whatsapp || phone;
          const waMsg = [
            `مرحباً، أرغب بالاستفسار عن المنتج: ${product.title}`,
            selectedVariant?.label ? `الخيار: ${selectedVariant.label}` : '',
            product.brand_name ? `الماركة: ${product.brand_name}` : '',
            product.model_number ? `الموديل: ${product.model_number}` : '',
            `السعر المعروض: ${formatMarketPrice(calc.unitPrice, selectedSeller.currency)}`,
            `البائع: ${selectedSeller.business?.name || 'متجر في يمن ريتنج'}`,
            typeof window !== 'undefined' ? `الرابط: ${window.location.href}` : '',
          ]
            .filter(Boolean)
            .join('\n');
          const waHref = toWaLink(wa || undefined, waMsg);
          const variants = Array.isArray(selectedSeller.variants) ? selectedSeller.variants : [];
          const tiers = Array.isArray(selectedSeller.price_tiers) ? selectedSeller.price_tiers : [];
          const activeStock = selectedVariant ? selectedVariant.stock_qty : selectedSeller.stock_qty;

          return (
            <div className="px-3.5 py-3 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className={`text-xl font-black font-mono ${calc.hasActiveOffer ? 'text-[#00A650]' : 'text-[#3483FA]'}`}>
                    {formatMarketPrice(calc.unitPrice, selectedSeller.currency)}
                  </span>
                  {calc.hasActiveOffer && calc.previousPrice !== null && (
                    <span className="text-xs text-[#6B7280] line-through font-mono">
                      {formatMarketPrice(calc.previousPrice, selectedSeller.currency)}
                    </span>
                  )}
                </div>
                {calc.hasActiveOffer && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#3483FA] text-white text-[10px] font-black">
                    {calc.discountPercent > 0 ? `عرض · خصم ${calc.discountPercent}%` : 'عرض'}
                  </span>
                )}
              </div>

              {selectedSeller.business_id && (
                <button
                  type="button"
                  onClick={() => navigate(`/business-page/${selectedSeller.business_id}`)}
                  className="w-full py-2 px-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#3483FA] flex items-center justify-between text-right transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Store size={15} className="text-[#3483FA] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[#171717] flex items-center gap-1 truncate">
                        <span>{selectedSeller.business?.name || 'صفحة المنشأة'}</span>
                        {selectedSeller.business?.is_verified && (
                          <VerifiedBadge type={(selectedSeller.business.badge_type as any) || 'blue'} size={12} />
                        )}
                      </p>
                      <p className="text-[10px] text-[#6B7280]">زيارة المتجر ومشاهدة جميع المنتجات والخدمات</p>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-[#6B7280] shrink-0" />
                </button>
              )}

              {variants.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#4B5563]">اختر المواصفة / الخيار:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {variants.map((v) => {
                      const active = selectedVariant?.id === v.id;
                      const out = v.stock_qty <= 0;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={out}
                          onClick={() => setSelectedVariant(v)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition ${
                            active
                              ? 'bg-[#3483FA] text-white border-white'
                              : out
                                ? 'border-[#E5E7EB]/40 text-[#6B7280] line-through'
                                : 'border-[#E5E7EB] text-[#171717] hover:border-[#3483FA]'
                          }`}
                        >
                          {active && <Check size={11} />}
                          <span>{v.label}</span>
                          {v.price ? <span className="font-mono text-[10px]">({formatMarketPrice(v.price, selectedSeller.currency)})</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tiers.length > 0 && (
                <div className="p-2.5 rounded-xl border border-[#E5E7EB]/70 bg-[#F9FAFB] space-y-1.5">
                  <p className="text-[11px] font-black text-[#171717]">أسعار الكميات والجملة:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-2 gap-1.5">
                    {tiers.map((t, idx) => (
                      <div key={idx} className="px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-[11px] flex justify-between">
                        <span className="text-[#4B5563]">{t.min_qty}+ قطعة</span>
                        <span className="font-black text-[#3483FA] font-mono">{formatMarketPrice(t.unit_price, selectedSeller.currency)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#4B5563]">
                <span>الحالة: <strong className="text-[#171717]">{CONDITION_LABELS[selectedSeller.condition]}</strong></span>
                <span>التوفر: <strong className="text-[#3483FA]">{AVAILABILITY_LABELS[selectedSeller.availability_status]}</strong></span>
                {activeStock !== null && activeStock !== undefined && (
                  <span>المخزون: <strong className="text-[#171717]">{activeStock}</strong></span>
                )}
                <span>البيع: <strong className="text-[#171717]">{SALE_TYPE_LABELS[selectedSeller.sale_type || 'retail']}</strong></span>
                {(selectedSeller.min_order_qty || 1) > 1 && (
                  <span>الحد الأدنى للطلب: <strong className="text-[#171717]">{selectedSeller.min_order_qty}</strong></span>
                )}
                {selectedSeller.warranty_text && <span>الضمان: <strong className="text-[#171717]">{selectedSeller.warranty_text}</strong></span>}
                {selectedSeller.delivery_available && (
                  <span className="inline-flex items-center gap-1 text-[#171717]"><Truck size={12} className="text-[#3483FA]" /> توصيل متاح</span>
                )}
                {selectedSeller.pickup_available !== false && (
                  <span className="text-[#171717]">استلام من المنشأة متاح</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {calc.unitPrice !== null && (
                  <button
                    type="button"
                    onClick={() => openOrderModal(selectedSeller, selectedSeller.sale_type === 'wholesale' ? 'bulk_order' : 'product_order')}
                    className="flex-1 min-w-[120px] py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black"
                  >
                    {selectedSeller.sale_type === 'wholesale' ? 'طلب كمية جملة' : 'طلب المنتج'}
                  </button>
                )}
                {(selectedSeller.allow_quote_request || calc.unitPrice === null || selectedSeller.sale_type !== 'retail') && (
                  <button
                    type="button"
                    onClick={() => openOrderModal(selectedSeller, 'quote_request')}
                    className="px-4 py-2.5 rounded-full border border-[#3483FA] text-[#3483FA] text-xs font-black flex items-center gap-1"
                  >
                    <FileText size={13} />
                    طلب عرض سعر
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await addToMarketCart(selectedSeller.id, selectedSeller.min_order_qty || 1);
                      notify('تمت الإضافة إلى سلة المشتريات');
                    } catch (err: any) {
                      notify(toArabicMarketError(err, 'يرجى تسجيل الدخول لإضافة للسلة'), 'error');
                    }
                  }}
                  className="px-4 py-2.5 rounded-full border border-[#E5E7EB] text-[#171717] text-xs font-bold flex items-center gap-1"
                >
                  <ShoppingCart size={13} /> للسلة
                </button>
                {waHref && (
                  <a href={waHref} target="_blank" rel="noreferrer" onClick={() => { void trackMarketEvent({ eventType: 'contact_click', sectionSlug: selectedSeller.department?.slug || 'market', entityType: 'listing', entityId: selectedSeller.id, productKey: product.title, governorate: selectedSeller.governorate || selectedSeller.business?.city || null, source: 'product_detail', dedupWindow: 'hour', metadata: { channel: 'whatsapp', business_id: selectedSeller.business_id } }); }} className="p-2.5 rounded-full border border-[#E5E7EB] text-[#3483FA] hover:border-[#3483FA] hover:bg-[#E3EDFB] transition" aria-label="واتساب">
                    <MessageCircle size={15} />
                  </a>
                )}
                {phone && (
                  <a href={`tel:${phone}`} className="p-2.5 rounded-full border border-[#E5E7EB] text-[#171717]" aria-label="اتصال">
                    <Phone size={15} />
                  </a>
                )}
              </div>
            </div>
          );
        })()}

        <section className="px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-[#171717]">مقارنة التجار لنفس المنتج ({sellers.length})</h3>
            <span className="text-[10px] text-[#6B7280]">مرتبة بالأقل سعراً</span>
          </div>
          {sellers.length === 0 ? (
            <p className="py-4 text-xs text-[#6B7280] text-center">لا توجد عروض تجار متاحة حالياً</p>
          ) : (
            <div className="divide-y divide-[#E5E7EB]/50">
              {sellers.map((s) => {
                const eff = getEffectivePrice(s);
                const picked = selectedSeller?.id === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => setSelectedSeller(s)}
                    className={`py-2.5 flex items-center justify-between gap-2 cursor-pointer ${picked ? 'bg-[#E3EDFB] -mx-2 px-2 rounded-xl' : ''}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (s.business_id) navigate(`/business-page/${s.business_id}`);
                          }}
                          className="text-xs font-bold text-[#171717] truncate hover:underline"
                        >
                          {s.business?.name || 'بائع مسجل'}
                        </button>
                        {s.business?.is_verified && <VerifiedBadge type={(s.business.badge_type as any) || 'blue'} size={12} />}
                      </div>
                      <p className="text-[10.5px] text-[#6B7280]">
                        {s.governorate || s.business?.city || 'اليمن'} · {CONDITION_LABELS[s.condition]} · {AVAILABILITY_LABELS[s.availability_status]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-black font-mono ${eff.hasActiveOffer ? 'text-[#00A650]' : 'text-[#3483FA]'}`}>
                        {formatMarketPrice(eff.price, s.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openOrderModal(s, 'product_order');
                        }}
                        className="px-3 py-1 rounded-full bg-[#3483FA] text-white text-[10.5px] font-black"
                      >
                        طلب
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {specRows.length > 0 && (
          <section className="px-3.5 py-3 space-y-2">
            <h3 className="text-xs font-black text-[#171717]">المواصفات الفنية</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              {specRows.map((row) => (
                <div key={row.key} className="flex items-center gap-1 min-w-0">
                  <span className="text-[#6B7280] shrink-0">{row.label}:</span>
                  <span className="text-[#171717] font-semibold truncate">{row.value}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {product.description && (
          <section className="px-3.5 py-3 space-y-1">
            <h3 className="text-xs font-black text-[#171717]">الوصف</h3>
            <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">{product.description}</p>
          </section>
        )}

        <AdBanner section="market" slot="slot_2" />

        <div className="px-3.5 py-2">
        <ProductQuestionsSection catalogProductId={product.id} businessId={selectedSeller?.business_id} sellerUserId={(selectedSeller as any)?.seller_user_id} />
      </div>

      {moreFromSelectedBiz.length > 0 && (
          <section className="px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#171717]">من نفس المتجر</h3>
              {selectedSeller?.business_id && (
                <button
                  type="button"
                  onClick={() => navigate(`/business-page/${selectedSeller.business_id}`)}
                  className="text-[11px] font-bold text-[#3483FA]"
                >
                  كل منتجات المتجر
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2">
              {moreFromSelectedBiz.map((m) => (
                <MarketListingCard key={m.id} listing={m} />
              ))}
            </div>
          </section>
        )}

        {similarProducts.length > 0 && (
          <section className="px-3.5 py-3 space-y-2">
            <h3 className="text-xs font-black text-[#171717]">منتجات مشابهة ومقترحة</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {similarProducts.map((sim) => (
                <MarketListingCard key={sim.id} listing={sim} />
              ))}
            </div>
          </section>
        )}
      </div>

      {lightboxOpen && activeImg && (
        <div className="fixed inset-0 z-[99999] bg-white flex flex-col justify-between p-4" onClick={() => setLightboxOpen(false)} dir="rtl">
          <div className="flex justify-between items-center">
            <button type="button" onClick={() => setLightboxOpen(false)} className="w-9 h-9 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#171717]">
              <ArrowRight size={18} />
            </button>
            <button type="button" onClick={() => setLightboxOpen(false)} className="w-9 h-9 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#171717]">
              <X size={18} />
            </button>
          </div>
          <img src={activeImg} alt={product.title} className="max-h-[78vh] w-full object-contain mx-auto" onClick={(e) => e.stopPropagation()} />
          <div />
        </div>
      )}

      <XBottomSheet variant="light" isOpen={Boolean(requestSeller)} onClose={() => setRequestSeller(null)}>
        <form onSubmit={handleSubmitOrder} className="p-4 space-y-3 text-[#171717]" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h3 className="text-sm font-black text-[#171717]">
              {reqKind === 'quote_request' ? 'طلب عرض سعر / كمية' : 'طلب من'} {requestSeller?.business?.name || 'البائع'}
            </h3>
            <button type="button" onClick={() => setRequestSeller(null)} className="text-xs text-[#6B7280]">
              رجوع
            </button>
          </div>

          {selectedVariant && (
            <p className="text-[11px] text-[#3483FA] font-bold">الخيار المحدد: {selectedVariant.label}</p>
          )}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setReqFulfillment('delivery')}
              className={`py-2 rounded-xl border font-bold ${
                reqFulfillment === 'delivery' ? 'bg-[#3483FA] text-white border-white' : 'border-[#E5E7EB] text-[#4B5563]'
              }`}
            >
              توصيل للعنوان
            </button>
            <button
              type="button"
              onClick={() => setReqFulfillment('pickup')}
              className={`py-2 rounded-xl border font-bold ${
                reqFulfillment === 'pickup' ? 'bg-[#3483FA] text-white border-white' : 'border-[#E5E7EB] text-[#4B5563]'
              }`}
            >
              استلام من المنشأة
            </button>
          </div>

          <input
            type="text"
            required
            placeholder="الاسم الكامل / اسم الجهة *"
            value={reqName}
            onChange={(e) => setReqName(e.target.value)}
            className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              required
              placeholder="رقم الهاتف *"
              value={reqPhone}
              onChange={(e) => setReqPhone(e.target.value)}
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
            <input
              type="number"
              min={requestSeller?.min_order_qty || 1}
              value={reqQty}
              onChange={(e) => setReqQty(Math.max(requestSeller?.min_order_qty || 1, Number(e.target.value)))}
              placeholder="الكمية"
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
          </div>
          {reqFulfillment === 'delivery' && (
            <input
              type="text"
              placeholder="عنوان التوصيل (المحافظة والشارع)"
              value={reqAddress}
              onChange={(e) => setReqAddress(e.target.value)}
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
          )}
          <textarea
            rows={2}
            placeholder={reqKind === 'quote_request' ? 'تفاصيل الكمية والمواصفات المطلوبة لعرض السعر...' : 'ملاحظات إضافية...'}
            value={reqNotes}
            onChange={(e) => setReqNotes(e.target.value)}
            className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
          />
          <button type="submit" disabled={submittingReq} className="w-full py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black">
            {submittingReq ? 'جارٍ الإرسال...' : reqKind === 'quote_request' ? 'إرسال طلب عرض السعر' : 'تأكيد الطلب'}
          </button>
        </form>
      </XBottomSheet>
      <MobileBottomNav variant="light" />
    </div>
  );
};

export const MarketListingDetailPage: React.FC = () => {
  const { listingId } = useParams<{ listingId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [listing, setListing] = useState<MarketListing | null>(null);
  const [priceHistory, setPriceHistory] = useState<MarketPriceHistoryEntry[]>([]);
  const [moreFromBusiness, setMoreFromBusiness] = useState<MarketListing[]>([]);
  const [similarListings, setSimilarListings] = useState<MarketListing[]>([]);
  const [schemas, setSchemas] = useState<MarketAttributeSchema[]>([]);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [toast, setToast] = useState<XToastState | null>(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqType, setReqType] = useState<MarketRequest['request_type']>('service_inquiry');
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqQty, setReqQty] = useState(1);
  const [reqDate, setReqDate] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!listingId) return;
    let alive = true;
    setLoading(true);
    setActiveImgIdx(0);
    setImgError(false);

    fetchListingDetails(listingId)
      .then(async (res) => {
        if (!alive) return;
        if (!res) {
          setListing(null);
          return;
        }
        setListing(res.listing);
        setPriceHistory(res.priceHistory);
        setMoreFromBusiness(res.moreFromBusiness);
        setSimilarListings(res.similarListings);

        const eff = getEffectivePrice(res.listing);
        recordRecentlyViewed({
          id: res.listing.id,
          kind: 'listing',
          path: `/market/listing/${res.listing.id}`,
          title: res.listing.title,
          image: res.listing.images?.[0] || '',
          price: eff.price,
          previousPrice: eff.previousPrice,
          hasActiveOffer: eff.hasActiveOffer,
          currency: res.listing.currency,
          businessName: res.listing.business?.name,
        });

        const deptSlug = res.listing.department?.slug || '';
        setReqType(
          res.listing.listing_kind === 'product'
            ? 'product_order'
            : ['hotels_stays', 'health_medical', 'transport_travel', 'education_training'].includes(deptSlug)
              ? 'booking_request'
              : 'service_inquiry'
        );
        const sc = await fetchMarketSchemas(res.listing.department_id, res.listing.catalog_product?.product_type_key || undefined, true);
        if (alive) setSchemas(sc);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [listingId]);

  const attrRows = useMemo(() => {
    if (!listing) return [];
    const bag =
      listing.listing_kind === 'product'
        ? { ...(listing.catalog_product?.specs || {}), ...(listing.custom_specs || {}) }
        : { ...(listing.service_attrs || {}), ...(listing.custom_specs || {}) };
    const byKey = new Map(schemas.map((s) => [s.field_key, s]));
    return Object.entries(bag)
      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
      .map(([k, val]) => {
        const sc = byKey.get(k);
        return { key: k, label: sc?.label_ar || k, value: sc?.unit_ar ? `${val} ${sc.unit_ar}` : String(val) };
      });
  }, [listing, schemas]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    setSubmitting(true);
    try {
      await submitMarketRequest({
        listing,
        requestType: reqType,
        customerName: reqName,
        customerPhone: reqPhone,
        quantity: reqQty,
        preferredDate: reqDate,
        notes: reqNotes,
      });
      notify('تم إرسال طلبك بنجاح');
      setReqOpen(false);
      setReqName('');
      setReqPhone('');
      setReqDate('');
      setReqNotes('');
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر إرسال الطلب'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] p-4 space-y-3" dir="rtl">
        <div className="h-56 rounded-xl bg-[#F3F4F6] animate-pulse" />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] flex flex-col items-center justify-center p-6 text-center gap-3" dir="rtl">
        <Info size={32} className="text-[#6B7280]" />
        <p className="text-sm font-bold">الإدراج غير موجود</p>
        <button onClick={() => navigate('/market')} className="px-5 py-2 rounded-full bg-[#3483FA] text-white text-xs font-black">
          العودة للسوق
        </button>
      </div>
    );
  }

  const eff = getEffectivePrice(listing);
  const imgs = listing.images || [];
  const activeImg = imgs[activeImgIdx] || imgs[0] || '';
  const phone = listing.contact_phone || listing.business?.phone;
  const wa = listing.contact_whatsapp || listing.business?.whatsapp || phone;
  const waMsg = [
    `مرحباً، أرغب بالاستفسار عن: ${listing.title}`,
    listing.department?.name_ar ? `القسم: ${listing.department.name_ar}` : '',
    `السعر المعلن: ${formatMarketPrice(eff.price, listing.currency)}`,
    listing.business?.name ? `المنشأة: ${listing.business.name}` : '',
    typeof window !== 'undefined' ? `الرابط: ${window.location.href}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const waHref = toWaLink(wa || undefined, waMsg);
  const isHealthDept = listing.department?.slug === 'health_medical';

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#171717] pb-24" dir="rtl">
      <XToast toast={toast} />
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]/60 px-3 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/market'))}
          aria-label="رجوع"
          className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#171717] shrink-0"
        >
          <ArrowRight size={18} />
        </button>
        <h1 className="text-[13.5px] font-bold text-[#171717] truncate">{listing.title}</h1>
      </header>

      <div className="max-w-3xl mx-auto divide-y divide-[#E5E7EB]/50">
        {activeImg && !imgError && (
          <div className="bg-[#FFFFFF]">
            <div className="relative h-64 sm:h-80 bg-[#FFFFFF] overflow-hidden">
              <img src={activeImg} alt={listing.title} loading="eager" onError={() => setImgError(true)} className="w-full h-full object-contain" />
              {eff.hasActiveOffer && (
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#3483FA] text-white text-[11px] font-black shadow">
                  {eff.discountPercent > 0 ? `عرض · خصم ${eff.discountPercent}%` : 'عرض'}
                </span>
              )}
            </div>
            {imgs.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 py-2">
                {imgs.map((_, i) => (
                  <button key={i} type="button" onClick={() => setActiveImgIdx(i)} className={`h-1 ${i === activeImgIdx ? 'w-5 bg-[#3483FA]' : 'w-1.5 bg-[#D1D5DB]'}`} />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="px-3.5 py-3 space-y-2">
          <div className="flex items-center gap-2 text-[11px] text-[#6B7280]">
            <span>{listing.department?.name_ar}</span>
            <span>·</span>
            <span className="text-[#3483FA] font-bold">{AVAILABILITY_LABELS[listing.availability_status]}</span>
          </div>
          <h2 className="text-base font-black text-[#171717]">{listing.title}</h2>
          <div className="flex items-baseline gap-2">
            <span className={`text-xl font-black font-mono ${eff.hasActiveOffer ? 'text-[#00A650]' : 'text-[#3483FA]'}`}>
              {formatMarketPrice(eff.price, listing.currency)}
            </span>
            {eff.hasActiveOffer && eff.previousPrice !== null && (
              <span className="text-xs text-[#6B7280] line-through font-mono">
                {formatMarketPrice(eff.previousPrice, listing.currency)}
              </span>
            )}
          </div>

          {listing.business && (
            <button
              type="button"
              onClick={() => navigate(`/business-page/${listing.business_id}`)}
              className="w-full py-2 px-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between text-right"
            >
              <span className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                <Store size={14} className="text-[#3483FA]" />
                {listing.business.name}
                {listing.business.is_verified && <VerifiedBadge type={(listing.business.badge_type as any) || 'blue'} size={13} />}
              </span>
              <ExternalLink size={14} className="text-[#6B7280]" />
            </button>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReqOpen(true)}
              className="flex-1 py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black"
            >
              {(listing as any).listing_format === 'vehicle' || (listing as any).listing_format === 'classified' ? 'طلب معاينة / تواصل مع المعلن' : reqType === 'booking_request' ? 'طلب حجز / موعد' : 'طلب الخدمة'}
            </button>
            {(listing.allow_quote_request || eff.price === null) && (
              <button
                type="button"
                onClick={() => {
                  setReqType('quote_request');
                  setReqOpen(true);
                }}
                className="px-4 py-2.5 rounded-full border border-[#3483FA] text-[#3483FA] text-xs font-black"
              >
                عرض سعر
              </button>
            )}
            {waHref && Boolean(listing.business?.is_verified || (listing.business?.badge_type && listing.business.badge_type !== 'none') || listing.ad_tier !== 'free') && (
              <a href={waHref} target="_blank" rel="noreferrer" onClick={() => { void trackMarketEvent({ eventType: 'contact_click', sectionSlug: listing.department?.slug || 'market', entityType: 'listing', entityId: listing.id, productKey: listing.title, governorate: listing.governorate || listing.business?.city || null, source: 'listing_detail', dedupWindow: 'hour', metadata: { channel: 'whatsapp', business_id: listing.business_id } }); }} className="p-2.5 rounded-full border border-[#E5E7EB] text-[#3483FA] hover:border-[#3483FA] hover:bg-[#E3EDFB] transition" aria-label="واتساب">
                <MessageCircle size={15} />
              </a>
            )}
            {phone && (
              <a href={`tel:${phone}`} className="p-2.5 rounded-full border border-[#E5E7EB] text-[#171717]" aria-label="اتصال">
                <Phone size={15} />
              </a>
            )}
          </div>

          {isHealthDept && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1">تنبيه: المواعيد والأسعار المعلنة استرشادية ولا تُعد ضماناً لأي نتيجة علاجية.</p>
          )}
        </div>

        {listing.description && (
          <div className="px-3.5 py-3 space-y-1">
            <h3 className="text-xs font-black text-[#171717]">الوصف والتفاصيل</h3>
            <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">{listing.description}</p>
          </div>
        )}
        {attrRows.length > 0 && (
          <div className="px-3.5 py-3 space-y-2">
            <h3 className="text-xs font-black text-[#171717]">المواصفات</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              {attrRows.map((row) => (
                <div key={row.key} className="flex items-center gap-1 min-w-0">
                  <span className="text-[#6B7280] shrink-0">{row.label}:</span>
                  <span className="text-[#171717] font-semibold truncate">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {priceHistory.length > 0 && (
          <div className="px-3.5 py-3 space-y-1.5">
            <h3 className="text-xs font-black text-[#171717] flex items-center gap-1">
              <History size={13} /> سجل تغير السعر
            </h3>
            {priceHistory.slice(0, 4).map((h) => (
              <div key={h.id} className="flex justify-between text-[11px] text-[#6B7280]">
                <span>{new Date(h.changed_at).toLocaleDateString('ar-YE')}</span>
                <span className="text-[#171717] font-mono">{formatMarketPrice(h.new_price, h.currency)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="px-3.5 py-2">
        <ProductQuestionsSection listingId={listing.id} catalogProductId={listing.catalog_product_id} businessId={listing.business_id} sellerUserId={(listing as any)?.seller_user_id} />
      </div>

      {moreFromBusiness.length > 0 && (
          <div className="px-3.5 py-3 space-y-2">
            <h3 className="text-xs font-black text-[#171717]">المزيد من {listing.business?.name}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {moreFromBusiness.map((m) => (
                <MarketListingCard key={m.id} listing={m} />
              ))}
            </div>
          </div>
        )}
        {similarListings.length > 0 && (
          <div className="px-3.5 py-3 space-y-2">
            <h3 className="text-xs font-black text-[#171717]">مشابهة في القسم</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {similarListings.map((sim) => (
                <MarketListingCard key={sim.id} listing={sim} />
              ))}
            </div>
          </div>
        )}
      </div>

      <XBottomSheet variant="light" isOpen={reqOpen} onClose={() => setReqOpen(false)}>
        <form onSubmit={handleRequestSubmit} className="p-4 space-y-3 text-[#171717]" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5">
            <h3 className="text-sm font-black text-[#171717]">
              {reqType === 'booking_request' ? 'إرسال طلب حجز' : reqType === 'quote_request' ? 'طلب عرض سعر' : 'طلب الخدمة'}
            </h3>
            <button type="button" onClick={() => setReqOpen(false)} className="text-xs text-[#6B7280]">
              رجوع
            </button>
          </div>
          <input
            type="text"
            required
            placeholder="الاسم الكامل *"
            value={reqName}
            onChange={(e) => setReqName(e.target.value)}
            className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              required
              placeholder="رقم الهاتف / واتساب *"
              value={reqPhone}
              onChange={(e) => setReqPhone(e.target.value)}
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
            <input
              type="number"
              min={1}
              value={reqQty}
              onChange={(e) => setReqQty(Math.max(1, Number(e.target.value)))}
              placeholder="الكمية"
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
          </div>
          {reqType === 'booking_request' && (
            <input
              type="text"
              placeholder="الموعد المفضل"
              value={reqDate}
              onChange={(e) => setReqDate(e.target.value)}
              className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
            />
          )}
          <textarea
            rows={2}
            placeholder="ملاحظات..."
            value={reqNotes}
            onChange={(e) => setReqNotes(e.target.value)}
            className="w-full !bg-white !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#3483FA] !rounded-2xl !px-3.5 !py-2.5 text-xs"
          />
          <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-full bg-[#3483FA] text-white text-xs font-black">
            {submitting ? 'جارٍ الإرسال...' : 'إرسال الطلب'}
          </button>
        </form>
      </XBottomSheet>
      <MobileBottomNav variant="light" />
    </div>
  );
};
