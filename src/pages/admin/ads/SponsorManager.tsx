import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  ExternalLink,
  Power,
  Save,
  Trash2,
  ArrowRight,
  Eye,
  ChevronDown,
  Image as ImageIcon,
  Film,
  Check,
  MessageCircle,
  Globe,
  Plus,
  Pencil,
  Calendar,
  Layers,
  Sliders,
  Info,
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import {
  adsDatabaseService,
  ExtendedAdRecord,
} from '../../../services/adsDatabaseService';
import {
  getDynamicMarketSections,
  getDynamicSectionLabel,
  normalizeAdTargetSection,
} from '../../../utils/adGeneratorEngine';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  type CommunitySection,
} from '../../../services/sectionsService';
import { AdminSelect } from '../../../components/admin/accounts-pages/AndroidAdminKit';

interface ToastState {
  type: 'success' | 'error' | 'warning';
  text: string;
}

const SPONSOR_TAG_OPTIONS = [
  'الراعي الرسمي',
  'الراعي الذهبي',
  'الراعي الماسي',
  'الراعي الفضي',
  'شريك استراتيجي',
  'عرض حصري',
  'راعي القسم',
  'إعلان مميز',
];

const ANIMATION_OPTIONS = [
  { id: 'none', label: 'بدون حركة' },
  { id: 'shimmer', label: 'لمعان دوري (Shimmer)' },
  { id: 'pulse', label: 'نبض هادئ (Pulse)' },
  { id: 'glow', label: 'توهج ناصع (Glow)' },
];

const PRIORITY_OPTIONS = [
  { value: '1', label: 'عادية (1x)' },
  { value: '2', label: 'متوسطة (2x)' },
  { value: '3', label: 'مرتفعة (3x)' },
  { value: '5', label: 'أولوية قصوى (5x)' },
];

type SectionKey = 'sections' | 'elements' | 'content' | 'link' | 'media' | 'style';

const ALL_CLOSED: Record<SectionKey, boolean> = {
  sections: false,
  elements: false,
  content: false,
  link: false,
  media: false,
  style: false,
};

