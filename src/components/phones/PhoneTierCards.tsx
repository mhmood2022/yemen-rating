import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { RealViewObserver } from '../common/RealViewObserver';
import {
  Crown,
  Star,
  Check,
  MessageCircle,
  Phone,
  Globe,
  Send,
  Megaphone,
  ShieldCheck,
  Zap,
  Cpu,
  HardDrive,
  BatteryCharging,
  Smartphone,
  Tablet,
  Laptop,
  Wrench,
  Tag,
  Banknote,
  Car,
  Gauge,
  Fuel,
  Palette,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  User,
  Sun,
  Flame,
  Droplets,
  Building2,
  AlertCircle,
  Truck,
  Percent,
  Calendar,
  Settings2,
  Award,
  Bike,
  Monitor,
  Wifi,
  Watch,
  Headphones,
  type LucideIcon,
} from 'lucide-react';
import { VerifiedBadge, BadgeType } from '../common/VerifiedBadge';
import { XActionBar } from '../feed/XActionBar';

export type PhonePostTier = 'free' | 'basic' | 'pro' | 'vip';
export type PhoneContactType = 'whatsapp' | 'call' | 'website' | 'message';

export interface PhoneCardSpec {
  k: string;
  v: string;
}

export interface PhoneCardData {
  id: string;
  name: string;
  brand: string;
  price: number;
  currency: string;
  condition: string;
  storage: string;
  ram?: string;
  processor?: string;
  simSupport?: string;
  delivery?: string;
  negotiable?: string;
  color?: string;
  city: string;
  location?: string;
  sellerName: string;
  sellerPhone: string;
  isVerified: boolean;
  images: string[];
  category: string;
  description?: string;
  createdAt: string;
  sellerUsername?: string;
  sellerAvatar?: string;
  badgeType?: BadgeType;
  businessId?: string;
  authorId?: string;
  adTier?: PhonePostTier;
  headline?: string;
  highlights?: string[];
  ctaLabel?: string;
  contactType?: PhoneContactType;
  contactUrl?: string;
  viewsCount?: number;
  expiresAt?: string;
  likesCount?: number;
  repostsCount?: number;
  repliesCount?: number;
  likedBy?: string[];
  repostedBy?: string[];
  isBookmarked?: boolean;
  customSpecs?: PhoneCardSpec[];
}

