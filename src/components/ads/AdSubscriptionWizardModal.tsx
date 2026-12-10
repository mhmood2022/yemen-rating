import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Smartphone,
  Sparkles,
  Image as ImageIcon,
  ArrowRight,
  Check,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Copy,
  CreditCard,
  ChevronDown,
  ShieldCheck,
  Gift,
  Eye,
  Loader2,
  MessageCircle,
  Megaphone,
  Info,
  Phone,
  QrCode,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  adSubscriptionsService,
  AdOrderQuote,
  AdPackageRecord,
  AdProductType,
  AdSlotAvailability,
  AdSubscriptionOrder,
  NormalizedPaymentMethod,
} from '../../services/adSubscriptionsService';
import {
  AD_SLOT_OPTIONS,
  getDynamicMarketSections,
  getDynamicSectionLabel,
} from '../../utils/adGeneratorEngine';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  getSectionConfigById,
  type CommunitySection,
} from '../../services/sectionsService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialAdType?: AdProductType | null;
  initialSectionId?: string;
  initialSlotKey?: string;
  businessId?: string | null;
  entityScope?: 'account' | 'business';
  onOrderSubmitted?: (order: AdSubscriptionOrder) => void;
}

type WizardStep = 'type' | 'section_slot' | 'package' | 'creative' | 'checkout' | 'done';

const TYPE_CARDS: {
  id: AdProductType;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'phone_feed',
    title: 'إعلانات الأسواق (VIP · ممول · مميز)',
    subtitle: 'منشورات مميزة لمنتجاتك داخل الأسواق (الهاتف، الطاقة، السيارات وغيرها) بتسعير خاص لكل سوق',
    badge: 'منشورات مميزة',
    icon: Smartphone,
  },
  {
    id: 'sponsor',
    title: 'إعلان الراعي (Sponsor)',
    subtitle: 'رعاية قسم معين بظهور شعارك واسمك وعبارة «هذا القسم برعاية» في رأس القسم',
    badge: 'رعاية قسم',
    icon: Sparkles,
  },
  {
    id: 'banner',
    title: 'إعلانات البانر (Banner)',
    subtitle: 'حجز مساحة بانر مصورة داخل الأقسام (الوحدة الأولى أو الثانية) مع معاينة حية',
    badge: 'مساحة مصورة',
    icon: ImageIcon,
  },
];

