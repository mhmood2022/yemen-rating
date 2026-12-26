import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, EyeOff, ImagePlus, Plus, Star, Trash2, Upload, X } from 'lucide-react';
import { YRSelect } from '../common/YRSelect';
import { XToast, XToastState, toArabicMarketError } from '../common/XMarketUI';
import { fetchAdminBusinessesForMarket } from '../../services/marketplaceService';
import {
  DEFAULT_WEDDING_CONFIG,
  deleteWeddingBanner,
  deleteWeddingBusinessLink,
  fetchAdminWeddingBanners,
  fetchAdminWeddingCategories,
  fetchAdminWeddingLinks,
  fetchWeddingGuideConfig,
  saveWeddingGuideConfig,
  uploadWeddingGuideImage,
  upsertWeddingBanner,
  upsertWeddingBusinessLink,
  upsertWeddingCategory,
  WeddingGuideBanner,
  WeddingGuideBusinessLink,
  WeddingGuideCategory,
  WeddingGuideConfig,
  WeddingSectionKey,
} from '../../services/weddingGuideService';

const INPUT_CLS =
  'w-full !bg-black !text-white !border !border-[#2F3336] focus:!border-white !rounded-2xl !px-3.5 !py-2.5 text-xs placeholder-[#71767B] outline-none';

const SECTION_LABELS: Record<WeddingSectionKey, string> = {
  featured: 'المنشآت المميزة',
  top_rated: 'الأعلى تقييماً والأكثر مشاهدة',
  newest: 'أحدث المنشآت',
  offers: 'عروض وتجهيزات الزواج',
};