interface CommonCardProps {
  item: PhoneCardData;
  categoryLabel: string;
  timeAgo: string;
  specs: PhoneCardSpec[];
  currentUserId?: string;
  onOpenDetail: (item: PhoneCardData) => void;
  onOpenImage: (item: PhoneCardData) => void;
  onOpenBusiness?: (businessId: string) => void;
  onLike?: (item: PhoneCardData) => void;
  onRepost?: (item: PhoneCardData) => void;
  onBookmark?: (item: PhoneCardData) => void;
  onShare: (item: PhoneCardData) => void;
  onSendMessage?: (item: PhoneCardData) => void;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const toArabicDigits = (val: number | string): string =>
  String(val).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

export const formatXTimeAgo = (dateInput?: string | Date): string => {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const ts = d.getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toArabicDigits(diffMin)}د`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toArabicDigits(diffHr)}س`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${toArabicDigits(diffDay)}ي`;
  const day = toArabicDigits(d.getDate());
  const month = ARABIC_MONTHS[d.getMonth()] || '';
  const nowYear = new Date().getFullYear();
  return d.getFullYear() === nowYear
    ? `${day} ${month}`
    : `${day} ${month} ${toArabicDigits(d.getFullYear())}`;
};

const EMPTY_SPEC_VALUES = new Set([
  '',
  '-',
  'لا ينطبق',
  'غير محدد',
  'غير موجود',
  'undefined',
  'null',
]);

export const isMeaningfulSpecValue = (val?: string | null): boolean => {
  if (!val) return false;
  const trimmed = String(val).trim();
  return trimmed.length > 0 && !EMPTY_SPEC_VALUES.has(trimmed);
};

export const localizeArabicUnit = (val: string): string => {
  return String(val || '')
    .trim()
    .replace(/\b(\d+(?:\.\d+)?)\s*GB\b/gi, '$1 جيجا')
    .replace(/\b(\d+(?:\.\d+)?)\s*TB\b/gi, '$1 تيرا')
    .replace(/\b(\d+(?:\.\d+)?)\s*MB\b/gi, '$1 ميجا')
    .replace(/\bDual\s*SIM\b/gi, 'شريحتان')
    .replace(/\bCDMA\s*\(\s*يمن موبايل\s*\)/gi, 'يمن موبايل')
    .replace(/\bWi-?Fi\s*فقط\b/gi, 'واي فاي فقط')
    .replace(/^YEMEN$/i, 'اليمن')
    .replace(/^refurbished$/i, 'مجدد')
    .replace(/^used$/i, 'مستعمل')
    .replace(/^new$/i, 'جديد');
};


export const localizeDeviceTitle = (raw: string): string => {
  return String(raw || '')
    .trim()
    .replace(/\bSamsung\b/gi, 'سامسونج')
    .replace(/\bApple\b/gi, 'آبل')
    .replace(/\bXiaomi\b/gi, 'شاومي')
    .replace(/\bRedmi\s*Note\b/gi, 'ريدمي نوت')
    .replace(/\bRedmi\b/gi, 'ريدمي')
    .replace(/\bPoco\b/gi, 'بوكو')
    .replace(/\bHuawei\b/gi, 'هواوي')
    .replace(/\bHonor\b/gi, 'هونر')
    .replace(/\bOppo\b/gi, 'أوبو')
    .replace(/\bRealme\b/gi, 'ريلمي')
    .replace(/\bVivo\b/gi, 'فيفو')
    .replace(/\bOnePlus\b/gi, 'ون بلس')
    .replace(/\bGoogle\s*Pixel\b/gi, 'جوجل بكسل')
    .replace(/\bGalaxy\b/gi, 'جالكسي')
    .replace(/\biPhone\b/gi, 'آيفون')
    .replace(/\biPad\b/gi, 'آيباد')
    .replace(/\bPro\s*Max\b/gi, 'برو ماكس')
    .replace(/\bUltra\b/gi, 'ألترا')
    .replace(/\bPlus\b/gi, 'بلس')
    .replace(/\bPro\b/gi, 'برو')
    .replace(/\bFold\b/gi, 'فولد')
    .replace(/\bFlip\b/gi, 'فليب')
    .replace(/\bNote\b/gi, 'نوت')
    .replace(/\bG-?Class\b/gi, 'جي كلاس')
    .replace(/\bC-?Class\b/gi, 'سي كلاس')
    .replace(/\bE-?Class\b/gi, 'إي كلاس')
    .replace(/\bS-?Class\b/gi, 'إس كلاس')
    .replace(/نظام كامل/g, 'منظومة كاملة');
};

export const cleanCardSpecs = (specs: PhoneCardSpec[]): PhoneCardSpec[] => {
  const seen = new Set<string>();
  const out: PhoneCardSpec[] = [];
  for (const s of specs || []) {
    const k = String(s.k || '').trim();
    const v = String(s.v || '').trim();
    if (!k || !isMeaningfulSpecValue(v)) continue;
    const keyNorm = k.toLowerCase().replace(/^الملاحظات والعيوب$/, 'الملاحظات');
    if (seen.has(keyNorm)) continue;
    seen.add(keyNorm);
    out.push({ k, v: localizeArabicUnit(v) });
  }
  return out;
};

const getSemanticSpecIcon = (text: string, category?: string, titleText?: string): LucideIcon => {
  const t = text.toLowerCase();
  if (/شركة|ماركة/.test(t)) return Building2;
  if (/عمق|مخرج|لتر|متر|غطاس|ماء/.test(t)) return Droplets;
  if (/شاشة|بوصة|كرت|جرافيك/.test(t)) return Monitor;
  if (/تخزين|ذاكرة|جيجا|تيرا|gb|tb/.test(t)) return HardDrive;
  if (/معالج|رام|ram|cpu|snapdragon|apple|exynos|dimensity|آبل|سناب|إنتل|رايزن/.test(t)) return Cpu;
  if (/ضمان/.test(t)) return Award;
  if (/سخان|أنبوب|حرارة/.test(t)) return Flame;
  if (/لوح|ألواح|شمس/.test(t)) return Sun;
  if (/بطارية|أمبير/.test(t)) return BatteryCharging;
  if (/قدرة|جهد|واط|فولت|حصان|منظم|انفرتر/.test(t)) return Zap;
  if (/ملاحظات|عيب|عيوب|نواقص|كسر|تغيير/.test(t)) return AlertCircle;
  if (/جمرك|جمارك|ترقيم|مرقم|مغفر|حالة|جديد|مستعمل|مجدد|سليم/.test(t)) return ShieldCheck;
  if (/توصيل/.test(t)) return Truck;
  if (/تفاوض/.test(t)) return Percent;
  if (/شريحة|شبكة|اتصال|يمن موبايل|esim|واي فاي/.test(t)) return Wifi;
  if (/موديل|سنة/.test(t)) return Calendar;
  if (/جير|ناقل/.test(t)) return Settings2;
  if (/دراجة/.test(t)) return Bike;
  if (/فئة|طراز/.test(t) && (category === 'cars' && /دراجة/.test(String(titleText || '')))) return Bike;
  if (/هيكل|سيارة|مركبة|فئة|طراز/.test(t)) return Car;
  if (/محرك|ممشى|كيلو|عداد|سي سي/.test(t)) return Gauge;
  if (/وقود|بنزين|ديزل|هجين|كهرباء/.test(t)) return Fuel;
  if (/لون/.test(t)) return Palette;
  if (/محافظة|موقع/.test(t)) return MapPin;
  if (/سعة/.test(t)) return BatteryCharging;
  if (/سرعة|أداء|توربو|قوة/.test(t)) return Zap;
  return Check;
};

const getCategoryTitleIcon = (category: string, titleText?: string): LucideIcon => {
  const t = String(titleText || '').toLowerCase();
  if (category === 'tablets') return Tablet;
  if (category === 'laptops') return Laptop;
  if (category === 'maintenance') return Wrench;
  if (category === 'sim_services') return Wifi;
  if (category === 'accessories') {
    if (/ساعة/.test(t)) return Watch;
    if (/سماعة/.test(t)) return Headphones;
    if (/شاحن|باور/.test(t)) return BatteryCharging;
    return Tag;
  }
  if (category === 'cars') {
    if (/دراجة/.test(t)) return Bike;
    return Car;
  }
  if (category === 'energy') {
    if (/غطاس/.test(t)) return Droplets;
    if (/سخان/.test(t)) return Flame;
    if (/بطارية/.test(t) && !/منظومة|نظام/.test(t)) return BatteryCharging;
    if (/انفرتر|منظم/.test(t)) return Zap;
    return Sun;
  }
  return Smartphone;
};

const getCurrencyUnitWord = (currency?: string): string => {
  const c = String(currency || '').toUpperCase();
  if (c === 'USD') return 'دولار';
  if (c === 'SAR') return 'ريال سعودي';
  return 'ريال يمني';
};

export const formatMarketPriceParts = (
  price: number,
  currency?: string
): { primary: string; unit: string } => {
  const unitWord = getCurrencyUnitWord(currency);
  if (!price || price <= 0) return { primary: '', unit: unitWord };
  return { primary: price.toLocaleString(), unit: unitWord };
};

const resolveDistinctBodyText = (
  item: PhoneCardData,
  categoryLabel: string,
  titleText: string
): string => {
  const titleNorm = titleText.trim().toLowerCase();
  const catNorm = String(categoryLabel || '').trim().toLowerCase();
  const itemNameNorm = String(item.name || '').trim().toLowerCase();

  const isRedundant = (txt: string) => {
    const n = txt.trim().toLowerCase();
    return (
      !n ||
      n === titleNorm ||
      n === itemNameNorm ||
      n === `${catNorm} ${itemNameNorm}` ||
      n === `${catNorm} · ${itemNameNorm}` ||
      n === `${catNorm} - ${itemNameNorm}`
    );
  };

  const parts: string[] = [];
  if (item.headline && !isRedundant(item.headline)) {
    parts.push(item.headline.trim());
  }
  if (item.description && !isRedundant(item.description)) {
    const d = item.description.trim();
    if (!parts.includes(d)) parts.push(d);
  }
  return parts.join(' — ');
};

export const buildPhoneWaText = (item: PhoneCardData, categoryLabel: string): string => {
  const lines: string[] = [];
  lines.push(`مرحباً، أرغب بالاستفسار عن ${categoryLabel}: ${item.name}`);
  if (item.price > 0) {
    lines.push(`السعر: ${item.price.toLocaleString()} ${getCurrencyUnitWord(item.currency)}`);
  }
  const loc = [item.city, item.location].filter((x) => x && !/^yemen$/i.test(x.trim())).join(' - ');
  if (loc) lines.push(`الموقع: ${loc}`);
  const specRows: PhoneCardSpec[] =
    item.customSpecs && item.customSpecs.length > 0
      ? cleanCardSpecs(item.customSpecs)
      : cleanCardSpecs([
          { k: 'الشركة', v: item.brand || '' },
          { k: 'الحالة', v: item.condition || '' },
          { k: 'التخزين', v: item.storage || '' },
          { k: 'الرام', v: item.ram || '' },
          { k: 'المعالج', v: item.processor || '' },
          { k: 'الشريحة', v: item.simSupport || '' },
          { k: 'اللون', v: item.color || '' },
          { k: 'التوصيل', v: item.delivery || '' },
          { k: 'التفاوض', v: item.negotiable || '' },
        ]);
  if (specRows.length > 0) {
    lines.push('المواصفات:');
    specRows.forEach((s) => lines.push(`• ${s.k}: ${s.v}`));
  }
  if (item.description && item.description.trim()) {
    lines.push(`ملاحظة: ${item.description.trim().slice(0, 220)}`);
  }
  return lines.join('\n');
};

const buildWaUrl = (item: PhoneCardData, categoryLabel: string) => {
  const digits = String(item.sellerPhone || '').replace(/\D/g, '');
  const intl = digits.startsWith('967') ? digits : `967${digits.slice(-9)}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(buildPhoneWaText(item, categoryLabel))}`;
};

const getHandle = (item: PhoneCardData) =>
  item.sellerUsername || (item.brand ? item.brand.toLowerCase().replace(/\s+/g, '') : 'user');

const AdAutoImageSlider: React.FC<{
  images?: string[];
  alt: string;
  borderClass: string;
  dotActiveClass?: string;
  onOpenImage: () => void;
}> = ({ images, alt, borderClass, onOpenImage }) => {
  const validImages = React.useMemo(
    () => (Array.isArray(images) ? images.map((s) => (s || '').trim()).filter(Boolean) : []),
    [images]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [validImages.length]);

  useEffect(() => {
    if (validImages.length <= 1) return;
    const t = setInterval(() => {
      setIdx((prev) => (prev + 1) % validImages.length);
    }, 3500);
    return () => clearInterval(t);
  }, [validImages.length]);

  if (validImages.length === 0) return null;

  const safeIdx = idx % validImages.length;

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onOpenImage();
      }}
      className={`mt-2.5 rounded-2xl overflow-hidden border-[0.5px] ${borderClass} bg-black relative cursor-pointer w-full h-60 sm:h-72`}
    >
      <img
        src={validImages[safeIdx]}
        alt={alt}
        className="w-full h-full object-cover block transition-opacity duration-500"
        loading="lazy"
      />

    </div>
  );
};

export const AdContactButton: React.FC<{
  item: PhoneCardData;
  categoryLabel: string;
  buttonClass: string;
  onSendMessage?: (item: PhoneCardData) => void;
}> = ({ item, categoryLabel, buttonClass, onSendMessage }) => {
  const mode: PhoneContactType = item.contactType || 'whatsapp';

  if (mode === 'call') {
    return (
      <a
        href={`tel:${item.sellerPhone}`}
        onClick={(e) => e.stopPropagation()}
        className={`h-6 inline-flex items-center gap-1 px-2.5 rounded-full font-bold text-[10px] leading-none transition shrink-0 ${buttonClass}`}
      >
        <Phone size={10.5} className="shrink-0" />
        <span>{item.ctaLabel || 'اتصال'}</span>
      </a>
    );
  }

  if (mode === 'website') {
    const rawUrl = (item.contactUrl || '').trim();
    const safeUrl = rawUrl
      ? /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : `https://${rawUrl}`
      : buildWaUrl(item, categoryLabel);
    return (
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`h-6 inline-flex items-center gap-1 px-2.5 rounded-full font-bold text-[10px] leading-none transition shrink-0 ${buttonClass}`}
      >
        <Globe size={10.5} className="shrink-0" />
        <span>{item.ctaLabel || 'الموقع'}</span>
      </a>
    );
  }

  if (mode === 'message') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSendMessage?.(item);
        }}
        className={`h-6 inline-flex items-center gap-1 px-2.5 rounded-full font-bold text-[10px] leading-none transition shrink-0 cursor-pointer ${buttonClass}`}
      >
        <Send size={10.5} className="shrink-0" />
        <span>{item.ctaLabel || 'إرسال رسالة'}</span>
      </button>
    );
  }

  return (
    <a
      href={buildWaUrl(item, categoryLabel)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`h-6 inline-flex items-center gap-1 px-2.5 rounded-full font-bold text-[10px] leading-none transition shrink-0 ${buttonClass}`}
    >
      <MessageCircle size={10.5} className="shrink-0" />
      <span>{item.ctaLabel || 'واتساب'}</span>
    </a>
  );
};

