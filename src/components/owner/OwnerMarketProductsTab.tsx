import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgePercent,
  CheckSquare,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  ImagePlus,
  Megaphone,
  Package,
  Plus,
  Square,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { YRSelect } from '../common/YRSelect';
import { removeImageBackgroundPreview } from '../../lib/imageUtils';
import { XBottomSheet } from '../ui/XBottomSheet';
import { YEMEN_CITIES } from '../../config/citiesConfig';
import { useBackClose } from '../admin/accounts-pages/AndroidAdminKit';
import { XToast, XToastState, toArabicMarketError } from '../common/XMarketUI';
import {
  AVAILABILITY_LABELS,
  FULFILLMENT_STAGE_LABELS,
  adjustListingStock,
  bulkUpdateBusinessListings,
  createMarketOffer,
  deleteBusinessMarketListing,
  fetchBusinessInventoryLogs,
  fetchBusinessMarketListings,
  fetchBusinessMarketPackageLimits,
  fetchBusinessMarketRequests,
  fetchEligiblePromotionOrders,
  fetchMarketCurrencies,
  fetchMarketDepartments,
  fetchMarketGeneralSettings,
  fetchMarketSchemas,
  fetchMarketTaxonomyRequests,
  fetchProductCatalogRequests,
  formatMarketPrice,
  getAdTierBadgeLabel,
  getEffectivePrice,
  isFieldVisibleForValues,
  isListingPromotionActive,
  normalizeArabicText,
  promoteListingWithOrder,
  searchCatalogProducts,
  submitMarketTaxonomyRequest,
  submitProductCatalogRequest,
  updateMarketOrderStage,
  uploadMarketImageDedup,
  upsertMarketListing,
} from '../../services/marketplaceService';
import {
  fetchActiveWeddingCategories,
  fetchMyBusinessWeddingLinks,
  upsertWeddingBusinessLink,
  WeddingGuideBusinessLink,
  WeddingGuideCategory,
} from '../../services/weddingGuideService';
import type {
  MarketAttributeSchema,
  MarketCatalogProduct,
  MarketCurrency,
  MarketGeneralSettings,
  MarketCurrencyRecord,
  MarketDepartment,
  MarketInventoryLog,
  MarketListing,
  MarketOffer,
  MarketPriceTier,
  MarketProductRequest,
  MarketRequest,
  MarketTaxonomyRequest,
  MarketVariantOption,
} from '../../types/marketplace';

interface Props {
  businessData: { id: string; name?: string; city?: string; phone?: string; whatsapp?: string };
  onOpenAdsSubscriptionTab: () => void;
  onBack?: () => void;
}

interface ParsedImportRow {
  rowNum: number;
  title: string;
  departmentName: string;
  departmentId: string;
  price: number | null;
  currency: MarketCurrency;
  stockQty: number;
  saleType: 'retail' | 'wholesale' | 'both';
  governorate: string;
  description: string;
  sellerSku: string;
  status: 'ready' | 'duplicate' | 'error';
  errorMsg?: string;
}

const INPUT_CLS =
  'w-full !bg-[#F9FAFB] !text-[#171717] !border !border-[#E5E7EB] focus:!border-[#C8102E] focus:!bg-white !rounded-xl !px-3.5 !py-2.5 text-xs placeholder-[#6B7280] outline-none transition';

function parseCsvLines(raw: string): string[][] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const sep = lines[0].includes('\t') ? '\t' : ',';
  return lines.map((line) => {
    if (sep === '\t') return line.split('\t').map((c) => c.trim());
    const cells: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  });
}

