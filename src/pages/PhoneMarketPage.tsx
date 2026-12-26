import React, { useState, useMemo, useRef, useEffect } from 'react';
import { XSpinner } from '../components/ui/LoadingSpinner';
import {
  Smartphone, Phone, MessageCircle, ArrowRight, Plus, X,
  Upload, Trash2, User, Camera, MoreHorizontal, Globe, Megaphone, Lock
} from 'lucide-react';
import { XActionBar } from '../components/feed/XActionBar';
import { AdBanner } from '../components/common/AdBanner';
import { MarketSponsorSlot } from '../components/ads/MarketSponsorSlot';
import { AdSubscriptionWizardModal } from '../components/ads/AdSubscriptionWizardModal';
import {
  adSubscriptionsService,
  AdProductType,
  AdSubscriptionOrder,
} from '../services/adSubscriptionsService';
import { YRSelect, YRSelectOption } from '../components/common/YRSelect';
import {
  XSearchFilterBar, XFilterModal, YEMEN_GOV_FILTER_OPTIONS,
  XToast, XToastState, toArabicMarketError, toWaLink
} from '../components/common/XMarketUI';
import { UserProfile } from '../types/auth';
import { getMyBusinessPage, BusinessPageRecord } from '../services/businessPageService';
import { uploadSocialImage } from '../services/socialService';
import { VerifiedBadge, BadgeType } from '../components/common/VerifiedBadge';
import { supabase } from '../lib/supabase';
import {
  PhonePostTier,
  PhoneVipCarousel,
  PhoneProAdCard,
  PhoneBasicAdCard,
  UnifiedMarketAdDetail,
  UnifiedMarketLightbox,
  buildPhoneWaText,
  formatXTimeAgo,
} from '../components/phones/PhoneTierCards';
import { trackMarketEvent } from '../services/marketIntelligenceTracker';
import { getUserBookmarkedPostIds, toggleBookmarkItem } from '../services/bookmarksService';
import { fetchTabFormSchema, fetchTabListings, createTabSpecializedListing, type TabFormField } from '../services/communityTabsAdminService';
import { resolveAdminFieldConfig, getAdminExtraFields } from '../utils/marketDynamicSchema';
import { RealViewObserver } from '../components/common/RealViewObserver';

export type PhoneCategory = 'phones' | 'tablets' | 'laptops' | 'accessories' | 'maintenance' | 'sim_services';

export interface PhoneDeviceItem {
  id: string;
  name: string;
  brand: string;
  modelDetails?: string;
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
  contactUrl?: string;
  sellerName: string;
  sellerPhone: string;
  isVerified: boolean;
  images: string[];
  category: PhoneCategory;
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
  viewsCount?: number;
  expiresAt?: string;
  likesCount?: number;
  repostsCount?: number;
  repliesCount?: number;
  likedBy?: string[];
  repostedBy?: string[];
  defects?: string;
  screenSize?: string;
  gpu?: string;
  isBookmarked?: boolean;
  customSpecs?: { k: string; v: string }[];
}

const PHONES_STORAGE_KEY = 'yr_phone_market_items_v2';

const CATEGORY_LABEL_MAP: Record<PhoneCategory, string> = {
  phones: 'هاتف',
  tablets: 'آيباد',
  laptops: 'لابتوب',
  accessories: 'إكسسوار',
  maintenance: 'صيانة',
  sim_services: 'شريحة وخدمة',
};

const YEMEN_GOVERNORATES = [
  'صنعاء', 'عدن', 'تعز', 'حضرموت', 'إب', 'الحديدة', 'ذمار', 'مأرب',
  'عمران', 'حجة', 'صعدة', 'البيضاء', 'لحج', 'أبين', 'شبوة',
  'المهرة', 'الضالع', 'المحويت', 'ريمة', 'الجوف', 'سقطرى',
];

const PHONE_BRANDS = [
  { id: 'Apple', label: 'آبل (Apple)' },
  { id: 'Samsung', label: 'سامسونج (Samsung)' },
  { id: 'Xiaomi', label: 'شاومي (Xiaomi)' },
  { id: 'Huawei', label: 'هواوي (Huawei)' },
  { id: 'Honor', label: 'هونر (Honor)' },
  { id: 'Oppo', label: 'أوبو (Oppo)' },
  { id: 'Realme', label: 'ريلمي (Realme)' },
  { id: 'Vivo', label: 'فيفو (Vivo)' },
  { id: 'OnePlus', label: 'ون بلس (OnePlus)' },
  { id: 'Google', label: 'جوجل بكسل (Google Pixel)' },
  { id: 'Tecno', label: 'تكنو (Tecno)' },
  { id: 'Infinix', label: 'إنفنكس (Infinix)' },
  { id: 'Nokia', label: 'نوكيا (Nokia)' },
  { id: 'Motorola', label: 'موتورولا (Motorola)' },
  { id: 'Nothing', label: 'ناثينج (Nothing)' },
];

const COMPUTER_BRANDS = [
  { id: 'MacBook', label: 'ماك بوك / آي ماك (Apple Mac)' },
  { id: 'HP', label: 'إتش بي (HP)' },
  { id: 'Dell', label: 'ديل (Dell)' },
  { id: 'Lenovo', label: 'لينوفو (Lenovo)' },
  { id: 'Asus', label: 'أسوس (Asus)' },
  { id: 'Acer', label: 'أيسر (Acer)' },
  { id: 'MSI', label: 'إم إس آي (MSI)' },
  { id: 'Microsoft', label: 'مايكروسوفت سيرفس (Surface)' },
];

const EXTRA_BRANDS = [
  { id: 'Anker', label: 'أنكر (Anker)' },
  { id: 'JBL', label: 'جي بي إل (JBL)' },
  { id: 'YemenMobile', label: 'يمن موبايل (Yemen Mobile)' },
  { id: 'Sabafon', label: 'سبأفون (Sabafon)' },
  { id: 'YOU', label: 'يو (YOU)' },
  { id: 'Other', label: 'متنوع / عام' },
];

const MODELS_BY_CATEGORY_BRAND: Record<string, Record<string, string[]>> = {
  phones: {
    Apple: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16 Plus', 'iPhone 16', 'iPhone 15 Pro Max', 'iPhone 15 Pro', 'iPhone 15', 'iPhone 14 Pro Max', 'iPhone 14 Pro', 'iPhone 14', 'iPhone 13 Pro Max', 'iPhone 13 Pro', 'iPhone 13', 'iPhone 12 Pro Max', 'iPhone 12', 'iPhone 11 Pro Max', 'iPhone 11'],
    Samsung: ['Galaxy S25 Ultra', 'Galaxy S24 Ultra', 'Galaxy S24+', 'Galaxy S24', 'Galaxy S23 Ultra', 'Galaxy S23', 'Galaxy S22 Ultra', 'Galaxy Z Fold 6', 'Galaxy Z Flip 6', 'Galaxy A55 5G', 'Galaxy A35 5G', 'Galaxy A25', 'Galaxy A15'],
    Xiaomi: ['Xiaomi 14 Ultra', 'Xiaomi 14 Pro', 'Xiaomi 14', 'Xiaomi 13T Pro', 'Redmi Note 14 Pro+', 'Redmi Note 13 Pro+', 'Redmi Note 13 Pro', 'Redmi Note 13', 'Poco X6 Pro', 'Poco F6 Pro'],
    Huawei: ['Pura 70 Ultra', 'Pura 70 Pro', 'Mate 60 Pro', 'Nova 12s', 'Nova 11 Pro'],
    Honor: ['Honor Magic 6 Pro', 'Honor 200 Pro', 'Honor 90', 'Honor X9b', 'Honor X8b'],
    Oppo: ['Oppo Find X7 Ultra', 'Oppo Reno 12 Pro', 'Oppo Reno 11', 'Oppo A79'],
    Realme: ['Realme GT 6', 'Realme 12 Pro+', 'Realme C67'],
    Vivo: ['Vivo X100 Pro', 'Vivo V30 Pro', 'Vivo Y36'],
    OnePlus: ['OnePlus 13', 'OnePlus 12', 'OnePlus 11', 'OnePlus Nord 4'],
    Google: ['Pixel 9 Pro XL', 'Pixel 9 Pro', 'Pixel 8 Pro', 'Pixel 8', 'Pixel 7 Pro'],
    Tecno: ['Tecno Camon 30 Pro', 'Tecno Spark 20 Pro+', 'Tecno Pova 6 Pro'],
    Infinix: ['Infinix Note 40 Pro', 'Infinix Zero 30', 'Infinix Hot 40 Pro'],
    Nokia: ['Nokia XR21', 'Nokia G42', 'Nokia C32'],
    Motorola: ['Motorola Edge 50 Ultra', 'Motorola Razr 50 Ultra'],
    Nothing: ['Nothing Phone (2)', 'Nothing Phone (2a)'],
  },
  tablets: {
    Apple: ['iPad Pro M4 (13 بوصة)', 'iPad Pro M4 (11 بوصة)', 'iPad Pro M2', 'iPad Air M2', 'iPad Air M1', 'iPad 10th Gen', 'iPad mini 6'],
    Samsung: ['Galaxy Tab S9 Ultra', 'Galaxy Tab S9+', 'Galaxy Tab S9', 'Galaxy Tab S9 FE', 'Galaxy Tab A9+'],
    Xiaomi: ['Xiaomi Pad 6S Pro', 'Xiaomi Pad 6', 'Redmi Pad Pro', 'Redmi Pad SE'],
    Huawei: ['MatePad Pro 13.2', 'MatePad 11.5S', 'MatePad SE'],
    Honor: ['Honor Pad 9', 'Honor Pad X9'],
  },
  laptops: {
    MacBook: ['MacBook Pro M4', 'MacBook Pro M3 Max', 'MacBook Pro M2', 'MacBook Air M3', 'MacBook Air M2', 'MacBook Air M1', 'iMac M3'],
    HP: ['HP Spectre x360', 'HP Envy 16', 'HP Victus Gaming', 'HP Pavilion 15', 'HP EliteBook 840', 'HP ProBook 450'],
    Dell: ['Dell XPS 15', 'Dell XPS 13', 'Dell Inspiron 15', 'Dell Latitude 7440', 'Dell G15 Gaming'],
    Lenovo: ['ThinkPad X1 Carbon', 'ThinkPad T14', 'Lenovo Legion 5 Pro', 'Lenovo IdeaPad Slim 5', 'Lenovo Yoga 7'],
    Asus: ['ASUS ROG Strix G16', 'ASUS TUF Gaming A15', 'ASUS Zenbook 14', 'ASUS Vivobook 16'],
    Acer: ['Acer Nitro 5', 'Acer Predator Helios', 'Acer Aspire 5'],
    MSI: ['MSI Raider GE78', 'MSI Katana 15', 'MSI Modern 15'],
    Microsoft: ['Surface Pro 11', 'Surface Laptop 6', 'Surface Pro 9'],
  },
  accessories: {
    Apple: ['سماعة AirPods Pro 2', 'ساعة Apple Watch Ultra 2', 'ساعة Apple Watch Series 10', 'شاحن Apple الأصلي 20W', 'قلم Apple Pencil Pro', 'غطاء MagSafe الأصلي'],
    Samsung: ['سماعة Galaxy Buds 3 Pro', 'ساعة Galaxy Watch Ultra', 'ساعة Galaxy Watch 7', 'شاحن سامسونج الأصلي 45W', 'شاحن سامسونج 25W'],
    Anker: ['شاحن أنكر 65W GaN سريع', 'باور بانك أنكر 20000mAh', 'باور بانك أنكر MagGo لاسلكي', 'كيبل أنكر أصلي PowerLine', 'سماعة Soundcore Liberty 4'],
    JBL: ['سماعة JBL Charge 5', 'سماعة JBL Flip 6', 'سماعة JBL Tune 770NC'],
    Other: ['شاحن سريع أصلي', 'باور بانك 10000/20000mAh', 'سماعة بلوتوث لاسلكية', 'كفر حماية ضد الصدمات', 'لاصق حماية شاشة نانو', 'حامل هاتف للسيارة'],
  },
  maintenance: {
    Apple: ['تغيير شاشة أصلية آيفون', 'تغيير بطارية أصلية آيفون', 'برمجة وفك آيكلاود / شبكات', 'صيانة بورد وآيسيات آيفون', 'تبديل قاعدة شحن آيفون'],
    Samsung: ['تغيير شاشة أصلية سامسونج', 'تغيير بطارية أصلية سامسونج', 'فك شفرات وتفعيل CDMA / 4G', 'تحديث سوفتوير وإصلاح النظام', 'صيانة بورد سامسونج'],
    Other: ['صيانة شاشات أصلية', 'صيانة بورد وآيسيات شاملة', 'برمجة وفك شفرات جميع الأجهزة', 'تغيير بطاريات أصلية بالضمان', 'تنظيف وإصلاح مداخل الشحن'],
  },
  sim_services: {
    YemenMobile: ['شريحة يمن موبايل 4G (جديدة)', 'تفعيل شريحة eSIM يمن موبايل', 'برمجة أرقام يمن موبايل CDMA', 'باقة إنترنت وتفعيل 4G'],
    Sabafon: ['شريحة سبأفون 4G (جديدة)', 'شريحة eSIM سبأفون', 'رقم مميز سبأفون'],
    YOU: ['شريحة YOU 4G (جديدة)', 'شريحة eSIM YOU', 'رقم مميز YOU'],
    Other: ['تفعيل شريحة eSIM لجميع الشبكات', 'فك شفرات وتفعيل شرائح دولية', 'خدمات نقل وتبديل الشرائح'],
  },
};

const STORAGE_OPTIONS: YRSelectOption[] = [
  { value: '16 جيجا', label: '16 جيجا' },
  { value: '32 جيجا', label: '32 جيجا' },
  { value: '64 جيجا', label: '64 جيجا' },
  { value: '128 جيجا', label: '128 جيجا' },
  { value: '256 جيجا', label: '256 جيجا' },
  { value: '512 جيجا', label: '512 جيجا' },
  { value: '1 تيرا', label: '1 تيرا' },
  { value: '2 تيرا', label: '2 تيرا' },
];

const RAM_OPTIONS: YRSelectOption[] = [
  { value: '4 جيجا', label: '4 جيجا' },
  { value: '6 جيجا', label: '6 جيجا' },
  { value: '8 جيجا', label: '8 جيجا' },
  { value: '12 جيجا', label: '12 جيجا' },
  { value: '16 جيجا', label: '16 جيجا' },
  { value: '24 جيجا', label: '24 جيجا' },
  { value: '32 جيجا', label: '32 جيجا' },
];