const renderTweetLikeFooter = (props: CommonCardProps, buttonClass: string) => {
  const {
    item,
    categoryLabel,
    currentUserId,
    onOpenDetail,
    onLike,
    onRepost,
    onBookmark,
    onShare,
    onSendMessage,
  } = props;

  return (
    <div className="mt-1 flex items-center gap-2 min-w-0" onClick={(e) => e.stopPropagation()}>
      <div className="flex-1 min-w-0">
        <XActionBar
          tweet={{
            id: item.id,
            likes: item.likesCount ?? 0,
            likedBy: item.likedBy ?? [],
            reposts: item.repostsCount ?? 0,
            repostedBy: item.repostedBy ?? [],
            replies: item.repliesCount ?? 0,
            views: item.viewsCount ?? 0,
            isBookmarked: item.isBookmarked,
          }}
          currentUserId={currentUserId}
          onReply={() => onOpenDetail(item)}
          onRepost={() => onRepost?.(item)}
          onLike={() => onLike?.(item)}
          onBookmark={() => onBookmark?.(item)}
          onShare={() => onShare(item)}
        />
      </div>
      <div className="pt-2 shrink-0">
        <AdContactButton
          item={item}
          categoryLabel={categoryLabel}
          buttonClass={buttonClass}
          onSendMessage={onSendMessage}
        />
      </div>
    </div>
  );
};