export const AdSubscriptionWizardModal: React.FC<Props> = ({
  isOpen,
  onClose,
  initialAdType = null,
  initialSectionId = 'phones',
  initialSlotKey = 'all',
  businessId = null,
  entityScope,
  onOrderSubmitted,
}) => {
  const [step, setStep] = useState<WizardStep>('type');
  const [adType, setAdType] = useState<AdProductType | null>(initialAdType);
  const [sectionId, setSectionId] = useState<string>(initialSectionId || 'phones');
  const [slotKey, setSlotKey] = useState<string>(initialSlotKey || 'all');
  const [currency, setCurrency] = useState<'YER' | 'USD'>('YER');

  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const [packages, setPackages] = useState<AdPackageRecord[]>([]);
  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [quotesMap, setQuotesMap] = useState<Record<string, AdOrderQuote>>({});
  const [availability, setAvailability] = useState<AdSlotAvailability | null>(null);
  const [loadingPackages, setLoadingPackages] = useState(false);

  // بيانات المعلن والمحتوى الإعلاني
  const [userId, setUserId] = useState<string | null>(null);
  const [detectedBizId, setDetectedBizId] = useState<string | null>(businessId || null);
  const [advertiserName, setAdvertiserName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [sponsorTag, setSponsorTag] = useState('الراعي الرسمي');
  const [adTitle, setAdTitle] = useState('');
  const [adDescription, setAdDescription] = useState('');
  const [actionType, setActionType] = useState<'whatsapp' | 'call' | 'link'>('whatsapp');
  const [linkUrl, setLinkUrl] = useState('');
  const [ctaText, setCtaText] = useState('تواصل واتساب');
  const [showButton, setShowButton] = useState(true);
  const [showHeadline, setShowHeadline] = useState(true);
  const [showDescription, setShowDescription] = useState(true);
  const [showTag, setShowTag] = useState(true);
  const [showName, setShowName] = useState(true);
  const [showLogo, setShowLogo] = useState(true);
  const [btnBgColor, setBtnBgColor] = useState('#16A34A');
  const [btnTextColor, setBtnTextColor] = useState('#FFFFFF');
  const [bgColor, setBgColor] = useState('#090E1A');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaDimensions, setMediaDimensions] = useState<{ w: number; h: number } | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // الدفع اليدوي
  const [methods, setMethods] = useState<NormalizedPaymentMethod[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<NormalizedPaymentMethod | null>(null);
  const [methodDropdownOpen, setMethodDropdownOpen] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!proofFile || !proofFile.type.startsWith('image/')) {
      setProofPreviewUrl(null);
      return;
    }
    const u = URL.createObjectURL(proofFile);
    setProofPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [proofFile]);
  const [showQR, setShowQR] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<AdSubscriptionOrder | null>(null);

  // تهيئة عند الفتح
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setCreatedOrder(null);
    setMediaWarning(null);
    setProofFile(null);
    setPaymentRef('');
    setAdType(initialAdType || null);
    setSectionId(initialSectionId || 'phones');
    setSlotKey(
      initialAdType === 'sponsor'
        ? 'header_sponsor'
        : initialAdType === 'banner'
          ? initialSlotKey && initialSlotKey !== 'all'
            ? initialSlotKey
            : 'slot_1'
          : 'all'
    );
    setStep(initialAdType ? 'section_slot' : 'type');

    fetchCommunitySections().then(setSections).catch(() => {});
    adSubscriptionsService.getActivePaymentMethods().then((list) => {
      setMethods(list);
      if (list.length > 0) setSelectedMethod(list[0]);
    }).catch(() => {});

    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data?.user?.id || null;
      setUserId(uid);
      if (uid) {
        const [{ data: prof }, { data: biz }] = await Promise.all([
          supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
          (entityScope === 'business' || Boolean(businessId)) && businessId ? supabase.from('businesses').select('id, name, logo_url').eq('id', businessId).maybeSingle() : Promise.resolve({ data: null }),
        ]);
        if (biz) {
          setDetectedBizId(biz.id);
          setAdvertiserName((prev) => prev || biz.name || '');
          if (biz.logo_url) setLogoUrl((prev) => prev || biz.logo_url || '');
          setLinkUrl((prev) => (prev ? prev : `/business-page/${biz.id}`));
        } else {
            setDetectedBizId(null);
            if (prof?.full_name)
          setAdvertiserName((prev) => prev || prof.full_name);
        }
      }
    });
  }, [isOpen, initialAdType, initialSectionId, initialSlotKey, businessId]);

  const marketSections = useMemo(
    () => getDynamicMarketSections(sections).filter((s) => s.id !== 'all'),
    [sections]
  );

  // الأقسام المؤهلة حسب النوع
  const eligibleSections = useMemo(() => {
    return marketSections.filter((sec) => {
      const cfg = getSectionConfigById(sec.id === 'realestate' ? 'properties' : sec.id);
      if (adType === 'phone_feed') {
        if (sec.id === 'all' || sec.id === 'community') return false;
        if (!cfg) return sec.id === 'phones';
        return cfg.allowSpecializedAds !== false && cfg.allowPosting !== false;
      }
      if (!cfg) return true;
      if (cfg.allowSponsorAndBanners === false) return false;
      if (adType === 'sponsor') return cfg.allowHeaderSponsor !== false;
      if (adType === 'banner') {
        return cfg.allowSlot1Banner !== false || cfg.allowSlot2Banner !== false;
      }
      return true;
    });
  }, [marketSections, adType]);

  // الوحدات المتاحة داخل القسم المختار للبانر
  const eligibleBannerSlots = useMemo(() => {
    const cfg = getSectionConfigById(sectionId === 'realestate' ? 'properties' : sectionId);
    return AD_SLOT_OPTIONS.filter((opt) => {
      if (opt.id === 'all') return false;
      if (!cfg) return true;
      if (opt.id === 'slot_1') return cfg.allowSlot1Banner !== false;
      if (opt.id === 'slot_2') return cfg.allowSlot2Banner !== false;
      return true;
    });
  }, [sectionId]);

  // تأكد من توافق slotKey مع القسم المختار
  useEffect(() => {
    if (adType === 'sponsor') {
      setSlotKey('header_sponsor');
    } else if (adType === 'phone_feed') {
      setSlotKey('all');
      if (eligibleSections.length > 0 && !eligibleSections.some((s) => s.id === sectionId)) {
        setSectionId(eligibleSections[0].id);
      }
    } else if (adType === 'banner') {
      if (eligibleBannerSlots.length > 0 && !eligibleBannerSlots.some((s) => s.id === slotKey)) {
        setSlotKey(eligibleBannerSlots[0].id);
      }
    }
  }, [adType, sectionId, eligibleBannerSlots]);

  // جلب الباقات وحساب التسعير من الخادم عند تغير النوع أو القسم أو المساحة أو العملة
  useEffect(() => {
    if (!isOpen || !adType) return;
    let active = true;
    const loadQuotes = async () => {
      setLoadingPackages(true);
      setErrorMsg(null);
      try {
        const pkgs = await adSubscriptionsService.getActivePackages(adType);
        if (!active) return;
        setPackages(pkgs);
        const effSection = sectionId;
        const effSlot = adType === 'sponsor' ? 'header_sponsor' : adType === 'phone_feed' ? 'all' : slotKey;

        const entries = await Promise.all(
          pkgs.map(async (p) => {
            try {
              const q = await adSubscriptionsService.calculateQuote(p.id, effSection, effSlot, currency);
              return [p.id, q] as const;
            } catch {
              return null;
            }
          })
        );
        if (!active) return;
        const map: Record<string, AdOrderQuote> = {};
        for (const e of entries) {
          if (e) map[e[0]] = e[1];
        }
        setQuotesMap(map);
        if (pkgs.length > 0 && (!selectedPkgId || !pkgs.some((p) => p.id === selectedPkgId))) {
          setSelectedPkgId(pkgs[0].id);
        }
      } catch (err: any) {
        if (active) setErrorMsg(err?.message || 'تعذر جلب باقات الإعلانات');
      } finally {
        if (active) setLoadingPackages(false);
      }
    };
    loadQuotes();
    return () => {
      active = false;
    };
  }, [isOpen, adType, sectionId, slotKey, currency]);

  // فحص توفر المساحة ومنع التعارض عند اختيار الباقة
  useEffect(() => {
    if (!isOpen || !adType || !selectedPkgId) {
      setAvailability(null);
      return;
    }
    if (adType === 'phone_feed') {
      setAvailability({ available: true, conflict_count: 0, conflict_until: null });
      return;
    }
    const effSlot = adType === 'sponsor' ? 'header_sponsor' : slotKey;
    adSubscriptionsService
      .checkSlotAvailability(adType, selectedPkgId, sectionId, effSlot)
      .then(setAvailability)
      .catch(() => setAvailability({ available: true, conflict_count: 0, conflict_until: null }));
  }, [isOpen, adType, selectedPkgId, sectionId, slotKey]);

  const selectedPkg = packages.find((p) => p.id === selectedPkgId) || null;
  const selectedQuote = selectedPkgId ? quotesMap[selectedPkgId] || null : null;

  const handleMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaWarning(null);
    setErrorMsg(null);

    // التحقق من أبعاد الصورة على المتصفح قبل الرفع
    const imgObjUrl = URL.createObjectURL(file);
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 0, h: 0 });
      img.src = imgObjUrl;
    });
    URL.revokeObjectURL(imgObjUrl);

    if (dims.w === 0 || dims.h === 0) {
      setErrorMsg('الملف المحدد ليس صورة صالحة');
      return;
    }
    setMediaDimensions(dims);

    if (adType === 'banner' && (dims.w < 400 || dims.h < 100)) {
      setMediaWarning(`تنبيه: أبعاد الصورة صغيرة (${dims.w}×${dims.h}). يُفضّل عرض 800px على الأقل لبانر واضح.`);
    }

    setUploadingMedia(true);
    try {
      const folder = adType === 'sponsor' ? 'sponsors' : 'banners';
      const url = await adSubscriptionsService.uploadAdMedia(file, folder);
      setMediaUrl(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'فشل رفع الصورة');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCopy = (txt: string, key: string) => {
    navigator.clipboard?.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || !selectedQuote || !adType) return;
    setErrorMsg(null);

    if (!userId) {
      setErrorMsg('يرجى تسجيل الدخول أولاً لإرسال طلب الاشتراك');
      return;
    }

    if (availability && !availability.available) {
      setErrorMsg('هذه المساحة محجوزة حالياً في نفس الفترة ولا تقبل حجوزات متعارضة.');
      return;
    }

    const isFree = selectedQuote.is_free || selectedQuote.final_price === 0;
    if (!isFree) {
      if (!selectedMethod) {
        setErrorMsg('يرجى اختيار وسيلة الدفع');
        return;
      }
      if (!paymentRef.trim() || !proofFile) {
        setErrorMsg('يرجى إرفاق صورة سند التحويل وإدخال رقم العملية');
        return;
      }
    }

    setSubmitting(true);
    try {
      let proofUrl: string | null = null;
      let proofHash: string | null = null;

      if (!isFree && proofFile) {
        const up = await adSubscriptionsService.uploadPaymentProof(proofFile, userId);
        proofUrl = up.path;
        proofHash = up.hash;
      }

      const effSection = sectionId;
      const effSlot = adType === 'sponsor' ? 'header_sponsor' : adType === 'phone_feed' ? 'all' : slotKey;

      const rawLink = linkUrl.trim();
      const digitsOnly = rawLink.replace(/[^0-9]/g, '');
      const normalizedLink =
        actionType === 'whatsapp' && digitsOnly.length >= 7
          ? `https://wa.me/${digitsOnly}`
          : actionType === 'call' && digitsOnly.length >= 7
            ? `tel:${digitsOnly}`
            : /^[+0-9\s-]{7,}$/.test(rawLink)
              ? `https://wa.me/${digitsOnly}`
              : rawLink || (detectedBizId ? `/business-page/${detectedBizId}` : '');

      const finalCta =
        ctaText.trim() ||
        (actionType === 'whatsapp' ? 'تواصل واتساب' : actionType === 'call' ? 'اتصل الآن' : 'زيارة الصفحة');
      const hasTitle = Boolean(adTitle.trim());
      const hasDesc = Boolean(adDescription.trim());

      const adPayload: Record<string, any> = {
        advertiserName: advertiserName.trim() || 'معلن',
        logoUrl: logoUrl.trim(),
        headline: adTitle.trim(),
        title: adTitle.trim() || advertiserName.trim(),
        description: adDescription.trim(),
        actionType,
        whatsappPhone: actionType === 'whatsapp' ? digitsOnly : '',
        callPhone: actionType === 'call' ? digitsOnly : '',
        targetUrl: normalizedLink,
        linkUrl: normalizedLink,
        ctaText: finalCta,
        mediaUrl: mediaUrl.trim(),
        mediaType: 'image',
        mediaDimensions,
        sponsorTag: adType === 'sponsor' ? sponsorTag : undefined,
        showButton,
        showHeadline: showHeadline && hasTitle,
        showDescription: showDescription && hasDesc,
        showTag: adType === 'sponsor' ? showTag : false,
        showName: adType === 'sponsor' ? showName : false,
        showPromoText: adType === 'sponsor' ? showHeadline && hasTitle : false,
        showLogo: adType === 'sponsor' ? showLogo && Boolean(logoUrl.trim()) : false,
        showAdInfo: true,
        bgColor,
        accentColor: '#F5C400',
        textColor: '#FFFFFF',
        btnBgColor,
        btnTextColor,
        styles: {
          bgColor,
          accentColor: '#F5C400',
          textColor: '#FFFFFF',
          btnBgColor,
          btnTextColor,
          showTag: adType === 'sponsor' ? showTag : false,
          showButton,
          showLogo: adType === 'sponsor' ? showLogo && Boolean(logoUrl.trim()) : false,
          showName: adType === 'sponsor' ? showName : false,
          showPromoText: adType === 'sponsor' ? showHeadline && hasTitle : false,
          showAdInfo: true,
        },
      };

      const order = await adSubscriptionsService.submitOrder({
        packageId: selectedPkg.id,
        sectionId: effSection,
        slotKey: effSlot,
        currency,
        businessId: detectedBizId,
        adPayload,
        paymentMethodId: isFree ? null : selectedMethod?.id || null,
        paymentReference: isFree ? null : paymentRef.trim(),
        paymentProofUrl: proofUrl,
        paymentProofHash: proofHash,
      });

      setCreatedOrder(order);
      setStep('done');
      onOrderSubmitted?.(order);
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء إرسال الطلب');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCustomerLivePreview = () => {
    const isWa = actionType === 'whatsapp';
    const isCall = actionType === 'call';
    const finalBtnLabel = ctaText.trim() || (isWa ? 'تواصل واتساب' : isCall ? 'اتصل الآن' : 'زيارة الصفحة');
    if (adType === 'sponsor') {
      const adv = advertiserName.trim();
      const ttl = adTitle.trim();
      const hasBottom = (showName && Boolean(adv)) || (showHeadline && Boolean(ttl) && ttl !== adv);
      return (
        <div className="relative w-full overflow-hidden" style={{ backgroundColor: bgColor, minHeight: '112px' }}>
          {mediaUrl ? (
            <img src={mediaUrl} alt="Sponsor" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-l from-[#101828] via-[#090E1A] to-black" />
          )}
          <div className={`relative z-10 min-h-[112px] flex flex-col justify-between p-2.5 ${hasBottom ? 'bg-gradient-to-t from-black/65 via-black/15 to-transparent' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              {showTag ? (
                <span className="px-2 py-[2px] text-[8.5px] font-bold rounded-full bg-[#F5C400]/20 text-[#F5C400] backdrop-blur-sm inline-flex items-center gap-1">
                  <Sparkles size={8} />
                  <span>{sponsorTag || 'الراعي الرسمي'}</span>
                </span>
              ) : <span />}
              <span className="text-[7.5px] text-white/85 bg-black/40 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5">
                <Info size={7} />
                <span>إعلان الراعي</span>
              </span>
            </div>
            <div className="flex items-end justify-between gap-2 pt-5">
              <div className="flex items-center gap-1.5 min-w-0">
                {showLogo && (
                  logoUrl ? (
                    <img src={logoUrl} alt="" className="w-6 h-6 rounded-full object-cover border border-white/20 shrink-0" />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-black/70 text-white border border-white/20 flex items-center justify-center text-[10px] font-black shrink-0">
                      {(adv || 'ر').charAt(0)}
                    </div>
                  )
                )}
                {showName && (
                  <span className="text-white text-[11.5px] font-black truncate drop-shadow">{adv || 'اسم الجهة الراعية'}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {showHeadline && ttl && ttl !== adv && (
                  <span className="text-[10px] font-bold text-zinc-100 truncate max-w-[130px] drop-shadow">{ttl}</span>
                )}
                {showButton && (
                  <span
                    style={{ backgroundColor: btnBgColor, color: btnTextColor }}
                    className="text-[9.5px] font-bold px-2.5 py-[3px] rounded-full inline-flex items-center gap-1 shadow"
                  >
                    {isWa && <MessageCircle size={9} />}
                    {isCall && <Phone size={9} />}
                    <span>{finalBtnLabel}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (adType === 'banner') {
      const hasTxt = (showHeadline && Boolean(adTitle.trim())) || (showDescription && Boolean(adDescription.trim()));
      return (
        <div className="relative w-full overflow-hidden flex flex-col justify-between p-2.5" style={{ backgroundColor: bgColor, minHeight: '108px' }}>
          {mediaUrl ? (
            <img src={mediaUrl} alt="Banner Preview" className="absolute inset-0 w-full h-full object-cover z-0" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-[11px] text-zinc-500 z-0">
              ستظهر صورة البانر هنا في {slotKey === 'slot_1' ? 'أعلى القسم' : 'وسط أو أسفل القسم'}
            </div>
          )}
          {hasTxt && (
            <div className="absolute inset-0 bg-gradient-to-l from-black/75 via-black/40 to-transparent z-[1]" />
          )}
          <div className="relative z-10 flex items-center justify-end">
            <span className="text-[7.5px] text-white/85 bg-black/40 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5">
              <Info size={7} /> إعلان
            </span>
          </div>
          <div className="relative z-10 mt-auto pt-4 space-y-1">
            {showHeadline && adTitle.trim() && (
              <h4 className="text-xs font-black text-white line-clamp-1 drop-shadow">{adTitle}</h4>
            )}
            {showDescription && adDescription.trim() && (
              <p className="text-[10.5px] text-zinc-200 line-clamp-2 drop-shadow">{adDescription}</p>
            )}
            {showButton && (
              <div className="pt-1 flex items-center justify-end">
                <span
                  style={{ backgroundColor: btnBgColor, color: btnTextColor }}
                  className="px-2.5 py-[3px] rounded-full font-bold text-[9.5px] inline-flex items-center gap-1 shadow"
                >
                  {isWa && <MessageCircle size={9} />}
                  {isCall && <Phone size={9} />}
                  <span>{finalBtnLabel}</span>
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="p-3 rounded-xl border border-[#2F3336] bg-black space-y-2 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-zinc-900 border border-[#2F3336] flex items-center justify-center text-white font-black shrink-0">
              {(advertiserName || 'م').charAt(0)}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white truncate">{advertiserName || 'اسم المتجر / المعلن'}</p>
              <p className="text-[10px] text-[#71767B]">الآن · {selectedPkg?.name || 'منشور ممول'}</p>
            </div>
          </div>
          <span className="h-5 inline-flex items-center gap-1 px-2 rounded-full bg-[#0077E6] text-white text-[9.5px] font-black shrink-0">
            <Megaphone size={10} />
            <span>إعلان ممول</span>
          </span>
        </div>
        {adTitle && <p className="text-xs font-bold text-white">{adTitle}</p>}
        {adDescription && <p className="text-[11.5px] text-zinc-300 leading-relaxed whitespace-pre-wrap">{adDescription}</p>}
        {mediaUrl && (
          <div className="rounded-xl overflow-hidden border border-[#2F3336] max-h-48">
            <img src={mediaUrl} alt="Post Preview" className="w-full max-h-48 object-cover" />
          </div>
        )}
        <div className="flex items-center justify-between pt-1 text-[10.5px] text-zinc-400">
          <span>الرصيد: {selectedPkg?.post_quota || 0} منشور + {selectedPkg?.highlight_quota || 0} إبراز</span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#16A34A] text-white font-bold text-[9.5px] inline-flex items-center gap-1">
            {isWa && <MessageCircle size={9} />}
            <span>{ctaText || 'تواصل'}</span>
          </span>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  const isFreeSelected = Boolean(selectedQuote && (selectedQuote.is_free || selectedQuote.final_price === 0));

  const goBack = () => {
    setErrorMsg(null);
    if (step === 'section_slot') setStep('type');
    else if (step === 'package') setStep('section_slot');
    else if (step === 'creative') setStep('package');
    else if (step === 'checkout') setStep('creative');
  };

  return (
    <div
      className="fixed inset-0 z-[210] bg-black/85 backdrop-blur-sm flex items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl h-full sm:h-auto sm:max-h-[92vh] bg-black sm:border sm:border-[#2F3336] sm:rounded-2xl flex flex-col overflow-hidden text-white"
        dir="rtl"
      >
        {/* الرأس */}
        <div className="px-4 py-3.5 border-b border-[#2F3336] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {step !== 'type' && step !== 'done' && (
              <button
                type="button"
                onClick={goBack}
                className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                aria-label="رجوع"
              >
                <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
            )}
            <div>
              <h2 className="text-sm font-black text-white">مركز الاشتراكات الإعلانية — يمن ريتنج</h2>
              <p className="text-[10.5px] text-[#71767B]">
                {step === 'type' && 'اختر نوع الإعلان المطلوب'}
                {step === 'section_slot' && 'اختر القسم والمساحة الإعلانية'}
                {step === 'package' && 'اختر الباقة المناسبة'}
                {step === 'creative' && 'بيانات الإعلان والمعاينة الحقيقية'}
                {step === 'checkout' && 'ملخص الطلب وتأكيد الدفع'}
                {step === 'done' && 'تم استلام الطلب بنجاح'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* شريط التقدم */}
        {step !== 'done' && (
          <div className="px-4 py-2 border-b border-[#2F3336]/50 flex items-center gap-1.5 text-[10px] bg-[#080808] shrink-0">
            {[
              { id: 'type', label: 'النوع' },
              { id: 'section_slot', label: adType === 'phone_feed' ? 'السوق' : 'القسم' },
              { id: 'package', label: 'الباقة' },
              { id: 'creative', label: 'المحتوى' },
              { id: 'checkout', label: 'التأكيد' },
            ].map((s, i) => (
              <span
                key={s.id}
                className={`px-2.5 py-1 rounded-full font-bold ${
                  step === s.id ? 'bg-white text-black font-black' : 'bg-[#16181C] text-[#71767B]'
                }`}
              >
                {i + 1}. {s.label}
              </span>
            ))}
          </div>
        )}

        {/* المحتوى */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. اختيار نوع الإعلان بأسلوب X النظيف */}
          {step === 'type' && (
            <div className="divide-y divide-[#2F3336]/50 border-t border-b border-[#2F3336]/50">
              {TYPE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setAdType(card.id);
                      if (card.id === 'phone_feed') {
                        setSlotKey('all');
                        setStep('section_slot');
                      } else {
                        setSlotKey(card.id === 'sponsor' ? 'header_sponsor' : 'slot_1');
                        setStep('section_slot');
                      }
                    }}
                    className="w-full py-4 px-1 text-right hover:bg-white/[0.02] transition flex items-start gap-3.5 group cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#16181C] flex items-center justify-center text-white shrink-0 mt-0.5">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-white group-hover:underline">
                          {card.title}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full border border-[#2F3336] text-[10px] text-[#E7E9EA] font-bold shrink-0">
                          {card.badge}
                        </span>
                      </div>
                      <p className="text-xs text-[#71767B] leading-relaxed">{card.subtitle}</p>
                      <div className="pt-1">
                        {card.id === 'phone_feed' && (
                          <div className="p-2.5 rounded-xl border border-[#2F3336]/70 bg-[#070708] space-y-1.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10px] text-[#71767B]">المستويات المتاحة:</span>
                              <div className="flex items-center gap-1">
                                <span className="px-2 py-0.5 rounded-full bg-white text-black text-[9px] font-bold">مميز (فضي)</span>
                                <span className="px-2 py-0.5 rounded-full bg-[#1D9BF0] text-white text-[9px] font-bold">ممول (أزرق)</span>
                                <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[9px] font-bold">VIP مثبت</span>
                              </div>
                            </div>
                            <p className="text-[10.5px] text-zinc-300">منشور منتجك بالمواصفات والصور وزر الواتساب داخل السوق المختار</p>
                          </div>
                        )}
                        {card.id === 'sponsor' && (
                          <div className="h-14 rounded-xl overflow-hidden border border-[#2F3336]/70 bg-gradient-to-l from-[#101828] via-[#090E1A] to-black p-2 flex flex-col justify-between">
                            <div className="flex items-center justify-between">
                              <span className="px-2 py-[1px] rounded-full bg-white/15 text-white text-[8.5px] font-bold inline-flex items-center gap-1">
                                <Sparkles size={8} />
                                <span>الراعي الرسمي</span>
                              </span>
                              <span className="text-[8px] text-white/75">إعلان الراعي</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-bold text-white">اسم منشأتك وشعارك</span>
                              <span className="px-2 py-[1px] rounded-full bg-[#16A34A] text-white text-[8.5px] font-bold">تواصل واتساب</span>
                            </div>
                          </div>
                        )}
                        {card.id === 'banner' && (
                          <div className="h-14 rounded-xl overflow-hidden border border-[#2F3336]/70 bg-gradient-to-r from-[#18181B] via-[#111318] to-black p-2 flex flex-col justify-between">
                            <div className="flex justify-end">
                              <span className="text-[8px] text-white/75">إعلان</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-bold text-white">تصميم البانر المصور الكامل</span>
                              <span className="px-2 py-[1px] rounded-full bg-white text-black text-[8.5px] font-black">زيارة / واتساب</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2. اختيار القسم والمساحة */}
          {step === 'section_slot' && adType && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-2">
                  اختر {adType === 'phone_feed' ? 'السوق المستهدف' : 'القسم المستهدف'} ({eligibleSections.length} متاح)
                </label>
                {eligibleSections.length === 0 ? (
                  <div className="p-4 rounded-xl border border-[#2F3336] text-xs text-zinc-400">
                    لا توجد أقسام مفعلة لهذا النوع حالياً.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {eligibleSections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSectionId(sec.id)}
                        className={`p-3 rounded-xl border text-right text-xs font-bold transition ${
                          sectionId === sec.id
                            ? 'border-white bg-white text-black font-black'
                            : 'border-[#2F3336] bg-[#080808] text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        {sec.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {adType === 'banner' && (
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-2">
                    اختر المساحة الإعلانية المعتمدة في القسم
                  </label>
                  {eligibleBannerSlots.length === 0 ? (
                    <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-300">
                      هذا القسم لا يحتوي على مساحات بانر مفعلة حالياً.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {eligibleBannerSlots.map((sl) => (
                        <button
                          key={sl.id}
                          type="button"
                          onClick={() => setSlotKey(sl.id)}
                          className={`w-full p-3 rounded-xl border text-right text-xs font-bold transition flex items-center justify-between ${
                            slotKey === sl.id
                              ? 'border-white bg-white/10 text-white'
                              : 'border-[#2F3336] bg-[#080808] text-zinc-300'
                          }`}
                        >
                          <span>{sl.label}</span>
                          {slotKey === sl.id && <Check className="w-4 h-4 text-white" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={eligibleSections.length === 0 || (adType === 'banner' && eligibleBannerSlots.length === 0)}
                onClick={() => setStep('package')}
                className="w-full py-3 rounded-full bg-white hover:bg-zinc-200 text-black cursor-pointer transition text-sm font-black disabled:opacity-40"
              >
                التالي: عرض الباقات والأسعار
              </button>
            </div>
          )}

          {/* 3. اختيار الباقة */}
          {step === 'package' && adType && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[#71767B]">
                  القسم: <strong className="text-white">{getDynamicSectionLabel(sectionId, sections)}</strong>
                  {adType === 'banner' && (
                    <span> · {slotKey === 'slot_1' ? 'الوحدة الأولى' : 'الوحدة الثانية'}</span>
                  )}
                </div>
                <div className="flex bg-[#16181C] rounded-full p-0.5 border border-[#2F3336] text-[11px]">
                  {(['YER', 'USD'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrency(c)}
                      className={`px-3 py-1 rounded-full font-bold ${
                        currency === c ? 'bg-white text-black font-black' : 'text-zinc-400'
                      }`}
                    >
                      {c === 'YER' ? 'ر.ي' : 'دولار $'}
                    </button>
                  ))}
                </div>
              </div>

              {loadingPackages ? (
                <div className="py-10 text-center text-xs text-[#71767B] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>جاري جلب الباقات وحساب الأسعار من الخادم...</span>
                </div>
              ) : packages.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400 border border-[#2F3336] rounded-2xl">
                  لا توجد باقات متاحة لهذا النوع حالياً.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {packages.map((pkg) => {
                    const q = quotesMap[pkg.id];
                    const selected = selectedPkgId === pkg.id;
                    const vt = String(pkg.visual_tier || 'basic').toLowerCase();
                    const tierSummary =
                      pkg.ad_type === 'phone_feed'
                        ? vt === 'vip' || vt === 'exclusive'
                          ? ['فتح مستوى VIP المثبت (بنفسجي) + الممول + المميز', 'تثبيت إعلاناتك في رأس السوق', 'رفع حتى 8 صور للإعلان الواحد']
                          : vt === 'pro' || vt === 'featured'
                            ? ['فتح مستوى الإعلان الممول (أزرق) + المميز', 'أولوية ظهور متقدمة فوق العادي', 'رفع حتى 6 صور للإعلان الواحد']
                            : ['نشر بمستوى الإعلان المميز (فضي)', 'زر تواصل مباشر (واتساب / اتصال)', 'رفع حتى 4 صور للإعلان الواحد']
                        : pkg.ad_type === 'sponsor'
                          ? ['ظهور الشعار واسم المنشأة في رأس القسم', 'دعم زر الواتساب أو الاتصال المباشر', pkg.is_exclusive ? 'رعاية حصرية بدون منافسين' : 'ظهور متداول في رأس القسم']
                          : ['مساحة مصورة كاملة مع عنوان ووصف', 'دعم زر الواتساب أو الاتصال أو صفحة المنشأة', pkg.allow_rotation !== false ? 'ظهور متناوب داخل القسم المختار' : 'ظهور ثابت طوال مدة الباقة'];
                    const allFeatures = Array.from(new Set([...(Array.isArray(pkg.features) ? pkg.features : []), ...tierSummary])).filter(Boolean);
                    const curLabel = q?.currency === 'USD' ? '$' : 'ر.ي';

                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`w-full p-3.5 rounded-2xl border text-right transition space-y-2.5 cursor-pointer ${
                          selected
                            ? 'border-white bg-white/[0.06]'
                            : 'border-[#2F3336]/80 bg-black hover:border-zinc-500'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-black text-white">{pkg.name}</span>
                              {pkg.is_exclusive && (
                                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                                  حصري
                                </span>
                              )}
                              {q?.is_free && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                                  مجانية
                                </span>
                              )}
                            </div>
                            {pkg.description && <p className="text-[11px] text-[#71767B] mt-0.5">{pkg.description}</p>}
                          </div>

                          <div className="text-left shrink-0">
                            {q ? (
                              q.is_free ? (
                                <span className="text-sm font-black text-emerald-400">مجانية</span>
                              ) : (
                                <>
                                  <p className="text-sm font-black text-white tabular-nums">
                                    {q.final_price.toLocaleString('en-US')} {curLabel}
                                  </p>
                                  {q.discount_amount > 0 && (
                                    <p className="text-[10px] text-zinc-500 line-through tabular-nums">
                                      {q.base_price.toLocaleString('en-US')} {curLabel}
                                    </p>
                                  )}
                                </>
                              )
                            ) : (
                              <span className="text-xs text-zinc-500">...</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10.5px] text-[#E7E9EA]">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#16181C]">
                            المدة: {pkg.duration_days} يوم
                          </span>
                          {pkg.ad_type === 'phone_feed' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#16181C]">
                              الرصيد: {pkg.post_quota} منشور
                            </span>
                          )}
                          {q?.pricing_source === 'section_slot_custom' && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">
                              سعر مخصص للقسم
                            </span>
                          )}
                        </div>
                        <ul className="space-y-1 pt-1.5 border-t border-[#2F3336]/50">
                          {allFeatures.slice(0, 4).map((feat, idx) => (
                            <li key={idx} className="text-[11px] text-[#D6D9DB] flex items-start gap-1.5">
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              )}

              {availability && !availability.available && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    هذه الباقة الحصرية محجوزة حالياً في هذا القسم حتى{' '}
                    {availability.conflict_until
                      ? new Date(availability.conflict_until).toLocaleDateString('ar-YE')
                      : 'نهاية الحملة الحالية'}
                    . اختر باقة أخرى أو قسماً آخر.
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={!selectedPkg || !selectedQuote || (availability ? !availability.available : false)}
                onClick={() => setStep('creative')}
                className="w-full py-3 rounded-full bg-white hover:bg-zinc-200 text-black cursor-pointer transition text-sm font-black disabled:opacity-40"
              >
                التالي: إدخال بيانات الإعلان والمعاينة
              </button>
            </div>
          )}

          {/* 4. بيانات الإعلان والمعاينة */}
          {step === 'creative' && adType && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">اسم المعلن / المنشأة *</label>
                <input
                  type="text"
                  value={advertiserName}
                  onChange={(e) => setAdvertiserName(e.target.value)}
                  placeholder="مثال: متجر القمة للهواتف"
                  className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white"
                />
              </div>

              {adType === 'sponsor' && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">عبارة / وسم الرعاية</label>
                  <select
                    value={sponsorTag}
                    onChange={(e) => setSponsorTag(e.target.value)}
                    className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white"
                  >
                    <option value="الراعي الرسمي">الراعي الرسمي</option>
                    <option value="الراعي الذهبي">الراعي الذهبي</option>
                    <option value="الراعي الحصري">الراعي الحصري</option>
                    <option value="شريك استراتيجي">شريك استراتيجي</option>
                  </select>
                </div>
              )}

              {adType === 'phone_feed' ? (
                  <div className="p-3 rounded-xl border border-[#2F3336] bg-[#0B0B0B] text-[11.5px] text-zinc-200 leading-relaxed">
                    بعد إرسال مبلغ الباقة وموافقة الإدارة، سيُفتح لك رصيد المنشورات في{' '}
                    <strong className="text-white">{getDynamicSectionLabel(sectionId, sections)}</strong> مباشرة؛ اضغط على زر الإضافة داخل السوق لنشر إعلانك بالباقة المحددة.
                  </div>
                ) : (
                <>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    {adType === 'sponsor' ? 'النص الترويجي للراعي (اختياري)' : 'عنوان البانر (اختياري)'}
                  </label>
                    <input
                      type="text"
                      value={adTitle}
                      onChange={(e) => setAdTitle(e.target.value)}
                      placeholder="مثال: أقوى العروض بضمان رسمي"
                      className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white"
                    />
                  </div>

                  {/* نوع زر الإجراء: واتساب / اتصال / رابط */}
                  <div className="space-y-2">
                    <label className="block text-xs text-zinc-400">نوع الإجراء عند ضغط الزائر</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'whatsapp' as const, label: 'واتساب', defaultCta: 'تواصل واتساب', defaultBg: '#16A34A', defaultTxt: '#FFFFFF' },
                        { id: 'call' as const, label: 'اتصال هاتفي', defaultCta: 'اتصل الآن', defaultBg: '#0EA5E9', defaultTxt: '#FFFFFF' },
                        { id: 'link' as const, label: 'صفحة / رابط', defaultCta: 'زيارة الصفحة', defaultBg: '#FFFFFF', defaultTxt: '#000000' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setActionType(opt.id);
                            setCtaText(opt.defaultCta);
                            setBtnBgColor(opt.defaultBg);
                            setBtnTextColor(opt.defaultTxt);
                            if (opt.id === 'link' && detectedBizId && (!linkUrl || /^[+0-9\s-]{7,}$/.test(linkUrl))) {
                              setLinkUrl(`/business-page/${detectedBizId}`);
                            } else if (opt.id !== 'link' && linkUrl.startsWith('/business-page/')) {
                              setLinkUrl('');
                            }
                          }}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                            actionType === opt.id
                              ? 'bg-white text-black border-white font-black'
                              : 'bg-[#080808] text-zinc-300 border-[#2F3336] hover:border-zinc-500'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        {actionType === 'whatsapp'
                          ? 'رقم الواتساب (مع مفتاح الدولة)'
                          : actionType === 'call'
                            ? 'رقم الهاتف للاتصال'
                            : 'رابط الصفحة أو الموقع'}
                      </label>
                      <input
                        type="text"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder={actionType === 'link' ? 'https://... أو رابط المنشأة' : '967777000000'}
                        className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">نص زر الإجراء</label>
                      <input
                        type="text"
                        value={ctaText}
                        onChange={(e) => setCtaText(e.target.value)}
                        placeholder="تواصل واتساب"
                        className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* خيارات الإظهار ولون الزر المطابقة للإدارة */}
                  <div className="p-3 rounded-xl border border-[#2F3336] bg-[#080808] space-y-2.5">
                    <p className="text-[11px] font-bold text-zinc-300">عناصر الظهور في الإعلان</p>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                        <input type="checkbox" checked={showButton} onChange={(e) => setShowButton(e.target.checked)} />
                        <span>إظهار الزر</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                        <input type="checkbox" checked={showHeadline} onChange={(e) => setShowHeadline(e.target.checked)} />
                        <span>{adType === 'sponsor' ? 'إظهار النص الترويجي' : 'إظهار العنوان'}</span>
                      </label>
                      {adType === 'banner' && (
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                          <input type="checkbox" checked={showDescription} onChange={(e) => setShowDescription(e.target.checked)} />
                          <span>إظهار الوصف</span>
                        </label>
                      )}
                      {adType === 'sponsor' && (
                        <>
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                            <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
                            <span>إظهار الاسم</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                            <input type="checkbox" checked={showTag} onChange={(e) => setShowTag(e.target.checked)} />
                            <span>إظهار الوسم</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#2F3336] cursor-pointer">
                            <input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} />
                            <span>إظهار الشعار</span>
                          </label>
                        </>
                      )}
                    </div>
                    {showButton && (
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <span className="text-[10.5px] text-[#71767B]">لون الزر:</span>
                        {[
                          { label: 'أخضر واتساب', bg: '#16A34A', txt: '#FFFFFF' },
                          { label: 'أبيض', bg: '#FFFFFF', txt: '#000000' },
                          { label: 'أزرق', bg: '#0EA5E9', txt: '#FFFFFF' },
                          { label: 'ذهبي', bg: '#F5C400', txt: '#000000' },
                        ].map((c) => (
                          <button
                            key={c.bg}
                            type="button"
                            onClick={() => {
                              setBtnBgColor(c.bg);
                              setBtnTextColor(c.txt);
                            }}
                            style={{ backgroundColor: c.bg, color: c.txt }}
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                              btnBgColor === c.bg ? 'ring-2 ring-white' : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      {adType === 'sponsor' ? 'رفع صورة بانر الراعي' : 'رفع صورة البانر *'}
                    </label>
                    <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-[#2F3336] hover:border-white/50 cursor-pointer bg-black">
                      {uploadingMedia ? (
                        <Loader2 className="w-6 h-6 animate-spin text-white" />
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-white mb-1.5" />
                          <span className="text-xs text-zinc-300">
                            {mediaUrl ? 'تغيير الصورة المرفوعة' : 'اضغط لرفع الصورة'}
                          </span>
                          {mediaDimensions && (
                            <span className="text-[10px] text-[#71767B] mt-1" dir="ltr">
                              {mediaDimensions.w} × {mediaDimensions.h} px
                            </span>
                          )}
                        </>
                      )}
                      <input type="file" accept="image/*" className="hidden" onChange={handleMediaFile} />
                    </label>
                    {mediaWarning && (
                      <p className="text-[11px] text-amber-400 mt-1.5">{mediaWarning}</p>
                    )}
                  </div>
                </>
                )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">وصف أو ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  value={adDescription}
                  onChange={(e) => setAdDescription(e.target.value)}
                  placeholder={
                    adType === 'phone_feed'
                      ? 'ملاحظة اختيارية عن نشاطك التجاري (اختياري)'
                      : 'وصف قصير يظهر للمستخدمين...'
                  }
                  className="w-full bg-[#080808] border border-[#2F3336] rounded-xl p-2.5 text-xs text-white resize-none"
                />
              </div>

              {/* معاينة حية مطابقة للموقع (للراعي والبانر) أو ملخص الصلاحيات (للأسواق) */}
              {adType === 'phone_feed' ? (
                <div className="py-3 border-t border-b border-[#2F3336]/50 space-y-1.5 text-xs">
                  <p className="font-black text-white">ما ستحصل عليه بعد تفعيل الباقة:</p>
                  <p className="text-[11px] text-[#71767B]">
                    السوق: <strong className="text-white">{getDynamicSectionLabel(sectionId, sections)}</strong> · الباقة: <strong className="text-white">{selectedPkg?.name}</strong>
                  </p>
                  <p className="text-[11px] text-emerald-400">
                    رصيد {selectedPkg?.post_quota || 0} منشور صالح لمدة {selectedPkg?.duration_days || 30} يوماً في هذا السوق
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-bold text-[#E7E9EA] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>هكذا سيظهر إعلانك للزوار في الموقع:</span>
                  </p>
                  <div className="rounded-xl overflow-hidden border border-[#2F3336]/70">
                    {renderCustomerLivePreview()}
                  </div>
                </div>
              )}

                <button
                type="button"
                disabled={
                  !advertiserName.trim() ||
                  (adType === 'banner' && !mediaUrl) ||
                  uploadingMedia
                }
                onClick={() => setStep('checkout')}
                className="w-full py-3 rounded-full bg-white hover:bg-zinc-200 text-black cursor-pointer transition text-sm font-black disabled:opacity-40"
              >
                التالي: مراجعة السعر والتأكيد
              </button>
            </div>
          )}

          {/* 5. الملخص والدفع الموحد بأسلوب قسم التوثيق */}
          {step === 'checkout' && selectedPkg && selectedQuote && (
            <form onSubmit={handleSubmitOrder} className="space-y-5">
              {adType !== 'phone_feed' && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[#E7E9EA] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>معاينة إعلانك النهائي قبل الإرسال:</span>
                  </p>
                  <div className="rounded-xl overflow-hidden border border-[#2F3336]/70">
                    {renderCustomerLivePreview()}
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#2F3336]/50 border-t border-b border-[#2F3336]/60 text-xs">
                <div className="flex justify-between py-2.5">
                  <span className="text-[#71767B]">نوع الإعلان</span>
                  <span className="font-bold text-white">
                    {TYPE_CARDS.find((c) => c.id === adType)?.title}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#71767B]">الباقة</span>
                  <span className="font-bold text-white">{selectedQuote.package_name}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#71767B]">السوق / القسم والموضع</span>
                  <span className="font-bold text-white">
                    {getDynamicSectionLabel(selectedQuote.section_id, sections)} ·{' '}
                    {selectedQuote.slot_key === 'header_sponsor'
                      ? 'رأس القسم (الراعي)'
                      : selectedQuote.slot_key === 'slot_1'
                        ? 'أعلى القسم'
                        : selectedQuote.slot_key === 'slot_2'
                          ? 'وسط أو أسفل القسم'
                          : 'إعلانات السوق'}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-[#71767B]">مدة الاشتراك</span>
                  <span className="font-bold text-white">{selectedQuote.duration_days} يوم</span>
                </div>
                {!isFreeSelected && selectedQuote.discount_amount > 0 && (
                  <>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[#71767B]">السعر قبل الخصم</span>
                      <span className="text-zinc-300 tabular-nums">
                        {selectedQuote.base_price.toLocaleString('en-US')} {selectedQuote.currency === 'USD' ? '$' : 'ر.ي'}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5 text-emerald-400">
                      <span>الخصم</span>
                      <span className="tabular-nums">
                        -{selectedQuote.discount_amount.toLocaleString('en-US')} {selectedQuote.currency === 'USD' ? '$' : 'ر.ي'}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between items-center py-3">
                  <span className="font-black text-white">المبلغ المطلوب</span>
                  {isFreeSelected ? (
                    <span className="text-base font-black text-emerald-400">مجانية</span>
                  ) : (
                    <span className="text-base font-black text-[#1D9BF0] tabular-nums">
                      {selectedQuote.final_price.toLocaleString('en-US')} {selectedQuote.currency === 'USD' ? '$' : 'ر.ي'}
                    </span>
                  )}
                </div>
              </div>

              {isFreeSelected ? (
                <div className="py-3 border-b border-[#2F3336]/50 text-xs text-emerald-300 flex items-start gap-2.5">
                  <Gift className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-black text-white">هذه الباقة مجانية حالياً</p>
                    <p className="text-[#71767B]">
                      لا يتطلب إيصال تحويل. سيُرسل طلبك للمراجعة والاعتماد من الإدارة مباشرة.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* اختيار وسيلة الدفع مطابق لقسم التوثيق */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#71767B] flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>وسيلة الدفع</span>
                    </label>

                    {methods.length === 0 ? (
                      <div className="py-4 text-center text-zinc-500 text-xs border-b border-[#2F3336]/50">
                        لا توجد وسائل دفع مفعلة حالياً من الإدارة.
                      </div>
                    ) : (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMethodDropdownOpen((v) => !v)}
                          className="w-full flex items-center justify-between py-3 bg-black border-b border-[#2F3336]/60 hover:border-emerald-500/60 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {selectedMethod ? (
                              <>
                                {selectedMethod.icon_url ? (
                                  <img
                                    src={selectedMethod.icon_url}
                                    alt=""
                                    className="w-9 h-9 rounded-full object-contain bg-white p-0.5 shrink-0"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-[#111] flex items-center justify-center shrink-0">
                                    <CreditCard className="w-4 h-4 text-emerald-400" />
                                  </div>
                                )}
                                <div className="text-right min-w-0">
                                  <p className="text-[13px] font-black text-white truncate">{selectedMethod.name}</p>
                                  <p className="text-[11px] text-[#71767B]">
                                    {selectedMethod.type === 'bank'
                                      ? 'حساب بنكي'
                                      : selectedMethod.type === 'point'
                                        ? 'نقطة دفع / صراف'
                                        : 'محفظة إلكترونية'}
                                  </p>
                                </div>
                              </>
                            ) : (
                              <span className="text-xs text-[#71767B]">اختر المحفظة أو وسيلة الدفع</span>
                            )}
                          </div>

                          <span className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black flex items-center gap-1 shrink-0 transition">
                            <span>{selectedMethod ? 'تغيير' : 'تحديد'}</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${methodDropdownOpen ? 'rotate-180' : ''}`} />
                          </span>
                        </button>

                        {methodDropdownOpen && (
                          <div className="mt-1 bg-black border border-[#2F3336] rounded-2xl overflow-hidden shadow-2xl max-h-60 overflow-y-auto divide-y divide-[#2F3336]/50">
                            {methods.map((m) => {
                              const isSel = selectedMethod?.id === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedMethod(m);
                                    setMethodDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center gap-3 px-3.5 py-3 transition text-right cursor-pointer ${
                                    isSel ? 'bg-emerald-500/[0.08]' : 'bg-black hover:bg-white/[0.03]'
                                  }`}
                                >
                                  {m.icon_url ? (
                                    <img
                                      src={m.icon_url}
                                      alt=""
                                      className="w-8 h-8 rounded-full object-contain bg-white p-0.5 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-[#111] flex items-center justify-center shrink-0">
                                      <CreditCard className="w-4 h-4 text-zinc-300" />
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-white truncate">{m.name}</p>
                                    <p className="text-[10.5px] text-[#71767B] truncate">
                                      {m.bank_name || (m.type === 'bank' ? 'حساب بنكي' : m.type === 'point' ? 'نقطة دفع' : 'محفظة إلكترونية')}
                                    </p>
                                  </div>
                                  {isSel ? (
                                    <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                                      <Check className="w-3 h-3 text-black" strokeWidth={3} />
                                    </div>
                                  ) : (
                                    <span className="text-[10.5px] font-bold text-emerald-400 shrink-0">اختر</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* بيانات التحويل مسطحة بدون بطاقات */}
                  {selectedMethod && (
                    <div className="divide-y divide-[#2F3336]/50 border-b border-[#2F3336]/60">
                      {[
                        selectedMethod.wallet_number ? { key: 'wallet', label: 'رقم المحفظة', value: selectedMethod.wallet_number, mono: true } : null,
                        selectedMethod.account_number
                          ? {
                              key: 'acc',
                              label: selectedMethod.bank_name ? `رقم الحساب · ${selectedMethod.bank_name}` : 'رقم الحساب',
                              value: selectedMethod.account_number,
                              mono: true,
                            }
                          : null,
                        selectedMethod.phone_number ? { key: 'phone', label: 'رقم الهاتف / التحويل', value: selectedMethod.phone_number, mono: true } : null,
                        selectedMethod.point_number ? { key: 'point', label: 'رقم النقطة', value: selectedMethod.point_number, mono: true } : null,
                        selectedMethod.iban ? { key: 'iban', label: 'رقم الآيبان', value: selectedMethod.iban, mono: true } : null,
                        selectedMethod.account_name ? { key: 'name', label: 'اسم المستفيد', value: selectedMethod.account_name, mono: false } : null,
                      ]
                        .filter((x): x is { key: string; label: string; value: string; mono: boolean } => Boolean(x))
                        .map((field) => (
                          <div key={field.key} className="flex items-center justify-between gap-2 py-2.5">
                            <div className="min-w-0">
                              <span className="text-[10.5px] text-[#71767B] block">{field.label}</span>
                              <span
                                className={`text-xs font-bold text-white break-all ${field.mono ? 'font-mono' : ''}`}
                                dir={field.mono ? 'ltr' : 'rtl'}
                              >
                                {field.value}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(field.value, field.key)}
                              className="px-3 py-1 rounded-full bg-white/10 hover:bg-white hover:text-black text-white text-[10.5px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                            >
                              {copiedKey === field.key ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>نُسخ</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>نسخ</span>
                                </>
                              )}
                            </button>
                          </div>
                        ))}

                      {selectedMethod.qr_code_url && (
                        <div className="py-3 flex items-center justify-between gap-4">
                          <button
                            type="button"
                            onClick={() => setShowQR(selectedMethod.qr_code_url)}
                            className="bg-white p-2 rounded-xl shrink-0 hover:opacity-90 transition cursor-pointer"
                            title="اضغط للتكبير"
                          >
                            <img src={selectedMethod.qr_code_url} alt="باركود الدفع" className="w-24 h-24 object-contain" />
                          </button>
                          <div className="flex-1 min-w-0 space-y-1 text-right">
                            <p className="text-xs font-bold text-white flex items-center gap-1.5">
                              <QrCode className="w-4 h-4 text-[#1D9BF0] shrink-0" />
                              <span>امسح الباركود للتحويل</span>
                            </p>
                            <p className="text-[11px] text-[#71767B] leading-snug">
                              اضغط على الباركود لتكبيره ومسحه من تطبيق المحفظة ثم أدخل رقم المرجع بالأسفل.
                            </p>
                          </div>
                        </div>
                      )}

                      {selectedMethod.instructions && (
                        <p className="py-2.5 text-[11px] text-sky-400">{selectedMethod.instructions}</p>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#71767B]">صورة سند التحويل *</label>
                    <label className="flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl border border-dashed border-[#2F3336] hover:border-white/50 bg-black cursor-pointer text-xs text-zinc-300 transition">
                      <div className="flex items-center gap-2 min-w-0">
                        <Upload className="w-4 h-4 text-white shrink-0" />
                        <span className="truncate">{proofFile ? proofFile.name : 'اختر صورة الإيصال'}</span>
                      </div>
                      {proofPreviewUrl && (
                        <img src={proofPreviewUrl} alt="" className="w-9 h-9 rounded-lg object-cover border border-[#2F3336] shrink-0" />
                      )}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#71767B]">رقم مرجع العملية *</label>
                    <input
                      type="text"
                      required
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="أدخل رقم المرجع أو الحوالة"
                      className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2.5 text-xs text-white outline-none"
                      dir="ltr"
                    />
                  </div>
                </div>
              )}

              <div className="py-2 text-[11px] text-[#71767B] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>تراجع الإدارة الطلب والإيصال ثم تفعّل الاشتراك والإعلان مباشرة.</span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-full bg-white hover:bg-zinc-200 text-black text-sm font-black disabled:opacity-50 transition cursor-pointer"
              >
                {submitting ? 'جاري إرسال الطلب...' : isFreeSelected ? 'تأكيد إرسال الطلب المجاني' : 'إرسال الطلب وإثبات الدفع'}
              </button>
            </form>
          )}

          {/* 6. تم الاستلام */}
          {step === 'done' && createdOrder && (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-16 h-16 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-black text-white">تم استلام طلب الاشتراك الإعلاني بنجاح</h3>
              <p className="text-xs text-[#71767B] max-w-sm mx-auto leading-relaxed">
                الطلب رقم <span className="text-white font-mono" dir="ltr">{createdOrder.id.slice(0, 8)}</span> بحالة{' '}
                <strong className="text-white">بانتظار مراجعة الإدارة</strong>. سيتم تفعيل الإعلان أو رصيد المنشورات فور الاعتماد.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}
        </div>
      </div>

      {showQR && (
        <div
          className="fixed inset-0 z-[260] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setShowQR(null)}
        >
          <div className="bg-white p-4 rounded-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowQR(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={showQR} alt="QR" className="w-64 h-64 object-contain" />
          </div>
        </div>
      )}
    </div>
  );
};