const APPLE_PROCESSORS: YRSelectOption[] = [
  { value: 'معالج آبل A18 برو', label: 'معالج آبل A18 برو' },
  { value: 'معالج آبل A17 برو', label: 'معالج آبل A17 برو' },
  { value: 'معالج آبل A16', label: 'معالج آبل A16' },
  { value: 'معالج آبل A15', label: 'معالج آبل A15' },
  { value: 'معالج آبل سلسلة M', label: 'معالج آبل سلسلة M' },
];

const LAPTOP_PROCESSORS: YRSelectOption[] = [
  { value: 'إنتل كور i9', label: 'إنتل كور i9' },
  { value: 'إنتل كور i7', label: 'إنتل كور i7' },
  { value: 'إنتل كور i5', label: 'إنتل كور i5' },
  { value: 'إنتل كور i3', label: 'إنتل كور i3' },
  { value: 'أيه إم دي رايزن 9', label: 'أيه إم دي رايزن 9' },
  { value: 'أيه إم دي رايزن 7', label: 'أيه إم دي رايزن 7' },
  { value: 'أيه إم دي رايزن 5', label: 'أيه إم دي رايزن 5' },
  { value: 'معالج آبل M4', label: 'معالج آبل M4' },
  { value: 'معالج آبل M3', label: 'معالج آبل M3' },
  { value: 'معالج آبل M2', label: 'معالج آبل M2' },
  { value: 'معالج آبل M1', label: 'معالج آبل M1' },
];

const SCREEN_SIZE_OPTIONS: YRSelectOption[] = [
  { value: '11 بوصة', label: '11 بوصة' },
  { value: '13 بوصة', label: '13 بوصة' },
  { value: '14 بوصة', label: '14 بوصة' },
  { value: '15.6 بوصة', label: '15.6 بوصة' },
  { value: '16 بوصة', label: '16 بوصة' },
  { value: '17 بوصة', label: '17 بوصة' },
];

const GPU_OPTIONS: YRSelectOption[] = [
  { value: 'مدمج', label: 'كرت شاشة مدمج' },
  { value: 'نفيديا RTX', label: 'نفيديا RTX' },
  { value: 'نفيديا GTX', label: 'نفيديا GTX' },
  { value: 'أيه إم دي راديون', label: 'أيه إم دي راديون' },
];

const ANDROID_PC_PROCESSORS: YRSelectOption[] = [
  { value: 'سناب دراجون 8 إيليت', label: 'سناب دراجون 8 إيليت' },
  { value: 'سناب دراجون 8 الجيل 3', label: 'سناب دراجون 8 الجيل 3' },
  { value: 'سناب دراجون 8 الجيل 2', label: 'سناب دراجون 8 الجيل 2' },
  { value: 'سناب دراجون الفئة المتوسطة', label: 'سناب دراجون الفئة المتوسطة' },
  { value: 'ميدياتيك دايمنستي', label: 'ميدياتيك دايمنستي' },
  { value: 'ميدياتيك هيليو', label: 'ميدياتيك هيليو' },
  { value: 'سامسونج إكسينوس', label: 'سامسونج إكسينوس' },
  { value: 'جوجل تنسور', label: 'جوجل تنسور' },
  { value: 'هواوي كيرين', label: 'هواوي كيرين' },
  { value: 'إنتل كور', label: 'إنتل كور' },
  { value: 'أيه إم دي رايزن', label: 'أيه إم دي رايزن' },
];

const PROCESSOR_OPTIONS: YRSelectOption[] = [...APPLE_PROCESSORS, ...ANDROID_PC_PROCESSORS];

function getProcessorsForBrand(brand: string): YRSelectOption[] {
  if (brand === 'Apple' || brand === 'MacBook' || brand === 'آبل') return APPLE_PROCESSORS;
  if (brand && brand !== 'Other') return ANDROID_PC_PROCESSORS;
  return PROCESSOR_OPTIONS;
}

const SIM_OPTIONS: YRSelectOption[] = [
  { value: 'شريحة واحدة', label: 'شريحة واحدة' },
  { value: 'شريحتان', label: 'شريحتان' },
  { value: 'شريحة إلكترونية', label: 'شريحة إلكترونية' },
  { value: 'شريحة + شريحة إلكترونية', label: 'شريحة + شريحة إلكترونية' },
  { value: 'يمن موبايل', label: 'يمن موبايل' },
  { value: 'شريحتان + يمن موبايل', label: 'شريحتان + يمن موبايل' },
  { value: 'جميع الشبكات', label: 'جميع الشبكات' },
  { value: 'واي فاي فقط', label: 'واي فاي فقط' },
];

const DEFECTS_OPTIONS: YRSelectOption[] = [
  { value: 'سليم بدون أي عيوب', label: 'سليم بدون أي عيوب' },
  { value: 'كسر بسيط بالشاشة', label: 'كسر بسيط بالشاشة' },
  { value: 'خدوش خفيفة بالهيكل', label: 'خدوش خفيفة بالهيكل' },
  { value: 'البطارية تخلص بسرعة', label: 'البطارية تخلص بسرعة' },
  { value: 'القلم غير موجود', label: 'القلم غير موجود' },
  { value: 'تم تغيير الشاشة', label: 'تم تغيير الشاشة' },
  { value: 'تم تغيير البطارية', label: 'تم تغيير البطارية' },
  { value: 'البصمة لا تعمل', label: 'البصمة لا تعمل' },
  { value: 'الشبكة / الواي فاي فيه ملاحظة', label: 'الشبكة / الواي فاي فيه ملاحظة' },
];

const CONDITION_OPTIONS: YRSelectOption[] = [
  { value: 'جديد', label: 'جديد' },
  { value: 'مستعمل', label: 'مستعمل' },
  { value: 'مجدد', label: 'مجدد' },
];

const COLOR_OPTIONS: YRSelectOption[] = [
  { value: 'تيتانيوم طبيعي', label: 'تيتانيوم طبيعي' },
  { value: 'أسود', label: 'أسود' },
  { value: 'أبيض', label: 'أبيض' },
  { value: 'فضي', label: 'فضي' },
  { value: 'رمادي', label: 'رمادي' },
  { value: 'ذهبي', label: 'ذهبي' },
  { value: 'أزرق', label: 'أزرق' },
  { value: 'أخضر', label: 'أخضر' },
  { value: 'بنفسجي', label: 'بنفسجي' },
  { value: 'أحمر', label: 'أحمر' },
  { value: 'برونزي', label: 'برونزي' },
];

const DELIVERY_OPTIONS: YRSelectOption[] = [
  { value: 'متوفر', label: 'متوفر' },
  { value: 'غير متوفر', label: 'غير متوفر' },
];

const NEGOTIABLE_OPTIONS: YRSelectOption[] = [
  { value: 'نعم', label: 'نعم (قابل للتفاوض)' },
  { value: 'لا', label: 'لا (سعر نهائي)' },
];

function formatPhoneTimeAgo(dateStr: string): string {
  return formatXTimeAgo(dateStr) || 'الآن';
}

function getDefaultHandle(phone: PhoneDeviceItem): string {
  if (phone.sellerUsername) return phone.sellerUsername.replace(/^@+/, '');
  const map: Record<string, string> = {
    'ph-1': 'gulf_smart',
    'ph-2': 'samsung_aden',
    'ph-3': 'phone_zone',
    'ph-4': 'mukalla_phone',
    'ph-5': 'alasriya_acc',
  };
  return map[phone.id] || phone.brand.toLowerCase();
}