export const WeddingGuideAdminTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'category_photos' | 'banners' | 'links' | 'layout'>('category_photos');
  const [categories, setCategories] = useState<WeddingGuideCategory[]>([]);
  const [banners, setBanners] = useState<WeddingGuideBanner[]>([]);
  const [links, setLinks] = useState<WeddingGuideBusinessLink[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [config, setConfig] = useState<WeddingGuideConfig>(DEFAULT_WEDDING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<XToastState | null>(null);

  // إضافة تصنيف جديد
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatSub, setNewCatSub] = useState('');
  const [newCatKeywords, setNewCatKeywords] = useState('');
  const [newCatPreviewUrl, setNewCatPreviewUrl] = useState('');

  // نموذج بانر جديد/تعديل
  const [bannerTitle, setBannerTitle] = useState('دليل العرسان');
  const [bannerSub, setBannerSub] = useState('كل ما تحتاجه لفرحتك في مكان واحد');
  const [bannerBadge, setBannerBadge] = useState('تجهيزات زواج متكاملة .. في مكان واحد');
  const [bannerBtnText, setBannerBtnText] = useState('تصفح التصنيفات');
  const [bannerTargetUrl, setBannerTargetUrl] = useState('');
  const [bannerDesktopUrl, setBannerDesktopUrl] = useState('');
  const [bannerMobileUrl, setBannerMobileUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  // ربط منشأة بتصنيف
  const [linkCatId, setLinkCatId] = useState('');
  const [linkBizId, setLinkBizId] = useState('');
  const [linkFeatured, setLinkFeatured] = useState(false);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, bans, lks, biz, cfg] = await Promise.all([
        fetchAdminWeddingCategories(),
        fetchAdminWeddingBanners(),
        fetchAdminWeddingLinks(),
        fetchAdminBusinessesForMarket('', 120),
        fetchWeddingGuideConfig(),
      ]);
      setCategories(cats);
      setBanners(bans);
      setLinks(lks);
      setBusinesses(biz);
      setConfig(cfg);
      if (cats.length > 0 && !linkCatId) setLinkCatId(cats[0].id);
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر تحميل بيانات إدارة دليل العرسان'), 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUploadCategoryPhoto = async (cat: WeddingGuideCategory, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadWeddingGuideImage(file, 'category');
      await upsertWeddingCategory({ ...cat, image_url: url });
      notify(`تم رفع وتحديث صورة تصنيف "${cat.name_ar}"`);
      await loadAll();
    } catch (err: any) {
      notify(toArabicMarketError(err, 'تعذر رفع الصورة'), 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="divide-y divide-[#2F3336]/50 text-white" dir="rtl">
      <XToast toast={toast} />

      <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-white">إدارة دليل العرسان وصورها</h2>
          <p className="text-[11px] text-[#71767B]">إدارة صور التصنيفات، البانرات، ربط المنشآت والمميزة وترتيب الواجهة</p>
        </div>
      </div>

      <div className="flex items-center overflow-x-auto no-scrollbar border-b border-[#2F3336]/60 px-2">
        {[
          { id: 'category_photos', label: 'صور التصنيفات وإدارتها' },
          { id: 'banners', label: `البانرات (${banners.length})` },
          { id: 'links', label: `ربط المنشآت (${links.length})` },
          { id: 'layout', label: 'ترتيب أقسام الواجهة' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as any)}
            className={`px-3.5 py-2.5 text-xs font-bold whitespace-nowrap relative ${subTab === t.id ? 'text-white' : 'text-[#71767B]'}`}
          >
            {t.label}
            {subTab === t.id && <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-white" />}
          </button>
        ))}
      </div>

      {loading && <p className="py-10 text-center text-xs text-[#71767B]">جارٍ التحميل...</p>}

      {/* 1) إدارة صور التصنيفات (منفصلة عن البانرات) */}
      {!loading && subTab === 'category_photos' && (
        <div className="p-3.5 space-y-5 divide-y divide-[#2F3336]/50">
          <div className="space-y-3">
            <h3 className="text-xs font-black text-white">صور تصنيفات دليل العرسان ({categories.length})</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {categories.map((cat) => (
                <div key={cat.id} className="p-3 rounded-2xl border border-[#2F3336] bg-black space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-xl bg-black border border-[#2F3336] overflow-hidden shrink-0 flex items-center justify-center">
                      {cat.image_url ? (
                        <img src={cat.image_url} alt={cat.name_ar} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[10px] text-[#71767B] text-center px-1">بلا صورة</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-black text-white truncate">{cat.name_ar}</p>
                      <p className="text-[10px] text-[#71767B] truncate">ترتيب: {cat.sort_order} · {cat.slug}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await upsertWeddingCategory({ ...cat, is_active: !cat.is_active });
                        notify(cat.is_active ? 'تم إخفاء التصنيف' : 'تم تفعيل التصنيف');
                        await loadAll();
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black ${cat.is_active ? 'bg-white text-black' : 'border border-[#2F3336] text-[#71767B]'}`}
                    >
                      {cat.is_active ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <label className="flex-1 py-1.5 px-3 rounded-full bg-white text-black text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer">
                      <Upload size={12} />
                      <span>{cat.image_url ? 'استبدال الصورة' : 'رفع صورة'}</span>
                      <input type="file" accept="image/*" onChange={(e) => void handleUploadCategoryPhoto(cat, e)} className="hidden" />
                    </label>
                    {cat.image_url && (
                      <button
                        type="button"
                        onClick={async () => {
                          await upsertWeddingCategory({ ...cat, image_url: null });
                          notify('تم حذف صورة التصنيف');
                          await loadAll();
                        }}
                        className="px-3 py-1.5 rounded-full border border-[#2F3336] text-rose-400 text-[11px] font-bold"
                      >
                        حذف الصورة
                      </button>
                    )}
                    <input
                      type="number"
                      defaultValue={cat.sort_order}
                      onBlur={async (e) => {
                        const ord = Number(e.target.value || 0);
                        if (ord !== cat.sort_order) {
                          await upsertWeddingCategory({ ...cat, sort_order: ord });
                          await loadAll();
                        }
                      }}
                      className="w-16 !bg-black !text-white !border !border-[#2F3336] !rounded-full px-2 py-1 text-[11px] text-center"
                      title="الترتيب"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* إضافة تصنيف جديد بصورة ومعاينة */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await upsertWeddingCategory({
                  name_ar: newCatName.trim(),
                  slug: newCatSlug.trim().toLowerCase().replace(/\s+/g, '-'),
                  subtitle_ar: newCatSub.trim(),
                  keywords: newCatKeywords.split(',').map((s) => s.trim()).filter(Boolean),
                  image_url: newCatPreviewUrl || null,
                  sort_order: categories.length + 1,
                  is_active: true,
                });
                notify('تمت إضافة التصنيف بنجاح');
                setNewCatName('');
                setNewCatSlug('');
                setNewCatSub('');
                setNewCatKeywords('');
                setNewCatPreviewUrl('');
                await loadAll();
              } catch (err: any) {
                notify(toArabicMarketError(err, 'تعذر إضافة التصنيف'), 'error');
              }
            }}
            className="pt-4 space-y-2.5"
          >
            <h3 className="text-xs font-black text-white">إضافة تصنيف جديد لدليل العرسان</h3>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" required placeholder="اسم التصنيف بالعربية *" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className={INPUT_CLS} />
              <input type="text" required placeholder="المعرّف (slug) بالإنجليزية *" value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="وصف مختصر" value={newCatSub} onChange={(e) => setNewCatSub(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="كلمات مطابقة (مفصولة بفاصلة)" value={newCatKeywords} onChange={(e) => setNewCatKeywords(e.target.value)} className={INPUT_CLS} />
            </div>

            <div className="flex items-center gap-3">
              <label className="px-3.5 py-2 rounded-full border border-[#2F3336] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer">
                <ImagePlus size={14} />
                <span>{uploading ? 'جارٍ الرفع...' : 'رفع ومعاينة صورة التصنيف'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setUploading(true);
                    try {
                      setNewCatPreviewUrl(await uploadWeddingGuideImage(f, 'category'));
                    } finally {
                      setUploading(false);
                    }
                  }}
                  className="hidden"
                />
              </label>
              {newCatPreviewUrl && <img src={newCatPreviewUrl} alt="معاينة" className="w-12 h-12 rounded-xl object-cover border border-[#2F3336]" />}
            </div>

            <button type="submit" className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">
              حفظ التصنيف
            </button>
          </form>
        </div>
      )}

      {/* 2) إدارة البانرات (منفصلة تماماً عن التصنيفات، تدعم الحاسوب والهاتف والمعاينة) */}
      {!loading && subTab === 'banners' && (
        <div className="p-3.5 space-y-5 divide-y divide-[#2F3336]/50">
          <div className="space-y-3">
            <h3 className="text-xs font-black text-white">البانرات الحالية ({banners.length})</h3>
            {banners.map((b) => (
              <div key={b.id} className="p-3 rounded-2xl border border-[#2F3336] bg-black space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-white">{b.title_ar}</p>
                    <p className="text-[11px] text-[#9CA3AF]">{b.subtitle_ar}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await upsertWeddingBanner({ ...b, is_active: !b.is_active });
                        notify(b.is_active ? 'تم إخفاء البانر' : 'تم تفعيل البانر');
                        await loadAll();
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black ${b.is_active ? 'bg-white text-black' : 'border border-[#2F3336] text-[#71767B]'}`}
                    >
                      {b.is_active ? 'ظاهر' : 'مخفي'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteWeddingBanner(b.id);
                        notify('تم حذف البانر');
                        await loadAll();
                      }}
                      className="p-1 text-rose-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="space-y-1.5">
                    <span className="text-[#71767B] block">صورة الحاسوب العريضة</span>
                    {b.desktop_image_url && <img src={b.desktop_image_url} alt="" className="w-full h-24 rounded-xl object-cover border border-[#2F3336]" />}
                    <label className="w-full py-1.5 rounded-full border border-[#2F3336] text-center font-bold cursor-pointer block">
                      رفع / استبدال صورة الحاسوب
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          const url = await uploadWeddingGuideImage(f, 'banner_desktop');
                          await upsertWeddingBanner({ ...b, desktop_image_url: url });
                          notify('تم تحديث صورة بانر الحاسوب');
                          await loadAll();
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[#71767B] block">صورة الهاتف (اختياري لقص مناسب)</span>
                    {b.mobile_image_url && <img src={b.mobile_image_url} alt="" className="w-full h-24 rounded-xl object-cover border border-[#2F3336]" />}
                    <label className="w-full py-1.5 rounded-full border border-[#2F3336] text-center font-bold cursor-pointer block">
                      رفع / استبدال صورة الهاتف
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          const url = await uploadWeddingGuideImage(f, 'banner_mobile');
                          await upsertWeddingBanner({ ...b, mobile_image_url: url });
                          notify('تم تحديث صورة بانر الهاتف');
                          await loadAll();
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await upsertWeddingBanner({
                  title_ar: bannerTitle.trim(),
                  subtitle_ar: bannerSub.trim(),
                  badge_text: bannerBadge.trim() || null,
                  button_text: bannerBtnText.trim() || null,
                  target_url: bannerTargetUrl.trim() || null,
                  desktop_image_url: bannerDesktopUrl || null,
                  mobile_image_url: bannerMobileUrl || null,
                  is_active: true,
                  sort_order: banners.length + 1,
                });
                notify('تم نشر البانر الجديد بنجاح');
                setBannerDesktopUrl('');
                setBannerMobileUrl('');
                await loadAll();
              } catch (err: any) {
                notify(toArabicMarketError(err, 'تعذر حفظ البانر'), 'error');
              }
            }}
            className="pt-4 space-y-2.5"
          >
            <h3 className="text-xs font-black text-white">إضافة بانر جديد مع معاينة قبل النشر</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input type="text" placeholder="عنوان البانر (اختياري إذا كانت الصورة تحتوي نصاً)" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="الوصف (اختياري)" value={bannerSub} onChange={(e) => setBannerSub(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="الشارة الفرعية" value={bannerBadge} onChange={(e) => setBannerBadge(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="نص الزر" value={bannerBtnText} onChange={(e) => setBannerBtnText(e.target.value)} className={INPUT_CLS} />
              <input type="text" placeholder="الرابط عند الضغط (اختياري، مثل /businesses)" value={bannerTargetUrl} onChange={(e) => setBannerTargetUrl(e.target.value)} className={`sm:col-span-2 ${INPUT_CLS}`} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="py-2 px-3 rounded-xl border border-dashed border-[#2F3336] text-center font-bold cursor-pointer">
                رفع صورة الحاسوب
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setBannerDesktopUrl(await uploadWeddingGuideImage(f, 'banner_desktop'));
                  }}
                  className="hidden"
                />
              </label>
              <label className="py-2 px-3 rounded-xl border border-dashed border-[#2F3336] text-center font-bold cursor-pointer">
                رفع صورة الهاتف
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setBannerMobileUrl(await uploadWeddingGuideImage(f, 'banner_mobile'));
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {/* معاينة البانر قبل النشر */}
            {(bannerDesktopUrl || bannerMobileUrl) && (
              <div className="relative h-32 rounded-2xl overflow-hidden border border-[#2F3336]">
                <img src={bannerDesktopUrl || bannerMobileUrl} alt="معاينة البانر" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent flex flex-col justify-end p-3">
                  <p className="text-sm font-black text-white">{bannerTitle}</p>
                  <p className="text-[11px] text-[#E5E7EB]">{bannerSub}</p>
                </div>
              </div>
            )}

            <button type="submit" className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black">
              إضافة ونشر البانر
            </button>
          </form>
        </div>
      )}

      {/* 3) ربط المنشآت بالتصنيفات واختيار المميزة ومراجعة طلبات الانضمام */}
      {!loading && subTab === 'links' && (
        <div className="p-3.5 space-y-5 divide-y divide-[#2F3336]/50">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!linkCatId || !linkBizId) return;
              try {
                await upsertWeddingBusinessLink({
                  category_id: linkCatId,
                  business_id: linkBizId,
                  is_featured: linkFeatured,
                  status: 'approved',
                });
                notify('تم ربط المنشأة بالتصنيف بنجاح');
                setLinkBizId('');
                setLinkFeatured(false);
                await loadAll();
              } catch (err: any) {
                notify(toArabicMarketError(err, 'تعذر الربط'), 'error');
              }
            }}
            className="space-y-2.5"
          >
            <h3 className="text-xs font-black text-white">ربط منشأة مسجلة بتصنيف دليل العرسان</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <YRSelect value={linkCatId} onChange={setLinkCatId} options={categories.map((c) => ({ value: c.id, label: c.name_ar }))} />
              <YRSelect
                value={linkBizId}
                onChange={setLinkBizId}
                placeholder="اختر المنشأة..."
                options={businesses.map((b) => ({ value: b.id, label: `${b.name}${b.city ? ` (${b.city})` : ''}` }))}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer">
              <input type="checkbox" checked={linkFeatured} onChange={(e) => setLinkFeatured(e.target.checked)} />
              تمييز المنشأة (تظهر بشارة «مميز» في قسم المنشآت المميزة)
            </label>
            <button type="submit" className="w-full py-2.5 rounded-full bg-white text-black text-xs font-black flex items-center justify-center gap-1">
              <Plus size={14} /> ربط المنشأة
            </button>
          </form>

          <div className="pt-4 space-y-2">
            <h3 className="text-xs font-black text-white">المنشآت المرتبطة وطلبات الانضمام ({links.length})</h3>
            {links.map((lk) => (
              <div key={lk.id} className="py-2.5 border-b border-[#2F3336]/40 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-white truncate">
                    {lk.business?.name || 'منشأة'} ← <span className="text-white">{lk.category?.name_ar}</span>
                  </p>
                  <p className="text-[10.5px] text-[#71767B]">الحالة: {lk.status} {lk.is_featured ? '· مميزة' : ''}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {lk.status === 'pending' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await upsertWeddingBusinessLink({ id: lk.id, category_id: lk.category_id, business_id: lk.business_id, status: 'approved' });
                        notify('تم اعتماد انضمام المنشأة');
                        await loadAll();
                      }}
                      className="px-2.5 py-1 rounded-full bg-emerald-500 text-black text-[10.5px] font-black"
                    >
                      <Check size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await upsertWeddingBusinessLink({
                        id: lk.id,
                        category_id: lk.category_id,
                        business_id: lk.business_id,
                        is_featured: !lk.is_featured,
                        status: 'approved',
                      });
                      notify(lk.is_featured ? 'تم إلغاء التمييز' : 'تم تمييز المنشأة');
                      await loadAll();
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold ${lk.is_featured ? 'bg-white text-black' : 'border border-[#2F3336] text-white'}`}
                  >
                    <Star size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteWeddingBusinessLink(lk.id);
                      notify('تم فك الربط');
                      await loadAll();
                    }}
                    className="p-1 text-rose-400"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4) إدارة ترتيب وظهور أقسام الواجهة */}
      {!loading && subTab === 'layout' && (
        <div className="p-3.5 space-y-3 text-xs">
          <h3 className="font-black text-white">إظهار وترتيب أقسام واجهة دليل العرسان</h3>
          {config.section_order.map((secKey, idx) => {
            const flagKey = `show_${secKey}` as keyof WeddingGuideConfig;
            return (
              <div key={secKey} className="p-3 rounded-2xl border border-[#2F3336] flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-bold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config[flagKey])}
                    onChange={(e) => setConfig((p) => ({ ...p, [flagKey]: e.target.checked }))}
                  />
                  {SECTION_LABELS[secKey]}
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const next = [...config.section_order];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setConfig((p) => ({ ...p, section_order: next }));
                    }}
                    className="px-2 py-1 rounded border border-[#2F3336] disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === config.section_order.length - 1}
                    onClick={() => {
                      const next = [...config.section_order];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setConfig((p) => ({ ...p, section_order: next }));
                    }}
                    className="px-2 py-1 rounded border border-[#2F3336] disabled:opacity-30"
                  >
                    ↓
                  </button>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            onClick={async () => {
              await saveWeddingGuideConfig(config);
              notify('تم حفظ ترتيب أقسام دليل العرسان');
            }}
            className="w-full py-2.5 rounded-full bg-white text-black font-black"
          >
            حفظ الترتيب
          </button>
        </div>
      )}
    </div>
  );
};