interface TierStyle {
  label: string;
  badgeClass: string;
  avatarBorderClass: string;
  avatarTextClass: string;
  sliderBorderClass: string;
  dotActiveClass: string;
  titleClass: string;
  priceClass: string;
  iconClass: string;
  moreClass: string;
  ctaClass: string;
  defaultVerified: BadgeType;
  Icon: LucideIcon;
}

const TIER_STYLES: Record<'vip' | 'pro' | 'basic', TierStyle> = {
  vip: {
    label: 'VIP مثبت',
    badgeClass: 'bg-[#9333EA] text-white',
    avatarBorderClass: 'border-[0.5px] border-[#A855F7]/70',
    avatarTextClass: 'text-[#C084FC]',
    sliderBorderClass: 'border-[#A855F7]/70',
    dotActiveClass: 'bg-[#C084FC]',
    titleClass: 'text-[#E9D5FF]',
    priceClass: 'text-[#C084FC]',
    iconClass: 'text-[#C084FC]',
    moreClass: 'text-[#C084FC]',
    ctaClass: 'bg-[#9333EA] hover:bg-[#7E22CE] text-white',
    defaultVerified: 'gold',
    Icon: Crown,
  },
  pro: {
    label: 'إعلان مميز',
    badgeClass: 'bg-[#CBD5E1] text-black',
    avatarBorderClass: 'border-[0.5px] border-[#CBD5E1]/65',
    avatarTextClass: 'text-[#E2E8F0]',
    sliderBorderClass: 'border-[#CBD5E1]/65',
    dotActiveClass: 'bg-[#CBD5E1]',
    titleClass: 'text-white',
    priceClass: 'text-[#CBD5E1]',
    iconClass: 'text-[#CBD5E1]',
    moreClass: 'text-[#CBD5E1]',
    ctaClass: 'bg-[#CBD5E1] hover:bg-white text-black',
    defaultVerified: 'silver',
    Icon: Star,
  },
  basic: {
    label: 'إعلان ممول',
    badgeClass: 'bg-[#0077E6] text-white',
    avatarBorderClass: 'border-[0.5px] border-[#1D9BF0]/70',
    avatarTextClass: 'text-[#38BDF8]',
    sliderBorderClass: 'border-[#1D9BF0]/70',
    dotActiveClass: 'bg-[#38BDF8]',
    titleClass: 'text-white',
    priceClass: 'text-[#38BDF8]',
    iconClass: 'text-[#38BDF8]',
    moreClass: 'text-[#38BDF8]',
    ctaClass: 'bg-[#0077E6] hover:bg-[#0066CC] text-white',
    defaultVerified: 'blue',
    Icon: Megaphone,
  },
};

const TweetStyleTierCard: React.FC<
  CommonCardProps & {
    tierKey: 'vip' | 'pro' | 'basic';
    totalVipCount?: number;
    activeVipIndex?: number;
    onSelectVipIndex?: (idx: number) => void;
  }