function getBrandsForCategory(cat: PhoneCategory): YRSelectOption[] {
  if (cat === 'phones') return PHONE_BRANDS.map((b) => ({ value: b.id, label: b.label }));
  if (cat === 'tablets') {
    return [
      ...PHONE_BRANDS.filter((b) => ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Honor', 'Lenovo'].includes(b.id)).map((b) => ({ value: b.id, label: b.label })),
      { value: 'Other', label: 'أخرى' },
    ];
  }
  if (cat === 'laptops') return COMPUTER_BRANDS.map((b) => ({ value: b.id, label: b.label }));
  if (cat === 'accessories') {
    return [
      { value: 'Apple', label: 'آبل (Apple)' },
      { value: 'Samsung', label: 'سامسونج (Samsung)' },
      { value: 'Anker', label: 'أنكر (Anker)' },
      { value: 'JBL', label: 'جي بي إل (JBL)' },
      { value: 'Other', label: 'متنوع / عام' },
    ];
  }
  if (cat === 'maintenance') {
    return [
      { value: 'Apple', label: 'آبل (Apple)' },
      { value: 'Samsung', label: 'سامسونج (Samsung)' },
      { value: 'Other', label: 'جميع الأجهزة والشركات' },
    ];
  }
  return [
    { value: 'YemenMobile', label: 'يمن موبايل (Yemen Mobile)' },
    { value: 'Sabafon', label: 'سبأفون (Sabafon)' },
    { value: 'YOU', label: 'يو (YOU)' },
    { value: 'Other', label: 'خدمات شرائح عامة' },
  ];
}

function getModelsFor(cat: PhoneCategory, brand: string): YRSelectOption[] {
  const catMap = MODELS_BY_CATEGORY_BRAND[cat] || {};
  const list = catMap[brand] || catMap['Other'] || Object.values(catMap)[0] || ['موديل قياسي'];
  return list.map((m) => ({ value: m, label: m }));
}

const DUMMY_PHONE_IDS = new Set(['ph-1', 'ph-2', 'ph-3', 'ph-4', 'ph-5']);
const INITIAL_PHONES: PhoneDeviceItem[] = [];


export const PhoneMarketPage: React.FC<{ onNavigate: (path: string) => void; embedded?: boolean }> = ({ onNavigate, embedded = false }) => {
  const [activeTab, setActiveTab] = useState<'all' | PhoneCategory>('all');
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [selectedCondition, setSelectedCondition] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedStorage, setSelectedStorage] = useState<string>('all');
  const [selectedNegotiable, setSelectedNegotiable] = useState<string>('all');
  const fmtAmt = (v: string) => {
    const d = v.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '';
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [slot1AdId, setSlot1AdId] = useState<string | null | undefined>(undefined);
  const [visibleCount, setVisibleCount] = useState(12);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (!embedded) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [embedded]);

  const activeFiltersCount =
    (activeTab !== 'all' ? 1 : 0) +
    (selectedBrand !== 'all' ? 1 : 0) +
    (selectedCondition !== 'all' ? 1 : 0) +
    (selectedStorage !== 'all' ? 1 : 0) +
    (selectedNegotiable !== 'all' ? 1 : 0) +
    (selectedCity !== 'all' ? 1 : 0);

  const resetFilters = () => {
    setActiveTab('all');
    setSelectedBrand('all');
    setSelectedCondition('all');
    setSelectedStorage('all');
    setSelectedNegotiable('all');
    setSelectedCity('all');
  };

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myBusinessPage, setMyBusinessPage] = useState<BusinessPageRecord | null>(null);
  const [isSubmittingPhone, setIsSubmittingPhone] = useState(false);
  const [loadingCloudPhones, setLoadingCloudPhones] = useState(true);

  const [phonesList, setPhonesList] = useState<PhoneDeviceItem[]>(() => {
    try {
      const saved = localStorage.getItem(PHONES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((item: any) => item && !DUMMY_PHONE_IDS.has(item.id) && Boolean(item.isCloudPhoneAd));
          if (cleaned.length !== parsed.length) {
            localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(cleaned));
          }
          return cleaned;
        }
      }
    } catch {}
    return [];
  });

  const [selectedPhone, setSelectedPhone] = useState<PhoneDeviceItem | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  useEffect(() => {
    if (selectedPhone || isLightboxOpen) {
      document.body.dataset.yrDetailOpen = '1';
    } else {
      document.body.dataset.yrDetailOpen = '0';
    }
    return () => { document.body.dataset.yrDetailOpen = '0'; };
  }, [selectedPhone, isLightboxOpen]);
  const [toastMessage, setToastMessage] = useState<XToastState | null>(null);
  const showToast = (text: string, type: 'success' | 'error' = 'success', ms = 3500) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), ms);
  };

  // نافذة إضافة إعلان: جميع الحقول قوائم منسدلة باستثناء السعر بالريال اليمني
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [composeKind, setComposeKind] = useState<'free' | 'paid'>('free');
  const [selectedAdTier, setSelectedAdTier] = useState<PhonePostTier>('basic');
  const [freeTweetText, setFreeTweetText] = useState('');
  const [freeOptionalPrice, setFreeOptionalPrice] = useState('');
  const [freeShowOptionalSpecs, setFreeShowOptionalSpecs] = useState(false);
  const [adHeadline, setAdHeadline] = useState('');
  const [adHighlightsText, setAdHighlightsText] = useState('');
  const [adCtaLabel, setAdCtaLabel] = useState('تواصل معنا');
  const [accountPlanKey, setAccountPlanKey] = useState<'regular' | 'vip' | 'vip_pro'>('regular');
  const [isAdWizardOpen, setIsAdWizardOpen] = useState(false);
  const [adWizardInitialType, setAdWizardInitialType] = useState<AdProductType | null>('phone_feed');
  const [activePhoneAdOrders, setActivePhoneAdOrders] = useState<AdSubscriptionOrder[]>([]);
  const [highlightPost, setHighlightPost] = useState(false);
  const [isSubscriptionExpired, setIsSubscriptionExpired] = useState(false);
  const [subscriptionEndDate, setSubscriptionEndDate] = useState<string | null>(null);
  const [activeTweetMenuId, setActiveTweetMenuId] = useState<string | null>(null);
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerPhoneTouched, setSellerPhoneTouched] = useState(false);
  const normalizeYemenPhone = (val: string) =>
    val.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 9);
  const [adLocationOrSite, setAdLocationOrSite] = useState('');
  const isValidYemenPhone = (val: string) => /^(73|71|77|78)\d{7}$/.test(val);
  const [phoneTabSchema, setPhoneTabSchema] = useState<TabFormField[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('yr_phone_bookmarked_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [phoneCategory, setPhoneCategory] = useState<PhoneCategory | ''>('');
  const [phoneBrand, setPhoneBrand] = useState<string>('');
  const [phoneModel, setPhoneModel] = useState<string>('');
  const [phoneStorage, setPhoneStorage] = useState<string>('');
  const [phoneRam, setPhoneRam] = useState<string>('');
  const [phoneProcessor, setPhoneProcessor] = useState<string>('');
  const [phoneSim, setPhoneSim] = useState<string>('');
  const [phoneCondition, setPhoneCondition] = useState<string>('');
  const [phoneDefects, setPhoneDefects] = useState<string>('');
  const [phoneColor, setPhoneColor] = useState<string>('');
  const [phoneDelivery, setPhoneDelivery] = useState<string>('');
  const [phonePrice, setPhonePrice] = useState<string>('');
  const [phoneCurrency, setPhoneCurrency] = useState<'YER' | 'USD' | 'SAR'>('YER');
  const [phoneScreenSize, setPhoneScreenSize] = useState<string>('');
  const [phoneGpu, setPhoneGpu] = useState<string>('');
  const [phoneNegotiable, setPhoneNegotiable] = useState<string>('');
  const [phoneCity, setPhoneCity] = useState<string>('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    Promise.allSettled([
      adSubscriptionsService.getActivePhoneAdPosts(),
      fetchTabListings('phones'),
    ])
      .then(([paidRes, tabRes]) => {
        const cloudPosts = paidRes.status === 'fulfilled' ? paidRes.value || [] : [];
        const tabRows = tabRes.status === 'fulfilled' ? tabRes.value || [] : [];

        let savedLikedIds: string[] = [];
        let savedPaidCounts: Record<string, number> = {};
        try {
          const rawLiked = localStorage.getItem('yr_phone_liked_ids');
          if (rawLiked) savedLikedIds = JSON.parse(rawLiked) || [];
          const rawPaidCounts = localStorage.getItem('yr_phone_paid_likes_counts');
          if (rawPaidCounts) savedPaidCounts = JSON.parse(rawPaidCounts) || {};
        } catch {}

        const mappedPaid = cloudPosts
          .map((cp) => ({
            ...(cp.item_payload || {}),
            id: cp.id,
            adTier: cp.ad_tier || cp.item_payload?.adTier || 'basic',
            createdAt: cp.created_at || cp.item_payload?.createdAt || new Date().toISOString(),
            expiresAt: cp.ends_at,
            viewsCount: Number(cp.views_count || 0),
            likesCount: Math.max(Number(cp.item_payload?.likesCount || 0), Number(savedPaidCounts[cp.id] || 0)),
            likedBy: savedLikedIds.includes(cp.id) ? [activeAuthorKey || 'guest'] : [],
            isCloudPhoneAd: true,
          }))
          .filter((x: any) => Boolean(x && x.name)) as unknown as PhoneDeviceItem[];

        const mappedTabs = tabRows
          .map((r: any) => {
            const fv = r.field_values && typeof r.field_values === 'object' ? r.field_values : {};
            const basePayload = fv.phonePayload && typeof fv.phonePayload === 'object' ? fv.phonePayload : {};
            return {
              ...basePayload,
              id: r.id,
              name: r.title || basePayload.name || 'منشور',
              price: Number(r.price ?? basePayload.price ?? 0),
              currency: r.currency || basePayload.currency || 'YER',
              city: r.city || basePayload.city || '',
              images: Array.isArray(r.images) ? r.images : basePayload.images || [],
              description: r.description ?? basePayload.description ?? '',
              sellerName: fv.sellerName || basePayload.sellerName || 'معلن',
              sellerUsername: fv.sellerUsername || basePayload.sellerUsername || 'seller',
              sellerAvatar: fv.sellerAvatar || basePayload.sellerAvatar || '',
              sellerPhone: r.phone || basePayload.sellerPhone || '',
              badgeType: fv.badgeType || basePayload.badgeType || 'none',
              isVerified: Boolean(fv.isVerified ?? basePayload.isVerified),
              businessId: r.business_id || basePayload.businessId,
              authorId: r.user_id || basePayload.authorId || 'cloud',
              adTier: fv.adTier || r.ad_tier || 'free',
              viewsCount: Number(r.views_count || 0),
              likesCount: Number(r.likes_count || 0),
              likedBy: savedLikedIds.includes(r.id) ? [activeAuthorKey || 'guest'] : [],
              createdAt: r.created_at || new Date().toISOString(),
              isCloudPhoneAd: true,
              isCloudTabListing: true,
            };
          })
          .filter((x: any) => Boolean(x && x.name)) as unknown as PhoneDeviceItem[];

        const mergedCloud = [...mappedPaid, ...mappedTabs].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        setPhonesList(() => {
          const next = [...mergedCloud];
          try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(next)); } catch {}
          return next;
        });
      })
      .catch(() => {})
      .finally(() => setLoadingCloudPhones(false));
  }, []);

  useEffect(() => {
    let active = true;
    const loadIdentity = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const uid = session?.user?.id || '';
        if (!active) return;
        setCurrentUserId(uid);

        if (!uid) {
          setProfile(null);
          setMyBusinessPage(null);
          setAccountPlanKey('regular');
          setIsSubscriptionExpired(false);
          setSubscriptionEndDate(null);
          setActivePhoneAdOrders([]);
          return;
        }

        const [{ data: profData }, biz, { data: latestSub }] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
          getMyBusinessPage(uid),
          supabase
            .from('subscriptions')
            .select('id, status, end_date, plan:subscription_plans(name, badge_type)')
            .eq('user_id', uid)
            .in('status', ['ACTIVE', 'EXPIRED'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (!active) return;
        if (profData) {
          const p = profData as UserProfile;
          setProfile(p);
          setSellerName((prev) => prev || p.full_name || '');
          if (p.phone) setSellerPhone((prev) => prev || normalizeYemenPhone(p.phone!.replace(/^(\+?967)/, '')));
        }
        if (biz) {
          getUserBookmarkedPostIds(uid).then((setIds) => {
          if (!active) return;
          const arr = Array.from(setIds);
          setBookmarkedIds(arr);
          try { localStorage.setItem('yr_phone_bookmarked_ids', JSON.stringify(arr)); } catch {}
        }).catch(() => {});
        setMyBusinessPage(biz);
          setSellerName(biz.name || '');
          if (biz.phone) setSellerPhone((prev) => prev || normalizeYemenPhone(biz.phone!.replace(/^(\+?967)/, '')));
          // يختار المعلن المحافظة بنفسه دون حقن مدينة تلقائية
        }

        adSubscriptionsService
          .getMyActivePhoneOrders(uid)
          .then((ords) => {
            if (active) setActivePhoneAdOrders(ords || []);
          })
          .catch(() => {
            if (active) setActivePhoneAdOrders([]);
          });

        const subRow: any = latestSub;
        const endDateStr: string | null = subRow?.end_date || null;
        const isExpiredByDate = Boolean(endDateStr && !Number.isNaN(new Date(endDateStr).getTime()) && new Date(endDateStr).getTime() < Date.now());
        const subExpired = Boolean(subRow && (subRow.status === 'EXPIRED' || isExpiredByDate));
        const hasValidSub = Boolean(subRow && subRow.status === 'ACTIVE' && !isExpiredByDate);

        setIsSubscriptionExpired(subExpired);
        setSubscriptionEndDate(endDateStr);

        const subPlan: any = hasValidSub ? subRow?.plan : null;
        const planBadge = String(
          subPlan?.badge_type ||
          (!subExpired ? ((profData as any)?.verification_type || biz?.verificationType) : '') ||
          ''
        ).toLowerCase();
        const planName = String(subPlan?.name || '');
        if (planBadge === 'gold' || planName.includes('احترافي') || planName.toLowerCase().includes('pro') || (!subExpired && biz?.isVerified)) {
          setAccountPlanKey('vip_pro');
        } else if (planBadge === 'blue' || planBadge === 'vip' || hasValidSub) {
          setAccountPlanKey('vip');
        } else {
          setAccountPlanKey('regular');
        }
      } catch (err) {
        console.warn('PhoneMarketPage identity load fallback:', err);
      }
    };
    loadIdentity();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => { loadIdentity(); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    fetchTabFormSchema('phones').then(setPhoneTabSchema).catch(() => {});
  }, []);

  useEffect(() => {
    const onBmChange = (e: any) => {
      const itemId = e?.detail?.itemId;
      const saved = e?.detail?.saved;
      if (!itemId) return;
      setBookmarkedIds((prev) => {
        const next = saved ? (prev.includes(itemId) ? prev : [...prev, itemId]) : prev.filter((x) => x !== itemId);
        try { localStorage.setItem('yr_phone_bookmarked_ids', JSON.stringify(next)); } catch {}
        return next;
      });
    };
    window.addEventListener('yr-bookmarks-change', onBmChange);
    return () => window.removeEventListener('yr-bookmarks-change', onBmChange);
  }, []);

  const handleCategoryChange = (cat: PhoneCategory | '') => {
    setPhoneCategory(cat);
    setPhoneBrand('');
    setPhoneModel('');
    setPhoneStorage('');
    setPhoneRam('');
    setPhoneProcessor('');
    setPhoneSim('');
    setPhoneScreenSize('');
    setPhoneGpu('');
  };

  const handleBrandChange = (brand: string) => {
    setPhoneBrand(brand);
    setPhoneModel('');
    setPhoneProcessor('');
  };

  const viewedPhoneIdsRef = useRef<Set<string>>(new Set());
  const recordRealPhoneView = async (id: string) => {
    if (!id || viewedPhoneIdsRef.current.has(id)) return;
    const sessKey = `yr_viewed_phone_${id}`;
    try {
      if (sessionStorage.getItem(sessKey) === '1') {
        viewedPhoneIdsRef.current.add(id);
        return;
      }
      sessionStorage.setItem(sessKey, '1');
    } catch {}
    viewedPhoneIdsRef.current.add(id);

    setPhonesList((prev) => {
      const next = prev.map((p) => (p.id === id ? { ...p, viewsCount: Number(p.viewsCount || 0) + 1 } : p));
      try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });

    const viewedItem = phonesList.find((p) => p.id === id);
    if (viewedItem?.businessId && viewedItem?.adTier && viewedItem.adTier !== 'free') {
      void trackMarketEvent({
        eventType: 'ad_view',
        sectionSlug: 'phones',
        entityType: 'business',
        entityId: viewedItem.businessId,
        source: 'phone_market_ad',
        dedupWindow: 'hour',
        metadata: { listing_id: id, ad_tier: viewedItem.adTier },
      });
    }
    void trackMarketEvent({
      eventType: 'listing_view',
      sectionSlug: 'phones',
      categorySlug: viewedItem?.category || null,
      entityType: 'listing',
      entityId: id,
      productKey: viewedItem?.name || null,
      governorate: viewedItem?.city && !/^yemen$/i.test(viewedItem.city) ? viewedItem.city : null,
      priceAmount: viewedItem?.price && viewedItem.price > 0 ? viewedItem.price : null,
      currency: (viewedItem?.currency as 'YER' | 'USD' | 'SAR') || 'YER',
      source: 'phone_market',
      dedupWindow: 'hour',
    });

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (!isUuid) return;
    try {
      const rpcName = (viewedItem as any)?.isCloudTabListing ? 'increment_tab_listing_view' : 'increment_phone_ad_view';
      const rpcArgs = (viewedItem as any)?.isCloudTabListing ? { p_listing_id: id } : { p_post_id: id };
      const { data } = await supabase.rpc(rpcName, rpcArgs);
      if (typeof data === 'number' && data > 0) {
        setPhonesList((prev) => {
          const next = prev.map((p) => (p.id === id ? { ...p, viewsCount: data } : p));
          try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(next)); } catch {}
          return next;
        });
      }
    } catch {}
  };

  const handleOpenPhone = (phone: PhoneDeviceItem) => {
    void recordRealPhoneView(phone.id);
    setSelectedPhone(phone);
    setActiveImageIndex(0);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const remainingSlots = Math.max(0, maxImagesForPhoneModal - uploadedImages.length);
      const filesToTake = Array.from(files).slice(0, remainingSlots);
      if (files.length > remainingSlots) {
        showToast(`الحد الأقصى للصور في هذه الباقة هو ${maxImagesForPhoneModal} صور`, 'error', 2500);
      }
      if (filesToTake.length > 0) {
        const previewUrls = filesToTake.map((file) => URL.createObjectURL(file));
        setUploadedFiles((prev) => [...prev, ...filesToTake]);
        setUploadedImages((prev) => [...prev, ...previewUrls]);
      }
    }
    e.target.value = '';
  };

  const removeUploadedImage = (index: number) => {
    setUploadedImages(prev => prev.filter((_, i) => i !== index));
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartX.current || !selectedPhone) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 35) {
      setActiveImageIndex(prev => diff > 0
        ? (prev + 1) % selectedPhone.images.length
        : (prev - 1 + selectedPhone.images.length) % selectedPhone.images.length);
    }
    touchStartX.current = null;
  };

  const activePhoneAdOrder = useMemo(() => {
    const matching = activePhoneAdOrders.filter(
      (o) => !o.section_id || o.section_id === 'phones' || o.section_id === 'all'
    );
    return matching.find((o) => o.remaining_posts > 0) || matching[0] || null;
  }, [activePhoneAdOrders]);

  const tierLimits = useMemo(() => {
    const dailyFree = accountPlanKey === 'vip_pro' ? 20 : accountPlanKey === 'vip' ? 10 : 3;
    const freeLabel =
      accountPlanKey === 'vip_pro'
        ? 'مشترك VIP احترافي'
        : accountPlanKey === 'vip'
          ? 'مشترك VIP'
          : 'مستخدم عادي';

    const vt = (activePhoneAdOrder?.package_visual_tier || '').toLowerCase();
    const hasActiveOrder = Boolean(activePhoneAdOrder && activePhoneAdOrder.remaining_posts > 0);
    const canBasic = hasActiveOrder;
    const canPro = hasActiveOrder && (vt === 'pro' || vt === 'vip');
    const canVip = hasActiveOrder && vt === 'vip';

    return {
      label: freeLabel,
      dailyFree,
      monthlyFeatured: activePhoneAdOrder?.post_quota ?? 0,
      remainingPosts: activePhoneAdOrder?.remaining_posts ?? 0,
      remainingHighlights: activePhoneAdOrder?.remaining_highlights ?? 0,
      adPackageName: activePhoneAdOrder?.package_name_snapshot || null,
      canBasic,
      canPro,
      canVip,
    };
  }, [accountPlanKey, activePhoneAdOrder]);

  const maxImagesForPhoneModal =
    composeKind === 'free' ? 4 : selectedAdTier === 'vip' ? 8 : selectedAdTier === 'pro' ? 6 : 4;

  const activeAuthorKey = currentUserId || 'guest_local';

  const usageStats = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const thirtyDaysMs = 30 * oneDayMs;
    const mine = phonesList.filter((item) => item.authorId === activeAuthorKey);
    const todayFreeCount = mine.filter((item) => {
      const t = new Date(item.createdAt).getTime();
      return (!item.adTier || item.adTier === 'free') && !Number.isNaN(t) && (now - t) < oneDayMs;
    }).length;
    const monthFeaturedCount = mine.filter((item) => {
      const t = new Date(item.createdAt).getTime();
      return item.adTier && item.adTier !== 'free' && !Number.isNaN(t) && (now - t) < thirtyDaysMs;
    }).length;
    return { todayFreeCount, monthFeaturedCount };
  }, [phonesList, activeAuthorKey]);

  const limitBlockReason = useMemo(() => {
    if (composeKind === 'free') {
      if (usageStats.todayFreeCount >= tierLimits.dailyFree) {
        return `انتهى الحد اليومي للنشر المجاني (${usageStats.todayFreeCount}/${tierLimits.dailyFree} تغريدات يومياً لباقة ${tierLimits.label}). حاول غداً أو اشترك في باقة إعلانات سوق الهاتف.`;
      }
      return null;
    }
    if (!activePhoneAdOrder) {
      return 'للنشر كإعلان تجاري مميز في سوق الهاتف، اشترك أولاً في إحدى باقات إعلانات سوق الهاتف (البداية / التاجر / المحترف / VIP).';
    }
    if (activePhoneAdOrder.remaining_posts <= 0) {
      return `انتهى رصيد المنشورات المتاح في باقتك (${activePhoneAdOrder.post_quota}/${activePhoneAdOrder.post_quota}). جدّد الباقة أو اشترك بباقة جديدة.`;
    }
    if (selectedAdTier === 'vip' && !tierLimits.canVip) {
      return 'باقة VIP المثبتة في رأس السوق متاحة لمشتركي باقة VIP فقط. يمكنك اختيار الأساسية/الاحترافية أو ترقية باقتك.';
    }
    if (selectedAdTier === 'pro' && !tierLimits.canPro) {
      return 'الإطار الذهبي الاحترافي متاح لمشتركي باقة المحترف أو VIP. يمكنك اختيار الأساسية أو ترقية باقتك.';
    }
    return null;
  }, [composeKind, usageStats, tierLimits, activePhoneAdOrder, selectedAdTier]);

  useEffect(() => {
    // yr_phone_liked_ids_synced
    try {
      const raw = localStorage.getItem('yr_phone_liked_ids');
      const ids: string[] = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(ids) || ids.length === 0) return;
      const setIds = new Set(ids);
      setPhonesList((prev) => prev.map((item) => {
        if (!setIds.has(item.id)) return item;
        const curr = Array.isArray(item.likedBy) ? item.likedBy : [];
        if (curr.includes(activeAuthorKey)) return item;
        return { ...item, likedBy: [...curr, activeAuthorKey] };
      }));
    } catch {}
  }, [activeAuthorKey]);

  const phoneLikeLockRef = useRef<Set<string>>(new Set());
  const togglePhoneLike = async (phoneId: string) => {
    if (phoneLikeLockRef.current.has(phoneId)) return;
    phoneLikeLockRef.current.add(phoneId);

    const targetItem = phonesList.find((i) => i.id === phoneId);
    const prevLikedBy = Array.isArray(targetItem?.likedBy) ? targetItem!.likedBy : [];
    let savedIds: string[] = [];
    try {
      const raw = localStorage.getItem('yr_phone_liked_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) savedIds = parsed;
    } catch {}

    const hasLiked = prevLikedBy.includes(activeAuthorKey) || savedIds.includes(phoneId);
    const delta = hasLiked ? -1 : 1;
    const nextSavedIds = hasLiked ? savedIds.filter((id) => id !== phoneId) : Array.from(new Set([...savedIds, phoneId]));
    try { localStorage.setItem('yr_phone_liked_ids', JSON.stringify(nextSavedIds)); } catch {}

    setPhonesList((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== phoneId) return item;
        const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];
        const nextLikedBy = hasLiked
          ? likedBy.filter((id) => id !== activeAuthorKey && id !== 'guest')
          : Array.from(new Set([...likedBy, activeAuthorKey]));
        const baseLikes = Number(item.likesCount ?? 0);
        const nextCount = Math.max(0, baseLikes + delta);
        if (!(item as any).isCloudTabListing && (item as any).isCloudPhoneAd) {
          try {
            const rawCounts = localStorage.getItem('yr_phone_paid_likes_counts');
            const countsMap = rawCounts ? JSON.parse(rawCounts) : {};
            countsMap[phoneId] = nextCount;
            localStorage.setItem('yr_phone_paid_likes_counts', JSON.stringify(countsMap));
          } catch {}
        }
        return {
          ...item,
          likedBy: nextLikedBy,
          likesCount: nextCount,
        };
      });
      try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });

    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(phoneId);
      if (isUuid && (targetItem as any)?.isCloudTabListing) {
        const { data } = await supabase.rpc('toggle_tab_listing_like', { p_listing_id: phoneId, p_delta: delta });
        if (typeof data === 'number') {
          setPhonesList((prev) => {
            const updated = prev.map((item) => (item.id === phoneId ? { ...item, likesCount: data } : item));
            try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(updated)); } catch {}
            return updated;
          });
        }
      }
    } catch {} finally {
      phoneLikeLockRef.current.delete(phoneId);
    }
  };

  const togglePhoneRepost = (phoneId: string) => {
    setPhonesList((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== phoneId) return item;
        const repostedBy = Array.isArray(item.repostedBy) ? item.repostedBy : [];
        const hasReposted = repostedBy.includes(activeAuthorKey);
        const nextRepostedBy = hasReposted ? repostedBy.filter((id) => id !== activeAuthorKey) : [...repostedBy, activeAuthorKey];
        const baseReposts = Number(item.repostsCount ?? 0);
        return {
          ...item,
          repostedBy: nextRepostedBy,
          repostsCount: Math.max(0, baseReposts + (hasReposted ? -1 : 1)),
        };
      });
      try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
  };

  const handleTogglePhoneBookmark = async (item: PhoneDeviceItem) => {
    const already = bookmarkedIds.includes(item.id);
    const nextLocal = already ? bookmarkedIds.filter((x) => x !== item.id) : [...bookmarkedIds, item.id];
    setBookmarkedIds(nextLocal);
    try { localStorage.setItem('yr_phone_bookmarked_ids', JSON.stringify(nextLocal)); } catch {}

    if (currentUserId) {
      const res = await toggleBookmarkItem({
        userId: currentUserId,
        itemType: 'post',
        itemId: item.id,
        businessId: item.businessId || null,
        snapshot: {
          id: item.id,
          authorId: item.authorId,
          businessId: item.businessId,
          authorName: item.sellerName,
          authorUsername: item.sellerUsername,
          authorAvatar: item.sellerAvatar,
          text: `${item.name}${item.price > 0 ? ` · ${item.price.toLocaleString()} ر.ي` : ''}`,
          image: item.images?.[0],
          createdAt: item.createdAt,
        },
      });
      if (res.error && !res.tableMissing) {
        showToast(res.error, 'error', 2500);
        return;
      }
      showToast(res.saved ? 'تم الحفظ في العلامات المرجعية' : 'تمت الإزالة من المحفوظات', 'success', 2000);
    } else {
      showToast(!already ? 'تم الحفظ في العلامات المرجعية' : 'تمت الإزالة من المحفوظات', 'success', 2000);
    }
  };

  const deleteOwnPhonePost = (phoneId: string) => {
    setPhonesList((prev) => {
      const updated = prev.filter((item) => item.id !== phoneId);
      try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    setActiveTweetMenuId(null);
    showToast('تم حذف المنشور', 'success', 2500);
  };

  const handleSubmitPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingPhone) return;
    if (!currentUserId) {
      showToast('يرجى تسجيل الدخول أولاً للنشر في سوق الهاتف', 'error', 3500);
      return;
    }
    if (limitBlockReason) {
      showToast(limitBlockReason, 'error', 4500);
      return;
    }

    const rawAccountPhone = (myBusinessPage?.phone || profile?.phone || '').trim();
    const normalizedAccountPhone = rawAccountPhone ? normalizeYemenPhone(rawAccountPhone.replace(/^(\+?967)/, '')) : '';
    const cleanedManualPhone = normalizeYemenPhone(sellerPhone);
    const effectivePhone = cleanedManualPhone || normalizedAccountPhone;
    const numericPrice = composeKind === 'free'
      ? (Number(String(freeOptionalPrice).replace(/,/g, '')) || 0)
      : (Number(String(phonePrice).replace(/,/g, '')) || 0);

    if (composeKind === 'free') {
      if (!freeTweetText.trim() && uploadedImages.length === 0 && !freeShowOptionalSpecs) {
        showToast('اكتب نص التغريدة أو أرفق صوراً أولاً', 'error', 3500);
        return;
      }
    } else {
      if (!phoneCategory) {
        showToast('يرجى اختيار القسم أولاً', 'error', 3500);
        return;
      }
      if (!phoneBrand.trim()) {
        showToast('يرجى اختيار الشركة المصنعة', 'error', 3500);
        return;
      }
      if (!phoneModel.trim()) {
        showToast('يرجى اختيار الموديل أو النوع', 'error', 3500);
        return;
      }
      if (!phoneCondition.trim()) {
        showToast('يرجى اختيار الحالة', 'error', 3500);
        return;
      }
      if (!phoneCity.trim()) {
        showToast('يرجى اختيار المحافظة', 'error', 3500);
        return;
      }
      if (uploadedImages.length === 0) {
        showToast('يرجى إضافة صورة واحدة على الأقل للإعلان', 'error', 3500);
        return;
      }
      if (!numericPrice || numericPrice <= 0) {
        showToast('يرجى كتابة السعر بالريال اليمني', 'error', 3500);
        return;
      }
      setSellerPhoneTouched(true);
      if (!isValidYemenPhone(effectivePhone)) {
        showToast('أدخل رقم هاتف يمني صحيح مكون من 9 أرقام', 'error', 3500);
        return;
      }
      const missingCustom = extraAdminFields.find((f) => f.is_required && !String(customFieldValues[f.field_key] || '').trim());
      if (missingCustom) {
        showToast(`يرجى تعبئة الحقل الإجباري: ${missingCustom.label}`, 'error', 3500);
        return;
      }
    }

    setIsSubmittingPhone(true);
    try {
      let finalImages: string[] = [];
      if (uploadedFiles.length > 0) {
        if (!currentUserId) {
          showToast('يرجى تسجيل الدخول أولاً للنشر ورفع الصور', 'error', 3500);
          setIsSubmittingPhone(false);
          return;
        }
        for (let i = 0; i < uploadedFiles.length; i++) {
          if (i > 0) await new Promise((r) => setTimeout(r, 8));
          const url = await uploadSocialImage(uploadedFiles[i], 'phones');
          if (url) finalImages.push(url);
        }
        if (finalImages.length === 0) {
          showToast('تعذر رفع الصور إلى السحابة، حاول مرة أخرى', 'error', 3500);
          setIsSubmittingPhone(false);
          return;
        }
      }

      const activeName = myBusinessPage?.name || sellerName.trim() || profile?.full_name || 'بائع معتمد';
      const activeUsername = myBusinessPage?.username || (profile as any)?.username || (profile?.email ? profile.email.split('@')[0] : 'seller');
      const activeAvatar = myBusinessPage?.avatarUrl || profile?.avatar_url || '';
      const activeBadge: BadgeType = myBusinessPage
        ? ((myBusinessPage.verificationType as BadgeType) || (myBusinessPage.isVerified ? 'gold' : 'none'))
        : ((profile as any)?.badge_type || ((profile as any)?.is_verified ? 'blue' : 'none'));

      const parsedHighlights = adHighlightsText
        .split(/[\n،,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);

      const resolvedCategory: PhoneCategory = (phoneCategory || 'phones') as PhoneCategory;
      const customSpecsList: { k: string; v: string }[] = [];
      extraAdminFields.forEach((f) => {
        const val = String(customFieldValues[f.field_key] || '').trim();
        if (val) customSpecsList.push({ k: f.label, v: val });
      });

      const resolvedTier: PhonePostTier = composeKind === 'free' ? 'free' : selectedAdTier;
      const resolvedImages =
        uploadedImages.length === 0 && uploadedFiles.length === 0
          ? []
          : finalImages.filter((u) => Boolean(u && u.trim() && !u.includes('yr-logo')));
      const rawLoc = adLocationOrSite.trim();
      const isLocUrl = Boolean(rawLoc && (/^https?:\/\//i.test(rawLoc) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(rawLoc)));
      const resolvedContactUrl = isLocUrl ? (/^https?:\/\//i.test(rawLoc) ? rawLoc : `https://${rawLoc}`) : undefined;
      const resolvedLocationText = rawLoc && !isLocUrl ? rawLoc : undefined;

      const isPureFreeTweet = composeKind === 'free' && !freeShowOptionalSpecs;
      const newEntry: PhoneDeviceItem = {
        id: `ph-${Date.now()}`,
        name: isPureFreeTweet ? (freeTweetText.trim().slice(0, 42) || 'تغريدة') : (phoneModel || `${phoneBrand}`),
        brand: isPureFreeTweet ? '' : phoneBrand,
        price: numericPrice,
        currency: phoneCurrency,
        condition: isPureFreeTweet ? '' : phoneCondition,
        storage: isPureFreeTweet ? '' : phoneStorage,
        ram: isPureFreeTweet ? '' : phoneRam,
        processor: isPureFreeTweet ? '' : phoneProcessor,
        simSupport: isPureFreeTweet ? '' : phoneSim,
        delivery: isPureFreeTweet ? '' : phoneDelivery,
        negotiable: isPureFreeTweet ? '' : phoneNegotiable,
        color: isPureFreeTweet ? '' : phoneColor,
        city: phoneCity,
        location: composeKind === 'paid' ? resolvedLocationText : undefined,
        contactUrl: composeKind === 'paid' ? resolvedContactUrl : undefined,
        sellerName: activeName,
        sellerUsername: activeUsername,
        sellerAvatar: activeAvatar,
        sellerPhone: composeKind === 'free' ? '' : effectivePhone,
        isVerified: Boolean(myBusinessPage?.isVerified || (activeBadge && activeBadge !== 'none')),
        badgeType: activeBadge,
        businessId: myBusinessPage?.id,
        authorId: activeAuthorKey,
        expiresAt: composeKind === 'paid' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : undefined,
        images: resolvedImages,
        category: resolvedCategory,
        description: composeKind === 'free' ? freeTweetText.trim() : undefined,
        adTier: resolvedTier,
        headline: undefined,
        defects: isPureFreeTweet ? undefined : (phoneDefects.trim() || undefined),
        screenSize: isPureFreeTweet ? undefined : (phoneScreenSize.trim() || undefined),
        gpu: isPureFreeTweet ? undefined : (phoneGpu.trim() || undefined),
        highlights: composeKind === 'paid' && parsedHighlights.length > 0 ? parsedHighlights : undefined,
        customSpecs: customSpecsList.length > 0 ? customSpecsList : undefined,
        ctaLabel: composeKind === 'paid' ? adCtaLabel : undefined,
        viewsCount: 0,
        createdAt: new Date().toISOString(),
      };

      if (composeKind === 'paid' && activePhoneAdOrder) {
        const cloudPost = await adSubscriptionsService.publishPhoneFeaturedAd({
          orderId: activePhoneAdOrder.id,
          adTier: (resolvedTier === 'free' ? 'basic' : resolvedTier) as 'basic' | 'pro' | 'vip',
          highlight: Boolean(highlightPost && activePhoneAdOrder.remaining_highlights > 0),
          itemPayload: newEntry,
        });
        newEntry.id = cloudPost.id;
        newEntry.expiresAt = cloudPost.ends_at;
        newEntry.viewsCount = Number((cloudPost as any).views_count || 0);
        (newEntry as any).isCloudPhoneAd = true;
        if (currentUserId) {
          adSubscriptionsService.getMyActivePhoneOrders(currentUserId).then(setActivePhoneAdOrders).catch(() => {});
        }
        setHighlightPost(false);
      } else if (composeKind === 'free' && currentUserId) {
        const tabRes = await createTabSpecializedListing({
          sectionId: 'phones',
          userId: currentUserId,
          businessId: myBusinessPage?.id || null,
          title: newEntry.name,
          description: newEntry.description || undefined,
          price: newEntry.price > 0 ? newEntry.price : null,
          currency: newEntry.currency,
          city: newEntry.city || undefined,
          phone: newEntry.sellerPhone || undefined,
          images: newEntry.images,
          fieldValues: {
            adTier: 'free',
            sellerName: activeName,
            sellerUsername: activeUsername,
            sellerAvatar: activeAvatar,
            badgeType: activeBadge,
            isVerified: Boolean(newEntry.isVerified),
            phonePayload: newEntry,
          },
          formSnapshot: [],
        });
        if (!tabRes.ok || !tabRes.data) {
          showToast(toArabicMarketError(tabRes.error || 'تعذر نشر المنشور في السحابة'), 'error', 3500);
          setIsSubmittingPhone(false);
          return;
        }
        newEntry.id = tabRes.data.id;
        (newEntry as any).isCloudPhoneAd = true;
        (newEntry as any).isCloudTabListing = true;
      } else {
        showToast(
          composeKind === 'paid'
            ? 'يتطلب النشر المدفوع اشتراكاً نشطاً وموافقاً عليه من الإدارة'
            : 'يرجى تسجيل الدخول أولاً للنشر في السحابة',
          'error',
          4000
        );
        setIsSubmittingPhone(false);
        return;
      }

      setPhonesList(prev => {
        const updated = [newEntry, ...prev];
        try { localStorage.setItem(PHONES_STORAGE_KEY, JSON.stringify(updated)); } catch {}
        return updated;
      });
      setIsAddModalOpen(false);
      if (composeKind === 'paid') {
        setActiveTab('all');
        setSearchQuery('');
        setSelectedBrand('all');
        setSelectedCondition('all');
        setSelectedStorage('all');
        setSelectedNegotiable('all');
        setSelectedCity('all');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setUploadedImages([]);
      setUploadedFiles([]);
      setFreeTweetText('');
      setFreeOptionalPrice('');
      setFreeShowOptionalSpecs(false);
      setAdHeadline('');
      setAdHighlightsText('');
      setAdLocationOrSite('');
      setPhoneDefects('');
      setPhoneScreenSize('');
      setPhoneGpu('');
      setPhoneCurrency('YER');
      setCustomFieldValues({});
      setSellerPhoneTouched(false);
      showToast(composeKind === 'free' ? 'تم نشر المنشور المجاني بنجاح' : 'تم نشر الإعلان المدفوع بنجاح', 'success', 3500);
    } catch (err: any) {
      showToast(toArabicMarketError(err, 'تعذر نشر الإعلان حالياً، يرجى المحاولة لاحقاً'), 'error', 4000);
    } finally {
      setIsSubmittingPhone(false);
    }
  };

  const filteredPhones = useMemo(() => {
    return phonesList.filter(item => {
      const matchCategory = activeTab === 'all' || item.category === activeTab;
      const matchBrand = selectedBrand === 'all' || item.brand === selectedBrand;
      const matchCondition = selectedCondition === 'all' || item.condition === selectedCondition;
      const matchStorage = selectedStorage === 'all' || item.storage === selectedStorage;
      const matchNeg = selectedNegotiable === 'all' || item.negotiable === selectedNegotiable;
      const matchCity = selectedCity === 'all' || item.city.includes(selectedCity);
      const q = searchQuery.trim().toLowerCase();
      const matchSearch = !q ||
        item.name.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        (item.storage || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.city || '').toLowerCase().includes(q) ||
        (CATEGORY_LABEL_MAP[item.category] || '').includes(q);
      const isExpiredAd = Boolean(
        item.adTier &&
        item.adTier !== 'free' &&
        item.expiresAt &&
        !Number.isNaN(new Date(item.expiresAt).getTime()) &&
        new Date(item.expiresAt).getTime() < Date.now()
      );
      return !isExpiredAd && matchCategory && matchBrand && matchCondition && matchStorage && matchNeg && matchCity && matchSearch;
    });
  }, [phonesList, activeTab, selectedBrand, selectedCondition, selectedStorage, selectedNegotiable, selectedCity, searchQuery]);

  const vipPhones = useMemo(
    () => filteredPhones.filter((item) => item.adTier === 'vip'),
    [filteredPhones]
  );

  const feedPhones = useMemo(() => {
    const rest = filteredPhones.filter((item) => item.adTier !== 'vip');
    const toTime = (d?: string) => {
      const t = d ? new Date(d).getTime() : 0;
      return Number.isNaN(t) ? 0 : t;
    };
    const frees = rest.filter((item) => !item.adTier || item.adTier === 'free');
    const paids = rest
      .filter((item) => item.adTier === 'pro' || item.adTier === 'basic')
      .sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt));

    if (frees.length === 0) return paids;
    if (paids.length === 0) return frees;

    const merged: PhoneDeviceItem[] = [];
    let pIdx = 0;
    let fIdx = 0;
    const paidFirst = toTime(paids[0]?.createdAt) >= toTime(frees[0]?.createdAt);
    if (paidFirst) merged.push(paids[pIdx++]);
    while (fIdx < frees.length || pIdx < paids.length) {
      if (fIdx < frees.length) merged.push(frees[fIdx++]);
      if (pIdx < paids.length) merged.push(paids[pIdx++]);
    }
    return merged;
  }, [filteredPhones]);



  const PHONE_BUILTIN_KEYS = useMemo(
    () => new Set(['category', 'brand', 'model', 'storage', 'ram', 'processor', 'simSupport', 'condition', 'defects', 'color', 'delivery', 'negotiable', 'city']),
    []
  );
  const extraAdminFields = useMemo(
    () => getAdminExtraFields(phoneTabSchema, PHONE_BUILTIN_KEYS),
    [phoneTabSchema, PHONE_BUILTIN_KEYS]
  );

  const activeBrandOptions = useMemo(
    () => (phoneCategory ? getBrandsForCategory(phoneCategory) : getBrandsForCategory('phones')),
    [phoneCategory]
  );
  const activeModelOptions = useMemo(
    () => (phoneCategory && phoneBrand ? getModelsFor(phoneCategory, phoneBrand) : []),
    [phoneCategory, phoneBrand]
  );
  const activeProcessorOptions = useMemo(
    () => (phoneCategory === 'laptops' ? LAPTOP_PROCESSORS : getProcessorsForBrand(phoneBrand)),
    [phoneCategory, phoneBrand]
  );
  const isDeviceCat = phoneCategory === 'phones' || phoneCategory === 'tablets' || phoneCategory === 'laptops';

  const brandFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'brand', 'الشركة', activeBrandOptions, true, 'اختر الشركة...'),
    [phoneTabSchema, activeBrandOptions]
  );
  const modelFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'model', 'الموديل / النوع', activeModelOptions, true, 'اختر الموديل...'),
    [phoneTabSchema, activeModelOptions]
  );
  const storageFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'storage', 'مساحة التخزين', STORAGE_OPTIONS, false, 'اختر التخزين...'),
    [phoneTabSchema]
  );
  const ramFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'ram', 'الرام', RAM_OPTIONS, false, 'اختر الرام...'),
    [phoneTabSchema]
  );
  const processorFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'processor', 'المعالج', activeProcessorOptions, false, 'اختر المعالج...'),
    [phoneTabSchema, activeProcessorOptions]
  );
  const simFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'simSupport', 'دعم الشريحة', SIM_OPTIONS, false, 'اختر الشريحة...'),
    [phoneTabSchema]
  );
  const conditionFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'condition', 'الحالة', CONDITION_OPTIONS, true, 'اختر الحالة...'),
    [phoneTabSchema]
  );
  const defectsFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'defects', 'الملاحظات والعيوب', DEFECTS_OPTIONS, false, 'اختر إن وُجدت عيوب...'),
    [phoneTabSchema]
  );
  const colorFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'color', 'اللون', COLOR_OPTIONS, false, 'اختر اللون...'),
    [phoneTabSchema]
  );
  const deliveryFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'delivery', 'التوصيل', DELIVERY_OPTIONS, false, 'اختر التوصيل...'),
    [phoneTabSchema]
  );
  const negotiableFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'negotiable', 'قابل للتفاوض', NEGOTIABLE_OPTIONS, false, 'هل يقبل التفاوض؟'),
    [phoneTabSchema]
  );
  const cityFieldCfg = useMemo(
    () => resolveAdminFieldConfig(phoneTabSchema, 'city', 'المحافظة', YEMEN_GOVERNORATES.map((g) => ({ value: g, label: g })), true, 'اختر المحافظة...'),
    [phoneTabSchema]
  );

  const renderSpecBadges = (item: PhoneDeviceItem) => {
    const rows: { k: string; v: string }[] = [];
    if (item.brand) rows.push({ k: 'الشركة', v: item.brand });
    if (item.condition) rows.push({ k: 'الحالة', v: item.condition });
    if (item.category === 'phones' || item.category === 'tablets' || item.category === 'laptops') {
      if (item.storage && item.storage !== 'لا ينطبق') rows.push({ k: 'التخزين', v: item.storage });
      if (item.ram && item.ram !== 'لا ينطبق') rows.push({ k: 'الرام', v: item.ram });
      if (item.screenSize) rows.push({ k: 'مقاس الشاشة', v: item.screenSize });
      if (item.gpu) rows.push({ k: 'كرت الشاشة', v: item.gpu });
    }
    if (item.defects) rows.push({ k: 'الملاحظات', v: item.defects });
    if (item.city && !/^yemen$/i.test(item.city.trim())) rows.push({ k: 'المحافظة', v: item.city });
    if (item.color) rows.push({ k: 'اللون', v: item.color });
    if (item.delivery) rows.push({ k: 'التوصيل', v: item.delivery });
    if (item.category === 'phones' || item.category === 'tablets' || item.category === 'laptops') {
      if (item.processor && item.processor !== 'غير محدد') rows.push({ k: 'المعالج', v: item.processor });
      if (item.simSupport) rows.push({ k: 'الشريحة', v: item.simSupport });
    }
    if (item.negotiable) rows.push({ k: 'التفاوض', v: item.negotiable });
    if (Array.isArray(item.customSpecs)) {
      item.customSpecs.forEach((cs) => {
        if (cs?.k && cs?.v) rows.push({ k: cs.k, v: cs.v });
      });
    }
    return rows.filter((r) => r.v && !['غير موجود', 'غير محدد', 'لا ينطبق'].includes(r.v.trim()));
  };

  useEffect(() => {
    const el = bottomSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && visibleCount < filteredPhones.length && !isLoadingMore) {
          setIsLoadingMore(true);
          setTimeout(() => {
            setVisibleCount((prev) => prev + 12);
            setIsLoadingMore(false);
          }, 360);
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [visibleCount, filteredPhones.length, isLoadingMore]);

  return (
    <div dir="rtl" className={embedded ? "bg-black min-h-screen text-white font-['Tahoma',sans-serif]" : "max-w-6xl mx-auto px-3 sm:px-4 py-2 space-y-3 font-['Cairo',sans-serif] text-white"}>
      {(!embedded && !selectedPhone) && (
        <div className="space-y-2.5 border-b border-[#2F3336] pb-3">
          <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#E5B800] text-black flex items-center justify-center font-black shadow-md shadow-[#E5B800]/20">
              <Smartphone size={16} className="stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black text-white leading-none">سوق الهواتف والأجهزة</h1>
              <span className="text-[9.5px] text-[#9CA3AF] mt-0.5 block">أحدث الجوالات والآيبادات والإكسسوارات ومراكز الصيانة</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setAdWizardInitialType(null);
                setIsAdWizardOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-[#E5B800]/50 text-[#E5B800] font-black text-[11px] hover:bg-[#E5B800]/10 transition-all flex items-center gap-1 cursor-pointer"
            >
              <Megaphone size={13} />
              <span>باقات الإعلانات</span>
            </button>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#E5B800] text-black font-black text-[11px] hover:bg-[#E5B800]/90 transition-all flex items-center gap-1 cursor-pointer shadow-sm"
            >
              <Plus size={13} />
              <span>إعلان جديد</span>
            </button>
            <button
              onClick={() => onNavigate('home')}
              className="px-3 py-1.5 rounded-xl bg-[#161619] border border-[#E5B800]/40 text-xs font-black text-[#E5B800] hover:bg-[#E5B800] hover:text-black transition-all flex items-center gap-1 cursor-pointer"
            >
              <span>الرئيسية</span>
              <ArrowRight size={13} className="rtl:rotate-180" />
            </button>
          </div>
          </div>
          <MarketSponsorSlot section="phones" />
        </div>
      )}

      <XToast toast={toastMessage} />

        {selectedPhone ? ((() => {
          const livePhone = phonesList.find((p) => p.id === selectedPhone.id) || selectedPhone;
          const isFreeTweet = !livePhone.adTier || livePhone.adTier === 'free';
          const cleanSpecs = isFreeTweet ? [] : renderSpecBadges(livePhone);
          const catLabel = CATEGORY_LABEL_MAP[livePhone.category] || 'هاتف';

          if (!isFreeTweet) {
            return (
              <UnifiedMarketAdDetail
                item={{
                  ...livePhone,
                  city: livePhone.city && /^yemen$/i.test(livePhone.city.trim()) ? '' : livePhone.city,
                  isBookmarked: bookmarkedIds.includes(livePhone.id),
                }}
                categoryLabel={catLabel}
                timeAgo={formatPhoneTimeAgo(livePhone.createdAt)}
                specs={cleanSpecs}
                activeImageIndex={activeImageIndex}
                onChangeImageIndex={setActiveImageIndex}
                currentUserId={activeAuthorKey}
                onClose={() => setSelectedPhone(null)}
                onOpenLightbox={() => setIsLightboxOpen(true)}
                onOpenBusiness={(bizId) => onNavigate(`/business-page/${bizId}`)}
                onLike={() => togglePhoneLike(livePhone.id)}
                onRepost={() => togglePhoneRepost(livePhone.id)}
                onBookmark={() => { void handleTogglePhoneBookmark(livePhone); }}
                onReply={() => showToast(livePhone.sellerPhone ? 'استخدم زر واتساب أو اتصال للتواصل المباشر' : 'تم تسجيل تفاعلك', 'success', 2000)}
                onShare={() => {
                  navigator.clipboard?.writeText(`${livePhone.name}${livePhone.price > 0 ? ` - ${livePhone.price.toLocaleString()} ر.ي` : ''}`);
                  showToast('تم نسخ التفاصيل للمشاركة', 'success', 2500);
                }}
                onContactClick={(channel) => {
                  void trackMarketEvent({
                    eventType: 'contact_click',
                    sectionSlug: 'phones',
                    categorySlug: livePhone.category,
                    entityType: 'listing',
                    entityId: livePhone.id,
                    productKey: livePhone.name,
                    governorate: livePhone.city && !/^yemen$/i.test(livePhone.city) ? livePhone.city : null,
                    source: 'phone_market_detail',
                    dedupWindow: 'hour',
                    metadata: { channel, business_id: livePhone.businessId || null },
                  });
                  if (livePhone.businessId) {
                    void trackMarketEvent({
                      eventType: 'contact_click',
                      sectionSlug: 'phones',
                      categorySlug: livePhone.category,
                      entityType: 'business',
                      entityId: livePhone.businessId,
                      productKey: livePhone.name,
                      governorate: livePhone.city && !/^yemen$/i.test(livePhone.city) ? livePhone.city : null,
                      source: 'phone_market_detail',
                      dedupWindow: 'hour',
                      metadata: { channel, ad_id: livePhone.id },
                    });
                    if (channel === 'whatsapp' || channel === 'phone' || channel === 'website') {
                      void supabase.rpc('increment_business_contact_click', {
                        p_business_id: livePhone.businessId,
                        p_channel: channel,
                      });
                    }
                  }
                }}
              />
            );
          }

          const cleanImages = (Array.isArray(livePhone.images) ? livePhone.images : [])
            .map((u) => (u || '').trim())
            .filter((u) => Boolean(u && !u.includes('yr-logo')));

          return (
            <div data-no-tab-swipe="true" dir="rtl" className="fixed inset-0 z-[99990] bg-black text-white overflow-y-auto pb-20">
              <div className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-[#2F3336]/60 px-3 py-2 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedPhone(null)}
                  aria-label="رجوع"
                  className="w-10 h-10 rounded-full bg-[#192227]/90 hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/10 shadow-md cursor-pointer shrink-0"
                >
                  <ArrowRight size={19} />
                </button>
                <h2 className="text-[13.5px] font-bold text-white">المنشور</h2>
              </div>

              <article className="max-w-2xl mx-auto px-4 pt-3">
                <div
                  onClick={() => { if (livePhone.businessId) onNavigate(`/business-page/${livePhone.businessId}`); }}
                  className={`pb-2.5 flex items-center gap-2.5 min-w-0 ${livePhone.businessId ? 'cursor-pointer' : ''}`}
                >
                  <div className="w-10 h-10 rounded-full bg-zinc-900 border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0 text-white font-bold text-xs">
                    {livePhone.sellerAvatar ? (
                      <img src={livePhone.sellerAvatar} alt={livePhone.sellerName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{livePhone.sellerName?.[0] || 'م'}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold text-[#E7E9EA] text-[13.5px] hover:underline truncate max-w-[180px] sm:max-w-[260px]">
                        {livePhone.sellerName}
                      </span>
                      <VerifiedBadge type={livePhone.badgeType || (livePhone.isVerified ? 'gold' : 'none')} size={14} className="shrink-0" />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#71767B] min-w-0">
                      <span className="truncate max-w-[140px]" dir="ltr">@{getDefaultHandle(livePhone)}</span>
                      <span>·</span>
                      <span className="shrink-0">{formatPhoneTimeAgo(livePhone.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <p dir="auto" className="text-[15px] leading-[23px] text-[#E7E9EA] whitespace-pre-wrap break-words select-text">
                  {livePhone.description || livePhone.name}
                </p>
                {livePhone.price > 0 && (
                  <div className="mt-1.5 text-[12.5px] font-bold text-[#E5B800] font-mono">
                    السعر: {livePhone.price.toLocaleString()} ر.ي
                  </div>
                )}

                {cleanImages.length > 0 && (
                  <div className="mt-3">
                    <div
                      className="relative bg-black cursor-pointer select-none overflow-hidden rounded-2xl border border-[#2F3336]/80"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={handleTouchEnd}
                      onClick={() => setIsLightboxOpen(true)}
                    >
                      <img
                        src={cleanImages[activeImageIndex] || cleanImages[0]}
                        alt={livePhone.name}
                        className="w-full max-h-[380px] object-cover block"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-3 py-1 border-y border-[#2F3336]/60">
                  <XActionBar
                    tweet={{
                      id: livePhone.id,
                      likes: livePhone.likesCount ?? 0,
                      likedBy: livePhone.likedBy ?? [],
                      reposts: livePhone.repostsCount ?? 0,
                      repostedBy: livePhone.repostedBy ?? [],
                      replies: livePhone.repliesCount ?? 0,
                      views: livePhone.viewsCount ?? 0,
                      isBookmarked: bookmarkedIds.includes(livePhone.id),
                    }}
                    currentUserId={activeAuthorKey}
                    onReply={() => showToast('تم تسجيل تفاعلك', 'success', 2000)}
                    onRepost={() => togglePhoneRepost(livePhone.id)}
                    onLike={() => togglePhoneLike(livePhone.id)}
                    onBookmark={() => { void handleTogglePhoneBookmark(livePhone); }}
                    onShare={() => {
                      navigator.clipboard?.writeText(`${livePhone.description || livePhone.name}${livePhone.price > 0 ? ` - ${livePhone.price.toLocaleString()} ر.ي` : ''}`);
                      showToast('تم نسخ التغريدة للمشاركة', 'success', 2500);
                    }}
                  />
                </div>
              </article>
            </div>
          );
        })()) : (
        <div className={embedded ? "" : "space-y-3"}>
          {embedded && <MarketSponsorSlot section="phones" />}
          <div className={embedded ? "px-3 pt-2.5 pb-2.5 space-y-2 bg-black border-b border-[#2F3336]/40" : "space-y-2 bg-[#0F0F12] p-2.5 rounded-2xl border border-[#222226]"}>
            <XSearchFilterBar searchQuery={searchQuery} onSearchChange={setSearchQuery} placeholder="ابحث في سوق الهواتف والأجهزة..." activeFiltersCount={activeFiltersCount} onOpenFilter={() => setIsFilterModalOpen(true)} sectionIcon={<Smartphone size={18} className="text-white" />} trackingSection="phones" trackingCategory={activeTab} trackingGovernorate={selectedCity} trackingResultsCount={filteredPhones.length} />
          </div>

          {vipPhones.length > 0 && (
            <PhoneVipCarousel
              slides={vipPhones.map((vp) => ({
                item: { ...vp, city: vp.city && /^yemen$/i.test(vp.city.trim()) ? '' : vp.city, isBookmarked: bookmarkedIds.includes(vp.id) },
                specs: renderSpecBadges(vp),
                timeAgo: formatPhoneTimeAgo(vp.createdAt),
              }))}
              categoryLabel={CATEGORY_LABEL_MAP[vipPhones[0]?.category] || 'هاتف'}
              currentUserId={activeAuthorKey}
              onOpenDetail={(it) => handleOpenPhone(it as PhoneDeviceItem)}
              onOpenImage={(it) => {
                void recordRealPhoneView(it.id);
                setSelectedPhone(it as PhoneDeviceItem);
                setActiveImageIndex(0);
                setIsLightboxOpen(true);
              }}
              onOpenBusiness={(bizId) => onNavigate(`/business-page/${bizId}`)}
              onLike={(it) => togglePhoneLike(it.id)}
              onRepost={(it) => togglePhoneRepost(it.id)}
              onBookmark={(it) => { void handleTogglePhoneBookmark(it as PhoneDeviceItem); }}
              onShare={(it) => {
                navigator.clipboard?.writeText(`${it.name}${it.price > 0 ? ` - ${it.price.toLocaleString()} ر.ي` : ''}`);
                showToast('تم نسخ تفاصيل الإعلان', 'success', 2500);
              }}
              onSlideVisible={recordRealPhoneView}
            />
          )}

          <div>
            {feedPhones.slice(0, visibleCount).map((phone, idx) => (
              <React.Fragment key={phone.id}>
              <RealViewObserver id={phone.id} onVisible={recordRealPhoneView}>
              {phone.adTier === 'pro' ? (
                <PhoneProAdCard
                  item={{ ...phone, city: phone.city && /^yemen$/i.test(phone.city.trim()) ? '' : phone.city, isBookmarked: bookmarkedIds.includes(phone.id) }}
                  categoryLabel={CATEGORY_LABEL_MAP[phone.category] || 'هاتف'}
                  timeAgo={formatPhoneTimeAgo(phone.createdAt)}
                  specs={renderSpecBadges(phone)}
                  currentUserId={activeAuthorKey}
                  onOpenDetail={(it) => handleOpenPhone(it as PhoneDeviceItem)}
                  onOpenImage={(it) => {
                    void recordRealPhoneView(it.id);
                    setSelectedPhone(it as PhoneDeviceItem);
                    setActiveImageIndex(0);
                    setIsLightboxOpen(true);
                  }}
                  onOpenBusiness={(bizId) => onNavigate(`/business-page/${bizId}`)}
                  onLike={(it) => togglePhoneLike(it.id)}
                  onRepost={(it) => togglePhoneRepost(it.id)}
                  onBookmark={(it) => { void handleTogglePhoneBookmark(it as PhoneDeviceItem); }}
                  onShare={(it) => {
                    navigator.clipboard?.writeText(`${it.name}${it.price > 0 ? ` - ${it.price.toLocaleString()} ر.ي` : ''}`);
                    showToast('تم نسخ تفاصيل الإعلان', 'success', 2500);
                  }}
                />
              ) : phone.adTier === 'basic' ? (
                <PhoneBasicAdCard
                  item={{ ...phone, city: phone.city && /^yemen$/i.test(phone.city.trim()) ? '' : phone.city, isBookmarked: bookmarkedIds.includes(phone.id) }}
                  categoryLabel={CATEGORY_LABEL_MAP[phone.category] || 'هاتف'}
                  timeAgo={formatPhoneTimeAgo(phone.createdAt)}
                  specs={renderSpecBadges(phone)}
                  currentUserId={activeAuthorKey}
                  onOpenDetail={(it) => handleOpenPhone(it as PhoneDeviceItem)}
                  onOpenImage={(it) => {
                    void recordRealPhoneView(it.id);
                    setSelectedPhone(it as PhoneDeviceItem);
                    setActiveImageIndex(0);
                    setIsLightboxOpen(true);
                  }}
                  onOpenBusiness={(bizId) => onNavigate(`/business-page/${bizId}`)}
                  onLike={(it) => togglePhoneLike(it.id)}
                  onRepost={(it) => togglePhoneRepost(it.id)}
                  onBookmark={(it) => { void handleTogglePhoneBookmark(it as PhoneDeviceItem); }}
                  onShare={(it) => {
                    navigator.clipboard?.writeText(`${it.name}${it.price > 0 ? ` - ${it.price.toLocaleString()} ر.ي` : ''}`);
                    showToast('تم نسخ تفاصيل الإعلان', 'success', 2500);
                  }}
                />
              ) : (
              <article
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (!target.closest('button') && !target.closest('a')) handleOpenPhone(phone);
                }}
                className="p-3 border-b border-[#2F3336]/40 bg-black  transition cursor-pointer"
              >
                <div className="flex gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 border-0 flex items-center justify-center shrink-0 overflow-hidden font-bold text-white text-lg">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (phone.businessId) onNavigate(`/business-page/${phone.businessId}`);
                        else handleOpenPhone(phone);
                      }}
                      className="w-full h-full cursor-pointer hover:opacity-80 transition flex items-center justify-center"
                    >
                      {phone.sellerAvatar ? (
                        <img src={phone.sellerAvatar} alt={phone.sellerName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{phone.sellerName?.[0] || 'م'}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between relative">
                      <div className="flex items-center flex-nowrap min-w-0 w-full gap-1">
                        <span
                          onClick={(e) => {
                            if (phone.businessId) { e.stopPropagation(); onNavigate(`/business-page/${phone.businessId}`); }
                          }}
                          className="font-bold text-[#E7E9EA] text-[13.5px] hover:underline cursor-pointer truncate shrink max-w-[150px] sm:max-w-[200px]"
                        >
                          {phone.sellerName}
                        </span>
                        <VerifiedBadge type={phone.badgeType || (phone.isVerified ? 'gold' : 'none')} size={14.5} className="shrink-0" />
                        <span className="text-[12.5px] text-[#7A828A] truncate min-w-0 shrink" dir="ltr">@{getDefaultHandle(phone)}</span>
                        <span className="text-[#7A828A] text-[12.5px] mx-0.5 shrink-0">·</span>
                        <span className="text-[#71767B] text-[10.5px] whitespace-nowrap shrink-0">{formatPhoneTimeAgo(phone.createdAt)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTweetMenuId((prev) => (prev === phone.id ? null : phone.id));
                        }}
                        className="text-[#71767B] hover:text-[#E5B800] p-1.5 rounded-full hover:bg-[#E5B800]/10 transition shrink-0 cursor-pointer"
                        title="المزيد"
                      >
                        <MoreHorizontal size={14} className="rotate-90 text-[#7A828A] hover:text-[#E5B800] transition" />
                      </button>

                      {activeTweetMenuId === phone.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-7 z-30 min-w-[140px] rounded-xl bg-[#09090B] border border-[#2F3336] shadow-xl py-1 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(`${phone.description || phone.name}${phone.price > 0 ? ` - ${phone.price.toLocaleString()} ر.ي` : ''}`);
                              setActiveTweetMenuId(null);
                              showToast('تم نسخ نص التغريدة', 'success', 2000);
                            }}
                            className="w-full text-right px-3 py-2 text-white hover:bg-white/10 transition cursor-pointer"
                          >
                            نسخ النص
                          </button>
                          {phone.authorId === activeAuthorKey && (
                            <button
                              type="button"
                              onClick={() => deleteOwnPhonePost(phone.id)}
                              className="w-full text-right px-3 py-2 text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                            >
                              حذف التغريدة
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* المنشور المجاني: نص اجتماعي طبيعي */}
                    <p className="mt-0.5 text-[13.5px] leading-[19.5px] text-[#E7E9EA] whitespace-pre-wrap break-words font-normal select-text">
                      {phone.description
                        ? `${phone.description}${phone.price > 0 ? `
السعر: ${phone.price.toLocaleString()} ر.ي` : ''}`
                        : `${phone.name}${phone.storage && phone.storage !== 'لا ينطبق' ? ` · ${phone.storage}` : ''}${phone.condition ? ` · ${phone.condition}` : ''}${phone.price > 0 ? ` — ${phone.price.toLocaleString()} ر.ي` : ''}${phone.city ? ` (${phone.city})` : ''}`}
                    </p>

                    {phone.images?.[0] && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          void recordRealPhoneView(phone.id);
                          setSelectedPhone(phone);
                          setActiveImageIndex(0);
                          setIsLightboxOpen(true);
                        }}
                        className="mt-3 rounded-2xl overflow-hidden border-0 max-h-96 bg-zinc-950 relative cursor-pointer"
                      >
                        <img src={phone.images[0]} alt={phone.name} className="w-full h-full object-cover max-h-96" loading="lazy" />
                        {phone.images.length > 1 && (
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10.5px] font-bold border border-white/10">1 / {phone.images.length}</span>
                        )}
                      </div>
                    )}

                    <XActionBar
                      tweet={{
                        id: phone.id,
                        likes: phone.likesCount ?? 0,
                        likedBy: phone.likedBy ?? [],
                        reposts: phone.repostsCount ?? 0,
                        repostedBy: phone.repostedBy ?? [],
                        replies: phone.repliesCount ?? 0,
                        views: phone.viewsCount ?? 0,
                        isBookmarked: bookmarkedIds.includes(phone.id),
                      }}
                      currentUserId={activeAuthorKey}
                      onReply={() => handleOpenPhone(phone)}
                      onRepost={() => togglePhoneRepost(phone.id)}
                      onLike={() => togglePhoneLike(phone.id)}
                      onBookmark={() => { void handleTogglePhoneBookmark(phone); }}
                      onShare={() => {
                        navigator.clipboard?.writeText(`${phone.description || phone.name}${phone.price > 0 ? ` - ${phone.price.toLocaleString()} ر.ي` : ''}`);
                        showToast('تم نسخ التغريدة للمشاركة', 'success', 2000);
                      }}
                    />
                  </div>
                </div>
              </article>
              )}
              </RealViewObserver>
              {idx === (feedPhones.length >= 8 ? 2 : feedPhones.length >= 4 ? 1 : 0) && (
                <div className="bg-black">
                  <AdBanner section="phones" slot="slot_1" onAdResolved={setSlot1AdId} className="!my-0 border-x-0" />
                </div>
              )}
              {idx === (feedPhones.length >= 8 ? 7 : feedPhones.length >= 2 ? feedPhones.length - 1 : -1) && (
                <div className="bg-black">
                  <AdBanner section="phones" slot="slot_2" enabled={slot1AdId !== undefined} excludeAdIds={slot1AdId ? [slot1AdId] : []} className="!my-0 border-x-0" />
                </div>
              )}
              </React.Fragment>
            ))}

          </div>


          {vipPhones.length === 0 && feedPhones.length === 0 && (
            <div className="space-y-0">
              <div className="bg-black">
                <AdBanner section="phones" slot="slot_1" onAdResolved={setSlot1AdId} className="!my-0 border-x-0" />
              </div>
              {loadingCloudPhones ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2">
                  <XSpinner ariaLabel="جاري تحميل سوق الهاتف" />
                </div>
              ) : (
                <div className="py-14 px-4 text-center space-y-3 border-b border-[#2F3336]/50">
                  <div className="w-11 h-11 rounded-full bg-[#16181C] text-white flex items-center justify-center mx-auto">
                    <Smartphone size={20} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-black text-white">لا توجد عروض منشورة في سوق الهاتف حالياً</p>
                    <p className="text-xs text-[#71767B]">
                      {searchQuery.trim() || activeFiltersCount > 0
                        ? 'جرّب تعديل كلمات البحث أو إزالة الفلاتر لعرض النتائج'
                        : 'كن أول من ينشر جهازاً أو عرضاً في سوق الهاتف'}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {(searchQuery.trim() || activeFiltersCount > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          resetFilters();
                        }}
                        className="px-4 py-2 rounded-full border border-[#2F3336] hover:bg-white/[0.06] text-white text-xs font-bold cursor-pointer transition"
                      >
                        مسح الفلاتر
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="px-5 py-2 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black cursor-pointer transition"
                    >
                      + نشر إعلان الآن
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {feedPhones.length > 0 && (
            <div ref={bottomSentinelRef} className="py-3 flex items-center justify-center">
              {isLoadingMore || visibleCount < feedPhones.length ? (
                <XSpinner ariaLabel="جاري تحميل المزيد" />
              ) : (
                <span className="text-[11px] text-[#7A828A]">تم عرض كل النتائج</span>
              )}
            </div>
          )}
          {embedded && !selectedPhone && !isAddModalOpen && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="fixed bottom-20 left-4 z-40 w-14 h-14 rounded-full bg-white hover:bg-zinc-200 active:scale-95 text-black flex items-center justify-center shadow-lg shadow-black/60 transition cursor-pointer"
              title="إعلان جديد"
            >
              <Plus size={24} className="stroke-[2.2]" />
            </button>
          )}
        </div>
      )}

      {isLightboxOpen && selectedPhone && (
        <UnifiedMarketLightbox
          item={selectedPhone}
          categoryLabel={CATEGORY_LABEL_MAP[selectedPhone.category] || 'هاتف'}
          activeImageIndex={activeImageIndex}
          onChangeImageIndex={setActiveImageIndex}
          onClose={() => setIsLightboxOpen(false)}
          onOpenBusiness={(bizId) => onNavigate(`/business-page/${bizId}`)}
        />
      )}

      {/* نافذة إضافة إعلان: جميع الحقول قوائم منسدلة باستثناء السعر بالريال اليمني */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[150] bg-black sm:bg-black/80 flex items-center justify-center sm:p-4" onClick={() => setIsAddModalOpen(false)}>
          <form
            onSubmit={handleSubmitPhone}
            className="bg-black sm:border sm:border-[#2F3336] sm:rounded-2xl w-full sm:max-w-md h-full sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden text-white"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2F3336]/60 shrink-0">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white flex items-center justify-center transition cursor-pointer" aria-label="إغلاق">
                  <X size={18} />
                </button>
                <span className="text-[13px] font-black text-white">نشر في سوق الهاتف</span>
                <button type="submit" disabled={isSubmittingPhone} className="px-5 py-1.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-50 text-black font-black text-[13px] transition cursor-pointer">
                  {isSubmittingPhone ? 'جاري النشر...' : 'نشر'}
                </button>
              </div>

              <div className="px-4 pt-3 pb-2.5 border-b border-[#2F3336]/40 space-y-2.5 shrink-0 bg-black">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setComposeKind('free')}
                    className={`py-2 px-3 rounded-full border text-xs font-bold transition cursor-pointer ${
                      composeKind === 'free'
                        ? 'bg-white text-black border-white font-black'
                        : 'bg-black text-zinc-300 border-[#2F3336] hover:border-white/40'
                    }`}
                  >
                    منشور عادي (مجاني)
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposeKind('paid')}
                    className={`py-2 px-3 rounded-full border text-xs font-bold transition cursor-pointer ${
                      composeKind === 'paid'
                        ? 'bg-white text-black border-white font-black'
                        : 'bg-black text-zinc-300 border-[#2F3336] hover:border-white/40'
                    }`}
                  >
                    إعلان سوق مدفوع
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#7A828A] px-0.5 gap-2 flex-wrap">
                  <span>
                    {composeKind === 'free' ? (
                      <>حسابك: <strong className="text-white">{tierLimits.label}</strong></>
                    ) : (
                      <>الباقة: <strong className="text-emerald-400">{tierLimits.adPackageName || 'غير مشترك'}</strong></>
                    )}
                  </span>
                  <span className="tabular-nums">
                    {composeKind === 'free'
                      ? `المجاني اليوم: ${usageStats.todayFreeCount} / ${tierLimits.dailyFree}`
                      : `المتبقي: ${tierLimits.remainingPosts} من ${tierLimits.monthlyFeatured} منشور`}
                  </span>
                </div>

                {composeKind === 'paid' && (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'basic' as PhonePostTier, label: 'إعلان مميز', sub: 'فضي · 4 صور', locked: !tierLimits.canBasic },
                        { id: 'pro' as PhonePostTier, label: 'إعلان ممول', sub: 'أزرق · 6 صور', locked: !tierLimits.canPro },
                        { id: 'vip' as PhonePostTier, label: 'VIP مثبت', sub: 'بنفسجي · 8 صور', locked: !tierLimits.canVip },
                      ].map((pkg) => (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => {
                            if (pkg.locked) {
                              setIsAddModalOpen(false);
                              setAdWizardInitialType('phone_feed');
                              setIsAdWizardOpen(true);
                              return;
                            }
                            setSelectedAdTier(pkg.id);
                          }}
                          className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                            pkg.locked
                              ? 'border-[#2F3336]/60 bg-black text-zinc-500 opacity-75 hover:border-white/30'
                              : selectedAdTier === pkg.id
                                ? 'border-white bg-white/10 text-white'
                                : 'border-[#2F3336] bg-[#0B0B0B] text-zinc-300 hover:border-white/40'
                          }`}
                        >
                          <div className="text-[11px] font-black text-white flex items-center justify-center gap-1">
                            {pkg.locked && <Lock size={10} className="text-zinc-400 shrink-0" />}
                            <span>{pkg.label}</span>
                          </div>
                          <div className="text-[9.5px] text-[#71767B]">{pkg.locked ? 'اضغط للاشتراك' : pkg.sub}</div>
                        </button>
                      ))}
                    </div>
                    {activePhoneAdOrder && activePhoneAdOrder.remaining_highlights > 0 && (
                      <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] text-[11px] cursor-pointer">
                        <span className="text-zinc-200 font-bold">
                          إبراز المنشور (المتبقي: {activePhoneAdOrder.remaining_highlights})
                        </span>
                        <input
                          type="checkbox"
                          checked={highlightPost}
                          onChange={(e) => setHighlightPost(e.target.checked)}
                        />
                      </label>
                    )}
                  </div>
                )}

                {limitBlockReason && (
                  <div className="py-2 px-2.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-zinc-300 leading-relaxed">{limitBlockReason}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddModalOpen(false);
                        setAdWizardInitialType('phone_feed');
                        setIsAdWizardOpen(true);
                      }}
                      className="px-3.5 py-1 rounded-full bg-white hover:bg-zinc-200 text-black font-black shrink-0 cursor-pointer transition"
                    >
                      اشترك الآن
                    </button>
                  </div>
                )}
              </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {(myBusinessPage || profile) && (
                <div className="pb-2.5 border-b border-[#2F3336]/50 flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0 text-white font-bold">
                    {(myBusinessPage?.avatarUrl || profile?.avatar_url) ? <img src={myBusinessPage?.avatarUrl || profile?.avatar_url} alt="" className="w-full h-full object-cover" /> : <span>{(myBusinessPage?.name || profile?.full_name)?.[0] || 'م'}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-white text-xs truncate">{myBusinessPage?.name || profile?.full_name}</span>
                      <VerifiedBadge type={myBusinessPage ? ((myBusinessPage.verificationType as BadgeType) || (myBusinessPage.isVerified ? 'gold' : 'none')) : 'none'} size={13} />
                    </div>
                    <div className="text-[11px] text-[#7A828A] truncate" dir="ltr">@{myBusinessPage?.username || (profile as any)?.username || (profile?.email ? profile.email.split('@')[0] : 'account')}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-white text-[10px] font-bold shrink-0">{myBusinessPage ? 'صفحة المنشأة' : 'حسابك'}</span>
                </div>
              )}

              {composeKind === 'free' ? (
                  <div className="space-y-3">
                    <div>
                      <label className="text-[11px] text-[#7A828A] block mb-1">نص التغريدة *</label>
                      <textarea
                        rows={4}
                        value={freeTweetText}
                        onChange={(e) => setFreeTweetText(e.target.value)}
                        placeholder="شارك تغريدتك عن هاتف أو عرض بحرية (مثال: للبيع آيفون 15 استخدام بسيط ومع كامل الملحقات...)"
                        className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-3 text-xs text-white outline-none caret-white resize-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#7A828A] block mb-1">السعر (اختياري - ر.ي)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="اتركه فارغاً إذا لم ترغب بذكر السعر"
                        value={freeOptionalPrice}
                        onChange={(e) => setFreeOptionalPrice(fmtAmt(e.target.value))}
                        className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setFreeShowOptionalSpecs((prev) => !prev)}
                      className="text-[11px] text-[#E5B800] font-bold hover:underline cursor-pointer"
                    >
                      {freeShowOptionalSpecs ? '− إخفاء تفاصيل الهاتف الاختيارية' : '+ إضافة اسم الهاتف والموديل والحالة (اختياري)'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 p-2.5 rounded-xl border border-[#E5B800]/30 bg-[#E5B800]/[0.03]">
                    
                    <div>
                      <label className="text-[11px] text-[#7A828A] block mb-1">نص زر الإجراء</label>
                      <YRSelect
                        compact
                        value={adCtaLabel}
                        onChange={setAdCtaLabel}
                        options={[
                          { value: 'تواصل معنا', label: 'تواصل معنا' },
                          { value: 'تسوق الآن', label: 'تسوق الآن' },
                          { value: 'احصل عليه الآن', label: 'احصل عليه الآن' },
                          { value: 'اطلب عبر واتساب', label: 'اطلب عبر واتساب' },
                        ]}
                      />
                    </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[11px] text-[#7A828A] block mb-1">رقم الهاتف *</label>
                          <input
                            type="tel"
                            inputMode="numeric"
                            dir="ltr"
                            maxLength={9}
                            value={sellerPhone}
                            onChange={(e) => {
                              setSellerPhone(normalizeYemenPhone(e.target.value));
                              if (!sellerPhoneTouched) setSellerPhoneTouched(true);
                            }}
                            onBlur={() => setSellerPhoneTouched(true)}
                            className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                          />
                          {sellerPhoneTouched && !isValidYemenPhone(normalizeYemenPhone(sellerPhone)) && (
                            <p className="text-[11px] text-rose-400 mt-1">الرقم خاطئ</p>
                          )}
                        </div>
                        <div>
                          <label className="text-[11px] text-[#7A828A] block mb-1">الموقع</label>
                          <input
                            type="text"
                            value={adLocationOrSite}
                            onChange={(e) => setAdLocationOrSite(e.target.value)}
                            className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white outline-none caret-white"
                          />
                        </div>
                      </div>
                  </div>
                )}

                {(composeKind === 'paid' || freeShowOptionalSpecs) && (
                <>
                  <div>
                    <label className="text-[11px] text-[#7A828A] block mb-1">القسم *</label>
                    <YRSelect
                      value={phoneCategory}
                      placeholder="اختر القسم..."
                      onChange={(val) => handleCategoryChange(val as PhoneCategory)}
                      options={[
                        { value: 'phones', label: 'الهواتف' },
                        { value: 'tablets', label: 'الآيبادات والأجهزة اللوحية' },
                        { value: 'laptops', label: 'الحواسيب واللابتوبات' },
                        { value: 'accessories', label: 'الإكسسوارات' },
                        { value: 'maintenance', label: 'الصيانة والبرمجة' },
                        { value: 'sim_services', label: 'الشرائح وخدمات الاتصال' },
                      ]}
                    />
                  </div>

                  {phoneCategory && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {brandFieldCfg.visible && (
                        <div>
                          <label className="text-[11px] text-[#7A828A] block mb-1">{brandFieldCfg.label} {brandFieldCfg.required ? '*' : ''}</label>
                          <YRSelect
                            value={phoneBrand}
                            placeholder={brandFieldCfg.placeholder}
                            allowCustom
                            onChange={handleBrandChange}
                            options={brandFieldCfg.options}
                          />
                        </div>
                      )}
                      {modelFieldCfg.visible && (
                        <div>
                          <label className="text-[11px] text-[#7A828A] block mb-1">{modelFieldCfg.label} {modelFieldCfg.required ? '*' : ''}</label>
                          <YRSelect
                            value={phoneModel}
                            placeholder={phoneBrand ? modelFieldCfg.placeholder : 'اختر الشركة أولاً أو اكتب يدوياً...'}
                            allowCustom
                            onChange={setPhoneModel}
                            options={modelFieldCfg.options}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              <div>
                  <label className="text-[11px] text-[#7A828A] block mb-1">الصور ({composeKind === 'free' ? 'اختياري حتى 4 صور' : `1 إلى ${maxImagesForPhoneModal} صور حسب باقتك`})</label>
                <label className="relative overflow-hidden w-full py-2.5 rounded-xl border border-dashed border-[#2F3336] hover:border-white text-white/80 flex items-center justify-center gap-2 text-xs font-bold transition cursor-pointer">
                  <Upload size={14} className="text-white" /><span>اختر الصور ({uploadedImages.length}/{maxImagesForPhoneModal})</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImagesUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
                {uploadedImages.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {uploadedImages.map((img, i) => (
                      <div key={i} className="relative h-16 rounded-xl overflow-hidden border border-[#2F3336]">
                        <img src={img} alt="" className="w-full h-full object-cover" />
                        <button type="button" onClick={() => removeUploadedImage(i)} className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"><Trash2 size={11} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {(composeKind === 'paid' || freeShowOptionalSpecs) && (
                <>
                  {isDeviceCat && (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        {storageFieldCfg.visible && (
                          <div>
                            <label className="text-[11px] text-[#7A828A] block mb-1">{storageFieldCfg.label}{storageFieldCfg.required ? ' *' : ''}</label>
                            <YRSelect compact allowCustom placeholder={storageFieldCfg.placeholder} value={phoneStorage} onChange={setPhoneStorage} options={storageFieldCfg.options} />
                          </div>
                        )}
                        {ramFieldCfg.visible && (
                          <div>
                            <label className="text-[11px] text-[#7A828A] block mb-1">{ramFieldCfg.label}{ramFieldCfg.required ? ' *' : ''}</label>
                            <YRSelect compact allowCustom placeholder={ramFieldCfg.placeholder} value={phoneRam} onChange={setPhoneRam} options={ramFieldCfg.options} />
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {processorFieldCfg.visible && (
                          <div>
                            <label className="text-[11px] text-[#7A828A] block mb-1">{processorFieldCfg.label}{processorFieldCfg.required ? ' *' : ''}</label>
                            <YRSelect compact allowCustom placeholder={processorFieldCfg.placeholder} value={phoneProcessor} onChange={setPhoneProcessor} options={processorFieldCfg.options} />
                          </div>
                        )}
                        {simFieldCfg.visible && (
                          <div>
                            <label className="text-[11px] text-[#7A828A] block mb-1">{simFieldCfg.label}{simFieldCfg.required ? ' *' : ''}</label>
                            <YRSelect compact allowCustom placeholder={simFieldCfg.placeholder} value={phoneSim} onChange={setPhoneSim} options={simFieldCfg.options} />
                          </div>
                        )}
                      </div>
                      {(phoneCategory === 'laptops' || phoneCategory === 'tablets') && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="text-[11px] text-[#7A828A] block mb-1">مقاس الشاشة</label>
                            <YRSelect compact allowCustom placeholder="اختر المقاس..." value={phoneScreenSize} onChange={setPhoneScreenSize} options={SCREEN_SIZE_OPTIONS} />
                          </div>
                          {phoneCategory === 'laptops' ? (
                            <div>
                              <label className="text-[11px] text-[#7A828A] block mb-1">كرت الشاشة</label>
                              <YRSelect compact allowCustom placeholder="اختر كرت الشاشة..." value={phoneGpu} onChange={setPhoneGpu} options={GPU_OPTIONS} />
                            </div>
                          ) : (
                            <div />
                          )}
                        </div>
                      )}
                    </>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {conditionFieldCfg.visible && (
                      <div>
                        <label className="text-[11px] text-[#7A828A] block mb-1">{conditionFieldCfg.label} *</label>
                        <YRSelect compact allowCustom placeholder={conditionFieldCfg.placeholder} value={phoneCondition} onChange={setPhoneCondition} options={conditionFieldCfg.options} />
                      </div>
                    )}
                    {colorFieldCfg.visible && (
                      <div>
                        <label className="text-[11px] text-[#7A828A] block mb-1">{colorFieldCfg.label}{colorFieldCfg.required ? ' *' : ''}</label>
                        <YRSelect compact allowCustom placeholder={colorFieldCfg.placeholder} value={phoneColor} onChange={setPhoneColor} options={colorFieldCfg.options} />
                      </div>
                    )}
                    {deliveryFieldCfg.visible && (
                      <div>
                        <label className="text-[11px] text-[#7A828A] block mb-1">{deliveryFieldCfg.label}{deliveryFieldCfg.required ? ' *' : ''}</label>
                        <YRSelect compact allowCustom placeholder={deliveryFieldCfg.placeholder} value={phoneDelivery} onChange={setPhoneDelivery} options={deliveryFieldCfg.options} />
                      </div>
                    )}
                  </div>

                  {defectsFieldCfg.visible && (
                    <div>
                      <label className="text-[11px] text-[#7A828A] block mb-1">{defectsFieldCfg.label} (اختياري)</label>
                      <YRSelect
                        compact
                        allowCustom
                        placeholder={defectsFieldCfg.placeholder}
                        customPlaceholder="اكتب الملاحظة أو العيب يدوياً (مثال: كسر بسيط بالزاوية)..."
                        value={phoneDefects}
                        onChange={setPhoneDefects}
                        options={defectsFieldCfg.options}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] text-[#E5B800] font-bold block mb-1">السعر *</label>
                      <input
                        type="text" inputMode="numeric"
                        required={composeKind === "paid"}
                        placeholder="مثال: 600"
                        value={phonePrice}
                        onChange={(e) => setPhonePrice(fmtAmt(e.target.value))}
                        className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#7A828A] block mb-1">العملة *</label>
                      <YRSelect
                        compact
                        value={phoneCurrency}
                        onChange={(v) => setPhoneCurrency((v as 'YER' | 'USD' | 'SAR') || 'YER')}
                        options={[
                          { value: 'YER', label: 'ريال يمني' },
                          { value: 'USD', label: 'دولار' },
                          { value: 'SAR', label: 'ريال سعودي' },
                        ]}
                      />
                    </div>
                    {negotiableFieldCfg.visible && (
                      <div>
                        <label className="text-[11px] text-[#7A828A] block mb-1">{negotiableFieldCfg.label}{negotiableFieldCfg.required ? ' *' : ''}</label>
                        <YRSelect compact allowCustom placeholder={negotiableFieldCfg.placeholder} value={phoneNegotiable} onChange={setPhoneNegotiable} options={negotiableFieldCfg.options} />
                      </div>
                    )}
                    {cityFieldCfg.visible && (
                      <div>
                        <label className="text-[11px] text-[#7A828A] block mb-1">{cityFieldCfg.label} *</label>
                        <YRSelect compact allowCustom placeholder={cityFieldCfg.placeholder} value={phoneCity} onChange={setPhoneCity} options={cityFieldCfg.options} />
                      </div>
                    )}
                  </div>

                  {extraAdminFields.length > 0 && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#2F3336]/40">
                      {extraAdminFields.map((ef) => (
                        <div key={ef.id} className={ef.field_type === 'textarea' ? 'col-span-2' : ''}>
                          <label className="text-[11px] text-[#7A828A] block mb-1">
                            {ef.label}{ef.is_required ? ' *' : ''}
                          </label>
                          {ef.field_type === 'select' ? (
                            <YRSelect
                              compact
                              allowCustom
                              placeholder={ef.placeholder || `اختر ${ef.label}...`}
                              value={customFieldValues[ef.field_key] || ''}
                              onChange={(val) => setCustomFieldValues((prev) => ({ ...prev, [ef.field_key]: val }))}
                              options={ef.options.filter((o) => o.is_active).map((o) => ({ value: o.option_value, label: o.option_label }))}
                            />
                          ) : (
                            <input
                              type={ef.field_type === 'number' ? 'number' : 'text'}
                              value={customFieldValues[ef.field_key] || ''}
                              onChange={(e) => setCustomFieldValues((prev) => ({ ...prev, [ef.field_key]: e.target.value }))}
                              placeholder={ef.placeholder || ef.label}
                              className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white outline-none caret-white"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </form>
        </div>
      )}

      <XFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        title="تصفية النتائج"
        activeFiltersCount={activeFiltersCount}
        onReset={resetFilters}
        resultsCount={filteredPhones.length}
        fields={[
          {
            label: 'القسم',
            value: activeTab,
            onChange: (v) => { setActiveTab(v as any); setSelectedBrand('all'); },
            options: [
              { value: 'all', label: 'كل الأقسام' },
              { value: 'phones', label: 'الهواتف' },
              { value: 'tablets', label: 'الآيبادات والأجهزة اللوحية' },
              { value: 'laptops', label: 'الحواسيب واللابتوبات' },
              { value: 'accessories', label: 'الإكسسوارات' },
              { value: 'maintenance', label: 'الصيانة والبرمجة' },
              { value: 'sim_services', label: 'الشرائح وخدمات الاتصال' },
            ],
          },
          {
            label: 'الشركة',
            value: selectedBrand,
            onChange: setSelectedBrand,
            options: [
              { value: 'all', label: 'جميع الشركات' },
              ...(activeTab === 'phones' || activeTab === 'tablets'
                ? PHONE_BRANDS
                : activeTab === 'laptops'
                ? COMPUTER_BRANDS
                : [...PHONE_BRANDS, ...COMPUTER_BRANDS, ...EXTRA_BRANDS]
              ).map((b) => ({ value: b.id, label: b.label })),
            ],
          },
          {
            label: 'الحالة',
            value: selectedCondition,
            onChange: setSelectedCondition,
            options: [{ value: 'all', label: 'كل الحالات' }, ...CONDITION_OPTIONS],
          },
          {
            label: 'السعة التخزينية',
            value: selectedStorage,
            onChange: setSelectedStorage,
            options: [{ value: 'all', label: 'الكل' }, ...STORAGE_OPTIONS.filter((o) => o.value !== 'لا ينطبق')],
          },
          {
            label: 'التفاوض',
            value: selectedNegotiable,
            onChange: setSelectedNegotiable,
            options: [{ value: 'all', label: 'الكل' }, { value: 'نعم', label: 'قابل للتفاوض' }, { value: 'لا', label: 'سعر نهائي' }],
          },
          {
            label: 'المحافظة',
            value: selectedCity,
            onChange: setSelectedCity,
            options: YEMEN_GOV_FILTER_OPTIONS,
          },
        ]}
      />

      <AdSubscriptionWizardModal
        isOpen={isAdWizardOpen}
        onClose={() => setIsAdWizardOpen(false)}
        initialAdType={adWizardInitialType}
        initialSectionId="phones"
        businessId={myBusinessPage?.id || null}
        onOrderSubmitted={() => {
          if (currentUserId) {
            adSubscriptionsService.getMyActivePhoneOrders(currentUserId).then(setActivePhoneAdOrders).catch(() => {});
          }
          showToast('تم إرسال طلب الاشتراك الإعلاني بنجاح وبانتظار مراجعة الإدارة', 'success', 4000);
        }}
      />
    </div>
  );
};
