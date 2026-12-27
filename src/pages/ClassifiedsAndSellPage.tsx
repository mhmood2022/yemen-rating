import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Car, ImagePlus, MapPin, Pause, Play, Plus, Search, Tag, UserCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { YEMEN_GOV_FILTER_OPTIONS } from '../components/common/XMarketUI';
import { formatMarketPrice } from '../services/marketplaceService';
import {
  ClassifiedListingRecord,
  createClassifiedOrVehicleListing,
  fetchClassifiedListings,
  fetchMyClassifieds,
  toggleClassifiedPublishStatus,
  uploadClassifiedImage,
} from '../services/classifiedsAndQaService';

export const ClassifiedsAndSellPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialFormat = searchParams.get('format') === 'vehicle' ? 'vehicle' : 'all';
  const initialMode = searchParams.get('tab') === 'publish' ? 'publish' : 'browse';

  const [tab, setTab] = useState<'browse' | 'publish' | 'mine'>(initialMode);
  const [formatFilter, setFormatFilter] = useState<'all' | 'classified' | 'vehicle'>(initialFormat);
  const [govFilter, setGovFilter] = useState('all');
  const [condFilter, setCondFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ClassifiedListingRecord[]>([]);
  const [myItems, setMyItems] = useState<ClassifiedListingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // نموذج النشر السريع للأفراد والمعارض والتجار
  const [listingFormat, setListingFormat] = useState<'classified' | 'vehicle'>(
    initialFormat === 'vehicle' ? 'vehicle' : 'classified'
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<'YER' | 'USD' | 'SAR'>('YER');
  const [condition, setCondition] = useState<'new' | 'used' | 'refurbished'>('used');
  const [governorate, setGovernorate] = useState('صنعاء');
  const [contactPhone, setContactPhone] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // مواصفات السيارة عند اختيار مركبة
  const [vBrand, setVBrand] = useState('');
  const [vModel, setVModel] = useState('');
  const [vYear, setVYear] = useState('');
  const [vMileage, setVMileage] = useState('');
  const [vTrans, setVTrans] = useState('أوتوماتيك');
  const [vFuel, setVFuel] = useState('بنزين');
  const [vCustoms, setVCustoms] = useState('مجمرك');

  const loadBrowse = async () => {
    setLoading(true);
    try {
      const data = await fetchClassifiedListings({
        format: formatFilter,
        governorate: govFilter,
        condition: condFilter,
        query,
      });
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  const loadMine = async () => {
    const mine = await fetchMyClassifieds();
    setMyItems(mine);
  };

  useEffect(() => {
    void loadBrowse();
  }, [formatFilter, govFilter, condFilter]);

  useEffect(() => {
    if (tab === 'mine') void loadMine();
  }, [tab]);

  const handleImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5 - images.length);
    if (files.length === 0) return;
    setUploadingImg(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadClassifiedImage(f)));
      setImages((prev) => [...prev, ...urls]);
      toast.success('تم رفع الصور بنجاح');
    } catch (err: any) {
      toast.error(err?.message || 'تعذر رفع الصور');
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !contactPhone.trim()) {
      toast.error('يرجى إدخال عنوان الإعلان ورقم التواصل');
      return;
    }
    setSubmitting(true);
    try {
      await createClassifiedOrVehicleListing({
        listingFormat,
        title,
        description,
        price: price.trim() ? Number(price) : null,
        currency,
        condition,
        governorate,
        contactPhone,
        contactWhatsapp,
        images,
        vehicleSpecs:
          listingFormat === 'vehicle'
            ? {
                brand: vBrand,
                model: vModel,
                year: vYear,
                mileage_km: vMileage,
                transmission: vTrans,
                fuel_type: vFuel,
                customs_status: vCustoms,
                inspection_available: true,
              }
            : undefined,
      });
      toast.success('تم نشر إعلانك بنجاح!');
      setTitle('');
      setDescription('');
      setPrice('');
      setImages([]);
      setTab('mine');
      await Promise.all([loadBrowse(), loadMine()]);
    } catch (err: any) {
      toast.error(err?.message || 'تعذر نشر الإعلان');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#EBEBEB] text-[#333333] pb-20 font-['Cairo',sans-serif]" dir="rtl">
      {/* شريط Mercado Libre الأصفر */}
      <header className="sticky top-0 z-30 bg-[#FFE600] shadow-[0_1px_2px_rgba(0,0,0,0.10)]">
        <div className="max-w-[1200px] mx-auto px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="w-9 h-9 rounded-full hover:bg-black/5 flex items-center justify-center text-[#333333]"
              >
                <ArrowRight size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-[#333333] truncate">الإعلانات المبوبة وسوق السيارات</h1>
            </div>
            <button
              type="button"
              onClick={() => setTab('publish')}
              className="px-3.5 py-1.5 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Plus size={14} />
              <span>انشر إعلانك</span>
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto hide-scrollbar">
            {[
              { id: 'browse', label: 'تصفح الإعلانات' },
              { id: 'publish', label: 'نشر إعلان (أفراد / معارض)' },
              { id: 'mine', label: 'إعلاناتي' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as any)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                  tab === t.id ? 'bg-[#333333] text-white' : 'bg-white/80 text-[#333333]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto p-3 space-y-4">
        {tab === 'browse' && (
          <>
            <div className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-3 space-y-2.5">
              <form
                onSubmit={(e) => { e.preventDefault(); void loadBrowse(); }}
                className="flex gap-2"
              >
                <div className="flex-1 flex items-center h-10 bg-[#F5F5F5] rounded-full px-3.5 gap-2">
                  <Search size={16} className="text-[#666666]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="ابحث عن سيارة، هاتف مستعمل، جهاز، أثاث..."
                    className="flex-1 bg-transparent text-xs text-[#333333] outline-none"
                  />
                </div>
                <button type="submit" className="px-4 h-10 rounded-full bg-[#3483FA] text-white text-xs font-semibold">
                  بحث
                </button>
              </form>

              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'vehicle', label: 'السيارات والمركبات' },
                  { id: 'classified', label: 'إعلانات مبوبة' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFormatFilter(f.id as any)}
                    className={`px-3 py-1 rounded-full font-semibold border ${
                      formatFilter === f.id
                        ? 'bg-[#E3EDFB] text-[#3483FA] border-[#3483FA]'
                        : 'bg-white text-[#666666] border-[#E6E6E6]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <select
                  value={govFilter}
                  onChange={(e) => setGovFilter(e.target.value)}
                  className="px-3 py-1 rounded-full border border-[#E6E6E6] bg-white text-xs"
                >
                  {YEMEN_GOV_FILTER_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
                <select
                  value={condFilter}
                  onChange={(e) => setCondFilter(e.target.value)}
                  className="px-3 py-1 rounded-full border border-[#E6E6E6] bg-white text-xs"
                >
                  <option value="all">كل الحالات</option>
                  <option value="new">جديد</option>
                  <option value="used">مستعمل</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((n) => <div key={n} className="h-56 bg-white rounded-[6px] animate-pulse" />)}
              </div>
            ) : items.length === 0 ? (
              <div className="bg-white rounded-[6px] p-8 text-center space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.10)]">
                <Tag className="w-8 h-8 text-[#3483FA] mx-auto" />
                <p className="text-sm font-bold text-[#333333]">لا توجد إعلانات مطابقة حالياً</p>
                <button
                  onClick={() => setTab('publish')}
                  className="px-4 py-2 rounded-[6px] bg-[#3483FA] text-white text-xs font-semibold"
                >
                  كن أول من ينشر إعلاناً
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {items.map((item) => (
                  <article
                    key={item.id}
                    onClick={() => navigate(`/market/listing/${item.id}`)}
                    className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.12)] hover:shadow-md transition cursor-pointer overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-square bg-white border-b border-[#F0F0F0] flex items-center justify-center p-2">
                      {item.images[0] ? (
                        <img src={item.images[0]} alt={item.title} className="w-full h-full object-contain" />
                      ) : (
                        <Car size={28} className="text-[#CCCCCC]" />
                      )}
                      <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-[#E3EDFB] text-[#3483FA] text-[9px] font-bold">
                        {item.listing_format === 'vehicle' ? 'مركبة' : 'مبوب'}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-1 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-[12.5px] text-[#333333] line-clamp-2 leading-snug">{item.title}</h3>
                        {item.listing_format === 'vehicle' && item.vehicle_specs?.year && (
                          <p className="text-[11px] text-[#666666] mt-0.5">
                            {item.vehicle_specs.year} • {item.vehicle_specs.transmission || ''} • {item.vehicle_specs.customs_status || ''}
                          </p>
                        )}
                      </div>
                      <div className="space-y-0.5 pt-1">
                        <p className="text-[16px] font-semibold text-[#333333] tabular-nums">
                          {item.price ? formatMarketPrice(item.price, item.currency) : 'السعر عند التواصل'}
                        </p>
                        <div className="flex items-center justify-between text-[10px] text-[#666666]">
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin size={10} /> {item.governorate}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[#00A650] font-semibold">
                            <UserCheck size={10} />
                            {item.seller_scope === 'individual' ? 'بائع فردي' : item.business?.name || 'معرض/تاجر'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'publish' && (
          <form onSubmit={handlePublish} className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-4 space-y-3 max-w-2xl mx-auto">
            <h2 className="text-base font-bold text-[#333333]">نشر إعلان جديد (للأفراد والمعارض والتجار)</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setListingFormat('classified')}
                className={`p-2.5 rounded-[6px] border text-xs font-bold ${
                  listingFormat === 'classified' ? 'bg-[#E3EDFB] border-[#3483FA] text-[#3483FA]' : 'border-[#E6E6E6]'
                }`}
              >
                سلعة / إعلان مبوب
              </button>
              <button
                type="button"
                onClick={() => setListingFormat('vehicle')}
                className={`p-2.5 rounded-[6px] border text-xs font-bold ${
                  listingFormat === 'vehicle' ? 'bg-[#E3EDFB] border-[#3483FA] text-[#3483FA]' : 'border-[#E6E6E6]'
                }`}
              >
                سيارة / مركبة
              </button>
            </div>

            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="عنوان الإعلان (مثال: تويوتا هايلكس 2022 نظيفة أو آيفون 15 برو)" className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs" />

            {listingFormat === 'vehicle' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-[6px] bg-[#F5F5F5]">
                <input value={vBrand} onChange={(e) => setVBrand(e.target.value)} placeholder="الماركة (تويوتا...)" className="p-2 rounded border border-[#CCCCCC] bg-white text-xs" />
                <input value={vModel} onChange={(e) => setVModel(e.target.value)} placeholder="الموديل (هايلكس/كامري)" className="p-2 rounded border border-[#CCCCCC] bg-white text-xs" />
                <input value={vYear} onChange={(e) => setVYear(e.target.value)} placeholder="سنة الصنع" className="p-2 rounded border border-[#CCCCCC] bg-white text-xs" />
                <input value={vMileage} onChange={(e) => setVMileage(e.target.value)} placeholder="الممشى (كم)" className="p-2 rounded border border-[#CCCCCC] bg-white text-xs" />
                <select value={vTrans} onChange={(e) => setVTrans(e.target.value)} className="p-2 rounded border border-[#CCCCCC] bg-white text-xs">
                  <option value="أوتوماتيك">أوتوماتيك</option>
                  <option value="عادي">عادي</option>
                </select>
                <select value={vFuel} onChange={(e) => setVFuel(e.target.value)} className="p-2 rounded border border-[#CCCCCC] bg-white text-xs">
                  <option value="بنزين">بنزين</option>
                  <option value="ديزل">ديزل</option>
                  <option value="هايبرد">هايبرد / كهرباء</option>
                </select>
                <select value={vCustoms} onChange={(e) => setVCustoms(e.target.value)} className="p-2 rounded border border-[#CCCCCC] bg-white text-xs col-span-2 sm:col-span-3">
                  <option value="مجمرك">مجمرك جاهز</option>
                  <option value="غير مجمرك">غير مجمرك</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <input value={price} onChange={(e) => setPrice(e.target.value)} type="number" min="0" placeholder="السعر" className="p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs" />
              <select value={currency} onChange={(e) => setCurrency(e.target.value as any)} className="p-2.5 rounded-[6px] border border-[#CCCCCC] bg-white text-xs">
                <option value="YER">ريال يمني</option>
                <option value="SAR">ريال سعودي</option>
                <option value="USD">دولار أمريكي</option>
              </select>
              <select value={condition} onChange={(e) => setCondition(e.target.value as any)} className="p-2.5 rounded-[6px] border border-[#CCCCCC] bg-white text-xs">
                <option value="used">مستعمل</option>
                <option value="new">جديد</option>
                <option value="refurbished">مجدد</option>
              </select>
              <select value={governorate} onChange={(e) => setGovernorate(e.target.value)} className="p-2.5 rounded-[6px] border border-[#CCCCCC] bg-white text-xs">
                {YEMEN_GOV_FILTER_OPTIONS.filter((g) => g.value !== 'all').map((g) => (
                  <option key={g.value} value={g.label}>{g.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="رقم الهاتف للتواصل" className="p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs" />
              <input value={contactWhatsapp} onChange={(e) => setContactWhatsapp(e.target.value)} placeholder="واتساب (اختياري)" className="p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs" />
            </div>

            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="وصف وتفاصيل الإعلان وموقع المعاينة..." className="w-full p-2.5 rounded-[6px] border border-[#CCCCCC] text-xs" />

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] text-xs font-bold cursor-pointer">
                <ImagePlus size={15} />
                <span>{uploadingImg ? 'جارٍ رفع الصور...' : `إرفاق صور (${images.length}/5)`}</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageFiles} />
              </label>
              {images.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {images.map((u, i) => (
                    <img key={i} src={u} alt="" className="w-16 h-16 rounded object-cover border border-[#E6E6E6]" />
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-[6px] bg-[#3483FA] hover:bg-[#2968C8] text-white text-sm font-semibold"
            >
              {submitting ? 'جارٍ النشر...' : 'نشر الإعلان الآن'}
            </button>
          </form>
        )}

        {tab === 'mine' && (
          <div className="bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#333333]">إعلاناتي المبوبة ({myItems.length})</h2>
            {myItems.length === 0 ? (
              <p className="text-xs text-[#666666] py-6 text-center">لم تنشر أي إعلان مبوب بعد.</p>
            ) : (
              <div className="divide-y divide-[#F0F0F0]">
                {myItems.map((m) => (
                  <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[#333333]">{m.title}</p>
                      <p className="text-[#666666]">{m.governorate} • {m.publish_status === 'published' ? 'منشور' : 'موقوف'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await toggleClassifiedPublishStatus(m.id, m.publish_status === 'published' ? 'draft' : 'published');
                          void loadMine();
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#F5F5F5] text-[#333333] font-semibold flex items-center gap-1"
                      >
                        {m.publish_status === 'published' ? <Pause size={13} /> : <Play size={13} />}
                        <span>{m.publish_status === 'published' ? 'إيقاف' : 'تفعيل/تجديد'}</span>
                      </button>
                      <button
                        onClick={() => navigate('/subscriptions')}
                        className="px-3 py-1.5 rounded-[6px] bg-[#E3EDFB] text-[#3483FA] font-semibold"
                      >
                        ترقية / تمييز مدفوع
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <MobileBottomNav />
    </div>
  );
};