> = (props) => {
  const {
    item,
    categoryLabel,
    timeAgo,
    specs,
    tierKey,
    onOpenDetail,
    onOpenImage,
    onOpenBusiness,
    totalVipCount = 1,
    activeVipIndex = 0,
    onSelectVipIndex,
  } = props;

  const [expanded, setExpanded] = useState(false);
  const st = TIER_STYLES[tierKey];
  const TierIcon = st.Icon;
  const TitleIcon = getCategoryTitleIcon(item.category, item.name || item.headline || categoryLabel);

  const cleanedSpecs = cleanCardSpecs(specs);
  const normalizeMileageText = (v: string) =>
    v
      .replace(/10,000-50,000/g, 'أقل من 50,000 كم')
      .replace(/50,000-100,000/g, 'أقل من 100,000 كم')
      .replace(/100,000-200,000/g, 'أقل من 200,000 كم')
      .replace(/أقل من 10,000(?!\s*كم)/g, 'أقل من 10,000 كم');
  const specLines = cleanedSpecs.map((s) => `${s.k}: ${s.k === 'الممشى' ? normalizeMileageText(s.v) : s.v}`);
  const extraHighlights =
    item.highlights && item.highlights.length > 0
      ? item.highlights.map((h) => localizeArabicUnit(h)).filter((h) => h && !specLines.includes(h))
      : [];
  const highlights = [...specLines, ...extraHighlights];

  const titleText = localizeDeviceTitle(String(item.name || item.headline || categoryLabel).trim());
  const bodyText = resolveDistinctBodyText(item, categoryLabel, titleText);

  const compactTime = formatXTimeAgo(item.createdAt) || timeAgo;
  const DEFAULT_VISIBLE_SPECS = 3;
  const hasMoreInfo = bodyText.length > 85 || highlights.length > DEFAULT_VISIBLE_SPECS;
  const visibleHighlights = expanded ? highlights : highlights.slice(0, DEFAULT_VISIBLE_SPECS);
  const priceParts = formatMarketPriceParts(item.price, item.currency);

  return (
    <article
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest('button') && !target.closest('a')) {
          onOpenDetail(item);
        }
      }}
      className="w-full overflow-hidden rounded-none bg-black border-b border-[#2F3336]/40 p-3 hover:bg-white/[0.02] transition cursor-pointer select-none"
    >
      <div className="flex gap-3 min-w-0">
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (item.businessId && onOpenBusiness) onOpenBusiness(item.businessId);
            else onOpenDetail(item);
          }}
          className={`w-12 h-12 rounded-full bg-zinc-900 ${st.avatarBorderClass} flex items-center justify-center shrink-0 overflow-hidden font-bold ${st.avatarTextClass} text-lg cursor-pointer hover:opacity-85 transition`}
        >
          {item.sellerAvatar ? (
            <img src={item.sellerAvatar} alt={item.sellerName} className="w-full h-full object-cover" />
          ) : (
            <span>{item.sellerName?.[0] || 'م'}</span>
          )}
        </div>

        <div className="flex-1 min-w-0 overflow-hidden">
          {/* سطر واحد أفقي بنمط X: الاسم + الشارة + @المعرف + · الوقت | شارة الفئة */}
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center flex-nowrap min-w-0 flex-1 gap-1 overflow-hidden">
              <span
                onClick={(e) => {
                  if (item.businessId && onOpenBusiness) {
                    e.stopPropagation();
                    onOpenBusiness(item.businessId);
                  }
                }}
                className="font-bold text-[#E7E9EA] text-[12.5px] hover:underline cursor-pointer truncate shrink-0 max-w-[135px] sm:max-w-[210px]"
              >
                {item.sellerName}
              </span>
              <VerifiedBadge
                type={item.badgeType || (item.isVerified ? st.defaultVerified : 'none')}
                size={14}
                className="shrink-0"
              />
              <span className="text-[11px] text-[#71767B] truncate min-w-0" dir="ltr">
                @{getHandle(item)}
              </span>
              <span className="text-[#71767B] text-[10.5px] shrink-0">·</span>
              <span className="text-[#71767B] text-[10.5px] whitespace-nowrap shrink-0">
                {compactTime}
              </span>
            </div>

            <span
              className={`h-5 inline-flex items-center gap-1 px-2 rounded-full ${st.badgeClass} text-[9.5px] font-black leading-none shrink-0`}
            >
              <TierIcon size={10} className="shrink-0" />
              <span>{st.label}</span>
            </span>
          </div>

          <div className="mt-1.5 space-y-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3
                className={`inline-flex items-center gap-1.5 text-[12.5px] font-bold ${st.titleClass} leading-[18px] break-words min-w-0`}
              >
                <TitleIcon size={13.5} className={`${st.iconClass} shrink-0`} />
                <span className="truncate">{titleText}</span>
              </h3>
            </div>

            {bodyText && (
              <p
                className={`text-[12.5px] leading-[19px] text-[#D6D9DB] whitespace-pre-wrap break-words ${
                  !expanded ? 'line-clamp-2' : ''
                }`}
              >
                {bodyText}
              </p>
            )}

            {visibleHighlights.length > 0 && (
              <div className="flex flex-col gap-0.5 pt-0.5 text-[11px] leading-[17px] text-[#E7E9EA]">
                {visibleHighlights.map((h, i) => {
                  const IconComp = getSemanticSpecIcon(h, item.category, titleText);
                  return (
                    <span key={i} className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                      {tierKey === 'basic' ? (
                        <span className="w-3.5 h-3.5 rounded-full bg-[#1D9BF0]/20 text-[#38BDF8] flex items-center justify-center shrink-0">
                          <IconComp size={9} />
                        </span>
                      ) : (
                        <IconComp size={11.5} className={`${st.iconClass} shrink-0`} />
                      )}
                      <span className="truncate">{h}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {(hasMoreInfo || item.price > 0) && (
              <div className="flex items-center justify-between gap-2 pt-1 min-w-0">
                <div>
                  {hasMoreInfo && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((v) => !v);
                      }}
                      className={`text-[10px] font-semibold ${st.moreClass} cursor-pointer`}
                    >
                      {expanded ? 'عرض أقل' : 'عرض الكل'}
                    </button>
                  )}
                </div>
                {item.price > 0 && (
                  <span className="inline-flex items-baseline gap-1 font-bold shrink-0">
                    <Banknote size={11.5} className={`${st.iconClass} shrink-0 self-center`} />
                    <span className="text-[10.5px] font-bold text-white">{priceParts.primary}</span>
                    <span className={`${st.priceClass} text-[9px] font-medium`}>{priceParts.unit}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          <AdAutoImageSlider
            images={item.images}
            alt={titleText}
            borderClass={st.sliderBorderClass}
            dotActiveClass={st.dotActiveClass}
            onOpenImage={() => onOpenImage(item)}
          />

          {renderTweetLikeFooter(props, st.ctaClass)}
        </div>
      </div>
    </article>
  );
};

export const PhoneVipBanner: React.FC<
  CommonCardProps & {
    totalVipCount?: number;
    activeVipIndex?: number;
    onSelectVipIndex?: (idx: number) => void;
  }
> = (props) => <TweetStyleTierCard {...props} tierKey="vip" />;

export interface PhoneVipSlide {
  item: PhoneCardData;
  specs: PhoneCardSpec[];
  timeAgo: string;
}

export const PhoneVipCarousel: React.FC<{
  slides: PhoneVipSlide[];
  categoryLabel: string;
  currentUserId?: string;
  onOpenDetail: (item: PhoneCardData) => void;
  onOpenImage: (item: PhoneCardData) => void;
  onOpenBusiness?: (businessId: string) => void;
  onLike?: (item: PhoneCardData) => void;
  onRepost?: (item: PhoneCardData) => void;
  onBookmark?: (item: PhoneCardData) => void;
  onShare: (item: PhoneCardData) => void;
  onSlideVisible?: (id: string) => void;
  intervalMs?: number;
}> = ({
  slides,
  categoryLabel,
  currentUserId,
  onOpenDetail,
  onOpenImage,
  onOpenBusiness,
  onLike,
  onRepost,
  onBookmark,
  onShare,
  onSlideVisible,
  intervalMs = 4500,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeIdxRef = useRef(0);
  const interactingRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeIdx >= slides.length) {
      setActiveIdx(0);
      activeIdxRef.current = 0;
    }
  }, [slides.length, activeIdx]);

  const goToIndex = (nextIdx: number) => {
    if (slides.length === 0) return;
    const normalized = ((nextIdx % slides.length) + slides.length) % slides.length;
    setActiveIdx(normalized);
    activeIdxRef.current = normalized;
    const el = trackRef.current;
    if (el && el.clientWidth > 0) {
      el.scrollTo({ left: normalized * el.clientWidth, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      if (interactingRef.current) return;
      goToIndex(activeIdxRef.current + 1);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [slides.length, intervalMs]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  if (slides.length === 0) return null;

  if (slides.length === 1) {
    const s = slides[0];
    return (
      <RealViewObserver id={s.item.id} onVisible={(id) => onSlideVisible?.(id)}>
        <PhoneVipBanner
          item={s.item}
          categoryLabel={categoryLabel}
          timeAgo={s.timeAgo}
          specs={s.specs}
          currentUserId={currentUserId}
          onOpenDetail={onOpenDetail}
          onOpenImage={onOpenImage}
          onOpenBusiness={onOpenBusiness}
          onLike={onLike}
          onRepost={onRepost}
          onBookmark={onBookmark}
          onShare={onShare}
          totalVipCount={1}
          activeVipIndex={0}
        />
      </RealViewObserver>
    );
  }

  const pauseBriefly = () => {
    interactingRef.current = true;
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      interactingRef.current = false;
    }, 2500);
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(slides.length - 1, idx));
    if (clamped !== activeIdxRef.current) {
      activeIdxRef.current = clamped;
      setActiveIdx(clamped);
    }
  };

  return (
    <div
      ref={trackRef}
      dir="ltr"
      data-vip-carousel="true"
      onTouchStart={pauseBriefly}
      onPointerDown={pauseBriefly}
      onScroll={handleTrackScroll}
      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
    >
      {slides.map((s) => (
        <div key={s.item.id} dir="rtl" className="w-full shrink-0 snap-center">
          <RealViewObserver id={s.item.id} onVisible={(id) => onSlideVisible?.(id)}>
            <PhoneVipBanner
              item={s.item}
              categoryLabel={categoryLabel}
              timeAgo={s.timeAgo}
              specs={s.specs}
              currentUserId={currentUserId}
              onOpenDetail={onOpenDetail}
              onOpenImage={onOpenImage}
              onOpenBusiness={onOpenBusiness}
              onLike={onLike}
              onRepost={onRepost}
              onBookmark={onBookmark}
              onShare={onShare}
              totalVipCount={slides.length}
              activeVipIndex={activeIdx}
              onSelectVipIndex={(idx) => {
                pauseBriefly();
                goToIndex(idx);
              }}
            />
          </RealViewObserver>
        </div>
      ))}
    </div>
  );
};

export const PhoneProAdCard: React.FC<CommonCardProps> = (props) => (
  <TweetStyleTierCard {...props} tierKey="pro" />
);

export const PhoneBasicAdCard: React.FC<CommonCardProps> = (props) => (
  <TweetStyleTierCard {...props} tierKey="basic" />
);

/* ============================================================================
 * نافذة تفاصيل الإعلان الموحّدة (صورة صافية بدون نصوص فوقها + بدون تكرار + ألوان الفئة)
 * ========================================================================== */
export const UnifiedMarketAdDetail: React.FC<{
  item: PhoneCardData;
  categoryLabel: string;
  timeAgo: string;
  specs: PhoneCardSpec[];
  activeImageIndex: number;
  onChangeImageIndex: (idx: number) => void;
  currentUserId?: string;
  onClose: () => void;
  onOpenLightbox: () => void;
  onOpenBusiness?: (businessId: string) => void;
  onLike?: () => void;
  onRepost?: () => void;
  onBookmark?: () => void;
  onReply?: () => void;
  onShare: () => void;
  onContactClick?: (channel: 'whatsapp' | 'phone') => void;
}> = ({
  item,
  categoryLabel,
  timeAgo,
  specs,
  activeImageIndex,
  onChangeImageIndex,
  currentUserId,
  onClose,
  onOpenLightbox,
  onOpenBusiness,
  onLike,
  onRepost,
  onBookmark,
  onReply,
  onShare,
  onContactClick,
}) => {
  const tierKey: 'vip' | 'pro' | 'basic' =
    item.adTier === 'vip' ? 'vip' : item.adTier === 'pro' ? 'pro' : 'basic';
  const st = TIER_STYLES[tierKey];
  const TierIcon = st.Icon;
  const TitleIcon = getCategoryTitleIcon(item.category, item.name || item.headline || categoryLabel);
  const touchStartX = useRef<number | null>(null);

  const validImages = (Array.isArray(item.images) ? item.images : [])
    .map((s) => (s || '').trim())
    .filter(Boolean);
  const safeImgIdx = validImages.length > 0 ? activeImageIndex % validImages.length : 0;

  const compactTime = formatXTimeAgo(item.createdAt) || timeAgo;
  const cleanedSpecs = cleanCardSpecs(specs);
  const titleText = localizeDeviceTitle(String(item.name || item.headline || categoryLabel).trim());
  const distinctDescription = resolveDistinctBodyText(item, categoryLabel, titleText);
  const hasPhone = Boolean(item.sellerPhone && item.sellerPhone.trim());
  const priceParts = formatMarketPriceParts(item.price, item.currency);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-no-tab-swipe="true"
      dir="rtl"
      className="fixed inset-0 z-[99990] bg-black text-white overflow-y-auto pb-16"
    >
      <div className="sticky top-0 z-20 bg-black/95 backdrop-blur-md border-b border-[#2F3336]/60 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="رجوع"
            className="w-10 h-10 rounded-full bg-[#192227]/90 hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/10 shadow-md cursor-pointer shrink-0"
          >
            <ArrowRight size={19} />
          </button>
          <h2 className="text-[13.5px] font-bold text-white truncate">تفاصيل الإعلان</h2>
        </div>

        <span
          className={`h-5 inline-flex items-center gap-1 px-2 rounded-full ${st.badgeClass} text-[9.5px] font-black leading-none shrink-0`}
        >
          <TierIcon size={10} className="shrink-0" />
          <span>{st.label}</span>
        </span>
      </div>

      <article className="max-w-2xl mx-auto px-4 pt-3">
        <div className="pb-2.5 flex items-center gap-2.5 min-w-0">
          <div
            onClick={() => {
              if (item.businessId && onOpenBusiness) {
                onClose();
                onOpenBusiness(item.businessId);
              }
            }}
            className={`w-10 h-10 rounded-full bg-zinc-900 ${st.avatarBorderClass} overflow-hidden flex items-center justify-center shrink-0 ${st.avatarTextClass} font-bold text-sm ${
              item.businessId ? 'cursor-pointer hover:opacity-85' : ''
            }`}
          >
            {item.sellerAvatar ? (
              <img src={item.sellerAvatar} alt={item.sellerName} className="w-full h-full object-cover" />
            ) : (
              <span>{item.sellerName?.[0] || 'م'}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center flex-nowrap gap-1 min-w-0 overflow-hidden">
              <span
                onClick={() => {
                  if (item.businessId && onOpenBusiness) {
                    onClose();
                    onOpenBusiness(item.businessId);
                  }
                }}
                className={`font-bold text-[#E7E9EA] text-[13.5px] truncate shrink-0 max-w-[150px] sm:max-w-[230px] ${
                  item.businessId ? 'hover:underline cursor-pointer' : ''
                }`}
              >
                {item.sellerName}
              </span>
              <VerifiedBadge
                type={item.badgeType || (item.isVerified ? st.defaultVerified : 'none')}
                size={14}
                className="shrink-0"
              />
              <span className="text-[11.5px] text-[#71767B] truncate min-w-0" dir="ltr">
                @{getHandle(item)}
              </span>
              <span className="text-[#71767B] text-[11px] shrink-0">·</span>
              <span className="text-[#71767B] text-[11px] whitespace-nowrap shrink-0">
                {compactTime}
              </span>
            </div>
          </div>
        </div>

        {validImages.length > 0 && (
          <div className="bg-black">
            <div
              className={`relative bg-black cursor-pointer select-none overflow-hidden rounded-2xl border-[0.5px] ${st.sliderBorderClass}`}
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const diff = touchStartX.current - e.changedTouches[0].clientX;
                if (Math.abs(diff) > 35 && validImages.length > 1) {
                  onChangeImageIndex(
                    diff > 0
                      ? (safeImgIdx + 1) % validImages.length
                      : (safeImgIdx - 1 + validImages.length) % validImages.length
                  );
                }
                touchStartX.current = null;
              }}
              onClick={onOpenLightbox}
            >
              <img
                src={validImages[safeImgIdx]}
                alt={titleText}
                className="w-full h-auto max-h-[420px] object-cover block"
              />
            </div>
            {validImages.length > 1 && (
              <div className="flex justify-center items-center gap-1.5 pt-2">
                {validImages.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onChangeImageIndex(idx)}
                    aria-label={`صورة ${idx + 1}`}
                    className={`h-1 rounded-full transition-all cursor-pointer ${
                      safeImgIdx === idx ? `w-5 ${st.dotActiveClass}` : 'w-1.5 bg-[#2F3336]'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pt-3 flex items-center justify-between gap-3 flex-wrap">
          <h1 className="inline-flex items-center gap-1.5 text-[15.5px] font-bold text-white leading-snug min-w-0">
            <TitleIcon size={16} className={`${st.iconClass} shrink-0`} />
            <span>{titleText}</span>
          </h1>
          {item.price > 0 && (
            <span className="inline-flex items-baseline gap-1.5 font-bold whitespace-nowrap">
              <Banknote size={15} className={`${st.iconClass} shrink-0 self-center`} />
              <span className="text-[14px] text-white">{priceParts.primary}</span>
              <span className={`${st.priceClass} text-[11px] font-medium`}>{priceParts.unit}</span>
            </span>
          )}
        </div>

        {cleanedSpecs.length > 0 && (
          <div className="pt-3 bg-black grid grid-cols-2 gap-x-4 gap-y-1.5">
            {cleanedSpecs.map((r) => {
              const isLong = r.v.length > 20 || (r.k.length + r.v.length) > 28;
              return (
                <div
                  key={r.k}
                  className={`flex items-start gap-1.5 py-0.5 text-[11.5px] min-w-0 ${isLong ? 'col-span-2' : ''}`}
                >
                  <span className="text-[#71767B] shrink-0">{r.k}:</span>
                  <span className={`text-[#E7E9EA] font-medium ${isLong ? 'whitespace-pre-wrap break-words' : 'truncate'}`}>
                    {r.v}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {distinctDescription && (
          <div
            dir="auto"
            className="pt-2.5 bg-black text-[12.5px] leading-[19px] text-[#D6D9DB] whitespace-pre-wrap break-words"
          >
            {distinctDescription}
          </div>
        )}

        {(hasPhone || item.contactUrl || item.businessId) && (
          <div className="pt-3.5 bg-black flex flex-wrap items-center gap-2">
            {hasPhone && (
              <>
                <a
                  href={buildWaUrl(item, categoryLabel)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onContactClick?.('whatsapp')}
                  className="flex-1 min-w-[100px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-full border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium"
                >
                  <MessageCircle size={13.5} />
                  <span>واتساب</span>
                </a>
                <a
                  href={`tel:${item.sellerPhone}`}
                  onClick={() => onContactClick?.('phone')}
                  className="flex-1 min-w-[100px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-full border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium"
                >
                  <Phone size={13.5} />
                  <span>اتصال</span>
                </a>
              </>
            )}
            {item.contactUrl && (
              <a
                href={/^https?:\/\//i.test(item.contactUrl) ? item.contactUrl : `https://${item.contactUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-full border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium"
              >
                <Globe size={13.5} />
                <span>الموقع</span>
              </a>
            )}
            {item.businessId && onOpenBusiness && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBusiness(item.businessId!);
                }}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-full border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium cursor-pointer"
              >
                <User size={13.5} />
                <span>المنشأة</span>
              </button>
            )}
          </div>
        )}

        <div className="mt-4 pt-1 border-t border-b border-[#2F3336]/60 pb-1">
          <XActionBar
            tweet={{
              id: item.id,
              likes: item.likesCount ?? 0,
              likedBy: item.likedBy ?? [],
              reposts: item.repostsCount ?? 0,
              repostedBy: item.repostedBy ?? [],
              replies: item.repliesCount ?? 0,
              views: item.viewsCount ?? 0,
              isBookmarked: item.isBookmarked,
            }}
            currentUserId={currentUserId}
            onReply={onReply}
            onRepost={onRepost}
            onLike={onLike}
            onBookmark={onBookmark}
            onShare={onShare}
          />
        </div>
      </article>
    </div>,
    document.body
  );
};

export const UnifiedMarketLightbox: React.FC<{
  item: PhoneCardData;
  categoryLabel: string;
  activeImageIndex: number;
  onChangeImageIndex: (idx: number) => void;
  onClose: () => void;
  onOpenBusiness?: (businessId: string) => void;
  onContactClick?: (channel: 'whatsapp' | 'phone') => void;
}> = ({
  item,
  categoryLabel,
  activeImageIndex,
  onChangeImageIndex,
  onClose,
  onOpenBusiness,
  onContactClick,
}) => {
  const [showControls, setShowControls] = useState(true);
  const touchStartX = useRef<number | null>(null);

  const validImages = (Array.isArray(item.images) ? item.images : [])
    .map((s) => (s || '').trim())
    .filter(Boolean);

  useEffect(() => {
    setShowControls(true);
    const t = window.setTimeout(() => setShowControls(false), 2200);
    return () => window.clearTimeout(t);
  }, [item.id]);

  if (validImages.length === 0 || typeof document === 'undefined') return null;

  const safeIdx = activeImageIndex % validImages.length;

  return createPortal(
    <div
      data-no-tab-swipe="true"
      dir="rtl"
      className="fixed inset-0 z-[999999] bg-black flex flex-col justify-between select-none overflow-hidden"
      onClick={() => setShowControls((v) => !v)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const diff = touchStartX.current - e.changedTouches[0].clientX;
        if (Math.abs(diff) > 35 && validImages.length > 1) {
          onChangeImageIndex(
            diff > 0
              ? (safeIdx + 1) % validImages.length
              : (safeIdx - 1 + validImages.length) % validImages.length
          );
        }
        touchStartX.current = null;
      }}
    >
      <div
        className={`w-full pt-4 pb-2 px-4 flex items-center justify-between z-50 transition-opacity duration-200 ${
          showControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="رجوع"
          className="w-11 h-11 rounded-full bg-[#192227]/90 hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/10 shadow-md cursor-pointer"
        >
          <ArrowRight size={20} />
        </button>
        {validImages.length > 1 && (
          <span className="px-3 py-1.5 rounded-full bg-[#192227]/90 text-white text-xs font-mono border border-white/10">
            {safeIdx + 1} / {validImages.length}
          </span>
        )}
      </div>

      <div className="flex-1 flex items-center justify-center px-0 py-0">
        <img src={validImages[safeIdx]} alt={item.name} className="w-full max-h-[92vh] object-contain" />
      </div>

      <div
        className={`w-full px-4 pt-6 pb-5 flex flex-col gap-3 z-50 transition-opacity duration-200 ${
          showControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          background:
            'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.8) 70%, rgba(0,0,0,0) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {validImages.length > 1 && (
          <div className="flex justify-center items-center gap-1.5">
            {validImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onChangeImageIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  safeIdx === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/30'
                }`}
              />
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div
            className={`flex items-center gap-2.5 min-w-0 ${item.businessId ? 'cursor-pointer' : ''}`}
            onClick={() => {
              if (item.businessId && onOpenBusiness) {
                onClose();
                onOpenBusiness(item.businessId);
              }
            }}
          >
            <div className="w-10 h-10 rounded-full bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0 text-white font-bold text-sm">
              {item.sellerAvatar ? (
                <img src={item.sellerAvatar} alt={item.sellerName} className="w-full h-full object-cover" />
              ) : (
                <span>{item.sellerName?.[0] || 'م'}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-white font-bold text-[14px] truncate">{item.sellerName}</span>
                <VerifiedBadge
                  type={item.badgeType || (item.isVerified ? 'gold' : 'none')}
                  size={13.5}
                  className="shrink-0"
                />
              </div>
              <div className="text-[#71767B] text-[12px] truncate">
                {item.name}
                {item.price > 0 ? ` · ${item.price.toLocaleString()} ${getCurrencyUnitWord(item.currency)}` : ''}
              </div>
            </div>
          </div>

          {item.sellerPhone && (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={buildWaUrl(item, categoryLabel)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onContactClick?.('whatsapp')}
                className="px-3.5 py-2 rounded-full bg-[#192227] hover:bg-[#202b32] text-white border border-white/10 text-xs font-bold flex items-center gap-1.5"
              >
                <MessageCircle size={14} />
                <span>واتساب</span>
              </a>
              <a
                href={`tel:${item.sellerPhone}`}
                onClick={() => onContactClick?.('phone')}
                className="px-3.5 py-2 rounded-full bg-[#192227] hover:bg-[#202b32] text-white border border-white/10 text-xs font-bold flex items-center gap-1.5"
              >
                <Phone size={14} />
                <span>اتصال</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