export const SponsorManager: React.FC = () => {
  const [searchParams] = useSearchParams();
  const editIdParam = searchParams.get('editId');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [sponsorsList, setSponsorsList] = useState<ExtendedAdRecord[]>([]);
  const [filterSection, setFilterSection] = useState<string>('all_filter');
  const [dynamicSections, setDynamicSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const marketSectionOptions = getDynamicMarketSections(dynamicSections);

  useEffect(() => {
    fetchCommunitySections().then(setDynamicSections).catch(() => {});
  }, []);

  const [sponsorRecordId, setSponsorRecordId] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [viewsCount, setViewsCount] = useState(0);
  const [clicksCount, setClicksCount] = useState(0);

  const [targetSections, setTargetSections] = useState<string[]>([]);
  const [priority, setPriority] = useState<number>(1);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [advertiserName, setAdvertiserName] = useState('');
  const [sponsorTag, setSponsorTag] = useState('الراعي الرسمي');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // الخيارات مغلقة افتراضياً عند إضافة إعلان جديد
  const [showTag, setShowTag] = useState(false);
  const [showButton, setShowButton] = useState(false);
  const [showLogo, setShowLogo] = useState(false);
  const [showName, setShowName] = useState(false);
  const [showPromoText, setShowPromoText] = useState(false);
  const [showAdInfo, setShowAdInfo] = useState(false);

  const [linkType, setLinkType] = useState<'whatsapp' | 'website'>('whatsapp');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [ctaText, setCtaText] = useState('');

  const [logoUrl, setLogoUrl] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');

  const [bgColor, setBgColor] = useState('#000000');
  const [accentColor, setAccentColor] = useState('#FFFFFF');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [btnBgColor, setBtnBgColor] = useState('#FFFFFF');
  const [btnTextColor, setBtnTextColor] = useState('#000000');
  const [animationEffect, setAnimationEffect] = useState<'none' | 'shimmer' | 'pulse' | 'glow'>('none');
  const [customHeight, setCustomHeight] = useState(112);
  const [textSize, setTextSize] = useState<'sm' | 'md' | 'lg'>('sm');
  const [btnShape, setBtnShape] = useState<'pill' | 'rounded' | 'square'>('pill');
  const [btnSize, setBtnSize] = useState<'xs' | 'sm' | 'md'>('sm');
  const [btnAnimation, setBtnAnimation] = useState<'none' | 'pulse' | 'shimmer'>('none');

  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>(ALL_CLOSED);
  const toggleAccordion = (k: SectionKey) =>
    setOpenSections((prev) => ({ ...prev, [k]: !prev[k] }));

  const logoGalleryRef = useRef<HTMLInputElement>(null);
  const mediaGalleryRef = useRef<HTMLInputElement>(null);
  const mediaVideoRef = useRef<HTMLInputElement>(null);

  const showToast = (type: 'success' | 'error' | 'warning', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const resetFormForNew = () => {
    setSponsorRecordId(null);
    setIsActive(true);
    setViewsCount(0);
    setClicksCount(0);
    setTargetSections([]);
    setPriority(1);
    setStartDate('');
    setEndDate('');
    setAdvertiserName('');
    setSponsorTag('الراعي الرسمي');
    setTitle('');
    setDescription('');
    setShowTag(false);
    setShowButton(false);
    setShowLogo(false);
    setShowName(false);
    setShowPromoText(false);
    setShowAdInfo(false);
    setLinkType('whatsapp');
    setWhatsappNumber('');
    setWebsiteUrl('');
    setCtaText('');
    setLogoUrl('');
    setMediaUrl('');
    setMediaType('image');
    setBgColor('#000000');
    setAccentColor('#FFFFFF');
    setTextColor('#FFFFFF');
    setBtnBgColor('#FFFFFF');
    setBtnTextColor('#000000');
    setAnimationEffect('none');
    setCustomHeight(112);
    setTextSize('sm');
    setBtnShape('pill');
    setBtnSize('sm');
    setBtnAnimation('none');
    setOpenSections(ALL_CLOSED);
  };

  const loadSponsorIntoForm = (sp: ExtendedAdRecord) => {
    const d: any = sp;
    const styles = d.styles || {};
    const secs = Array.isArray(sp.targetSections) && sp.targetSections.length > 0 ? sp.targetSections : [];
    const sDate = sp.startDate || '';
    const eDate = sp.endDate || sp.contractExpiry || '';
    const prio = Number(sp.priority || 1);

    const sTag = (styles.showTag ?? d.showTag) === true;
    const sBtn = (styles.showButton ?? d.showButton) === true;
    const sLegacyTxt = (styles.showText ?? d.showText) === true;
    const sLogo = (styles.showLogo ?? d.showLogo) !== undefined ? Boolean(styles.showLogo ?? d.showLogo) : sLegacyTxt;
    const sName = (styles.showName ?? d.showName) !== undefined ? Boolean(styles.showName ?? d.showName) : sLegacyTxt;
    const sPromo = (styles.showPromoText ?? d.showPromoText) !== undefined ? Boolean(styles.showPromoText ?? d.showPromoText) : sLegacyTxt;
    const sInfo = (styles.showAdInfo ?? d.showAdInfo) === true;

    const advName = String(d.advertiserName || '').trim();
    const rawTtl = String(d.title || d.headline || '').trim();
    const ttl = rawTtl && rawTtl !== advName ? rawTtl : '';
    const desc = d.description || '';

    const savedUrl = d.targetUrl || '';
    let hasWa = false;
    let hasWeb = false;
    if (savedUrl.includes('wa.me/')) {
      const num = savedUrl.split('wa.me/')[1]?.split('?')[0]?.replace(/^967/, '') || '';
      hasWa = Boolean(num);
      setLinkType('whatsapp');
      setWhatsappNumber(num);
      setWebsiteUrl('');
    } else {
      const cleanWeb = savedUrl.replace(/^https?:\/\//, '');
      hasWeb = Boolean(cleanWeb);
      setLinkType('website');
      setWebsiteUrl(cleanWeb);
      setWhatsappNumber('');
    }

    const lUrl = d.logoUrl || '';
    const mUrl = d.mediaUrl || '';
    const anim = (styles.animationEffect || d.animationEffect || 'none') as 'none' | 'shimmer' | 'pulse' | 'glow';
    const cHeight = Number(styles.customHeight || d.customHeight || 112);

    setSponsorRecordId(sp.id);
    setIsActive(sp.status === 'active');
    setViewsCount(sp.views || 0);
    setClicksCount(sp.clicks || 0);
    setTargetSections(secs);
    setPriority(prio);
    setStartDate(sDate);
    setEndDate(eDate);
    setAdvertiserName(advName);
    setSponsorTag(d.sponsorTag || 'الراعي الرسمي');
    setTitle(ttl);
    setDescription(desc);
    setShowTag(sTag);
    setShowButton(sBtn);
    setShowLogo(sLogo);
    setShowName(sName);
    setShowPromoText(sPromo);
    setShowAdInfo(sInfo);
    setCtaText(d.ctaText || '');
    setLogoUrl(lUrl);
    setMediaUrl(mUrl);
    setMediaType(d.mediaType || (String(mUrl).endsWith('.mp4') ? 'video' : 'image'));
    setBgColor(styles.bgColor || d.bgColor || '#000000');
    setAccentColor(styles.accentColor || d.accentColor || '#FFFFFF');
    setTextColor(styles.textColor || d.textColor || '#FFFFFF');
    setBtnBgColor(styles.btnBgColor || d.btnBgColor || '#FFFFFF');
    setBtnTextColor(styles.btnTextColor || d.btnTextColor || '#000000');
    const tSz = (styles.textSize || d.textSize || 'sm') as 'sm' | 'md' | 'lg';
    const bShp = (styles.btnShape || d.btnShape || 'pill') as 'pill' | 'rounded' | 'square';
    const bSz = (styles.btnSize || d.btnSize || 'sm') as 'xs' | 'sm' | 'md';
    const bAnim = (styles.btnAnimation || d.btnAnimation || 'none') as 'none' | 'pulse' | 'shimmer';
    setAnimationEffect(anim);
    setCustomHeight(cHeight);
    setTextSize(tSz);
    setBtnShape(bShp);
    setBtnSize(bSz);
    setBtnAnimation(bAnim);

    setOpenSections({
      sections: secs.length > 0 || Boolean(sDate || eDate || prio > 1),
      elements: sTag || sBtn || sLogo || sName || sPromo || sInfo,
      content: Boolean(advName || ttl || desc),
      link: hasWa || hasWeb,
      media: Boolean(lUrl || mUrl),
      style: anim !== 'none' || cHeight !== 112 || tSz !== 'sm' || bShp !== 'pill' || bSz !== 'sm' || bAnim !== 'none',
    });
  };

  const loadSponsors = async (selectId?: string | null) => {
    try {
      setLoading(true);
      const list = await adsDatabaseService.getAllAds('sponsor');
      setSponsorsList(list);
      const targetId = selectId || editIdParam;
      if (targetId) {
        const found = list.find((s) => s.id === targetId);
        if (found) loadSponsorIntoForm(found);
      }
    } catch {
      showToast('error', 'تعذر تحميل قائمة الرعاة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSponsors(editIdParam);
  }, [editIdParam]);

  const toggleSectionSelection = (secId: string) => {
    if (secId === 'all') {
      setTargetSections(['all']);
      return;
    }
    const withoutAll = targetSections.filter((s) => s !== 'all');
    if (withoutAll.includes(secId)) {
      setTargetSections(withoutAll.filter((s) => s !== secId));
    } else {
      setTargetSections([...withoutAll, secId]);
    }
  };

  const getFinalTargetUrl = () => {
    if (linkType === 'whatsapp') {
      const cleanDigits = whatsappNumber.replace(/[^0-9]/g, '');
      if (!cleanDigits) return '';
      if (cleanDigits.startsWith('967')) return `https://wa.me/${cleanDigits}`;
      if (cleanDigits.length === 9) return `https://wa.me/967${cleanDigits}`;
      if (cleanDigits.length === 10 && cleanDigits.startsWith('0')) {
        return `https://wa.me/967${cleanDigits.slice(1)}`;
      }
      return `https://wa.me/${cleanDigits}`;
    }
    const raw = websiteUrl.trim();
    if (!raw) return '';
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')) {
      return raw;
    }
    return `https://${raw}`;
  };

  const compressImage = (file: File, maxW = 900, quality = 0.78): Promise<{ blob: Blob; base64: string }> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        URL.revokeObjectURL(url);
        if (!ctx) return reject(new Error('canvas'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const base64 = canvas.toDataURL('image/webp', quality);
        canvas.toBlob(
          (b) => {
            if (b) resolve({ blob: b, base64 });
            else reject(new Error('toBlob failed'));
          },
          'image/webp',
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('img load error'));
      };
      img.src = url;
    });

  const handlePhoneFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'media',
    forcedType?: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = forcedType === 'video' || file.type.startsWith('video/');
    if (isVideo && file.size > 10 * 1024 * 1024) {
      showToast('error', 'حجم الفيديو أكبر من 10 ميجابايت.');
      e.target.value = '';
      return;
    }
    showToast('warning', `جارٍ معالجة ورفع ${isVideo ? 'فيديو' : 'صورة'} الراعي...`);
    try {
      let body: Blob | File = file;
      let fallbackBase64 = '';
      if (!isVideo) {
        const compressed = await compressImage(file, target === 'logo' ? 400 : 900);
        body = compressed.blob;
        fallbackBase64 = compressed.base64;
      }
      const fileExt = isVideo ? file.name.split('.').pop() || 'mp4' : 'webp';
      const fileName = `ads/sponsors_${target}_${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('businesses')
        .upload(fileName, body, { upsert: true, contentType: isVideo ? file.type : 'image/webp' });
      if (!uploadError) {
        const { data: { publicUrl } } = supabase.storage.from('businesses').getPublicUrl(fileName);
        if (target === 'logo') setLogoUrl(publicUrl);
        else { setMediaUrl(publicUrl); setMediaType(isVideo ? 'video' : 'image'); }
        showToast('success', 'تم رفع الوسائط للسحابة بنجاح');
      } else if (!isVideo && fallbackBase64) {
        if (target === 'logo') setLogoUrl(fallbackBase64);
        else { setMediaUrl(fallbackBase64); setMediaType('image'); }
        showToast('success', 'تم حفظ الصورة بنجاح');
      } else {
        throw uploadError;
      }
    } catch (err: any) {
      showToast('error', `فشل الرفع: ${err?.message || 'خطأ غير متوقع'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveSponsor = async (desiredStatus?: boolean) => {
    const statusToSave = desiredStatus !== undefined ? desiredStatus : isActive;
    if (statusToSave && !advertiserName.trim() && !mediaUrl) {
      showToast('warning', 'يرجى كتابة اسم الراعي أو رفع صورة للبانر');
      return;
    }
    try {
      setSaving(true);
      const id = sponsorRecordId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sponsor_${Date.now()}`);
      const stylesData = {
        bgColor, accentColor, textColor, btnBgColor, btnTextColor,
        animationEffect, customHeight,
        showTag, showButton, showLogo, showName, showPromoText, showAdInfo,
        showText: showName || showPromoText || showLogo,
        textSize, btnShape, btnSize, btnAnimation,
      };
      const targetUrl = getFinalTargetUrl();
      const effectiveSections = targetSections.length > 0 ? targetSections : ['all'];
      const normalizedTargets = effectiveSections.map(normalizeAdTargetSection);
      const firstSec = normalizedTargets[0] || 'all';
      const secObj = marketSectionOptions.find((m) => m.id === firstSec);

      const record: any = {
        id, placementId: secObj?.legacyPlacementId || 'home_sponsor',
        placementName: `راعي: ${normalizedTargets.map((s) => getDynamicSectionLabel(s, dynamicSections)).join('، ')}`,
        status: statusToSave ? 'active' : 'paused', adKind: 'sponsor', isSponsor: true,
        targetSections: effectiveSections, slotKey: 'header_sponsor', priority, startDate, endDate,
        contractExpiry: endDate, advertiserName: advertiserName.trim(), sponsorTag: sponsorTag.trim() || 'الراعي الرسمي',
        title: title.trim(), headline: title.trim(), description: description.trim(),
        targetUrl, ctaText: ctaText.trim() || (linkType === 'whatsapp' ? 'تواصل واتساب' : 'زيارة الموقع'),
        logoUrl, mediaUrl, mediaType, showTag, showButton, showLogo, showName, showPromoText, showText: showName || showPromoText || showLogo, showAdInfo,
        textSize, btnShape, btnSize, btnAnimation,
        styles: stylesData, bgColor, accentColor, textColor, btnBgColor, btnTextColor,
        animationEffect, customHeight, views: viewsCount, clicks: clicksCount, createdAt: new Date().toISOString(),
      };

      const ok = await adsDatabaseService.publishAd(record as ExtendedAdRecord);
      if (!ok) { showToast('error', 'فشل حفظ إعلان الراعي في قاعدة البيانات'); return; }
      setSponsorRecordId(id);
      setIsActive(statusToSave);
      await loadSponsors(id);
      showToast('success', statusToSave ? 'تم حفظ وتفعيل الراعي بنجاح' : 'تم حفظ الراعي وإيقافه مؤقتاً');
    } catch (err: any) {
      showToast('error', `فشل الحفظ: ${err?.message || 'خطأ غير معروف'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRowStatus = async (sp: ExtendedAdRecord) => {
    const next = sp.status === 'active' ? 'paused' : 'active';
    const ok = await adsDatabaseService.updateAdStatus(sp.id, next);
    if (ok) {
      if (sponsorRecordId === sp.id) setIsActive(next === 'active');
      await loadSponsors(sponsorRecordId || undefined);
      showToast('success', next === 'active' ? 'تم تفعيل الراعي' : 'تم إيقاف الراعي مؤقتاً');
    }
  };

  const handleDeleteSponsor = async (spId: string) => {
    const ok = await adsDatabaseService.deleteAd(spId);
    if (ok) {
      if (sponsorRecordId === spId) resetFormForNew();
      await loadSponsors(null);
      showToast('success', 'تم حذف إعلان الراعي بنجاح');
    } else {
      showToast('error', 'تعذر حذف إعلان الراعي');
    }
  };

  const filteredSponsors = sponsorsList.filter((sp) => {
    if (filterSection === 'all_filter') return true;
    const normFilter = normalizeAdTargetSection(filterSection);
    const secs = (sp.targetSections || ['all']).map(normalizeAdTargetSection);
    return secs.includes(normFilter) || secs.includes('all');
  });

  const bannerHeight = Math.min(Math.max(customHeight, 88), 160);

  return (
    <div dir="rtl" className="space-y-4 font-['Cairo',sans-serif] text-white p-2 sm:p-4 max-w-5xl mx-auto pb-16">
      {toast && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-bold shadow-2xl border ${toast.type === 'success' ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-300' : toast.type === 'warning' ? 'bg-amber-950/95 border-amber-500/50 text-amber-300' : 'bg-rose-950/95 border-rose-500/50 text-rose-300'}`}>
          {toast.text}
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2 bg-black border border-[#2F3336] p-3.5 rounded-2xl">
        <div className="flex items-center gap-2">
          <NavLink to="/admin/ads" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0B0B0B] text-white hover:border-white border border-[#2F3336] transition font-bold text-xs">
            <ArrowRight className="w-3.5 h-3.5" /><span>رجوع</span>
          </NavLink>
          <div>
            <h1 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5"><Sparkles className="text-white" size={15} /><span>إدارة رعاة الأقسام والأسواق</span></h1>
            <p className="text-[10.5px] text-[#71767B]">تخصيص راعٍ أو عدة رعاة بالتناوب لكل قسم مع التحكم الكامل بالعناصر</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={resetFormForNew} className="px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs flex items-center gap-1 cursor-pointer transition">
            <Plus size={14} /><span>راعٍ جديد</span>
          </button>
          {sponsorRecordId && (
            <button type="button" onClick={() => handleSaveSponsor(!isActive)} disabled={saving} className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer border ${isActive ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'}`}>
              <Power size={13} /><span>{isActive ? 'إيقاف الحالي' : 'تفعيل الحالي'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-black border border-[#2F3336] rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xs font-black text-white flex items-center gap-1.5"><Layers size={14} /><span>الرعاة المسجلون ({filteredSponsors.length})</span></h2>
          <div className="flex items-center gap-1 flex-wrap">
            <button type="button" onClick={() => setFilterSection('all_filter')} className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border cursor-pointer ${filterSection === 'all_filter' ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>كل الأقسام</button>
            {marketSectionOptions.map((sec) => (
              <button key={sec.id} type="button" onClick={() => setFilterSection(sec.id)} className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border cursor-pointer ${filterSection === sec.id ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>{sec.label}</button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[#71767B] py-4 text-center">جارٍ تحميل الرعاة...</p>
        ) : filteredSponsors.length === 0 ? (
          <p className="text-xs text-[#71767B] py-4 text-center">لا يوجد رعاة في هذا القسم حالياً.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredSponsors.map((sp) => {
              const isSelected = sponsorRecordId === sp.id;
              const secsLabel = (sp.targetSections || ['all']).map((s) => getDynamicSectionLabel(s, dynamicSections)).join('، ');
              return (
                <div key={sp.id} onClick={() => loadSponsorIntoForm(sp)} className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${isSelected ? 'bg-[#0B0B0B] border-white ring-1 ring-white/60' : 'bg-[#0B0B0B] border-[#2F3336] hover:border-zinc-500'}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white truncate">{(sp as any).advertiserName || sp.headline || 'راعي بدون اسم'}</span>
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded-full bg-white text-black font-black shrink-0">{sp.priority || 1}x</span>
                    </div>
                    <div className="text-[10px] text-[#71767B] truncate mt-0.5">{secsLabel}</div>
                    <div className="text-[9.5px] text-[#71767B] mt-0.5">مشاهدات: {sp.views || 0} • نقرات: {sp.clicks || 0}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => handleToggleRowStatus(sp)} className="p-1.5 rounded-full bg-black border border-[#2F3336] text-zinc-300 hover:border-white cursor-pointer" title={sp.status === 'active' ? 'إيقاف' : 'تفعيل'}><Power size={12} className={sp.status === 'active' ? 'text-emerald-400' : 'text-amber-400'} /></button>
                    <button type="button" onClick={() => loadSponsorIntoForm(sp)} className="p-1.5 rounded-full bg-white text-black cursor-pointer" title="تعديل"><Pencil size={12} /></button>
                    <button type="button" onClick={() => handleDeleteSponsor(sp.id)} className="p-1.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-400 cursor-pointer" title="حذف"><Trash2 size={12} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-black border border-[#2F3336] rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs pb-1.5 border-b border-[#2F3336]">
          <div className="flex items-center gap-1.5 text-zinc-300 font-bold text-[11px]"><Eye size={13} className="text-white" /><span>معاينة حية (مطابقة للظهور في رأس القسم تماماً):</span></div>
          <span className={`text-[10px] font-bold ${isActive ? 'text-emerald-400' : 'text-amber-400'}`}>{isActive ? 'نشط' : 'متوقف'}</span>
        </div>
        <div className="relative w-full rounded-none overflow-hidden" style={{ backgroundColor: bgColor, border: 'none', boxShadow: 'none', minHeight: mediaUrl ? `${bannerHeight}px` : '52px' }}>
          <style>{`
            @keyframes yrSpPrevPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.025); } }
            @keyframes yrSpPrevGlow { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.08); } }
            @keyframes yrSpPrevShimmer { 0% { transform: translateX(-160%) skewX(-18deg); } 100% { transform: translateX(260%) skewX(-18deg); } }
            @keyframes yrSpPrevBtnPulse { 0%,100% { transform: scale(1); box-shadow: 0 0 0 rgba(255,255,255,0); } 50% { transform: scale(1.04); box-shadow: 0 0 10px rgba(255,255,255,0.28); } }
            @keyframes yrSpPrevBtnShine { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
            .yr-sp-prev-pulse { animation: yrSpPrevPulse 10s ease-in-out infinite; }
            .yr-sp-prev-glow { animation: yrSpPrevGlow 6s ease-in-out infinite; }
            .yr-sp-prev-shimmer { position: absolute; top: 0; bottom: 0; width: 32%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent); animation: yrSpPrevShimmer 5.2s infinite ease-in-out; pointer-events: none; z-index: 5; }
            .yr-sp-prev-btn-pulse { animation: yrSpPrevBtnPulse 2.6s ease-in-out infinite; }
            .yr-sp-prev-btn-shimmer { background-size: 200% 100% !important; background-image: linear-gradient(110deg, transparent 35%, rgba(255,255,255,0.32) 50%, transparent 65%) !important; animation: yrSpPrevBtnShine 3.2s infinite linear !important; }
          `}</style>
          {(() => {
            const hasPrevBottomText = (showName && Boolean(advertiserName)) || (showPromoText && Boolean(title));
            const pNameCls = textSize === 'lg' ? 'text-xs sm:text-sm' : textSize === 'md' ? 'text-[11px] sm:text-xs' : 'text-[10px]';
            const pPromoCls = textSize === 'lg' ? 'text-[11px] sm:text-xs' : textSize === 'md' ? 'text-[10px]' : 'text-[9px]';
            const pBtnRadius = btnShape === 'square' ? 'rounded-none' : btnShape === 'rounded' ? 'rounded-lg' : 'rounded-full';
            const pBtnSize = btnSize === 'md' ? 'text-[10.5px] px-3 py-1' : btnSize === 'xs' ? 'text-[8px] px-1.5 py-[1px]' : 'text-[9px] px-2 py-[2px]';
            const pBtnIcon = btnSize === 'md' ? 11 : btnSize === 'xs' ? 8 : 9;
            const pBtnAnimCls = btnAnimation === 'pulse' ? 'yr-sp-prev-btn-pulse' : btnAnimation === 'shimmer' ? 'yr-sp-prev-btn-shimmer' : '';
            const pMediaAnimCls = animationEffect === 'pulse' ? 'yr-sp-prev-pulse' : animationEffect === 'glow' ? 'yr-sp-prev-glow' : '';
            return mediaUrl ? (
              <div className="relative w-full bg-black overflow-hidden" style={{ height: `${bannerHeight}px` }}>
                {mediaType === 'video' ? <video src={mediaUrl} autoPlay loop muted playsInline className={`w-full h-full object-cover ${pMediaAnimCls}`} /> : <img src={mediaUrl} alt="preview" className={`w-full h-full object-cover ${pMediaAnimCls}`} />}
                {animationEffect === 'shimmer' && <div className="yr-sp-prev-shimmer" />}
                <div className={`absolute inset-0 flex flex-col justify-between p-1.5 z-10 ${hasPrevBottomText ? 'bg-gradient-to-t from-black/50 via-transparent to-transparent' : ''}`}>
                  <div className="flex items-center justify-between gap-1.5">
                    {showTag ? <span style={{ backgroundColor: `${accentColor}25`, color: accentColor }} className="px-1.5 py-[1px] text-[8px] font-bold rounded-full backdrop-blur-sm flex items-center gap-1"><Sparkles size={8} /><span>{sponsorTag}</span></span> : <span />}
                    <div className="flex items-center gap-1">
                      {showAdInfo && <span className="text-[7px] text-white/85 bg-black/35 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5"><Info size={7} /><span>إعلان الراعي</span></span>}
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    {(showLogo && logoUrl) || (showName && advertiserName) ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        {showLogo && logoUrl && <img src={logoUrl} alt="logo" className="w-5 h-5 rounded-full object-cover bg-black shrink-0" />}
                        {showName && advertiserName && <h4 style={{ color: textColor }} className={`${pNameCls} font-bold truncate`}>{advertiserName}</h4>}
                      </div>
                    ) : <span />}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {showPromoText && title && <p style={{ color: textColor }} className={`${pPromoCls} font-bold shrink-0`}>{title}</p>}
                      {showButton && <span style={{ backgroundColor: btnBgColor, color: btnTextColor }} className={`${pBtnSize} ${pBtnRadius} ${pBtnAnimCls} font-bold flex items-center gap-1 relative overflow-hidden`}>{(linkType === 'whatsapp' || (ctaText && ctaText.includes('واتساب'))) ? <MessageCircle size={pBtnIcon} /> : <ExternalLink size={pBtnIcon} />}<span>{ctaText || 'زيارة'}</span></span>}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {showTag && <span style={{ color: accentColor, backgroundColor: `${accentColor}20` }} className="px-1.5 py-0.5 text-[8.5px] font-bold rounded-full flex items-center gap-1"><Sparkles size={9} /><span>{sponsorTag}</span></span>}
                  {showLogo && logoUrl && <img src={logoUrl} alt="logo" className="w-5 h-5 rounded-full object-cover shrink-0" />}
                  {showName && advertiserName && <span style={{ color: textColor }} className={`${pNameCls} font-bold truncate`}>{advertiserName}</span>}
                  {showPromoText && title && <span style={{ color: textColor }} className={`${pPromoCls} opacity-90 truncate`}>{title}</span>}
                  {!showTag && !showLogo && !showName && !showPromoText && !showButton && <span className="text-[#71767B] text-[11px]">افتح الخيارات بالأسفل لتفعيل عناصر الراعي</span>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {showButton && <span style={{ backgroundColor: btnBgColor, color: btnTextColor }} className={`${pBtnSize} ${pBtnRadius} ${pBtnAnimCls} font-bold flex items-center gap-1 relative overflow-hidden`}>{(linkType === 'whatsapp' || (ctaText && ctaText.includes('واتساب'))) ? <MessageCircle size={pBtnIcon} /> : <ExternalLink size={pBtnIcon} />}<span>{ctaText || 'زيارة'}</span></span>}
                  {showAdInfo && <span className="text-[7px] text-white/80 bg-black/35 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5"><Info size={7} /><span>إعلان الراعي</span></span>}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('sections')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><Layers size={14} /><span>1. الأقسام المستهدفة وفترة الرعاية والأولوية</span>{targetSections.length > 0 && <span className="px-2 py-0.5 rounded-full bg-white text-black text-[10px]">{targetSections.length}</span>}</span>
            <ChevronDown size={16} className={`transition-transform ${openSections.sections ? 'rotate-180' : ''}`} />
          </button>
          {openSections.sections && (
            <div className="p-3.5 pt-0 space-y-3 border-t border-[#2F3336]">
              <div className="flex flex-wrap gap-1.5 pt-3">
                {marketSectionOptions.map((sec) => {
                  const selected = targetSections.includes(sec.id);
                  return (
                    <button key={sec.id} type="button" onClick={() => toggleSectionSelection(sec.id)} className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${selected ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336] hover:border-white'}`}>
                      {selected && <Check size={12} />}<span>{sec.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div><label className="block text-[11px] text-[#71767B] mb-1 flex items-center gap-1"><Calendar size={11} /><span>تاريخ البداية (اختياري)</span></label><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ colorScheme: 'dark' }} className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white text-xs font-mono focus:outline-none focus:border-white caret-white" /></div>
                <div><label className="block text-[11px] text-[#71767B] mb-1 flex items-center gap-1"><Calendar size={11} /><span>تاريخ الانتهاء (اختياري)</span></label><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={{ colorScheme: 'dark' }} className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white text-xs font-mono focus:outline-none focus:border-white caret-white" /></div>
                <div><label className="block text-[11px] text-[#71767B] mb-1">أولوية الظهور والتناوب</label><AdminSelect title="أولوية الظهور" value={String(priority)} onChange={(v) => setPriority(Number(v))} options={PRIORITY_OPTIONS} /></div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('elements')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><Sliders size={14} /><span>2. إظهار وإخفاء النصوص والأزرار فوق البانر</span></span>
            <ChevronDown size={16} className={`transition-transform ${openSections.elements ? 'rotate-180' : ''}`} />
          </button>
          {openSections.elements && (
            <div className="p-3.5 pt-3 border-t border-[#2F3336] grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {[
                { label: 'الشعار', val: showLogo, set: setShowLogo },
                { label: 'اسم الراعي', val: showName, set: setShowName },
                { label: 'النص الترويجي', val: showPromoText, set: setShowPromoText },
                { label: 'شارة عرض حصري', val: showTag, set: setShowTag },
                { label: 'وسم إعلان الراعي', val: showAdInfo, set: setShowAdInfo },
                { label: 'زر الإجراء', val: showButton, set: setShowButton },
              ].map((t) => (
                <button key={t.label} type="button" onClick={() => t.set(!t.val)} className={`py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${t.val ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] border-[#2F3336] text-zinc-400 hover:text-white'}`}>{t.label}: {t.val ? 'ظاهر' : 'مخفي'}</button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('content')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><Sparkles size={14} /><span>3. اسم الراعي والوسم والعنوان ونص الزر</span></span>
            <ChevronDown size={16} className={`transition-transform ${openSections.content ? 'rotate-180' : ''}`} />
          </button>
          {openSections.content && (
            <div className="p-3.5 pt-3 border-t border-[#2F3336] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div><label className="block text-[11px] text-[#71767B] mb-1">اسم الجهة الراعية</label><input type="text" value={advertiserName} onChange={(e) => setAdvertiserName(e.target.value)} placeholder="مثال: شركة عالم الهواتف" className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white focus:outline-none focus:border-white caret-white text-xs" /></div>
              <div><label className="block text-[11px] text-[#71767B] mb-1">وسم الرعاية</label><AdminSelect title="وسم الرعاية" value={sponsorTag} onChange={setSponsorTag} options={SPONSOR_TAG_OPTIONS.map((tag) => ({ value: tag, label: tag }))} /></div>
              <div><label className="block text-[11px] text-[#71767B] mb-1">العنوان / النص الترويجي</label><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: خصم 20% بمناسبة الافتتاح" className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white focus:outline-none focus:border-white caret-white text-xs" /></div>
              <div><label className="block text-[11px] text-[#71767B] mb-1">نص زر الإجراء</label><input type="text" value={ctaText} onChange={(e) => setCtaText(e.target.value)} placeholder="تواصل واتساب / زيارة الموقع" className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white focus:outline-none focus:border-white caret-white text-xs" /></div>
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('link')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><Globe size={14} /><span>4. رابط الانتقال عند الضغط</span></span>
            <ChevronDown size={16} className={`transition-transform ${openSections.link ? 'rotate-180' : ''}`} />
          </button>
          {openSections.link && (
            <div className="p-3.5 pt-3 border-t border-[#2F3336] space-y-2.5 text-xs">
              <div className="flex items-center gap-1.5 bg-[#0B0B0B] p-1 rounded-full border border-[#2F3336] w-fit">
                <button type="button" onClick={() => { setLinkType('whatsapp'); if (!ctaText || ctaText === 'زيارة الموقع') setCtaText('تواصل واتساب'); }} className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer ${linkType === 'whatsapp' ? 'bg-white text-black font-black' : 'text-[#71767B]'}`}><MessageCircle size={12} /><span>واتساب</span></button>
                <button type="button" onClick={() => { setLinkType('website'); if (!ctaText || ctaText === 'تواصل واتساب') setCtaText('زيارة الموقع'); }} className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer ${linkType === 'website' ? 'bg-white text-black font-black' : 'text-[#71767B]'}`}><Globe size={12} /><span>رابط موقع / صفحة</span></button>
              </div>
              {linkType === 'whatsapp' ? (
                <div className="flex items-center gap-2">
                  <span className="px-3 h-10 flex items-center bg-[#0B0B0B] border border-[#2F3336] rounded text-xs font-mono text-zinc-300 dir-ltr">+967</span>
                  <input type="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value.replace(/[^0-9]/g, ''))} placeholder="77xxxxxxx" maxLength={9} className="flex-1 h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white font-mono text-sm focus:outline-none focus:border-white caret-white text-left dir-ltr" />
                </div>
              ) : (
                <input type="text" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://example.com أو /business-page/slug" className="w-full h-10 px-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-white text-xs focus:outline-none focus:border-white caret-white text-left dir-ltr" />
              )}
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('media')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><ImageIcon size={14} /><span>5. شعار الراعي وصورة/فيديو البانر</span></span>
            <ChevronDown size={16} className={`transition-transform ${openSections.media ? 'rotate-180' : ''}`} />
          </button>
          {openSections.media && (
            <div className="p-3.5 pt-3 border-t border-[#2F3336] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="relative">
                <input ref={logoGalleryRef} type="file" accept="image/*" onChange={(e) => handlePhoneFileUpload(e, 'logo', 'image')} className="hidden" />
                <div onClick={() => logoGalleryRef.current?.click()} className="flex flex-col items-center justify-center gap-1 p-3 rounded-xl bg-[#0B0B0B] border border-dashed border-white/40 hover:border-white cursor-pointer text-center">
                  <ImageIcon size={16} className="text-white" /><span className="text-[11px] font-bold text-white">{logoUrl ? 'تغيير شعار الراعي' : 'رفع شعار الراعي'}</span>
                </div>
                {logoUrl && <button type="button" onClick={() => setLogoUrl('')} className="absolute top-1.5 left-1.5 p-1 rounded bg-rose-500/20 text-rose-400 cursor-pointer"><Trash2 size={11} /></button>}
              </div>
              <div className="space-y-1.5">
                <input ref={mediaGalleryRef} type="file" accept="image/*" onChange={(e) => handlePhoneFileUpload(e, 'media', 'image')} className="hidden" />
                <input ref={mediaVideoRef} type="file" accept="video/*" onChange={(e) => handlePhoneFileUpload(e, 'media', 'video')} className="hidden" />
                <div className="grid grid-cols-2 gap-2">
                  <div onClick={() => mediaGalleryRef.current?.click()} className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl bg-[#0B0B0B] border border-dashed border-white/40 hover:border-white cursor-pointer text-center"><ImageIcon size={15} className="text-white" /><span className="text-[10.5px] font-bold text-white">صورة البانر</span></div>
                  <div onClick={() => mediaVideoRef.current?.click()} className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl bg-[#0B0B0B] border border-dashed border-white/40 hover:border-white cursor-pointer text-center"><Film size={15} className="text-white" /><span className="text-[10.5px] font-bold text-white">فيديو البانر</span></div>
                </div>
                {mediaUrl && (
                  <div className="flex items-center justify-between p-1.5 rounded-lg bg-[#0B0B0B] border border-[#2F3336] text-[10px]">
                    <span className="text-emerald-400 font-bold">تم اختيار {mediaType === 'video' ? 'الفيديو' : 'الصورة'}</span>
                    <button type="button" onClick={() => setMediaUrl('')} className="p-1 text-rose-400 cursor-pointer"><Trash2 size={11} /></button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bg-black border border-[#2F3336] rounded-2xl overflow-hidden">
          <button type="button" onClick={() => toggleAccordion('style')} className="w-full p-3.5 flex items-center justify-between text-xs font-black text-white cursor-pointer hover:bg-[#0B0B0B]">
            <span className="flex items-center gap-2"><Sliders size={14} /><span>6. الألوان والارتفاع والحركة البصرية</span></span>
            <ChevronDown size={16} className={`transition-transform ${openSections.style ? 'rotate-180' : ''}`} />
          </button>
          {openSections.style && (
            <div className="p-3.5 pt-3 border-t border-[#2F3336] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                {[{ label: 'لون الزر', val: btnBgColor, set: setBtnBgColor }, { label: 'نص الزر', val: btnTextColor, set: setBtnTextColor }, { label: 'لون العنوان', val: textColor, set: setTextColor }, { label: 'لون الشارة', val: accentColor, set: setAccentColor }].map((cItem) => (
                  <div key={cItem.label} className="p-2 bg-[#0B0B0B] rounded-lg border border-[#2F3336] flex items-center justify-between"><span className="text-white font-bold">{cItem.label}</span><input type="color" value={cItem.val} onChange={(e) => cItem.set(e.target.value)} className="w-6 h-6 rounded cursor-pointer bg-transparent border-0" /></div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div><label className="block text-[10px] text-[#71767B] mb-1">الحركة البصرية</label><AdminSelect title="الحركة البصرية" value={animationEffect} onChange={(v) => setAnimationEffect(v as any)} options={ANIMATION_OPTIONS.map((o) => ({ value: o.id, label: o.label }))} /></div>
                <div>
                  <div className="flex justify-between text-[10px] text-[#71767B] mb-1"><span>ارتفاع بانر الراعي</span><span className="font-mono text-white">{customHeight}px</span></div>
                  <input type="range" min={88} max={160} step={4} value={customHeight} onChange={(e) => setCustomHeight(Number(e.target.value))} className="w-full accent-white cursor-pointer" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-[#2F3336]">
                <div>
                  <label className="block text-[10px] text-[#71767B] mb-1">حجم النص (الاسم والعنوان)</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[{ id: 'sm', label: 'صغير' }, { id: 'md', label: 'متوسط' }, { id: 'lg', label: 'كبير' }].map((o) => (
                      <button key={o.id} type="button" onClick={() => setTextSize(o.id as any)} className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${textSize === o.id ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>{o.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#71767B] mb-1">حركة زر الإجراء (واتساب / رابط)</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[{ id: 'none', label: 'ثابت' }, { id: 'pulse', label: 'نبض خفيف' }, { id: 'shimmer', label: 'لمعان ناعم' }].map((o) => (
                      <button key={o.id} type="button" onClick={() => setBtnAnimation(o.id as any)} className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${btnAnimation === o.id ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>{o.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#71767B] mb-1">شكل زر الواتساب / الإجراء</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[{ id: 'pill', label: 'كبسولة دائرية' }, { id: 'rounded', label: 'حواف ناعمة' }, { id: 'square', label: 'مربع' }].map((o) => (
                      <button key={o.id} type="button" onClick={() => setBtnShape(o.id as any)} className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${btnShape === o.id ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>{o.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#71767B] mb-1">حجم زر الواتساب / الإجراء</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[{ id: 'xs', label: 'صغير جداً' }, { id: 'sm', label: 'صغير' }, { id: 'md', label: 'متوسط' }].map((o) => (
                      <button key={o.id} type="button" onClick={() => setBtnSize(o.id as any)} className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${btnSize === o.id ? 'bg-white text-black border-white font-black' : 'bg-[#0B0B0B] text-zinc-300 border-[#2F3336]'}`}>{o.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="pt-1 flex items-center gap-2">
        <button type="button" onClick={() => handleSaveSponsor(true)} disabled={saving} className="flex-1 py-3 px-4 rounded-full bg-white hover:bg-zinc-200 text-black font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer">
          <Save size={14} /><span>{saving ? 'جارٍ الحفظ...' : sponsorRecordId ? 'حفظ تعديلات الراعي وتفعيله' : 'إضافة وتفعيل الراعي'}</span>
        </button>
        <button type="button" onClick={() => handleSaveSponsor(false)} disabled={saving} className="px-5 py-3 rounded-full bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white font-bold text-xs cursor-pointer">
          حفظ كمتوقف
        </button>
      </div>
    </div>
  );
};

export default SponsorManager;