export const OwnerMarketProductsTab: React.FC<Props> = ({ businessData, onOpenAdsSubscriptionTab, onBack }) => {
  const [subTab, setSubTab] = useState<'listings' | 'requests' | 'import' | 'inventory' | 'catalog_requests'>('listings');
  const [marketSettings, setMarketSettings] = useState<MarketGeneralSettings | null>(null);

  useEffect(() => {
    fetchMarketGeneralSettings().then((s) => setMarketSettings(s)).catch(() => {});
  }, []);
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [schemas, setSchemas] = useState<MarketAttributeSchema[]>([]);
  const [currencies, setCurrencies] = useState<MarketCurrencyRecord[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<MarketCatalogProduct[]>([]);
  const [myListings, setMyListings] = useState<MarketListing[]>([]);
  const [customerRequests, setCustomerRequests] = useState<MarketRequest[]>([]);
  const [catalogRequests, setCatalogRequests] = useState<MarketProductRequest[]>([]);
  const [taxonomyRequests, setTaxonomyRequests] = useState<MarketTaxonomyRequest[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<MarketInventoryLog[]>([]);
  const [promoOrders, setPromoOrders] = useState<any[]>([]);
  const [packageLimits, setPackageLimits] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<XToastState | null>(null);

  // نموذج الإضافة والتعديل الفردي
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [mode, setMode] = useState<'catalog_product' | 'service' | 'request_new_product'>('catalog_product');
  const [editingListing, setEditingListing] = useState<MarketListing | null>(null);
  const [pickedCatalogId, setPickedCatalogId] = useState('');
  const [deptId, setDeptId] = useState('');
  const [productTypeKey, setProductTypeKey] = useState('');
  const [title, setTitle] = useState('');
  const [brandName, setBrandName] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [gtin, setGtin] = useState('');
  const [sellerSku, setSellerSku] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [bgPreview, setBgPreview] = useState<{
    originalFile: File;
    originalUrl: string;
    processedBlob: Blob;
    processedUrl: string;
  } | null>(null);
  const [imageHashes, setImageHashes] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [serviceAttrs, setServiceAttrs] = useState<Record<string, any>>({});
  const [customSpecsList, setCustomSpecsList] = useState<Array<{ key: string; value: string }>>([]);
  const [variants, setVariants] = useState<MarketVariantOption[]>([]);
  const [priceTiers, setPriceTiers] = useState<MarketPriceTier[]>([]);
  const [allowQuoteRequest, setAllowQuoteRequest] = useState(false);
  const [pickupAvailable, setPickupAvailable] = useState(true);
  const [alwaysInStock, setAlwaysInStock] = useState(false);
  const [lowStockThreshold, setLowStockThreshold] = useState('3');
  const [allowOrderWhenOut, setAllowOrderWhenOut] = useState(false);

  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<MarketCurrency>('YER');
  const [stockQty, setStockQty] = useState('1');
  const [saleType, setSaleType] = useState<'retail' | 'wholesale' | 'both'>('retail');
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [availability, setAvailability] = useState<MarketListing['availability_status']>('in_stock');
  const [condition, setCondition] = useState<MarketListing['condition']>('new');
  const [warrantyText, setWarrantyText] = useState('');
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [governorate, setGovernorate] = useState(businessData.city || 'صنعاء');
  const [contactPhone, setContactPhone] = useState(businessData.phone || '');
  const [contactWhatsapp, setContactWhatsapp] = useState(businessData.whatsapp || businessData.phone || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // التعديل الجماعي
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkPricePct, setBulkPricePct] = useState('');
  const [bulkFixedPrice, setBulkFixedPrice] = useState('');
  const [bulkStockQty, setBulkStockQty] = useState('');
  const [bulkPubStatus, setBulkPubStatus] = useState<string>('');
  const [bulkSaving, setBulkSaving] = useState(false);

  // الاستيراد الجماعي CSV/Excel
  const [importRaw, setImportRaw] = useState('');
  const [importPreview, setImportPreview] = useState<ParsedImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<{ ok: number; fail: number } | null>(null);

  // رفع الصور الجماعي واقتراح الربط
  const [bulkImgProposals, setBulkImgProposals] = useState<Array<{ fileName: string; url: string; hash: string; targetListingId: string }>>([]);
  const [uploadingBulkImgs, setUploadingBulkImgs] = useState(false);

  // إضافة تصنيف/ماركة/وحدة/خاصية يدوياً
  const [taxOpen, setTaxOpen] = useState(false);
  const [wgOpen, setWgOpen] = useState(false);
  const [wgCategories, setWgCategories] = useState<WeddingGuideCategory[]>([]);
  const [wgLinks, setWgLinks] = useState<WeddingGuideBusinessLink[]>([]);
  const [wgCatId, setWgCatId] = useState('');
  const [wgSaving, setWgSaving] = useState(false);
  const [taxKind, setTaxKind] = useState<MarketTaxonomyRequest['request_kind']>('brand');
  const [taxLabelAr, setTaxLabelAr] = useState('');
  const [taxLabelEn, setTaxLabelEn] = useState('');
  const [taxUnitAr, setTaxUnitAr] = useState('');
  const [taxNotes, setTaxNotes] = useState('');
  const [savingTax, setSavingTax] = useState(false);

  const [offerListing, setOfferListing] = useState<MarketListing | null>(null);
  const [offerType, setOfferType] = useState<MarketOffer['offer_type']>('price_discount');
  const [offerTitle, setOfferTitle] = useState('');
  const [offerPrevPrice, setOfferPrevPrice] = useState('');
  const [offerNewPrice, setOfferNewPrice] = useState('');
  const [offerDays, setOfferDays] = useState('7');
  const [offerQtyLimit, setOfferQtyLimit] = useState('');
  const [offerTerms, setOfferTerms] = useState('');
  const [savingOffer, setSavingOffer] = useState(false);

  const [promoteListing, setPromoteListing] = useState<MarketListing | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [promoting, setPromoting] = useState(false);

  useBackClose(addModalOpen, () => setAddModalOpen(false));

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadData = useCallback(async () => {
    if (!businessData.id) return;
    setLoading(true);
    try {
      const [depts, sc, curs, prods, listings, reqs, catReqs, taxReqs, invLogs, orders, limits] = await Promise.all([
        fetchMarketDepartments(false),
        fetchMarketSchemas(undefined, undefined, false),
        fetchMarketCurrencies(),
        searchCatalogProducts('', undefined, false, 120),
        fetchBusinessMarketListings(businessData.id),
        fetchBusinessMarketRequests(businessData.id),
        fetchProductCatalogRequests(businessData.id),
        fetchMarketTaxonomyRequests(businessData.id),
        fetchBusinessInventoryLogs(businessData.id),
        fetchEligiblePromotionOrders(businessData.id),
        fetchBusinessMarketPackageLimits(businessData.id),
        fetchMarketGeneralSettings(),
      ]);
      setDepartments(depts);
      setSchemas(sc);
      setCurrencies(curs);
      setCatalogProducts(prods);
      setMyListings(listings);
      setCustomerRequests(reqs);
      setCatalogRequests(catReqs);
      setTaxonomyRequests(taxReqs);
      setInventoryLogs(invLogs);
      setPromoOrders(orders);
      setPackageLimits(limits || {});
      if (depts.length > 0 && !deptId) setDeptId(depts[0].id);
      if (orders.length > 0 && !selectedOrderId) setSelectedOrderId(orders[0].id);
      Promise.all([fetchActiveWeddingCategories(), fetchMyBusinessWeddingLinks(businessData.id)]).then(([wc, wl]) => { setWgCategories(wc); setWgLinks(wl); if (wc.length && !wgCatId) setWgCatId(wc[0].id); }).catch(() => {});
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر تحميل بيانات منتجات المنشأة'), 'error');
    } finally {
      setLoading(false);
    }
  }, [businessData.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const deptProductTypes = useMemo(() => {
    const map = new Map<string, string>();
    schemas
      .filter((s) => s.department_id === deptId && s.product_type_key)
      .forEach((s) => map.set(s.product_type_key!, s.product_type_label || s.product_type_key!));
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [schemas, deptId]);

  const activeSchemasForForm = useMemo(
    () =>
      schemas
        .filter((s) => {
          if (s.department_id !== deptId) return false;
          if (productTypeKey) return s.product_type_key === productTypeKey || !s.product_type_key;
          return !s.product_type_key;
        })
        .filter((s) => isFieldVisibleForValues(s, serviceAttrs)),
    [schemas, deptId, productTypeKey, serviceAttrs]
  );

  const openNewModal = (m: 'catalog_product' | 'service' | 'request_new_product') => {
    setMode(m);
    setEditingListing(null);
    setPickedCatalogId('');
    setProductTypeKey('');
    setTitle('');
    setBrandName('');
    setModelNumber('');
    setGtin('');
    setSellerSku('');
    setDescription('');
    setImages([]);
    setImageHashes([]);
    setVideoUrl('');
    setServiceAttrs({});
    setCustomSpecsList([]);
    setVariants([]);
    setPriceTiers([]);
    setAllowQuoteRequest(false);
    setPickupAvailable(true);
    setAlwaysInStock(false);
    setLowStockThreshold('3');
    setAllowOrderWhenOut(false);
    setPrice('');
    setStockQty('1');
    setSaleType('retail');
    setMinOrderQty('1');
    setAvailability(m === 'service' ? 'available' : 'in_stock');
    setCondition(m === 'service' ? 'service' : 'new');
    setWarrantyText('');
    setDeliveryAvailable(false);
    const defaultDept =
      departments.find((d) => (m === 'service' ? d.listing_mode === 'service_booking' : d.listing_mode === 'physical_product')) ||
      departments[0];
    if (defaultDept) setDeptId(defaultDept.id);
    setAddModalOpen(true);
  };

  const allowDirectAdd = Boolean(marketSettings?.allow_owner_direct_add);
  const allowOwnerEdit = Boolean(marketSettings?.allow_owner_product_edit);
  const allowOwnerDelete = Boolean(marketSettings?.allow_owner_product_delete);

  const handleDeleteListing = async (l: MarketListing) => {
    if (!allowOwnerDelete) {
      notify('حذف المنتجات غير مفعّل حالياً من الإدارة العامة', 'error');
      return;
    }
    if (!window.confirm(`هل أنت متأكد من حذف "${l.title}" من متجرك؟`)) return;
    try {
      await deleteBusinessMarketListing(l.id, businessData.id);
      setMyListings((prev) => prev.filter((item) => item.id !== l.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(l.id);
        return next;
      });
      notify('تم حذف المنتج بنجاح');
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر حذف المنتج'), 'error');
    }
  };

  const openEditListing = (l: MarketListing) => {
    if (!allowOwnerEdit) {
      notify('تعديل المنتجات غير مفعّل حالياً من الإدارة العامة', 'error');
      return;
    }
    setEditingListing(l);
    setMode(l.listing_kind === 'product' ? 'catalog_product' : 'service');
    setDeptId(l.department_id);
    setProductTypeKey(l.catalog_product?.product_type_key || '');
    setPickedCatalogId(l.catalog_product_id || '');
    setTitle(l.title);
    setSellerSku(l.seller_sku || '');
    setDescription(l.description || '');
    setImages(l.images || []);
    setImageHashes(Array.isArray(l.image_hashes) ? l.image_hashes : []);
    setVideoUrl(l.video_url || '');
    setServiceAttrs(l.service_attrs || {});
    setCustomSpecsList(Object.entries(l.custom_specs || {}).map(([key, value]) => ({ key, value: String(value ?? '') })));
    setVariants(Array.isArray(l.variants) ? l.variants : []);
    setPriceTiers(Array.isArray(l.price_tiers) ? l.price_tiers : []);
    setAllowQuoteRequest(Boolean(l.allow_quote_request));
    setPickupAvailable(l.pickup_available !== false);
    setAlwaysInStock(Boolean(l.always_in_stock));
    setLowStockThreshold(String(l.low_stock_threshold ?? 3));
    setAllowOrderWhenOut(Boolean(l.allow_order_when_out_of_stock));
    setPrice(l.price !== null && l.price !== undefined ? String(l.price) : '');
    setCurrency(l.currency);
    setStockQty(l.stock_qty !== null && l.stock_qty !== undefined ? String(l.stock_qty) : '1');
    setSaleType(l.sale_type || 'retail');
    setMinOrderQty(String(l.min_order_qty || 1));
    setAvailability(l.availability_status);
    setCondition(l.condition);
    setWarrantyText(l.warranty_text || '');
    setDeliveryAvailable(l.delivery_available);
    setGovernorate(l.governorate || businessData.city || '');
    setContactPhone(l.contact_phone || businessData.phone || '');
    setContactWhatsapp(l.contact_whatsapp || businessData.whatsapp || '');
    setAddModalOpen(true);
  };

  const maxImgPerProd = Number(packageLimits?.max_images_per_product || 8);

  const uploadProcessedFiles = async (files: File[]) => {
    if (!files.length) return;
    setUploading(true);
    try {
      const nextUrls: string[] = [];
      const nextHashes = [...imageHashes];
      let dupCount = 0;

      for (const f of files) {
        const res = await uploadMarketImageDedup(f, nextHashes, 'listings');
        if (res.isDuplicate) {
          dupCount++;
        } else {
          nextUrls.push(res.url);
          nextHashes.push(res.hash);
        }
      }

      if (nextUrls.length > 0) {
        setImages((prev) => [...prev, ...nextUrls].slice(0, maxImgPerProd));
        setImageHashes(nextHashes);
      }
      if (dupCount > 0) {
        notify(`تم رفع ${nextUrls.length} صورة وتجاهل ${dupCount} صورة مكررة`, nextUrls.length > 0 ? 'success' : 'error');
      } else {
        notify(`تم رفع ${nextUrls.length} صورة بنجاح`);
      }
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر رفع الصور'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, maxImgPerProd - images.length));
    e.target.value = '';
    if (!files.length) return;

    if (autoRemoveBg && files.length === 1) {
      setUploading(true);
      const res = await removeImageBackgroundPreview(files[0]);
      setUploading(false);
      if (res.ok && res.blob && res.previewUrl) {
        setBgPreview({
          originalFile: files[0],
          originalUrl: URL.createObjectURL(files[0]),
          processedBlob: res.blob,
          processedUrl: res.previewUrl,
        });
        return;
      }
      // الرجوع التلقائي للصورة الأصلية بدون فشل إذا تعذر التفريغ
      await uploadProcessedFiles(files);
      return;
    }

    await uploadProcessedFiles(files);
  };

  const confirmBgChoice = async (useProcessed: boolean) => {
    if (!bgPreview) return;
    const snap = bgPreview;
    setBgPreview(null);
    let fileToUpload = snap.originalFile;
    if (useProcessed) {
      const cleanName = snap.originalFile.name.replace(/\.[a-z0-9]+$/i, '') + '-nobg.png';
      fileToUpload = new File([snap.processedBlob], cleanName, { type: 'image/png' });
    }
    URL.revokeObjectURL(snap.originalUrl);
    URL.revokeObjectURL(snap.processedUrl);
    await uploadProcessedFiles([fileToUpload]);
  };

  const handleSaveListingOrRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const customSpecsObj: Record<string, string> = {};
    for (const pair of customSpecsList) {
      if (pair.key.trim() && pair.value.trim()) customSpecsObj[pair.key.trim()] = pair.value.trim();
    }

    setSaving(true);
    try {
      if (mode === 'request_new_product') {
        await submitProductCatalogRequest({
          businessId: businessData.id,
          departmentId: deptId,
          productTypeKey: productTypeKey || undefined,
          title,
          brandName,
          modelNumber,
          gtin,
          description,
          specs: { ...serviceAttrs, ...customSpecsObj },
          images,
          suggestedPrice: price ? Number(price) : null,
          currency,
        });
        notify('تم إرسال طلب إضافة المنتج للإدارة');
      } else if (mode === 'catalog_product') {
        const catProd = catalogProducts.find((p) => p.id === pickedCatalogId) || editingListing?.catalog_product;
        if (!catProd) {
          notify('يرجى اختيار منتج من الكتالوج', 'error');
          setSaving(false);
          return;
        }
        const qtyNum = Number(stockQty || 0);
        const threshNum = Number(lowStockThreshold || 3);
        const derivedAvail = alwaysInStock
          ? 'in_stock'
          : qtyNum <= 0
            ? 'out_of_stock'
            : qtyNum <= threshNum
              ? 'low_stock'
              : availability;

        await upsertMarketListing({
          id: editingListing?.id,
          listing_kind: 'product',
          department_id: catProd.department_id,
          catalog_product_id: catProd.id,
          business_id: businessData.id,
          title: (editingListing ? title.trim() : "") || catProd.title,
          seller_sku: sellerSku || undefined,
          description: description || catProd.description,
          images: images.length > 0 ? images : catProd.images,
          image_hashes: imageHashes,
          video_url: videoUrl || null,
          custom_specs: customSpecsObj,
          variants: variants.filter((v) => v.label.trim()),
          price_tiers: priceTiers.filter((t) => t.min_qty > 0 && t.unit_price > 0),
          allow_quote_request: allowQuoteRequest,
          pickup_available: pickupAvailable,
          always_in_stock: alwaysInStock,
          low_stock_threshold: threshNum,
          allow_order_when_out_of_stock: allowOrderWhenOut,
          price: price ? Number(price) : null,
          currency,
          stock_qty: alwaysInStock ? null : qtyNum,
          sale_type: saleType,
          min_order_qty: Number(minOrderQty || 1),
          availability_status: derivedAvail,
          condition: condition === 'service' ? 'new' : condition,
          warranty_text: warrantyText,
          delivery_available: deliveryAvailable,
          governorate,
          contact_phone: contactPhone,
          contact_whatsapp: contactWhatsapp,
          publish_status: 'published',
        });
        notify(editingListing ? 'تم تحديث بيانات البيع والمخزون' : 'تم إدراج المنتج في متجرك');
      } else {
        await upsertMarketListing({
          id: editingListing?.id,
          listing_kind: 'service',
          department_id: deptId,
          catalog_product_id: null,
          business_id: businessData.id,
          title,
          seller_sku: sellerSku || undefined,
          description,
          images,
          image_hashes: imageHashes,
          video_url: videoUrl || null,
          service_attrs: serviceAttrs,
          custom_specs: customSpecsObj,
          variants: variants.filter((v) => v.label.trim()),
          price_tiers: priceTiers.filter((t) => t.min_qty > 0 && t.unit_price > 0),
          allow_quote_request: allowQuoteRequest,
          pickup_available: pickupAvailable,
          always_in_stock: true,
          price: price ? Number(price) : null,
          currency,
          availability_status: availability,
          condition: 'service',
          delivery_available: deliveryAvailable,
          governorate,
          contact_phone: contactPhone,
          contact_whatsapp: contactWhatsapp,
          publish_status: 'published',
        });
        notify(editingListing ? 'تم تحديث الخدمة' : 'تم نشر الخدمة بنجاح');
      }
      setAddModalOpen(false);
      await loadData();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر الحفظ'), 'error');
    } finally {
      setSaving(false);
    }
  };

  // التعديل الجماعي
  const handleBulkUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = myListings.filter((l) => selectedIds.has(l.id));
    if (targets.length === 0) return;
    setBulkSaving(true);
    try {
      const updated = await bulkUpdateBusinessListings(businessData.id, targets, {
        priceDeltaPercent: bulkPricePct ? Number(bulkPricePct) : undefined,
        fixedPrice: bulkFixedPrice ? Number(bulkFixedPrice) : undefined,
        stockQty: bulkStockQty !== '' ? Number(bulkStockQty) : undefined,
        publishStatus: bulkPubStatus ? (bulkPubStatus as any) : undefined,
      });
      notify(`تم تحديث ${updated} منتجاً دفعة واحدة`);
      setBulkEditOpen(false);
      setSelectedIds(new Set());
      setBulkPricePct('');
      setBulkFixedPrice('');
      setBulkStockQty('');
      setBulkPubStatus('');
      await loadData();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر التعديل الجماعي'), 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  // قالب CSV عربي متوافق مع Excel
  const downloadImportTemplate = () => {
    const header = 'اسم المنتج,القسم,السعر,العملة,المخزون,نوع البيع,المحافظة,رمز التاجر SKU,الوصف\n';
    const sampleRow = `"شاحن طاقة شمسية 300 واط","${departments[0]?.name_ar || 'المنتجات والمتاجر'}",25000,YER,10,retail,${businessData.city || 'صنعاء'},SKU-101,"وصف المنتج"\n`;
    const blob = new Blob(['\uFEFF' + header + sampleRow], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yemen-rating-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseImportPreview = (rawText: string) => {
    setImportRaw(rawText);
    setImportReport(null);
    const rows = parseCsvLines(rawText);
    if (rows.length === 0) {
      setImportPreview([]);
      return;
    }
    const startIdx = rows[0][0]?.includes('اسم') || rows[0][0]?.toLowerCase().includes('title') ? 1 : 0;
    const existingTitles = new Set(myListings.map((l) => normalizeArabicText(l.title)));
    const existingSkus = new Set(myListings.map((l) => (l.seller_sku || '').toLowerCase()).filter(Boolean));
    const seenInFile = new Set<string>();

    const parsed: ParsedImportRow[] = rows.slice(startIdx).map((cols, idx) => {
      const rTitle = (cols[0] || '').trim();
      const deptName = (cols[1] || '').trim();
      const priceVal = cols[2] ? Number(cols[2]) : null;
      const curRaw = (cols[3] || 'YER').trim().toUpperCase();
      const cur: MarketCurrency = ['YER', 'USD', 'SAR'].includes(curRaw) ? curRaw : 'YER';
      const qtyVal = cols[4] !== undefined && cols[4] !== '' ? Number(cols[4]) : 1;
      const saleRaw = (cols[5] || 'retail').trim().toLowerCase();
      const sale: 'retail' | 'wholesale' | 'both' = ['retail', 'wholesale', 'both'].includes(saleRaw) ? (saleRaw as any) : 'retail';
      const gov = (cols[6] || businessData.city || 'صنعاء').trim();
      const sku = (cols[7] || '').trim();
      const desc = (cols[8] || '').trim();

      const matchedDept =
        departments.find((d) => normalizeArabicText(d.name_ar) === normalizeArabicText(deptName) || d.slug === deptName) ||
        departments[0];

      const normT = normalizeArabicText(rTitle);
      let status: ParsedImportRow['status'] = 'ready';
      let errorMsg = '';

      if (!rTitle || rTitle.length < 2) {
        status = 'error';
        errorMsg = 'اسم المنتج مفقود';
      } else if (!matchedDept) {
        status = 'error';
        errorMsg = 'القسم غير موجود';
      } else if (priceVal !== null && (Number.isNaN(priceVal) || priceVal < 0)) {
        status = 'error';
        errorMsg = 'السعر غير صالح';
      } else if (existingTitles.has(normT) || (sku && existingSkus.has(sku.toLowerCase())) || seenInFile.has(normT)) {
        status = 'duplicate';
        errorMsg = 'منتج مكرر في المتجر أو الملف';
      }
      if (normT) seenInFile.add(normT);

      return {
        rowNum: startIdx + idx + 1,
        title: rTitle,
        departmentName: matchedDept?.name_ar || deptName,
        departmentId: matchedDept?.id || '',
        price: priceVal,
        currency: cur,
        stockQty: Number.isNaN(qtyVal) ? 1 : Math.max(0, qtyVal),
        saleType: sale,
        governorate: gov,
        description: desc,
        sellerSku: sku,
        status,
        errorMsg,
      };
    });

    setImportPreview(parsed);
  };

  const handleConfirmImport = async () => {
    const readyRows = importPreview.filter((r) => r.status === 'ready');
    if (readyRows.length === 0) return;
    setImporting(true);
    let ok = 0;
    let fail = 0;
    const updatedPreview = [...importPreview];

    // استيراد مجزأ على دفعات آمنة
    const CHUNK = 20;
    for (let i = 0; i < readyRows.length; i += CHUNK) {
      const chunk = readyRows.slice(i, i + CHUNK);
      await Promise.all(
        chunk.map(async (row) => {
          try {
            await upsertMarketListing({
              listing_kind: 'service',
              department_id: row.departmentId,
              catalog_product_id: null,
              business_id: businessData.id,
              title: row.title,
              seller_sku: row.sellerSku || undefined,
              description: row.description,
              price: row.price,
              currency: row.currency,
              stock_qty: row.stockQty,
              sale_type: row.saleType,
              availability_status: row.stockQty > 0 ? 'in_stock' : 'out_of_stock',
              governorate: row.governorate,
              contact_phone: businessData.phone || '',
              contact_whatsapp: businessData.whatsapp || '',
              publish_status: 'published',
            });
            ok++;
          } catch (err: any) {
            fail++;
            const target = updatedPreview.find((x) => x.rowNum === row.rowNum);
            if (target) {
              target.status = 'error';
              target.errorMsg = toArabicMarketError(err, 'فشل الحفظ');
            }
          }
        })
      );
    }

    setImportPreview(updatedPreview);
    setImportReport({ ok, fail });
    setImporting(false);
    notify(`اكتمل الاستيراد: نجح ${ok} وفشل ${fail}`, fail > 0 ? 'error' : 'success');
    await loadData();
  };

  // رفع الصور الجماعي واقتراح الربط الذكي باسم الملف أو SKU
  const handleBulkImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 20);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingBulkImgs(true);
    try {
      const proposals: Array<{ fileName: string; url: string; hash: string; targetListingId: string }> = [];
      for (const f of files) {
        const res = await uploadMarketImageDedup(f, [], 'listings');
        const cleanFile = normalizeArabicText(f.name.replace(/\.[^.]+$/, ''));
        const matched = myListings.find(
          (l) =>
            (l.seller_sku && cleanFile.includes(l.seller_sku.toLowerCase())) ||
            normalizeArabicText(l.title).includes(cleanFile) ||
            cleanFile.includes(normalizeArabicText(l.title).slice(0, 10))
        );
        proposals.push({
          fileName: f.name,
          url: res.url,
          hash: res.hash,
          targetListingId: matched?.id || '',
        });
      }
      setBulkImgProposals(proposals);
      notify(`تم رفع ${proposals.length} صورة — راجع الربط المقترح قبل الاعتماد`);
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر رفع الصور'), 'error');
    } finally {
      setUploadingBulkImgs(false);
    }
  };

  const handleConfirmBulkImages = async () => {
    const valid = bulkImgProposals.filter((p) => p.targetListingId && p.url);
    if (valid.length === 0) {
      notify('اختر المنتج المرتبط لكل صورة أولاً', 'error');
      return;
    }
    const grouped = new Map<string, { urls: string[]; hashes: string[] }>();
    for (const p of valid) {
      const cur = grouped.get(p.targetListingId) || { urls: [], hashes: [] };
      cur.urls.push(p.url);
      cur.hashes.push(p.hash);
      grouped.set(p.targetListingId, cur);
    }
    let count = 0;
    for (const [listingId, bundle] of grouped.entries()) {
      const existing = myListings.find((l) => l.id === listingId);
      if (!existing) continue;
      await upsertMarketListing({
        ...existing,
        images: [...(existing.images || []), ...bundle.urls].slice(0, maxImgPerProd),
        image_hashes: [...(existing.image_hashes || []), ...bundle.hashes],
      });
      count++;
    }
    notify(`تم ربط الصور بـ ${count} منتجاً بنجاح`);
    setBulkImgProposals([]);
    await loadData();
  };

  const handleSubmitTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxLabelAr.trim()) return;
    setSavingTax(true);
    try {
      await submitMarketTaxonomyRequest({
        businessId: businessData.id,
        requestKind: taxKind,
        departmentId: deptId || undefined,
        productTypeKey: productTypeKey || undefined,
        labelAr: taxLabelAr,
        labelEn: taxLabelEn || undefined,
        unitAr: taxUnitAr || undefined,
        notes: taxNotes || undefined,
      });
      notify('تم إرسال الإضافة اليدوية لمراجعة واعتماد الإدارة');
      setTaxOpen(false);
      setTaxLabelAr('');
      setTaxLabelEn('');
      setTaxUnitAr('');
      setTaxNotes('');
      await loadData();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر إرسال الإضافة'), 'error');
    } finally {
      setSavingTax(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerListing) return;
    setSavingOffer(true);
    try {
      const starts = new Date();
      const ends = new Date(starts.getTime() + Math.max(1, Number(offerDays || 7)) * 86400000);
      await createMarketOffer({
        listingId: offerListing.id,
        offerType,
        title: offerTitle || offerListing.title,
        previousPrice: offerType === 'price_discount' ? Number(offerPrevPrice) : offerPrevPrice ? Number(offerPrevPrice) : null,
        offerPrice: offerType === 'price_discount' ? Number(offerNewPrice) : offerNewPrice ? Number(offerNewPrice) : null,
        startsAt: starts.toISOString(),
        endsAt: ends.toISOString(),
        quantityLimit: offerQtyLimit ? Number(offerQtyLimit) : null,
        terms: offerTerms,
      });
      notify('تم إطلاق العرض ونشره');
      setOfferListing(null);
      await loadData();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر إنشاء العرض'), 'error');
    } finally {
      setSavingOffer(false);
    }
  };

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteListing || !selectedOrderId) return;
    setPromoting(true);
    try {
      await promoteListingWithOrder(promoteListing.id, selectedOrderId);
      notify('تم ترويج الإدراج بنجاح');
      setPromoteListing(null);
      await loadData();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر ترويج الإدراج'), 'error');
    } finally {
      setPromoting(false);
    }
  };

  return (
    <div className="bg-[#FFFFFF] text-[#171717] divide-y divide-[#E5E7EB] font-['Cairo',sans-serif]" dir="rtl">
      <XToast toast={toast} />

      <div className="bg-white">
        {/* هيدر ثابت ومنسق مرتبط بإدارة المنشأة */}
        <div className="sticky top-0 z-20 bg-white border-b border-[#E5E7EB] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="رجوع لإدارة المنشأة"
                className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white flex items-center justify-center shrink-0 transition shadow-xs cursor-pointer"
              >
                <ArrowRight size={18} />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-black text-[#111827] truncate">إدارة المتجر والمنتجات</h2>
              <p className="text-[10.5px] text-[#6B7280] truncate">المنتجات، المخزون، العروض والطلبات</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-[#F2F3F5] text-[#111827] text-[10.5px] font-extrabold">
              {myListings.length} صنف
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#FEFCE8] border border-[#FDE047] text-[#92400E] text-[10.5px] font-extrabold">
              {myListings.filter((l) => Boolean(l.active_offer) || getEffectivePrice(l).hasActiveOffer).length} عرض
            </span>
          </div>
        </div>

        {/* صف أزرار الإدخال المرتب أفقياً */}
        <div
          dir="rtl"
          style={{ WebkitOverflowScrolling: 'touch' }}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain px-3 py-2 bg-[#F9FAFB] border-b border-[#E5E7EB]"
        >
          <button
            type="button"
            onClick={() => openNewModal('catalog_product')}
            className="shrink-0 px-3 py-1.5 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[11px] font-black flex items-center gap-1 whitespace-nowrap"
          >
            <Plus size={13} /> إدراج من الكتالوج
          </button>
          <button
            type="button"
            onClick={() => openNewModal('request_new_product')}
            style={{ color: '#111827' }}
            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] text-[11px] font-bold whitespace-nowrap"
          >
            طلب منتج للإدارة
          </button>
          {allowDirectAdd && (
            <button
              type="button"
              onClick={() => openNewModal('service')}
              style={{ color: '#111827' }}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#D1D5DB] hover:bg-[#F3F4F6] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Plus size={13} /> إضافة مباشرة
            </button>
          )}
          <button
            type="button"
            onClick={() => setTaxOpen(true)}
            style={{ color: '#B91C1C' }}
            className="shrink-0 px-3 py-1.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[11px] font-extrabold whitespace-nowrap"
          >
            + تصنيف / ماركة
          </button>
          {wgLinks.length > 0 && (
            <button
              type="button"
              onClick={() => setWgOpen(true)}
              style={{ color: '#111827' }}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#D1D5DB] text-[11px] font-bold whitespace-nowrap"
            >
              دليل العرسان ({wgLinks.length})
            </button>
          )}
        </div>

        {(packageLimits?.max_products || packageLimits?.max_images_per_product) && (
          <div className="px-3 py-2 border-b border-[#E5E7EB] bg-white text-[11px] text-[#4B5563] flex flex-wrap gap-3">
            {packageLimits.max_products && (
              <span>حد المنتجات: <strong className="text-[#111827]">{myListings.length} / {packageLimits.max_products}</strong></span>
            )}
            {packageLimits.max_images_per_product && (
              <span>صور لكل منتج: <strong className="text-[#111827]">{packageLimits.max_images_per_product}</strong></span>
            )}
            {packageLimits.max_active_offers && (
              <span>العروض المتاحة: <strong className="text-[#111827]">{packageLimits.max_active_offers}</strong></span>
            )}
          </div>
        )}
      </div>

      <div dir="rtl" style={{ WebkitOverflowScrolling: 'touch' }} className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain snap-x border-b border-[#2F3336]/50 px-2">
        {[
          { id: 'listings', label: `منتجاتي (${myListings.length})` },
          { id: 'requests', label: `الطلبات (${customerRequests.filter((r) => r.status === 'pending').length})` },
          { id: 'import', label: 'استيراد وصور جماعية' },
          { id: 'inventory', label: 'المخزون والسجل' },
          { id: 'catalog_requests', label: `الطلبات الإدارية` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as any)}
            className={`shrink-0 snap-start px-3.5 py-2.5 text-xs font-bold whitespace-nowrap relative ${subTab === t.id ? 'text-white' : 'text-[#71767B]'}`}
          >
            {t.label}
            {subTab === t.id && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-white" />}
          </button>
        ))}
      </div>

      {loading && <p className="py-10 text-center text-xs text-[#71767B]">جارٍ التحميل...</p>}

      {!loading && subTab === 'listings' && (
        <div className="divide-y divide-[#2F3336]/50">
          {myListings.length > 0 && (
            <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-[#070709]">
              <button
                type="button"
                onClick={() => {
                  if (selectedIds.size === myListings.length) setSelectedIds(new Set());
                  else setSelectedIds(new Set(myListings.map((l) => l.id)));
                }}
                className="text-xs font-bold text-[#4B5563] flex items-center gap-1.5"
              >
                {selectedIds.size === myListings.length ? <CheckSquare size={14} className="text-[#E5B800]" /> : <Square size={14} />}
                <span>تحديد الكل ({selectedIds.size})</span>
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkEditOpen(true)}
                  className="px-3 py-1 rounded-full bg-[#E5B800] text-black text-[11px] font-black"
                >
                  {allowOwnerEdit ? `تعديل جماعي (${selectedIds.size})` : 'التعديل معطل إدارياً'}
                </button>
              )}
            </div>
          )}

          {myListings.length === 0 ? (
            <div className="py-12 text-center px-4 space-y-1.5">
              <Package size={28} className="mx-auto text-[#536471]" />
              <p className="text-xs font-bold text-white">لم تضف أي منتجات أو خدمات بعد</p>
            </div>
          ) : (
            myListings.map((l) => {
              const eff = getEffectivePrice(l);
              const tierLabel = isListingPromotionActive(l) ? getAdTierBadgeLabel(l.ad_tier) : null;
              const isLow = !l.always_in_stock && l.stock_qty !== null && l.stock_qty <= (l.low_stock_threshold ?? 3) && l.stock_qty > 0;
              const isOut = !l.always_in_stock && (l.stock_qty === 0 || l.availability_status === 'out_of_stock');
              const checked = selectedIds.has(l.id);

              return (
                <div key={l.id} className="p-3.5 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(l.id)) next.delete(l.id);
                          else next.add(l.id);
                          return next;
                        });
                      }}
                      className="mt-1 text-[#4B5563] shrink-0"
                    >
                      {checked ? <CheckSquare size={15} className="text-[#E5B800]" /> : <Square size={15} />}
                    </button>
                    <div className="w-14 h-14 rounded-xl bg-[#070709] border border-[#2F3336]/60 overflow-hidden shrink-0 flex items-center justify-center">
                      {l.images?.[0] ? <img src={l.images[0]} alt="" className="w-full h-full object-cover" /> : <Store size={18} className="text-[#536471]" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-white truncate">{l.title}</span>
                        {tierLabel && <span className="px-2 py-0.5 rounded-full bg-white text-black text-[9.5px] font-black">{tierLabel}</span>}
                        {eff.hasActiveOffer && <span className="px-2 py-0.5 rounded-full bg-[#FACC15] text-black text-[9.5px] font-black">عرض نشط</span>}
                        {isLow && <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-[10px] font-extrabold">مخزون منخفض ({l.stock_qty})</span>}
                        {isOut && <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-[10px] font-extrabold">نفذت الكمية</span>}
                      </div>
                      <p className="text-xs font-black">
                        <span className={eff.hasActiveOffer ? 'text-red-500' : 'text-[#E5B800]'}>{formatMarketPrice(eff.price, l.currency)}</span>
                        {eff.hasActiveOffer && eff.previousPrice !== null && (
                          <span className="text-[10.5px] text-[#71767B] line-through mr-1.5">{formatMarketPrice(eff.previousPrice, l.currency)}</span>
                        )}
                        <span className="text-[#71767B] font-normal">
                          {' '}· {l.always_in_stock ? 'متوفر دائماً' : AVAILABILITY_LABELS[l.availability_status]}
                        </span>
                      </p>
                      <p className="text-[10.5px] text-[#71767B]">
                        مشاهدات {l.views_count} · نقرات {l.clicks_count} · طلبات {l.inquiries_count}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 pt-1">
                    {allowOwnerEdit && (
                      <button type="button" onClick={() => openEditListing(l)} style={{ color: '#111827' }} className="px-3 py-1 rounded-full bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] text-[11px] font-bold flex items-center gap-1">
                        <Edit3 size={11} /> تعديل
                      </button>
                    )}
                    {allowOwnerDelete && (
                      <button type="button" onClick={() => handleDeleteListing(l)} style={{ color: '#B91C1C' }} className="px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] text-[11px] font-extrabold flex items-center gap-1">
                        <Trash2 size={11} /> حذف
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOfferListing(l);
                        setOfferTitle(`عرض على ${l.title}`);
                        setOfferPrevPrice(l.price ? String(l.price) : '');
                        setOfferNewPrice('');
                        setOfferType(l.price ? 'price_discount' : 'special_benefit');
                      }}
                      style={{ color: '#92400E' }} className="px-3 py-1 rounded-full bg-[#FEFCE8] border border-[#FDE047] hover:bg-[#FEF9C3] text-[11px] font-extrabold flex items-center gap-1"
                    >
                      <BadgePercent size={11} /> إنشاء عرض
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (promoOrders.length === 0) {
                          notify('لا يوجد رصيد باقة نشط؛ اشترك من قسم الإعلانات', 'error');
                          onOpenAdsSubscriptionTab();
                          return;
                        }
                        setPromoteListing(l);
                      }}
                      className="px-3 py-1 rounded-full bg-[#E01923] hover:bg-[#C4141D] text-white text-[11px] font-black flex items-center gap-1"
                    >
                      <Megaphone size={11} /> ترويج
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {!loading && subTab === 'requests' && (
        <div className="divide-y divide-[#2F3336]/50">
          {customerRequests.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#71767B]">لا توجد طلبات عملاء بعد</p>
          ) : (
            customerRequests.map((req) => (
              <div key={req.id} className="p-3.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-black text-white">
                    {req.customer_name} · <span dir="ltr">{req.customer_phone}</span>
                  </span>
                  <span className="text-[#E5B800] font-bold">
                    {FULFILLMENT_STAGE_LABELS[req.fulfillment_stage || req.status] || req.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  {req.listing?.title} · الكمية: {req.quantity}
                  {req.variant_label ? ` · ${req.variant_label}` : ''}
                  {req.fulfillment_method === 'pickup' ? ' · استلام من المنشأة' : ' · توصيل'}
                </p>
                {req.notes && <p className="text-[11px] text-[#71767B]">{req.notes}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { status: 'confirmed' as const, stage: 'confirmed', label: 'تأكيد وخصم المخزون' },
                    { status: 'confirmed' as const, stage: 'preparing', label: 'قيد التجهيز' },
                    { status: 'confirmed' as const, stage: 'shipped', label: 'تم الشحن' },
                    { status: 'confirmed' as const, stage: 'delivered', label: 'تم التسليم' },
                    { status: 'cancelled' as const, stage: 'cancelled', label: 'إلغاء' },
                  ].map((act) => (
                    <button
                      key={act.stage}
                      type="button"
                      onClick={async () => {
                        try {
                          await updateMarketOrderStage({
                            requestId: req.id,
                            status: act.status,
                            fulfillmentStage: act.stage,
                          });
                          notify(`تم تحديث الطلب إلى: ${act.label}`);
                          await loadData();
                        } catch (err: any) {
                          notify(toArabicMarketError(err, 'تعذر تحديث الطلب'), 'error');
                        }
                      }}
                      className="px-2.5 py-1 rounded-full border border-[#2F3336] text-[10.5px] font-bold text-white hover:border-white/50"
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* الاستيراد الجماعي CSV/Excel + رفع الصور الجماعي */}
      {!loading && subTab === 'import' && (
        <div className="p-3.5 space-y-6 divide-y divide-[#2F3336]/50">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <FileSpreadsheet size={14} className="text-[#E5B800]" />
                  استيراد المنتجات جماعياً (Excel / CSV)
                </h3>
                <p className="text-[11px] text-[#71767B]">ارفع ملف CSV أو الصق الصفوف مباشرة من Excel مع المعاينة وكشف التكرار</p>
              </div>
              <button
                type="button"
                onClick={downloadImportTemplate}
                className="px-3 py-1.5 rounded-full border border-[#2F3336] text-xs font-bold text-white flex items-center gap-1"
              >
                <Download size={13} /> تحميل قالب Excel/CSV
              </button>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <label className="px-3.5 py-2 rounded-full bg-white text-black text-xs font-black cursor-pointer inline-flex items-center gap-1.5">
                <Upload size={13} /> اختيار ملف CSV / TSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const txt = await f.text();
                    parseImportPreview(txt);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={4}
              value={importRaw}
              onChange={(e) => parseImportPreview(e.target.value)}
              placeholder="أو الصق صفوف الجدول هنا مباشرة (اسم المنتج، القسم، السعر، العملة، المخزون...)"
              className={INPUT_CLS}
            />

            {importPreview.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    المعاينة ({importPreview.filter((r) => r.status === 'ready').length} جاهز ·{' '}
                    {importPreview.filter((r) => r.status === 'duplicate').length} مكرر ·{' '}
                    {importPreview.filter((r) => r.status === 'error').length} خطأ)
                  </span>
                  <button
                    type="button"
                    disabled={importing || importPreview.every((r) => r.status !== 'ready')}
                    onClick={handleConfirmImport}
                    className="px-4 py-1.5 rounded-full bg-[#E5B800] text-black text-xs font-black disabled:opacity-40"
                  >
                    {importing ? 'جارٍ الاستيراد...' : 'اعتماد واستيراد الصفوف الجاهزة'}
                  </button>
                </div>

                {importReport && (
                  <p className="text-xs font-bold text-emerald-400">
                    نتيجة الاستيراد: نجح {importReport.ok} صف · فشل {importReport.fail} صف
                  </p>
                )}

                <div className="max-h-56 overflow-y-auto border border-[#2F3336] rounded-xl divide-y divide-[#2F3336]/40 text-[11px]">
                  {importPreview.map((r) => (
                    <div key={r.rowNum} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">#{r.rowNum} {r.title || '—'}</p>
                        <p className="text-[10px] text-[#71767B]">{r.departmentName} · {r.price ?? 'عرض سعر'} {r.currency} · مخزون {r.stockQty}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        r.status === 'ready' ? 'bg-emerald-500/20 text-emerald-400' : r.status === 'duplicate' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {r.status === 'ready' ? 'جاهز' : r.errorMsg}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* رفع الصور الجماعي والمراجعة قبل الربط */}
          <div className="pt-4 space-y-3">
            <div>
              <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                <ImagePlus size={14} className="text-[#E5B800]" />
                رفع الصور الجماعي واقتراح الربط
              </h3>
              <p className="text-[11px] text-[#71767B]">ارفع عدة صور دفعة واحدة، سيقترح النظام ربطها بمنتجاتك للمراجعة والاعتماد</p>
            </div>
            <label className="w-full py-3 rounded-2xl border border-dashed border-[#2F3336] flex items-center justify-center gap-2 text-xs font-bold text-white cursor-pointer">
              <Upload size={14} className="text-[#E5B800]" />
              <span>{uploadingBulkImgs ? 'جارٍ الرفع والتحليل...' : 'اختر حتى 20 صورة للربط الجماعي'}</span>
              <input type="file" multiple accept="image/*" onChange={handleBulkImagesSelect} className="hidden" />
            </label>

            {bulkImgProposals.length > 0 && (
              <div className="space-y-2">
                {bulkImgProposals.map((pr, idx) => (
                  <div key={idx} className="p-2 border border-[#2F3336] rounded-xl flex items-center gap-2.5">
                    <img src={pr.url} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-[10.5px] text-[#4B5563] truncate">{pr.fileName}</p>
                      <YRSelect
                        compact
                        value={pr.targetListingId}
                        onChange={(v) => setBulkImgProposals((prev) => prev.map((x, i) => (i === idx ? { ...x, targetListingId: v } : x)))}
                        placeholder="اختر المنتج المرتبط..."
                        options={myListings.map((l) => ({ value: l.id, label: l.title }))}
                      />
                    </div>
                  </div>
                ))}
                <button type="button" onClick={handleConfirmBulkImages} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">
                  اعتماد ربط الصور المؤكد
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* تبويب المخزون وسجل التغييرات */}
      {!loading && subTab === 'inventory' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3.5 space-y-2">
            <h3 className="text-xs font-black text-white flex items-center gap-1.5">
              <AlertTriangle size={14} className="text-[#E5B800]" />
              مراقبة المخزون والتحديث السريع
            </h3>
            {myListings.filter((l) => l.listing_kind === 'product').map((l) => (
              <div key={l.id} className="py-2 flex items-center justify-between gap-2 border-b border-[#2F3336]/40 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-white truncate">{l.title}</p>
                  <p className="text-[10.5px] text-[#71767B]">
                    {l.always_in_stock ? 'متوفر دائماً' : `الكمية الحالية: ${l.stock_qty ?? 0}`}
                  </p>
                </div>
                {!l.always_in_stock && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adjustListingStock({
                            listingId: l.id,
                            businessId: businessData.id,
                            oldQty: l.stock_qty,
                            newQty: Math.max(0, (l.stock_qty || 0) - 1),
                            lowStockThreshold: l.low_stock_threshold,
                          });
                          await loadData();
                        } catch (err: any) {
                          notify(toArabicMarketError(err, 'تعذر التحديث'), 'error');
                        }
                      }}
                      className="w-7 h-7 rounded-full border border-[#2F3336] font-black"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adjustListingStock({
                            listingId: l.id,
                            businessId: businessData.id,
                            oldQty: l.stock_qty,
                            newQty: (l.stock_qty || 0) + 1,
                            lowStockThreshold: l.low_stock_threshold,
                          });
                          await loadData();
                        } catch (err: any) {
                          notify(toArabicMarketError(err, 'تعذر التحديث'), 'error');
                        }
                      }}
                      className="w-7 h-7 rounded-full border border-[#2F3336] font-black"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-3.5 space-y-2">
            <h3 className="text-xs font-black text-white flex items-center gap-1.5">
              <History size={14} className="text-[#E5B800]" />
              سجل تغييرات المخزون ({inventoryLogs.length})
            </h3>
            {inventoryLogs.length === 0 ? (
              <p className="text-xs text-[#71767B] py-4">لا توجد حركات مخزون مسجلة بعد</p>
            ) : (
              inventoryLogs.map((log) => (
                <div key={log.id} className="py-1.5 flex justify-between text-[11px] border-b border-[#2F3336]/30">
                  <span className="text-white truncate">{log.listing?.title || 'منتج'} ({log.reason})</span>
                  <span className="text-[#4B5563] shrink-0">
                    {log.old_qty ?? '-'} ← <strong className="text-white">{log.new_qty ?? '-'}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {!loading && subTab === 'catalog_requests' && (
        <div className="divide-y divide-[#2F3336]/50">
          {catalogRequests.length === 0 && taxonomyRequests.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#71767B]">لا توجد طلبات كتالوج أو إضافات يدوية مرسلة</p>
          ) : (
            <>
              {catalogRequests.map((r) => (
                <div key={r.id} className="p-3.5 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-white">منتج: {r.title} ({r.brand_name} · {r.model_number})</p>
                    {r.admin_notes && <p className="text-[11px] text-[#71767B]">{r.admin_notes}</p>}
                  </div>
                  <span className="text-[10.5px] font-bold text-[#E5B800]">{r.status}</span>
                </div>
              ))}
              {taxonomyRequests.map((t) => (
                <div key={t.id} className="p-3.5 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-white">إضافة يدوية ({t.request_kind}): {t.label_ar}</p>
                    {t.admin_notes && <p className="text-[11px] text-[#71767B]">{t.admin_notes}</p>}
                  </div>
                  <span className="text-[10.5px] font-bold text-[#E5B800]">{t.status}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {addModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-white flex flex-col sm:bg-black/50 sm:items-center sm:justify-center" dir="rtl">
          <form onSubmit={handleSaveListingOrRequest} className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-lg bg-white text-[#171717] sm:border sm:border-[#E5E7EB] sm:rounded-2xl flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-[#E5E7EB] bg-white flex items-center justify-between shrink-0">
              <button type="button" onClick={() => setAddModalOpen(false)} aria-label="رجوع" className="w-8 h-8 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#171717]"><ArrowRight size={18} /></button>
              <span className="text-[13px] font-black text-[#171717]">{editingListing ? 'تعديل المنتج/الخدمة' : mode === 'catalog_product' ? 'إدراج منتج من الكتالوج' : mode === 'service' ? 'إضافة منتج/خدمة مباشرة' : 'طلب منتج للكتالوج'}</span>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-full bg-[#C8102E] text-white text-xs font-black hover:bg-[#A30B24] transition">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {mode === 'catalog_product' && !editingListing && (
                <div>
                  <label className="block text-xs text-[#4B5563] mb-1">اختر المنتج من الكتالوج *</label>
                  <YRSelect value={pickedCatalogId} onChange={setPickedCatalogId} placeholder="اختر المنتج المرجعي..." options={catalogProducts.map((p) => ({ value: p.id, label: `${p.title} (${p.brand_name} · ${p.model_number})` }))} />
                </div>
              )}

              {(mode === 'service' || mode === 'request_new_product') && (
                <>
                  <div>
                    <label className="block text-xs text-[#4B5563] mb-1">القسم التجاري *</label>
                    <YRSelect value={deptId} onChange={(v) => { setDeptId(v); setProductTypeKey(''); setServiceAttrs({}); }} options={departments.map((d) => ({ value: d.id, label: d.parent_id ? `— ${d.name_ar}` : d.name_ar }))} />
                  </div>
                  {deptProductTypes.length > 0 && (
                    <div>
                      <label className="block text-xs text-[#4B5563] mb-1">نوع الصنف</label>
                      <YRSelect value={productTypeKey} onChange={(v) => { setProductTypeKey(v); setServiceAttrs({}); }} options={[{ value: '', label: 'عام' }, ...deptProductTypes]} />
                    </div>
                  )}
                  </>
              )}

              {(editingListing !== null || mode === 'service' || mode === 'request_new_product') && (
                <div><label className="block text-xs text-[#4B5563] mb-1">اسم المنتج / العنوان *</label><input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLS} /></div>
              )}

              {mode === 'request_new_product' && (
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" required placeholder="الماركة *" value={brandName} onChange={(e) => setBrandName(e.target.value)} className={INPUT_CLS} />
                  <input type="text" required placeholder="الموديل *" value={modelNumber} onChange={(e) => setModelNumber(e.target.value)} className={INPUT_CLS} />
                  <input type="text" placeholder="GTIN / الباركود" value={gtin} onChange={(e) => setGtin(e.target.value)} className={`col-span-2 ${INPUT_CLS}`} />
                </div>
              )}

              {activeSchemasForForm.length > 0 && (mode === 'service' || mode === 'request_new_product') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-[#2F3336]/50">
                  {activeSchemasForForm.map((sc) => (
                    <div key={sc.id}>
                      <label className="block text-xs text-[#4B5563] mb-1">{sc.label_ar} {sc.unit_ar ? `(${sc.unit_ar})` : ''}</label>
                      {sc.field_type === 'select' || sc.field_type === 'multi_select' ? (
                        <YRSelect value={serviceAttrs[sc.field_key] || ''} onChange={(v) => setServiceAttrs((p) => ({ ...p, [sc.field_key]: v }))} options={sc.options} allowCustom />
                      ) : sc.field_type === 'boolean' ? (
                        <YRSelect value={serviceAttrs[sc.field_key] || ''} onChange={(v) => setServiceAttrs((p) => ({ ...p, [sc.field_key]: v }))} options={[{ value: 'نعم', label: 'نعم' }, { value: 'لا', label: 'لا' }]} />
                      ) : (
                        <input type={sc.field_type === 'number' ? 'number' : sc.field_type === 'date' ? 'date' : 'text'} value={serviceAttrs[sc.field_key] || ''} onChange={(e) => setServiceAttrs((p) => ({ ...p, [sc.field_key]: e.target.value }))} className={INPUT_CLS} />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div><label className="block text-xs text-[#4B5563] mb-1">السعر</label><input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="اتركه فارغاً لعرض السعر" className={INPUT_CLS} /></div>
                <div><label className="block text-xs text-[#4B5563] mb-1">العملة</label><YRSelect value={currency} onChange={setCurrency} options={currencies.map((c) => ({ value: c.code, label: c.name_ar }))} /></div>
                {mode !== 'request_new_product' && (
                  <>
                    <div><label className="block text-xs text-[#4B5563] mb-1">رمز التاجر SKU</label><input type="text" value={sellerSku} onChange={(e) => setSellerSku(e.target.value)} className={INPUT_CLS} /></div>
                    <div><label className="block text-xs text-[#4B5563] mb-1">المحافظة</label><YRSelect value={governorate} onChange={setGovernorate} options={YEMEN_CITIES.filter((c) => c.id !== 'all').map((c) => ({ value: c.name_ar, label: c.name_ar }))} /></div>
                  </>
                )}
              </div>

              {mode === 'catalog_product' && (
                <div className="space-y-2.5 pt-2 border-t border-[#2F3336]/60">
                  <label className="flex items-center gap-2 text-xs text-white font-bold cursor-pointer">
                    <input type="checkbox" checked={alwaysInStock} onChange={(e) => setAlwaysInStock(e.target.checked)} />
                    متوفر دائماً بدون تحديد كمية مخزون
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {!alwaysInStock && (
                      <>
                        <div><label className="block text-xs text-[#4B5563] mb-1">الكمية بالمخزون</label><input type="number" min={0} value={stockQty} onChange={(e) => setStockQty(e.target.value)} className={INPUT_CLS} /></div>
                        <div><label className="block text-xs text-[#4B5563] mb-1">تنبيه انخفاض المخزون عند</label><input type="number" min={0} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} className={INPUT_CLS} /></div>
                      </>
                    )}
                    <div><label className="block text-xs text-[#4B5563] mb-1">نوع البيع</label><YRSelect value={saleType} onChange={(v) => setSaleType(v as any)} options={[{ value: 'retail', label: 'تجزئة' }, { value: 'wholesale', label: 'جملة' }, { value: 'both', label: 'جملة وتجزئة' }]} /></div>
                    <div><label className="block text-xs text-[#4B5563] mb-1">الحد الأدنى للطلب</label><input type="number" min={1} value={minOrderQty} onChange={(e) => setMinOrderQty(e.target.value)} className={INPUT_CLS} /></div>
                  </div>
                  {!alwaysInStock && (
                    <label className="flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer">
                      <input type="checkbox" checked={allowOrderWhenOut} onChange={(e) => setAllowOrderWhenOut(e.target.checked)} />
                      السماح بالطلب حتى عند نفاد المخزون (طلب مسبق)
                    </label>
                  )}
                </div>
              )}

              {mode !== 'request_new_product' && (
                <div className="pt-2 border-t border-[#2F3336]/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white">تعدد الخيارات (لون / مقاس / سعة)</span>
                    <button type="button" onClick={() => setVariants((prev) => [...prev, { id: `${Date.now()}`, label: '', stock_qty: 1, price: null }])} className="text-[11px] font-bold text-[#E5B800]">+ إضافة خيار</button>
                  </div>
                  {variants.map((v, idx) => (
                    <div key={v.id} className="grid grid-cols-12 gap-1.5 items-center">
                      <input type="text" placeholder="الخيار" value={v.label} onChange={(e) => setVariants((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))} className={`col-span-5 ${INPUT_CLS}`} />
                      <input type="number" placeholder="السعر" value={v.price ?? ''} onChange={(e) => setVariants((p) => p.map((x, i) => (i === idx ? { ...x, price: e.target.value ? Number(e.target.value) : null } : x)))} className={`col-span-3 ${INPUT_CLS}`} />
                      <input type="number" placeholder="مخزون" value={v.stock_qty} onChange={(e) => setVariants((p) => p.map((x, i) => (i === idx ? { ...x, stock_qty: Number(e.target.value || 0) } : x)))} className={`col-span-3 ${INPUT_CLS}`} />
                      <button type="button" onClick={() => setVariants((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-400 flex justify-center"><Trash2 size={13} /></button>
                    </div>
                  ))}
                </div>
              )}

              {mode !== 'request_new_product' && saleType !== 'retail' && (
                <div className="pt-2 border-t border-[#2F3336]/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white">أسعار الكميات (الجملة)</span>
                    <button type="button" onClick={() => setPriceTiers((p) => [...p, { min_qty: 10, unit_price: 0 }])} className="text-[11px] font-bold text-[#E5B800]">+ شريحة</button>
                  </div>
                  {priceTiers.map((t, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <input type="number" min={2} placeholder="من كمية" value={t.min_qty} onChange={(e) => setPriceTiers((p) => p.map((x, i) => (i === idx ? { ...x, min_qty: Number(e.target.value || 1) } : x)))} className={`col-span-5 ${INPUT_CLS}`} />
                      <input type="number" min={0} placeholder="سعر الوحدة" value={t.unit_price || ''} onChange={(e) => setPriceTiers((p) => p.map((x, i) => (i === idx ? { ...x, unit_price: Number(e.target.value || 0) } : x)))} className={`col-span-6 ${INPUT_CLS}`} />
                      <button type="button" onClick={() => setPriceTiers((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-400 flex justify-center"><Trash2 size={13} /></button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#4B5563]">
                <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={deliveryAvailable} onChange={(e) => setDeliveryAvailable(e.target.checked)} /> توصيل متاح</label>
                <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pickupAvailable} onChange={(e) => setPickupAvailable(e.target.checked)} /> استلام من المنشأة</label>
                <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={allowQuoteRequest} onChange={(e) => setAllowQuoteRequest(e.target.checked)} /> طلب عرض سعر</label>
              </div>

              {mode !== 'catalog_product' && (
                <>
                  <textarea rows={2} placeholder="الوصف" value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT_CLS} />
                  <input type="url" placeholder="رابط فيديو (اختياري)" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} className={INPUT_CLS} />
                </>
              )}

              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-bold text-[#171717] cursor-pointer">
                  <span>إزالة خلفية الصورة تلقائياً (مع معاينة قبل الاعتماد)</span>
                  <input type="checkbox" checked={autoRemoveBg} onChange={(e) => setAutoRemoveBg(e.target.checked)} className="accent-[#C8102E]" />
                </label>

                <label className="w-full py-3 rounded-2xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#C8102E] flex items-center justify-center gap-2 text-xs font-bold text-[#171717] cursor-pointer">
                <Upload size={15} className="text-[#E5B800]" />
                <span>{uploading ? 'جارٍ الضغط والرفع...' : `اختر الصور (${images.length}/${maxImgPerProd})`}</span>
                <input type="file" multiple accept="image/*" onChange={handleUploadImages} className="hidden" />
              </label>
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {images.map((img, i) => (
                    <div key={i} className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#2F3336]">
                      <img src={img} alt="" className="w-full h-full object-cover" />
                      <button type="button" onClick={() => setImages((p) => p.filter((_, idx) => idx !== i))} className="absolute top-0.5 right-0.5 bg-black/85 rounded-full p-0.5 text-white"><X size={10} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {bgPreview && (
        <div className="fixed inset-0 z-[10000] bg-black/60 flex items-center justify-center p-4" dir="rtl">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E5E7EB] p-4 space-y-3 shadow-2xl">
            <h3 className="text-sm font-black text-[#171717]">معاينة تفريغ الخلفية</h3>
            <p className="text-[11px] text-[#6B7280]">قارن بين الصورة الأصلية والصورة بعد إزالة الخلفية قبل الاعتماد:</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1 text-center">
                <div className="aspect-square rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] overflow-hidden p-1">
                  <img src={bgPreview.originalUrl} alt="الأصلية" className="w-full h-full object-contain" />
                </div>
                <span className="text-[11px] font-bold text-[#6B7280]">الأصلية</span>
              </div>
              <div className="space-y-1 text-center">
                <div className="aspect-square rounded-xl border border-[#C8102E] bg-[repeating-conic-gradient(#F3F4F6_0%_25%,#FFFFFF_0%_50%)] bg-[length:16px_16px] overflow-hidden p-1">
                  <img src={bgPreview.processedUrl} alt="مفرغة" className="w-full h-full object-contain" />
                </div>
                <span className="text-[11px] font-extrabold text-[#C8102E]">بعد التفريغ</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void confirmBgChoice(false)}
                className="py-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] text-[#171717] text-xs font-bold"
              >
                الإبقاء على الأصلية
              </button>
              <button
                type="button"
                onClick={() => void confirmBgChoice(true)}
                className="py-2.5 rounded-xl bg-[#C8102E] hover:bg-[#A30B24] text-white text-xs font-extrabold"
              >
                اعتماد المفرغة
              </button>
            </div>
          </div>
        </div>
      )}

      <XBottomSheet isOpen={bulkEditOpen} onClose={() => setBulkEditOpen(false)}>
        <form onSubmit={handleBulkUpdateSubmit} className="p-4 space-y-3 text-white" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#2F3336] pb-2">
            <h3 className="text-sm font-black text-white">تعديل جماعي ({selectedIds.size} منتجات)</h3>
            <button type="button" onClick={() => setBulkEditOpen(false)} className="text-xs text-[#71767B]">رجوع</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="تغيير السعر % (مثلاً: -10 أو 5)" value={bulkPricePct} onChange={(e) => setBulkPricePct(e.target.value)} className={INPUT_CLS} />
            <input type="number" placeholder="أو تحديد سعر ثابت" value={bulkFixedPrice} onChange={(e) => setBulkFixedPrice(e.target.value)} className={INPUT_CLS} />
            <input type="number" placeholder="تعيين المخزون الجديد" value={bulkStockQty} onChange={(e) => setBulkStockQty(e.target.value)} className={INPUT_CLS} />
            <YRSelect value={bulkPubStatus} onChange={setBulkPubStatus} options={[{ value: '', label: 'حالة النشر (دون تغيير)' }, { value: 'published', label: 'تفعيل ونشر' }, { value: 'draft', label: 'إيقاف مؤقت (مسودة)' }]} />
          </div>
          <button type="submit" disabled={bulkSaving} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">{bulkSaving ? 'جارٍ التعديل...' : 'تطبيق التعديل الجماعي'}</button>
        </form>
      </XBottomSheet>

      <XBottomSheet isOpen={wgOpen} onClose={() => setWgOpen(false)}>
        <div className="p-4 space-y-3 text-white" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#2F3336] pb-2">
            <h3 className="text-sm font-black text-white">الانضمام لتصنيفات دليل العرسان</h3>
            <button type="button" onClick={() => setWgOpen(false)} className="text-xs text-[#71767B]">رجوع</button>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <YRSelect value={wgCatId} onChange={setWgCatId} options={wgCategories.map((c) => ({ value: c.id, label: c.name_ar }))} />
            </div>
            <button
              type="button"
              disabled={wgSaving || !wgCatId}
              onClick={async () => {
                setWgSaving(true);
                try {
                  await upsertWeddingBusinessLink({ category_id: wgCatId, business_id: businessData.id, status: 'pending' });
                  notify('تم إرسال طلب الربط بدليل العرسان لمراجعة الإدارة');
                  setWgLinks(await fetchMyBusinessWeddingLinks(businessData.id));
                } catch (err) {
                  notify(toArabicMarketError(err, 'تعذر إرسال الطلب'), 'error');
                } finally {
                  setWgSaving(false);
                }
              }}
              className="px-4 py-2 rounded-full bg-white text-black text-xs font-black shrink-0"
            >
              طلب ربط
            </button>
          </div>
          {wgLinks.length > 0 && (
            <div className="divide-y divide-[#2F3336]/40 max-h-48 overflow-y-auto text-xs">
              {wgLinks.map((lk) => (
                <div key={lk.id} className="py-2 flex justify-between">
                  <span className="font-bold text-white">{lk.category?.name_ar || 'تصنيف'}</span>
                  <span className="text-[#F5C400]">{lk.status === 'approved' ? 'معتمد' : lk.status === 'pending' ? 'قيد المراجعة' : 'مرفوض'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </XBottomSheet>

      <XBottomSheet isOpen={taxOpen} onClose={() => setTaxOpen(false)}>
        <form onSubmit={handleSubmitTaxonomy} className="p-4 space-y-3 text-white" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#2F3336] pb-2"><h3 className="text-sm font-black text-white">إضافة يدوية للاعتماد الإداري</h3><button type="button" onClick={() => setTaxOpen(false)} className="text-xs text-[#71767B]">رجوع</button></div>
          <YRSelect value={taxKind} onChange={(v) => setTaxKind(v as any)} options={[{ value: 'department', label: 'تصنيف / قسم جديد' }, { value: 'product_type', label: 'نوع منتج جديد' }, { value: 'brand', label: 'علامة تجارية جديدة' }, { value: 'unit', label: 'وحدة قياس جديدة' }, { value: 'attribute', label: 'خاصية / مواصفة جديدة' }]} />
          <input type="text" required placeholder="الاسم بالعربية *" value={taxLabelAr} onChange={(e) => setTaxLabelAr(e.target.value)} className={INPUT_CLS} />
          <input type="text" placeholder="الاسم بالإنجليزية (اختياري)" value={taxLabelEn} onChange={(e) => setTaxLabelEn(e.target.value)} className={INPUT_CLS} />
          {taxKind === 'attribute' && <input type="text" placeholder="وحدة القياس" value={taxUnitAr} onChange={(e) => setTaxUnitAr(e.target.value)} className={INPUT_CLS} />}
          <textarea rows={2} placeholder="ملاحظات..." value={taxNotes} onChange={(e) => setTaxNotes(e.target.value)} className={INPUT_CLS} />
          <button type="submit" disabled={savingTax} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">{savingTax ? 'جارٍ الإرسال...' : 'إرسال للاعتماد'}</button>
        </form>
      </XBottomSheet>

      <XBottomSheet isOpen={Boolean(offerListing)} onClose={() => setOfferListing(null)}>
        <form onSubmit={handleCreateOffer} className="p-4 space-y-3 text-white" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#2F3336] pb-2"><h3 className="text-sm font-black text-white">إنشاء عرض محدد المدة</h3><button type="button" onClick={() => setOfferListing(null)} className="text-xs text-[#71767B]">رجوع</button></div>
          <YRSelect value={offerType} onChange={(v) => setOfferType(v as any)} options={[{ value: 'price_discount', label: 'تخفيض سعر مباشر' }, { value: 'bundle', label: 'باقة أو عرض مجمع' }, { value: 'special_benefit', label: 'ميزة إضافية للخدمة' }]} />
          <input type="text" required placeholder="عنوان العرض" value={offerTitle} onChange={(e) => setOfferTitle(e.target.value)} className={INPUT_CLS} />
          {offerType === 'price_discount' && <div className="grid grid-cols-2 gap-2"><input type="number" required placeholder="السعر السابق" value={offerPrevPrice} onChange={(e) => setOfferPrevPrice(e.target.value)} className={INPUT_CLS} /><input type="number" required placeholder="السعر الجديد" value={offerNewPrice} onChange={(e) => setOfferNewPrice(e.target.value)} className={INPUT_CLS} /></div>}
          <div className="grid grid-cols-2 gap-2"><input type="number" min={1} max={90} required placeholder="الأيام" value={offerDays} onChange={(e) => setOfferDays(e.target.value)} className={INPUT_CLS} /><input type="number" min={1} placeholder="الكمية" value={offerQtyLimit} onChange={(e) => setOfferQtyLimit(e.target.value)} className={INPUT_CLS} /></div>
          <textarea rows={2} placeholder="شروط العرض" value={offerTerms} onChange={(e) => setOfferTerms(e.target.value)} className={INPUT_CLS} />
          <button type="submit" disabled={savingOffer} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">{savingOffer ? 'جارٍ الإطلاق...' : 'إطلاق العرض'}</button>
        </form>
      </XBottomSheet>

      <XBottomSheet isOpen={Boolean(promoteListing)} onClose={() => setPromoteListing(null)}>
        <form onSubmit={handlePromote} className="p-4 space-y-3 text-white" dir="rtl">
          <div className="flex items-center justify-between border-b border-[#2F3336] pb-2"><h3 className="text-sm font-black text-white">ترويج: {promoteListing?.title}</h3><button type="button" onClick={() => setPromoteListing(null)} className="text-xs text-[#71767B]">رجوع</button></div>
          <YRSelect value={selectedOrderId} onChange={setSelectedOrderId} options={promoOrders.map((o) => ({ value: o.id, label: `${o.ad_packages?.name || 'باقة'} (متبقي: ${o.remaining_posts})` }))} />
          <button type="submit" disabled={promoting} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">{promoting ? 'جارٍ الترويج...' : 'تأكيد الترويج'}</button>
        </form>
      </XBottomSheet>
    </div>
  );
};
