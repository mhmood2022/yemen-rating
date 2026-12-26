import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Ban, Eye, EyeOff, GitMerge, Package, Plus, RefreshCw, Search, Sparkles, Store,
  Star, Trash2, Upload, X } from 'lucide-react';
import { YRSelect } from '../../../components/common/YRSelect';
import { WeddingGuideAdminTab } from '../../../components/admin/WeddingGuideAdminTab';
import { YEMEN_CITIES } from '../../../config/citiesConfig';
import { useBackClose } from '../../../components/admin/accounts-pages/AndroidAdminKit';
import { XToast, XToastState, toArabicMarketError } from '../../../components/common/XMarketUI';
import {
  DEFAULT_RANKING_CONFIG,
  FULFILLMENT_STAGE_LABELS,
  adminToggleBusinessMarketStore,
  adminUpdateListingStatus,
  approveMarketTaxonomyRequest,
  approveProductCatalogRequest,
  deleteMarketAttributeSchema,
  fetchActiveOffers,
  fetchAdminAllListings,
  fetchAdminAllOrders,
  fetchAdminBusinessesForMarket,
  fetchAdminMarketPackages,
  fetchAdminOfferReports,
  fetchAdminOrderComplaints,
  fetchMarketBrands,
  fetchMarketCurrencies,
  fetchMarketDepartments,
  fetchMarketGeneralSettings,
  fetchMarketSchemas,
  fetchMarketTaxonomyRequests,
  fetchMarketUnits,
  fetchMarketplaceIntelligenceSummary,
  fetchProductCatalogRequests,
  fetchRankingConfig,
  formatMarketPrice,
  isFieldVisibleForValues,
  mergeCatalogProducts,
  rejectMarketTaxonomyRequest,
  rejectProductCatalogRequest,
  reviewAdminOrderComplaint,
  reviewOfferReport,
  saveMarketGeneralSettings,
  saveRankingConfig,
  searchCatalogProducts,
  softDeleteMarketDepartment,
  toggleCatalogProductBan,
  toggleOfferSponsored,
  updateMarketOfferStatus,
  updatePackageMarketLimits,
  uploadMarketImage,
  upsertCatalogProduct,
  upsertMarketAttributeSchema,
  upsertMarketBrand,
  upsertMarketCurrency,
  upsertMarketDepartment,
  upsertMarketListing,
  upsertMarketUnit,
} from '../../../services/marketplaceService';
import { fetchCommercialHomeConfig, toggleFeaturedBusiness } from '../../../services/commercialHomeService';
import type {
  MarketAttributeSchema,
  MarketBrand,
  MarketCatalogProduct,
  MarketCurrency,
  MarketCurrencyRecord,
  MarketDepartment,
  MarketFieldType,
  MarketGeneralSettings,
  MarketListing,
  MarketOffer,
  MarketOfferReport,
  MarketOrderComplaint,
  MarketProductRequest,
  MarketRankingConfig,
  MarketTaxonomyRequest,
  MarketUnit,
} from '../../../types/marketplace';

type AdminMarketTab =
  | 'wedding_guide'
  | 'catalog'
  | 'listings'
  | 'stores'
  | 'orders_inventory'
  | 'schemas'
  | 'offers_reports'
  | 'product_requests'
  | 'taxonomy_requests'
  | 'packages_settings'
  | 'distribution_mi';

interface FacilityLite {
  id: string;
  name: string;
  city?: string | null;
  phone?: string | null;
  is_active?: boolean;
  is_hidden?: boolean;
  market_store_hidden?: boolean;
  market_store_hidden_reason?: string | null;
}

const INPUT_CLS =
  'w-full !bg-black !text-white !border !border-[#2F3336] focus:!border-white !rounded-2xl !px-3.5 !py-2.5 text-xs placeholder-[#71767B] outline-none';

export const MarketplaceManager: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminMarketTab>('catalog');
  const [departments, setDepartments] = useState<MarketDepartment[]>([]);
  const [schemas, setSchemas] = useState<MarketAttributeSchema[]>([]);
  const [brands, setBrands] = useState<MarketBrand[]>([]);
  const [units, setUnits] = useState<MarketUnit[]>([]);
  const [currencies, setCurrencies] = useState<MarketCurrencyRecord[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<MarketCatalogProduct[]>([]);
  const [allListings, setAllListings] = useState<MarketListing[]>([]);
  const [activeOffers, setActiveOffers] = useState<MarketOffer[]>([]);
  const [offerReports, setOfferReports] = useState<MarketOfferReport[]>([]);
  const [productRequests, setProductRequests] = useState<MarketProductRequest[]>([]);
  const [taxonomyRequests, setTaxonomyRequests] = useState<MarketTaxonomyRequest[]>([]);
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [orderComplaints, setOrderComplaints] = useState<MarketOrderComplaint[]>([]);
  const [adminPackages, setAdminPackages] = useState<any[]>([]);
  const [generalSettings, setGeneralSettings] = useState<MarketGeneralSettings>({
    allow_platform_orders: true,
    allow_direct_orders: true,
    require_product_review: false,
    default_delivery_note: 'يتم تحديد رسوم وتفاصيل التوصيل مع التاجر حسب المنطقة',
    allow_owner_direct_add: false,
    allow_owner_product_edit: false,
    allow_owner_product_delete: false,
  });
  const [rankingConfig, setRankingConfig] = useState<MarketRankingConfig>(DEFAULT_RANKING_CONFIG);
  const [miSummary, setMiSummary] = useState<any>(null);
  const [facilities, setFacilities] = useState<FacilityLite[]>([]);
  const [storeSearch, setStoreSearch] = useState('');
  const [featuredBizIds, setFeaturedBizIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<XToastState | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerKind, setComposerKind] = useState<'product' | 'service'>('product');
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [existingCatalogId, setExistingCatalogId] = useState('');
  const [selectedFacilityId, setSelectedFacilityId] = useState('');
  const [deptId, setDeptId] = useState('');
  const [productTypeKey, setProductTypeKey] = useState('');
  const [hasBrandModel, setHasBrandModel] = useState(true);
  const [title, setTitle] = useState('');
  const [brandName, setBrandName] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [gtin, setGtin] = useState('');
  const [skuInternal, setSkuInternal] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [dynamicSpecs, setDynamicSpecs] = useState<Record<string, any>>({});

  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<MarketCurrency>('YER');
  const [stockQty, setStockQty] = useState('1');
  const [saleType, setSaleType] = useState<'retail' | 'wholesale' | 'both'>('retail');
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [condition, setCondition] = useState<'new' | 'used' | 'refurbished' | 'service'>('new');
  const [warrantyText, setWarrantyText] = useState('');
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [governorate, setGovernorate] = useState('صنعاء');
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft'>('published');
  const [savingComposer, setSavingComposer] = useState(false);

  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogViewSellersFor, setCatalogViewSellersFor] = useState<MarketCatalogProduct | null>(null);
  const [mergeSource, setMergeSource] = useState<MarketCatalogProduct | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState('');

  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptSlug, setNewDeptSlug] = useState('');
  const [newDeptParentId, setNewDeptParentId] = useState('');
  const [newDeptMode, setNewDeptMode] = useState<'physical_product' | 'service_booking' | 'hybrid'>('physical_product');

  const [schemaDeptId, setSchemaDeptId] = useState('');
  const [schemaPTypeKey, setSchemaPTypeKey] = useState('');
  const [schemaPTypeLabel, setSchemaPTypeLabel] = useState('');
  const [schemaFieldKey, setSchemaFieldKey] = useState('');
  const [schemaLabelAr, setSchemaLabelAr] = useState('');
  const [schemaType, setSchemaType] = useState<MarketFieldType>('text');
  const [schemaUnit, setSchemaUnit] = useState('');
  const [schemaOptionsRaw, setSchemaOptionsRaw] = useState('');
  const [schemaRequired, setSchemaRequired] = useState(false);
  const [schemaFilterable, setSchemaFilterable] = useState(true);
  const [schemaComparable, setSchemaComparable] = useState(true);
  const [schemaAllowMulti, setSchemaAllowMulti] = useState(false);

  const [newBrandAr, setNewBrandAr] = useState('');
  const [newBrandEn, setNewBrandEn] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitLabel, setNewUnitLabel] = useState('');
  const [newCurCode, setNewCurCode] = useState('');
  const [newCurName, setNewCurName] = useState('');
  const [newCurSym, setNewCurSym] = useState('');

  useBackClose(composerOpen, () => setComposerOpen(false));
  useBackClose(Boolean(catalogViewSellersFor), () => setCatalogViewSellersFor(null));
  useBackClose(Boolean(mergeSource), () => setMergeSource(null));

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadBase = useCallback(async () => {
    setLoading(true);
    try {
      const [depts, sc, brs, uts, curs, prods, lists, biz] = await Promise.all([
        fetchMarketDepartments(true),
        fetchMarketSchemas(undefined, undefined, true),
        fetchMarketBrands(),
        fetchMarketUnits(),
        fetchMarketCurrencies(),
        searchCatalogProducts('', undefined, true, 150),
        fetchAdminAllListings(150),
        fetchAdminBusinessesForMarket('', 100),
      ]);
      setDepartments(depts);
      setSchemas(sc);
      setBrands(brs);
      setUnits(uts);
      setCurrencies(curs);
      setCatalogProducts(prods);
      setAllListings(lists);
      setFacilities(biz as FacilityLite[]);
      if (depts.length > 0) {
        setDeptId((prev) => prev || depts[0].id);
        setSchemaDeptId((prev) => prev || depts[0].id);
      }
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر تحميل بيانات إدارة السوق'), 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTabData = useCallback(
    async (tab: AdminMarketTab) => {
      try {
        if (tab === 'offers_reports') {
          const [offs, reps] = await Promise.all([fetchActiveOffers(), fetchAdminOfferReports()]);
          setActiveOffers(offs);
          setOfferReports(reps);
        } else if (tab === 'product_requests') {
          setProductRequests(await fetchProductCatalogRequests());
        } else if (tab === 'taxonomy_requests') {
          setTaxonomyRequests(await fetchMarketTaxonomyRequests());
        } else if (tab === 'orders_inventory') {
          const [ords, comps] = await Promise.all([fetchAdminAllOrders(), fetchAdminOrderComplaints()]);
          setAllOrders(ords);
          setOrderComplaints(comps);
        } else if (tab === 'packages_settings') {
          const [pkgs, gset] = await Promise.all([fetchAdminMarketPackages(), fetchMarketGeneralSettings()]);
          setAdminPackages(pkgs);
          setGeneralSettings(gset);
        } else if (tab === 'distribution_mi') {
          const [rcfg, mi] = await Promise.all([fetchRankingConfig(), fetchMarketplaceIntelligenceSummary()]);
          setRankingConfig(rcfg);
          setMiSummary(mi);
        } else if (tab === 'stores') {
          setFacilities((await fetchAdminBusinessesForMarket(storeSearch, 80)) as FacilityLite[]);
        }
      } catch (err: any) {
        notify(toArabicMarketError(err, 'تعذر تحميل بيانات التبويب'), 'error');
      }
    },
    [storeSearch]
  );

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    void loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  const sellerCountByCatalog = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of allListings) {
      if (l.catalog_product_id) {
        map.set(l.catalog_product_id, (map.get(l.catalog_product_id) || 0) + 1);
      }
    }
    return map;
  }, [allListings]);

  const lowStockListings = useMemo(
    () =>
      allListings.filter(
        (l) => l.listing_kind === 'product' && !l.always_in_stock && l.stock_qty !== null && l.stock_qty <= (l.low_stock_threshold ?? 3)
      ),
    [allListings]
  );

  const currentDept = useMemo(() => departments.find((d) => d.id === deptId) || null, [departments, deptId]);

  const deptProductTypes = useMemo(() => {
    const map = new Map<string, string>();
    schemas
      .filter((s) => s.department_id === deptId && s.product_type_key)
      .forEach((s) => map.set(s.product_type_key!, s.product_type_label || s.product_type_key!));
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [schemas, deptId]);

  const activeFormSchemas = useMemo(() => {
    return schemas
      .filter((s) => {
        if (s.department_id !== deptId || !s.is_active) return false;
        if (composerKind === 'product') return productTypeKey ? s.product_type_key === productTypeKey : !s.product_type_key;
        return !s.product_type_key || s.product_type_key === productTypeKey;
      })
      .filter((s) => isFieldVisibleForValues(s, dynamicSpecs));
  }, [schemas, deptId, composerKind, productTypeKey, dynamicSpecs]);

  const openAddModal = (kind: 'product' | 'service') => {
    setComposerKind(kind);
    setEditingCatalogId(null);
    setExistingCatalogId('');
    setSelectedFacilityId('');
    setHasBrandModel(true);
    setTitle('');
    setBrandName('');
    setModelNumber('');
    setGtin('');
    setSkuInternal('');
    setDescription('');
    setImages([]);
    setDynamicSpecs({});
    setPrice('');
    setStockQty('1');
    setSaleType('retail');
    setMinOrderQty('1');
    setCondition(kind === 'service' ? 'service' : 'new');
    setWarrantyText('');
    setDeliveryAvailable(false);
    setPublishStatus('published');
    const preferredDept =
      departments.find((d) => (kind === 'product' ? d.listing_mode === 'physical_product' : d.listing_mode === 'service_booking')) ||
      departments[0];
    if (preferredDept) setDeptId(preferredDept.id);
    setComposerOpen(true);
  };

  const openEditCatalogModal = (prod: MarketCatalogProduct) => {
    setComposerKind('product');
    setEditingCatalogId(prod.id);
    setExistingCatalogId('');
    setDeptId(prod.department_id);
    setProductTypeKey(prod.product_type_key || '');
    setHasBrandModel(prod.has_brand_or_model !== false);
    setTitle(prod.title);
    setBrandName(prod.brand_name);
    setModelNumber(prod.model_number);
    setGtin(prod.gtin || '');
    setSkuInternal(prod.sku_internal);
    setDescription(prod.description || '');
    setImages(prod.images || []);
    setDynamicSpecs(prod.specs || {});
    setPublishStatus(prod.publish_status === 'draft' ? 'draft' : 'published');
    setComposerOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 8 - images.length));
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingImg(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadMarketImage(f, 'catalog')));
      setImages((prev) => [...prev, ...urls].slice(0, 8));
      notify(`تم رفع ${urls.length} صورة بنجاح`);
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر رفع الصور'), 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptId) {
      notify('يرجى اختيار القسم التجاري', 'error');
      return;
    }
    const pickedFacility = facilities.find((f) => f.id === selectedFacilityId) || null;
    if (!editingCatalogId && !pickedFacility) {
      notify('يرجى اختيار المنشأة المرتبطة من القائمة', 'error');
      return;
    }
    for (const sc of activeFormSchemas) {
      const v = dynamicSpecs[sc.field_key];
      if (sc.is_required && (v === undefined || v === null || String(v).trim() === '')) {
        notify(`الحقل "${sc.label_ar}" إلزامي`, 'error');
        return;
      }
    }

    setSavingComposer(true);
    try {
      if (composerKind === 'product') {
        let catProdId = existingCatalogId || editingCatalogId;
        let finalTitle = title;
        if (!existingCatalogId) {
          if (hasBrandModel && (!brandName.trim() || !modelNumber.trim())) {
            notify('أدخل العلامة التجارية والموديل أو عطّل خيار الماركة/الموديل', 'error');
            setSavingComposer(false);
            return;
          }
          const savedProd = await upsertCatalogProduct({
            id: editingCatalogId || undefined,
            department_id: deptId,
            product_type_key: productTypeKey || null,
            has_brand_or_model: hasBrandModel,
            title,
            brand_name: brandName,
            model_number: modelNumber,
            gtin: gtin || null,
            sku_internal: skuInternal || undefined,
            description,
            images,
            specs: dynamicSpecs,
            publish_status: publishStatus,
          });
          catProdId = savedProd.id;
          finalTitle = savedProd.title;
        } else {
          const found = catalogProducts.find((p) => p.id === existingCatalogId);
          if (found) finalTitle = found.title;
        }

        if (pickedFacility && catProdId) {
          await upsertMarketListing({
            listing_kind: 'product',
            department_id: deptId,
            catalog_product_id: catProdId,
            business_id: pickedFacility.id,
            title: finalTitle,
            description,
            images,
            price: price ? Number(price) : null,
            currency,
            stock_qty: stockQty ? Number(stockQty) : 1,
            sale_type: saleType,
            min_order_qty: Number(minOrderQty || 1),
            availability_status: Number(stockQty) > 0 ? 'in_stock' : 'out_of_stock',
            condition: condition === 'service' ? 'new' : condition,
            warranty_text: warrantyText,
            delivery_available: deliveryAvailable,
            governorate: governorate || pickedFacility.city || '',
            contact_phone: pickedFacility.phone || '',
            publish_status: publishStatus,
          });
        }
        notify(editingCatalogId ? 'تم تحديث المنتج بالكتالوج' : 'تم حفظ المنتج وعرض المنشأة بنجاح');
      } else if (pickedFacility) {
        await upsertMarketListing({
          listing_kind: 'service',
          department_id: deptId,
          catalog_product_id: null,
          business_id: pickedFacility.id,
          title,
          description,
          images,
          service_attrs: dynamicSpecs,
          price: price ? Number(price) : null,
          currency,
          availability_status: 'available',
          condition: 'service',
          delivery_available: deliveryAvailable,
          governorate: governorate || pickedFacility.city || '',
          contact_phone: pickedFacility.phone || '',
          publish_status: publishStatus,
        });
        notify('تم نشر الخدمة بنجاح');
      }
      setComposerOpen(false);
      await loadBase();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'حدث خطأ أثناء الحفظ'), 'error');
    } finally {
      setSavingComposer(false);
    }
  };

  const sellersForCatalog = useMemo(() => {
    if (!catalogViewSellersFor) return [];
    return allListings.filter((l) => l.catalog_product_id === catalogViewSellersFor.id);
  }, [catalogViewSellersFor, allListings]);

  return (
    <div className="bg-black text-white min-h-screen pb-16 font-['Cairo',sans-serif]" dir="rtl">
      <XToast toast={toast} />

      <div className="border-b border-[#2F3336]/60 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 bg-black">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={() => navigate(-1)} aria-label="رجوع" className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white shrink-0">
            <ArrowRight size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black text-white truncate">إدارة سوق المنتجات والكتالوج</h1>
            <p className="text-[11px] text-[#71767B] truncate">الكتالوج، المتاجر، الطلبات والمخزون، الباقات والتحليلات</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => openAddModal('product')} className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-black flex items-center gap-1">
            <Plus size={14} /> إضافة منتج
          </button>
          <button type="button" onClick={() => openAddModal('service')} className="px-3.5 py-1.5 rounded-full border border-[#2F3336] text-white text-xs font-bold flex items-center gap-1">
            <Plus size={14} /> إضافة خدمة
          </button>
          <button
            type="button"
            onClick={() => {
              void loadBase();
              void loadTabData(activeTab);
            }}
            className="w-8 h-8 rounded-full border border-[#2F3336] flex items-center justify-center text-white"
            aria-label="تحديث"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      <div className="flex items-center overflow-x-auto no-scrollbar border-b border-[#2F3336]/60 px-2 bg-black">
        {[
          { id: 'wedding_guide', label: 'دليل العرسان والصور' },
          { id: 'catalog', label: `الكتالوج (${catalogProducts.length})` },
          { id: 'listings', label: `عروض التجار (${allListings.length})` },
          { id: 'stores', label: 'متاجر المنشآت' },
          { id: 'orders_inventory', label: 'الطلبات والمخزون والشكاوى' },
          { id: 'schemas', label: `الأقسام والخصائص (${departments.length})` },
          { id: 'offers_reports', label: 'العروض والبلاغات' },
          { id: 'product_requests', label: 'طلبات المنتجات' },
          { id: 'taxonomy_requests', label: 'الإضافات اليدوية' },
          { id: 'packages_settings', label: 'الباقات والإعدادات' },
          { id: 'distribution_mi', label: 'التحليلات والتوزيع' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as AdminMarketTab)}
            className={`px-3.5 py-2.5 text-xs font-bold whitespace-nowrap relative ${activeTab === t.id ? 'text-white' : 'text-[#71767B]'}`}
          >
            {t.label}
            {activeTab === t.id && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-white" />}
          </button>
        ))}
      </div>

      {loading && <p className="py-10 text-center text-xs text-[#71767B]">جارٍ التحميل...</p>}

      {activeTab === 'wedding_guide' && <WeddingGuideAdminTab />}

      {!loading && activeTab === 'catalog' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3">
            <div className="flex items-center gap-2 border border-[#2F3336] rounded-full px-3.5 py-2 bg-black">
              <Search size={14} className="text-[#71767B]" />
              <input
                type="text"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder="بحث في الكتالوج بالاسم، الماركة، الموديل أو SKU..."
                className="w-full !bg-transparent !border-none !p-0 text-xs text-white focus:outline-none"
              />
            </div>
          </div>
          {catalogProducts.length === 0 ? (
            <div className="py-14 text-center px-4 space-y-2">
              <Package size={30} className="mx-auto text-[#536471]" />
              <p className="text-sm font-bold text-white">الكتالوج الموحد جاهز وفارغ حالياً</p>
            </div>
          ) : (
            catalogProducts
              .filter(
                (p) =>
                  !catalogQuery.trim() ||
                  `${p.title} ${p.brand_name} ${p.model_number} ${p.sku_internal} ${p.gtin || ''}`
                    .toLowerCase()
                    .includes(catalogQuery.trim().toLowerCase())
              )
              .map((prod) => {
                const sellersCount = sellerCountByCatalog.get(prod.id) || 0;
                return (
                  <div key={prod.id} className="px-3.5 py-3 flex items-start gap-3">
                    <div className="w-14 h-14 rounded-xl bg-[#070709] border border-[#2F3336]/60 overflow-hidden shrink-0 flex items-center justify-center">
                      {prod.images?.[0] ? <img src={prod.images[0]} alt="" className="w-full h-full object-cover" /> : <Package size={18} className="text-[#536471]" />}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-[#9CA3AF] truncate">{prod.brand_name} {prod.model_number ? `· ${prod.model_number}` : ''}</span>
                        <span className={`text-[10px] font-bold ${prod.is_banned ? 'text-rose-400' : 'text-emerald-400'}`}>{prod.is_banned ? 'محظور' : prod.publish_status === 'published' ? 'منشور' : prod.publish_status}</span>
                      </div>
                      <h3 className="text-xs font-black text-white truncate">{prod.title}</h3>
                      <p className="text-[10px] text-[#71767B]" dir="ltr">{prod.sku_internal}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button type="button" onClick={() => openEditCatalogModal(prod)} className="px-2.5 py-1 rounded-full border border-[#2F3336] text-[10.5px] font-bold text-white">تعديل</button>
                        <button type="button" onClick={() => setCatalogViewSellersFor(prod)} className="px-2.5 py-1 rounded-full bg-white text-black text-[10.5px] font-black">التجار ({sellersCount})</button>
                        <button type="button" onClick={() => { setMergeSource(prod); setMergeTargetId(''); }} className="px-2.5 py-1 rounded-full border border-[#2F3336] text-[10.5px] text-zinc-300 flex items-center gap-1"><GitMerge size={11} /> دمج</button>
                        <button type="button" onClick={async () => { try { await toggleCatalogProductBan(prod.id, !prod.is_banned); notify(prod.is_banned ? 'تم رفع الحظر' : 'تم حظر المنتج'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر التحديث'), 'error'); } }} className="px-2.5 py-1 rounded-full border border-[#2F3336] text-[10px] text-rose-400 flex items-center gap-1"><Ban size={11} /> {prod.is_banned ? 'رفع الحظر' : 'حظر'}</button>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {!loading && activeTab === 'listings' && (
        <div className="divide-y divide-[#2F3336]/50">
          {allListings.length === 0 ? <p className="py-12 text-center text-xs text-[#71767B]">لا توجد عروض تجار حالياً</p> : allListings.map((l) => (
            <div key={l.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-black text-white truncate">{l.title}</p>
                <p className="text-[11px] text-[#71767B] truncate">{l.business?.name || 'بائع فرد'} · {formatMarketPrice(l.price, l.currency)} · {l.is_banned ? 'محظور' : l.publish_status}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {l.publish_status !== 'published' || l.is_banned ? (
                  <button type="button" onClick={async () => { try { await adminUpdateListingStatus(l.id, 'published', undefined, false); notify('تم نشر العرض'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر النشر'), 'error'); } }} className="px-3 py-1 rounded-full bg-white text-black text-[10.5px] font-black">تفعيل</button>
                ) : (
                  <button type="button" onClick={async () => { try { await adminUpdateListingStatus(l.id, 'suspended', 'تم الإيقاف من الإدارة', true); notify('تم إيقاف/حظر العرض'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الإيقاف'), 'error'); } }} className="px-3 py-1 rounded-full border border-[#2F3336] text-rose-400 text-[10.5px] font-bold">إيقاف/حظر</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'stores' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3 flex gap-2">
            <div className="flex-1 flex items-center gap-2 border border-[#2F3336] rounded-full px-3.5 py-2 bg-black">
              <Search size={14} className="text-[#71767B]" />
              <input type="text" value={storeSearch} onChange={(e) => setStoreSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void loadTabData('stores'); }} placeholder="ابحث باسم المنشأة أو المدينة أو الهاتف..." className="w-full !bg-transparent !border-none !p-0 text-xs text-white focus:outline-none" />
            </div>
            <button type="button" onClick={() => void loadTabData('stores')} className="px-4 py-2 rounded-full bg-white text-black text-xs font-black">بحث</button>
          </div>
          {facilities.map((biz) => {
            const hiddenInMarket = Boolean(biz.market_store_hidden || biz.is_hidden || biz.is_active === false);
            const isFeatHome = featuredBizIds.includes(biz.id);
            return (
              <div key={biz.id} className="px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-black text-white flex items-center gap-1.5 truncate"><Store size={13} className="text-[#E5B800] shrink-0" /><span className="truncate">{biz.name}</span></p>
                  <p className="text-[11px] text-[#71767B]">{biz.city || 'اليمن'} · الحالة: <span className={hiddenInMarket ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>{biz.market_store_hidden ? 'مخفي من السوق' : hiddenInMarket ? 'منشأة موقوفة' : 'ظاهر في السوق'}</span></p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await toggleFeaturedBusiness(biz.id);
                        setFeaturedBizIds(res.ids);
                        notify(res.featured ? 'تم تمييز المنشأة في الرئيسية التجارية' : 'تمت إزالة المنشأة من المميزة');
                      } catch (err: any) {
                        notify(toArabicMarketError(err, 'تعذر تحديث التمييز'), 'error');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1 ${isFeatHome ? 'bg-[#C8102E] text-white' : 'border border-[#2F3336] text-[#E5B800]'}`}
                  >
                    <Star size={11} className={isFeatHome ? 'fill-white' : ''} />
                    {isFeatHome ? 'مميزة بالرئيسية' : 'تمييز'}
                  </button>
                  <button
                  type="button"
                  onClick={async () => {
                    try {
                      const nextHide = !biz.market_store_hidden;
                      await adminToggleBusinessMarketStore(biz.id, nextHide, nextHide ? 'إخفاء إداري للمتجر في السوق' : undefined);
                      notify(nextHide ? 'تم إخفاء متجر المنشأة ومنتجاتها من السوق' : 'تم إظهار متجر المنشأة في السوق');
                      await loadTabData('stores');
                    } catch (err: any) {
                      notify(toArabicMarketError(err, 'تعذر تحديث حالة المتجر'), 'error');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1 shrink-0 ${biz.market_store_hidden ? 'bg-emerald-500 text-black' : 'border border-[#2F3336] text-rose-400'}`}
                >
                  {biz.market_store_hidden ? <Eye size={12} /> : <EyeOff size={12} />}
                  {biz.market_store_hidden ? 'إظهار المتجر' : 'إخفاء المتجر'}
                </button>
              </div>
              </div>
            );
          })}
        </div>
      )}

      {/* تبويب إدارة الطلبات ومراقبة المخزون والشكاوى */}
      {!loading && activeTab === 'orders_inventory' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3.5 space-y-2">
            <h2 className="text-xs font-black text-white">شكاوى الطلبات والإرجاع ({orderComplaints.length})</h2>
            {orderComplaints.length === 0 ? (
              <p className="text-xs text-[#71767B] py-3">لا توجد شكاوى طلبات حالياً</p>
            ) : (
              orderComplaints.map((c) => (
                <div key={c.id} className="p-2.5 rounded-xl border border-[#2F3336] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-black text-white">{c.business?.name || 'متجر'} · {c.reason}</span>
                    <span className="text-[#E5B800] font-bold">{c.status}</span>
                  </div>
                  {c.details && <p className="text-[11px] text-[#9CA3AF]">{c.details}</p>}
                  {c.status === 'open' && (
                    <div className="flex gap-1.5 pt-1">
                      <button type="button" onClick={async () => { await reviewAdminOrderComplaint(c.id, 'resolved', 'تمت معالجة الشكوى'); notify('تم حل الشكوى'); await loadTabData('orders_inventory'); }} className="px-3 py-1 rounded-full bg-white text-black text-[10.5px] font-black">تم الحل</button>
                      <button type="button" onClick={async () => { await reviewAdminOrderComplaint(c.id, 'dismissed', 'مرفوضة'); notify('تم إغلاق الشكوى'); await loadTabData('orders_inventory'); }} className="px-3 py-1 rounded-full border border-[#2F3336] text-white text-[10.5px]">رفض</button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 space-y-2">
            <h2 className="text-xs font-black text-white">مراقبة نقص ونفاد المخزون ({lowStockListings.length})</h2>
            {lowStockListings.length === 0 ? (
              <p className="text-xs text-[#71767B] py-3">لا توجد تنبيهات مخزون منخفض حالياً</p>
            ) : (
              lowStockListings.slice(0, 20).map((l) => (
                <div key={l.id} className="flex justify-between text-[11px] py-1 border-b border-[#2F3336]/30">
                  <span className="text-white truncate">{l.title} ({l.business?.name || 'بائع'})</span>
                  <span className={l.stock_qty === 0 ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>المتبقي: {l.stock_qty}</span>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 space-y-2">
            <h2 className="text-xs font-black text-white">أحدث الطلبات في السوق ({allOrders.length})</h2>
            {allOrders.slice(0, 30).map((o) => (
              <div key={o.id} className="py-2 border-b border-[#2F3336]/40 flex items-center justify-between text-xs gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-white truncate">{o.listing?.title || 'طلب'} · {o.customer_name}</p>
                  <p className="text-[10.5px] text-[#71767B]">{o.business?.name || 'بائع'} · الكمية: {o.quantity}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full border border-[#2F3336] text-[10px] font-bold text-[#E5B800] shrink-0">
                  {FULFILLMENT_STAGE_LABELS[o.fulfillment_stage || o.status] || o.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* تبويب إدارة حدود الباقات وإعدادات السوق العامة */}
      {!loading && activeTab === 'packages_settings' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3.5 space-y-3">
            <h2 className="text-xs font-black text-white">حدود الباقات في السوق (مرتبطة بـ ad_packages)</h2>
            {adminPackages.length === 0 ? (
              <p className="text-xs text-[#71767B]">لا توجد باقات مسجلة في النظام</p>
            ) : (
              adminPackages.map((pkg) => {
                const lim = pkg.market_limits || {};
                return (
                  <div key={pkg.id} className="p-3 rounded-2xl border border-[#2F3336] space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="font-black text-white">{pkg.name} ({pkg.ad_type})</span>
                      <span className="text-[#E5B800]">{pkg.tier_key}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#71767B] mb-1">حد المنتجات</label>
                        <input
                          type="number"
                          defaultValue={lim.max_products ?? ''}
                          placeholder="غير محدود"
                          onBlur={async (e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            await updatePackageMarketLimits(pkg.id, { ...lim, max_products: val });
                            notify(`تم تحديث حد المنتجات لباقة ${pkg.name}`);
                          }}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#71767B] mb-1">صور/منتج</label>
                        <input
                          type="number"
                          defaultValue={lim.max_images_per_product ?? ''}
                          placeholder="8"
                          onBlur={async (e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            await updatePackageMarketLimits(pkg.id, { ...lim, max_images_per_product: val });
                            notify(`تم تحديث حد الصور لباقة ${pkg.name}`);
                          }}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#71767B] mb-1">حد العروض</label>
                        <input
                          type="number"
                          defaultValue={lim.max_active_offers ?? ''}
                          placeholder="غير محدود"
                          onBlur={async (e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            await updatePackageMarketLimits(pkg.id, { ...lim, max_active_offers: val });
                            notify(`تم تحديث حد العروض لباقة ${pkg.name}`);
                          }}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-3.5 space-y-3 text-xs">
            <h2 className="text-xs font-black text-white">إعدادات السوق العامة وطرق البيع</h2>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={generalSettings.allow_platform_orders} onChange={(e) => setGeneralSettings((p) => ({ ...p, allow_platform_orders: e.target.checked }))} />
              السماح بالطلب والسلة داخل منصة يمن ريتنج
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={generalSettings.allow_direct_orders} onChange={(e) => setGeneralSettings((p) => ({ ...p, allow_direct_orders: e.target.checked }))} />
              السماح بالطلب والتواصل المباشر مع التاجر
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={generalSettings.require_product_review} onChange={(e) => setGeneralSettings((p) => ({ ...p, require_product_review: e.target.checked }))} />
              مراجعة المنتجات الجديدة إدارياً قبل النشر
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(generalSettings.allow_owner_direct_add)} onChange={(e) => setGeneralSettings((p) => ({ ...p, allow_owner_direct_add: e.target.checked }))} />
              السماح لملاك الصفحات بإضافة منتجات/خدمات مباشرة خارج كتالوج الإدارة
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(generalSettings.allow_owner_product_edit)} onChange={(e) => setGeneralSettings((p) => ({ ...p, allow_owner_product_edit: e.target.checked }))} />
              تفعيل صلاحية تعديل المنتجات (مع الاسم) لملاك الصفحات
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(generalSettings.allow_owner_product_delete)} onChange={(e) => setGeneralSettings((p) => ({ ...p, allow_owner_product_delete: e.target.checked }))} />
              تفعيل صلاحية حذف المنتجات لملاك الصفحات
            </label>
            <input
              type="text"
              value={generalSettings.default_delivery_note}
              onChange={(e) => setGeneralSettings((p) => ({ ...p, default_delivery_note: e.target.value }))}
              placeholder="ملاحظة التوصيل الافتراضية"
              className={INPUT_CLS}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await saveMarketGeneralSettings(generalSettings);
                  notify('تم حفظ إعدادات السوق العامة');
                } catch (err: any) {
                  notify(toArabicMarketError(err, 'تعذر الحفظ'), 'error');
                }
              }}
              className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black"
            >
              حفظ الإعدادات العامة
            </button>
          </div>
        </div>
      )}

      {!loading && activeTab === 'schemas' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3.5 space-y-3">
            <h2 className="text-xs font-black text-white">الأقسام الرئيسية والفرعية ({departments.length})</h2>
            <div className="divide-y divide-[#2F3336]/40 max-h-64 overflow-y-auto border border-[#2F3336]/60 rounded-2xl">
              {departments.map((d) => (
                <div key={d.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{d.parent_id ? '↳ ' : ''}{d.name_ar}</p>
                    <p className="text-[10px] text-[#71767B]">{d.slug} · {d.listing_mode}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" onClick={async () => { try { await upsertMarketDepartment({ ...d, is_active: !d.is_active }); notify(d.is_active ? 'تم إخفاء القسم' : 'تم تفعيل القسم'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر التحديث'), 'error'); } }} className={`px-2.5 py-1 rounded-full text-[10px] font-black ${d.is_active ? 'bg-white text-black' : 'border border-[#2F3336] text-[#71767B]'}`}>{d.is_active ? 'مفعل' : 'مخفي'}</button>
                    <button type="button" onClick={async () => { try { await softDeleteMarketDepartment(d.id); notify('تم الحذف المنطقي للقسم'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الحذف'), 'error'); } }} className="p-1 text-rose-400"><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={async (e) => { e.preventDefault(); try { await upsertMarketDepartment({ slug: newDeptSlug.trim().toLowerCase().replace(/\s+/g, '_'), name_ar: newDeptName.trim(), parent_id: newDeptParentId || null, listing_mode: newDeptMode, sort_order: departments.length + 1, is_active: true }); notify('تم حفظ القسم'); setNewDeptName(''); setNewDeptSlug(''); setNewDeptParentId(''); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر إضافة القسم'), 'error'); } }} className="space-y-2 pt-2">
              <div className="grid grid-cols-2 gap-2">
                <input type="text" required placeholder="اسم القسم الجديد" value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="المعرّف الإنجليزي (slug)" value={newDeptSlug} onChange={(e) => setNewDeptSlug(e.target.value)} className={INPUT_CLS} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <YRSelect value={newDeptParentId} onChange={setNewDeptParentId} options={[{ value: '', label: 'قسم رئيسي' }, ...departments.filter((x) => !x.parent_id).map((x) => ({ value: x.id, label: `فرعي تحت: ${x.name_ar}` }))]} />
                <YRSelect value={newDeptMode} onChange={(v) => setNewDeptMode(v as any)} options={[{ value: 'physical_product', label: 'منتجات مادية' }, { value: 'service_booking', label: 'خدمات وحجوزات' }, { value: 'hybrid', label: 'مختلط' }]} />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">إضافة القسم</button>
            </form>
          </div>

          <div className="p-3.5 space-y-3">
            <h2 className="text-xs font-black text-white">محرك الخصائص الديناميكية ({schemas.length})</h2>
            <form onSubmit={async (e) => { e.preventDefault(); try { const opts = schemaOptionsRaw.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [v, lbl] = l.split('|'); return { value: (v || l).trim(), label: (lbl || v || l).trim() }; }); await upsertMarketAttributeSchema({ department_id: schemaDeptId, product_type_key: schemaPTypeKey.trim() || null, product_type_label: schemaPTypeLabel.trim() || null, field_key: schemaFieldKey.trim().toLowerCase().replace(/\s+/g, '_'), label_ar: schemaLabelAr.trim(), field_type: schemaType, unit_ar: schemaUnit.trim() || null, options: opts as any, is_required: schemaRequired, is_filterable: schemaFilterable, is_comparable: schemaComparable, allow_multiple: schemaAllowMulti, show_on_card: true, is_active: true, sort_order: schemas.length + 1 }); notify('تم حفظ الخاصية الديناميكية'); setSchemaFieldKey(''); setSchemaLabelAr(''); setSchemaOptionsRaw(''); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر حفظ الخاصية'), 'error'); } }} className="space-y-2">
              <YRSelect value={schemaDeptId} onChange={setSchemaDeptId} options={departments.map((d) => ({ value: d.id, label: d.name_ar }))} />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="مفتاح الصنف (اختياري)" value={schemaPTypeKey} onChange={(e) => setSchemaPTypeKey(e.target.value)} className={INPUT_CLS} />
                <input type="text" placeholder="اسم الصنف (مثال: ثلاجات)" value={schemaPTypeLabel} onChange={(e) => setSchemaPTypeLabel(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="مفتاح الخاصية" value={schemaFieldKey} onChange={(e) => setSchemaFieldKey(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="اسم الخاصية بالعربية *" value={schemaLabelAr} onChange={(e) => setSchemaLabelAr(e.target.value)} className={INPUT_CLS} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <YRSelect value={schemaType} onChange={(v) => setSchemaType(v as MarketFieldType)} options={[{ value: 'text', label: 'نص' }, { value: 'number', label: 'رقم' }, { value: 'select', label: 'قائمة' }, { value: 'multi_select', label: 'متعدد الاختيارات' }, { value: 'boolean', label: 'نعم / لا' }, { value: 'date', label: 'تاريخ' }, { value: 'image', label: 'صورة' }]} />
                <YRSelect value={schemaUnit} onChange={setSchemaUnit} allowCustom placeholder="وحدة القياس" options={[{ value: '', label: 'بدون وحدة' }, ...units.map((u) => ({ value: u.label_ar, label: u.label_ar }))]} />
              </div>
              {(schemaType === 'select' || schemaType === 'multi_select') && <textarea rows={2} value={schemaOptionsRaw} onChange={(e) => setSchemaOptionsRaw(e.target.value)} placeholder="خيارات القائمة (خيار في كل سطر)" className={INPUT_CLS} />}
              <div className="flex flex-wrap gap-4 text-xs py-1">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={schemaRequired} onChange={(e) => setSchemaRequired(e.target.checked)} /> إلزامي</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={schemaFilterable} onChange={(e) => setSchemaFilterable(e.target.checked)} /> قابل للفلترة</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={schemaComparable} onChange={(e) => setSchemaComparable(e.target.checked)} /> للمقارنة</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={schemaAllowMulti} onChange={(e) => setSchemaAllowMulti(e.target.checked)} /> أكثر من قيمة</label>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">حفظ الخاصية</button>
            </form>
            <div className="divide-y divide-[#2F3336]/40 max-h-56 overflow-y-auto border border-[#2F3336]/60 rounded-2xl">
              {schemas.map((sc) => (
                <div key={sc.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{sc.label_ar} {sc.unit_ar ? `(${sc.unit_ar})` : ''}</p>
                    <p className="text-[10px] text-[#71767B] truncate">{sc.product_type_label || 'عام'} · {sc.field_type}</p>
                  </div>
                  <button type="button" onClick={async () => { try { await deleteMarketAttributeSchema(sc.id); notify('تم حذف الخاصية'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الحذف'), 'error'); } }} className="p-1 text-rose-400"><Trash2 size={13} /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3.5 space-y-4">
            <div className="space-y-2">
              <h3 className="text-xs font-black text-white">الماركات ({brands.length})</h3>
              <form onSubmit={async (e) => { e.preventDefault(); try { await upsertMarketBrand({ name_ar: newBrandAr.trim(), name_en: newBrandEn.trim() || undefined, slug: (newBrandEn.trim() || newBrandAr.trim()).toLowerCase().replace(/[^a-z0-9\u0621-\u064A]+/g, '-') }); notify('تمت إضافة الماركة'); setNewBrandAr(''); setNewBrandEn(''); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر إضافة الماركة'), 'error'); } }} className="flex gap-2">
                <input type="text" required placeholder="اسم الماركة بالعربية" value={newBrandAr} onChange={(e) => setNewBrandAr(e.target.value)} className={INPUT_CLS} />
                <input type="text" placeholder="بالإنجليزي" value={newBrandEn} onChange={(e) => setNewBrandEn(e.target.value)} className={INPUT_CLS} />
                <button type="submit" className="px-4 py-2 rounded-full bg-white text-black text-xs font-black shrink-0">إضافة</button>
              </form>
            </div>
            <div className="space-y-2">
              <h3 className="text-xs font-black text-white">وحدات القياس ({units.length}) والعملات ({currencies.length})</h3>
              <form onSubmit={async (e) => { e.preventDefault(); try { await upsertMarketUnit({ code: newUnitCode.trim().toLowerCase(), label_ar: newUnitLabel.trim() }); notify('تمت إضافة وحدة القياس'); setNewUnitCode(''); setNewUnitLabel(''); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الإضافة'), 'error'); } }} className="flex gap-2">
                <input type="text" required placeholder="رمز الوحدة" value={newUnitCode} onChange={(e) => setNewUnitCode(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="اسم الوحدة" value={newUnitLabel} onChange={(e) => setNewUnitLabel(e.target.value)} className={INPUT_CLS} />
                <button type="submit" className="px-4 py-2 rounded-full bg-white text-black text-xs font-black shrink-0">حفظ</button>
              </form>
              <form onSubmit={async (e) => { e.preventDefault(); try { await upsertMarketCurrency({ code: newCurCode.trim().toUpperCase(), name_ar: newCurName.trim(), symbol: newCurSym.trim() }); notify('تمت إضافة العملة'); setNewCurCode(''); setNewCurName(''); setNewCurSym(''); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الحفظ'), 'error'); } }} className="grid grid-cols-4 gap-2">
                <input type="text" required placeholder="الرمز" value={newCurCode} onChange={(e) => setNewCurCode(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="الاسم" value={newCurName} onChange={(e) => setNewCurName(e.target.value)} className={INPUT_CLS} />
                <input type="text" required placeholder="العلامة" value={newCurSym} onChange={(e) => setNewCurSym(e.target.value)} className={INPUT_CLS} />
                <button type="submit" className="py-2 rounded-full bg-white text-black text-xs font-black">حفظ</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'offers_reports' && (
        <div className="divide-y divide-[#2F3336]/50">
          <div className="p-3.5 space-y-2">
            <h2 className="text-xs font-black text-white">العروض النشطة وإدارة التمويل ({activeOffers.length})</h2>
            {activeOffers.length === 0 ? <p className="text-xs text-[#71767B] py-4">لا توجد عروض نشطة حالياً</p> : activeOffers.map((off) => (
              <div key={off.id} className="py-2.5 flex items-center justify-between gap-2 border-b border-[#2F3336]/40">
                <div className="min-w-0">
                  <p className="text-xs font-black text-white truncate">{off.title}</p>
                  <p className="text-[11px] text-[#71767B]">{off.business?.name} · خصم {off.discount_percent}% · {formatMarketPrice(off.offer_price, off.currency)}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={async () => { try { await toggleOfferSponsored(off.id, !off.is_sponsored); notify(off.is_sponsored ? 'تم إلغاء تمويل العرض' : 'تم تمييز العرض كممول'); await loadTabData('offers_reports'); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر التحديث'), 'error'); } }} className={`px-2.5 py-1 rounded-full text-[10.5px] font-black flex items-center gap-1 ${off.is_sponsored ? 'bg-[#E5B800] text-black' : 'border border-[#2F3336] text-white'}`}><Sparkles size={10} /> {off.is_sponsored ? 'ممول' : 'تمييز كممول'}</button>
                  <button type="button" onClick={async () => { try { await updateMarketOfferStatus(off.id, 'paused', 'إيقاف إداري'); notify('تم إيقاف العرض'); await loadTabData('offers_reports'); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الإيقاف'), 'error'); } }} className="px-2.5 py-1 rounded-full border border-[#2F3336] text-rose-400 text-[10.5px]">إيقاف</button>
                </div>
              </div>
            ))}
          </div>
          <div className="p-3.5 space-y-2">
            <h2 className="text-xs font-black text-white">بلاغات العروض ({offerReports.length})</h2>
            {offerReports.length === 0 ? <p className="py-6 text-center text-xs text-[#71767B]">لا توجد بلاغات عروض حالياً</p> : offerReports.map((rep) => (
              <div key={rep.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">{rep.offer?.title || 'عرض'} · {rep.reason}</p>
                  {rep.details && <p className="text-[11px] text-[#71767B]">{rep.details}</p>}
                </div>
                {rep.status === 'pending' && (
                  <div className="flex gap-1.5 shrink-0">
                    <button type="button" onClick={async () => { await reviewOfferReport(rep.id, 'reviewed_valid', 'تم إيقاف العرض', rep.offer_id); notify('تم إيقاف العرض'); await loadTabData('offers_reports'); }} className="px-3 py-1 rounded-full bg-rose-600 text-white text-[10.5px] font-black">إيقاف</button>
                    <button type="button" onClick={async () => { await reviewOfferReport(rep.id, 'dismissed', 'سليم'); notify('تم رفض البلاغ'); await loadTabData('offers_reports'); }} className="px-3 py-1 rounded-full border border-[#2F3336] text-white text-[10.5px]">رفض</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && activeTab === 'product_requests' && (
        <div className="divide-y divide-[#2F3336]/50">
          {productRequests.length === 0 ? <p className="py-12 text-center text-xs text-[#71767B]">لا توجد طلبات منتجات جديدة</p> : productRequests.map((req) => (
            <div key={req.id} className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black text-white truncate">{req.title} ({req.brand_name} · {req.model_number})</p>
                <p className="text-[11px] text-[#71767B]">{req.business?.name} · {req.status}</p>
              </div>
              {req.status === 'pending' && (
                <div className="flex gap-1.5 shrink-0">
                  <button type="button" onClick={async () => { try { await approveProductCatalogRequest(req); notify('تم اعتماد المنتج بالكتالوج'); await loadTabData('product_requests'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الاعتماد'), 'error'); } }} className="px-3 py-1 rounded-full bg-white text-black text-[10.5px] font-black">اعتماد</button>
                  <button type="button" onClick={async () => { await rejectProductCatalogRequest(req.id, 'مكرر أو غير مكتمل'); notify('تم الرفض'); await loadTabData('product_requests'); }} className="px-3 py-1 rounded-full border border-[#2F3336] text-rose-400 text-[10.5px]">رفض</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'taxonomy_requests' && (
        <div className="divide-y divide-[#2F3336]/50">
          {taxonomyRequests.length === 0 ? <p className="py-12 text-center text-xs text-[#71767B]">لا توجد إضافات يدوية بانتظار المراجعة</p> : taxonomyRequests.map((tr) => (
            <div key={tr.id} className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black text-white">{tr.label_ar} {tr.unit_ar ? `(${tr.unit_ar})` : ''} · <span className="text-[#E5B800]">{tr.request_kind}</span></p>
                <p className="text-[11px] text-[#71767B]">{tr.business?.name || 'تاجر'} · {tr.status}</p>
              </div>
              {tr.status === 'pending' && (
                <div className="flex gap-1.5 shrink-0">
                  <button type="button" onClick={async () => { try { await approveMarketTaxonomyRequest(tr); notify('تم اعتماد الإضافة وتفعيلها بالكتالوج'); await loadTabData('taxonomy_requests'); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الاعتماد'), 'error'); } }} className="px-3 py-1 rounded-full bg-white text-black text-[10.5px] font-black">اعتماد</button>
                  <button type="button" onClick={async () => { await rejectMarketTaxonomyRequest(tr.id, 'غير مطابق'); notify('تم الرفض'); await loadTabData('taxonomy_requests'); }} className="px-3 py-1 rounded-full border border-[#2F3336] text-rose-400 text-[10.5px]">رفض</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && activeTab === 'distribution_mi' && (
        <div className="p-3.5 space-y-5 divide-y divide-[#2F3336]/50">
          <div className="space-y-3">
            <h2 className="text-xs font-black text-white">إعدادات الترتيب وتوزيع الظهور</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { key: 'maxConsecutiveSameBusiness', label: 'أقصى تكرار متتالي لتاجر' },
                { key: 'maxPerBusinessPerPage', label: 'حصة التاجر بالصفحة' },
                { key: 'sponsoredInsertEvery', label: 'بانر كل X بطاقات' },
                { key: 'vipBoost', label: 'أفضلية VIP' },
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-[10.5px] text-[#71767B] mb-1">{item.label}</label>
                  <input type="number" value={(rankingConfig as any)[item.key]} onChange={(e) => setRankingConfig((p) => ({ ...p, [item.key]: Number(e.target.value) || 0 }))} className={INPUT_CLS} />
                </div>
              ))}
            </div>
            <button type="button" onClick={async () => { const ok = await saveRankingConfig(rankingConfig); notify(ok ? 'تم حفظ الإعدادات' : 'تعذر الحفظ', ok ? 'success' : 'error'); }} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">حفظ سياسة التوزيع</button>
          </div>
          {miSummary && (
            <div className="pt-4 space-y-4 text-xs">
              <h2 className="text-xs font-black text-white">التقارير والتحليلات الحقيقية (آخر 30 يوماً)</h2>
              <p className="text-[#9CA3AF]">الطلبات: <strong className="text-white">{miSummary.requestsCount}</strong> · العروض النشطة: <strong className="text-white">{miSummary.activeOffersCount}</strong> · المروّج: <strong className="text-white">{miSummary.promotedPerformance.length}</strong></p>
              {miSummary.mostViewed?.length > 0 && (
                <div className="space-y-1">
                  <h3 className="font-black text-[#E5B800]">الأكثر مشاهدة</h3>
                  {miSummary.mostViewed.slice(0, 5).map((it: any) => (
                    <div key={it.id} className="flex justify-between text-[11px] border-b border-[#2F3336]/40 py-1">
                      <span className="truncate text-white">{it.title}</span>
                      <span className="text-[#9CA3AF] shrink-0">{it.views_count} مشاهدة · {it.inquiries_count} طلب</span>
                    </div>
                  ))}
                </div>
              )}
              {miSummary.topSearches?.length > 0 && (
                <div className="space-y-1">
                  <h3 className="font-black text-[#E5B800]">الأكثر بحثاً</h3>
                  <div className="flex flex-wrap gap-1.5">{miSummary.topSearches.map((s: any) => <span key={s.query} className="px-2.5 py-1 rounded-full border border-[#2F3336] text-[10.5px] text-white">{s.query} ({s.count})</span>)}</div>
                </div>
              )}
              {miSummary.topMerchants?.length > 0 && (
                <div className="space-y-1">
                  <h3 className="font-black text-[#E5B800]">أداء المنشآت والتجار</h3>
                  {miSummary.topMerchants.slice(0, 5).map((m: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-[11px] border-b border-[#2F3336]/40 py-1">
                      <span className="text-white font-bold">{m.name}</span>
                      <span className="text-[#9CA3AF]">{m.listings} إدراج · {m.views} مشاهدة · {m.inquiries} طلب</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {catalogViewSellersFor && (
        <div className="fixed inset-0 z-[9999] bg-black/80 flex items-end sm:items-center justify-center" onClick={() => setCatalogViewSellersFor(null)}>
          <div className="w-full sm:max-w-lg bg-black border-t sm:border border-[#2F3336] rounded-t-3xl sm:rounded-2xl p-4 space-y-3" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-2">
              <h3 className="text-xs font-black text-white truncate">التجار العارضون: {catalogViewSellersFor.title}</h3>
              <button type="button" onClick={() => setCatalogViewSellersFor(null)} className="text-xs text-[#71767B]">رجوع</button>
            </div>
            {sellersForCatalog.length === 0 ? <p className="py-6 text-center text-xs text-[#71767B]">لا يوجد تجار يعرضون هذا المنتج حالياً</p> : (
              <div className="divide-y divide-[#2F3336]/50 max-h-72 overflow-y-auto">
                {sellersForCatalog.map((s) => (
                  <div key={s.id} className="py-2 flex justify-between text-xs">
                    <span className="font-bold text-white">{s.business?.name || 'بائع فرد'}</span>
                    <span className="font-black text-[#E5B800]">{formatMarketPrice(s.price, s.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {mergeSource && (
        <div className="fixed inset-0 z-[9999] bg-black/80 flex items-end sm:items-center justify-center" onClick={() => setMergeSource(null)}>
          <div className="w-full sm:max-w-md bg-black border-t sm:border border-[#2F3336] rounded-t-3xl sm:rounded-2xl p-4 space-y-3" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-2">
              <h3 className="text-xs font-black text-white">دمج "{mergeSource.title}" في منتج مرجعي</h3>
              <button type="button" onClick={() => setMergeSource(null)} className="text-xs text-[#71767B]">رجوع</button>
            </div>
            <YRSelect value={mergeTargetId} onChange={setMergeTargetId} placeholder="اختر المنتج المرجعي الهدف..." options={catalogProducts.filter((p) => p.id !== mergeSource.id).map((p) => ({ value: p.id, label: `${p.title} (${p.sku_internal})` }))} />
            <button type="button" disabled={!mergeTargetId} onClick={async () => { try { await mergeCatalogProducts(mergeSource.id, mergeTargetId); notify('تم الدمج ونقل عروض التجار بنجاح'); setMergeSource(null); await loadBase(); } catch (err: any) { notify(toArabicMarketError(err, 'تعذر الدمج'), 'error'); } }} className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black disabled:opacity-40">تأكيد الدمج</button>
          </div>
        </div>
      )}

      {composerOpen && (
        <div className="fixed inset-0 z-[9999] bg-black flex flex-col sm:bg-black/80 sm:items-center sm:justify-center" dir="rtl">
          <form onSubmit={handleSaveComposer} className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-xl bg-black sm:border sm:border-[#2F3336] sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2F3336] flex items-center justify-between gap-2 shrink-0">
              <button type="button" onClick={() => setComposerOpen(false)} aria-label="رجوع" className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white"><ArrowRight size={18} /></button>
              <span className="text-[13px] font-bold text-white truncate">{editingCatalogId ? 'تعديل منتج الكتالوج' : composerKind === 'product' ? 'إضافة منتج للكتالوج' : 'إضافة خدمة للمنشأة'}</span>
              <button type="submit" disabled={savingComposer} className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-black shrink-0">{savingComposer ? 'جارٍ الحفظ...' : 'حفظ ونشر'}</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div><label className="block text-xs text-[#A1A1AA] mb-1">القسم التجاري *</label><YRSelect value={deptId} onChange={(v) => { setDeptId(v); setProductTypeKey(''); setDynamicSpecs({}); }} options={departments.map((d) => ({ value: d.id, label: d.parent_id ? `— ${d.name_ar}` : d.name_ar }))} /></div>
              {deptProductTypes.length > 0 && <div><label className="block text-xs text-[#A1A1AA] mb-1">نوع الصنف</label><YRSelect value={productTypeKey} onChange={(v) => { setProductTypeKey(v); setDynamicSpecs({}); }} options={[{ value: '', label: 'عام / بدون صنف محدد' }, ...deptProductTypes]} /></div>}
              {!editingCatalogId && <div><label className="block text-xs text-[#A1A1AA] mb-1">المنشأة المرتبطة *</label><YRSelect value={selectedFacilityId} onChange={(id) => { setSelectedFacilityId(id); const f = facilities.find((x) => x.id === id); if (f?.city) setGovernorate(f.city); }} placeholder="اختر المنشأة من الدليل..." options={facilities.map((f) => ({ value: f.id, label: `${f.name}${f.city ? ` (${f.city})` : ''}` }))} /></div>}
              {composerKind === 'product' && !editingCatalogId && <div><label className="block text-xs text-[#A1A1AA] mb-1">ربط بمنتج مرجعي أو إنشاء جديد</label><YRSelect value={existingCatalogId} onChange={setExistingCatalogId} options={[{ value: '', label: '+ إنشاء منتج مرجعي جديد في الكتالوج' }, ...catalogProducts.map((p) => ({ value: p.id, label: `${p.title} (${p.brand_name} · ${p.model_number})` }))]} /></div>}
              {!existingCatalogId && (
                <>
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">{composerKind === 'product' ? 'اسم المنتج *' : 'اسم الخدمة *'}</label><input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLS} /></div>
                  {composerKind === 'product' && (
                    <>
                      <label className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer"><input type="checkbox" checked={hasBrandModel} onChange={(e) => setHasBrandModel(e.target.checked)} /> يمتلك ماركة وموديل معروف</label>
                      {hasBrandModel && <div className="grid grid-cols-2 gap-2.5"><div><label className="block text-xs text-[#A1A1AA] mb-1">العلامة التجارية *</label><input type="text" required value={brandName} onChange={(e) => setBrandName(e.target.value)} className={INPUT_CLS} /></div><div><label className="block text-xs text-[#A1A1AA] mb-1">الموديل *</label><input type="text" required value={modelNumber} onChange={(e) => setModelNumber(e.target.value)} className={INPUT_CLS} /></div></div>}
                      <div className="grid grid-cols-2 gap-2.5"><div><label className="block text-xs text-[#A1A1AA] mb-1">GTIN / الباركود</label><input type="text" value={gtin} onChange={(e) => setGtin(e.target.value)} className={INPUT_CLS} /></div><div><label className="block text-xs text-[#A1A1AA] mb-1">SKU داخلي</label><input type="text" value={skuInternal} onChange={(e) => setSkuInternal(e.target.value)} placeholder="تلقائي" className={INPUT_CLS} /></div></div>
                    </>
                  )}
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">الوصف</label><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT_CLS} /></div>
                  <div className="space-y-2">
                    <label className="block text-xs text-[#A1A1AA]">الصور (حتى 8 صور)</label>
                    <label className="w-full py-3 rounded-2xl border border-dashed border-[#2F3336] bg-black flex items-center justify-center gap-2 text-xs font-bold text-white cursor-pointer hover:border-white/50"><Upload size={15} className="text-[#E5B800]" /><span>{uploadingImg ? 'جارٍ رفع الصور...' : `اختر الصور (${images.length}/8)`}</span><input type="file" multiple accept="image/*" onChange={handleImageUpload} className="hidden" /></label>
                    {images.length > 0 && <div className="flex flex-wrap gap-2">{images.map((img, i) => (<div key={i} className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#2F3336]"><img src={img} alt="" className="w-full h-full object-cover" /><button type="button" onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))} className="absolute top-0.5 right-0.5 bg-black/85 rounded-full p-0.5 text-white"><X size={10} /></button></div>))}</div>}
                  </div>
                  {activeFormSchemas.length > 0 && (
                    <div className="pt-2 border-t border-[#2F3336]/60 space-y-2.5">
                      <p className="text-xs font-black text-white">المواصفات الفنية ({currentDept?.name_ar})</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeFormSchemas.map((sc) => (
                          <div key={sc.id}>
                            <label className="block text-xs text-[#A1A1AA] mb-1">{sc.label_ar} {sc.unit_ar ? `(${sc.unit_ar})` : ''} {sc.is_required ? '*' : ''}</label>
                            {sc.field_type === 'select' || sc.field_type === 'multi_select' ? <YRSelect value={dynamicSpecs[sc.field_key] || ''} onChange={(v) => setDynamicSpecs((prev) => ({ ...prev, [sc.field_key]: v }))} options={sc.options} allowCustom /> : <input type={sc.field_type === 'number' ? 'number' : sc.field_type === 'date' ? 'date' : 'text'} value={dynamicSpecs[sc.field_key] || ''} onChange={(e) => setDynamicSpecs((prev) => ({ ...prev, [sc.field_key]: e.target.value }))} className={INPUT_CLS} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
              {!editingCatalogId && (
                <div className="pt-2 border-t border-[#2F3336]/60 grid grid-cols-2 gap-2.5">
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">السعر</label><input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="مثال: 600" className={INPUT_CLS} /></div>
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">العملة</label><YRSelect value={currency} onChange={setCurrency} options={currencies.map((c) => ({ value: c.code, label: c.name_ar }))} /></div>
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">المحافظة</label><YRSelect value={governorate} onChange={setGovernorate} options={YEMEN_CITIES.filter((c) => c.id !== 'all').map((c) => ({ value: c.name_ar, label: c.name_ar }))} /></div>
                  <div><label className="block text-xs text-[#A1A1AA] mb-1">الكمية المتاحة</label><input type="number" min={0} value={stockQty} onChange={(e) => setStockQty(e.target.value)} className={INPUT_CLS} /></div>
                  {composerKind === 'product' && (
                    <>
                      <div><label className="block text-xs text-[#A1A1AA] mb-1">الحالة</label><YRSelect value={condition} onChange={(v) => setCondition(v as any)} options={[{ value: 'new', label: 'جديد' }, { value: 'used', label: 'مستعمل' }, { value: 'refurbished', label: 'مجدد' }]} /></div>
                      <div><label className="block text-xs text-[#A1A1AA] mb-1">نوع البيع</label><YRSelect value={saleType} onChange={(v) => setSaleType(v as any)} options={[{ value: 'retail', label: 'تجزئة' }, { value: 'wholesale', label: 'جملة' }, { value: 'both', label: 'جملة وتجزئة' }]} /></div>
                      <div><label className="block text-xs text-[#A1A1AA] mb-1">الحد الأدنى للطلب</label><input type="number" min={1} value={minOrderQty} onChange={(e) => setMinOrderQty(e.target.value)} className={INPUT_CLS} /></div>
                      <div><label className="block text-xs text-[#A1A1AA] mb-1">الضمان</label><input type="text" value={warrantyText} onChange={(e) => setWarrantyText(e.target.value)} className={INPUT_CLS} /></div>
                    </>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between pt-2 text-xs">
                <label className="flex items-center gap-2 text-[#A1A1AA] cursor-pointer"><input type="checkbox" checked={deliveryAvailable} onChange={(e) => setDeliveryAvailable(e.target.checked)} /> توصيل متاح</label>
                <div className="w-36"><YRSelect compact value={publishStatus} onChange={(v) => setPublishStatus(v as any)} options={[{ value: 'published', label: 'نشر مباشر' }, { value: 'draft', label: 'مسودة' }]} /></div>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
