import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Upload,
  Trash2,
  ArrowRight,
  MessageCircle,
  Phone,
  Layers,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { trackMarketEvent } from '../../services/marketIntelligenceTracker';
import {
  checkUserActionAllowed,
  uploadSocialImage,
} from '../../services/socialService';
import { getMyBusinessPage, type BusinessPageRecord } from '../../services/businessPageService';
import {
  createTabSpecializedListing,
  fetchTabListings,
} from '../../services/communityTabsAdminService';
import type { CommunitySection, SpecializedMarketKind } from '../../services/sectionsService';
import { YRSelect, type YRSelectOption } from '../common/YRSelect';
import {
  XFilterModal,
  toArabicMarketError,
  toWaLink,
} from '../common/XMarketUI';
import { AdBanner } from '../common/AdBanner';
import { VerifiedBadge, type BadgeType } from '../common/VerifiedBadge';
import { XSpinner } from '../ui/LoadingSpinner';
import { XActionBar } from '../feed/XActionBar';
import {
  type PhoneCardData,
  type PhoneCardSpec,
  type PhonePostTier,
  PhoneVipBanner,
  PhoneProAdCard,
  PhoneBasicAdCard,
  buildPhoneWaText,
} from '../phones/PhoneTierCards';

interface TierMarketSectionViewProps {
  section: CommunitySection;
  marketKind: Exclude<SpecializedMarketKind, null>;
  searchQuery: string;
  cityFilter: string;
  sortBy: string;
  externalOpenComposerSignal?: number;
  externalOpenFilterSignal?: number;
  onActiveFiltersCountChange?: (count: number) => void;
}

const GOV_OPTIONS: YRSelectOption[] = [
  { value: 'صنعاء', label: 'صنعاء' },
  { value: 'عدن', label: 'عدن' },
  { value: 'تعز', label: 'تعز' },
  { value: 'حضرموت', label: 'حضرموت' },
  { value: 'إب', label: 'إب' },
  { value: 'ذمار', label: 'ذمار' },
  { value: 'الحديدة', label: 'الحديدة' },
  { value: 'أخرى', label: 'أخرى' },
];

// ======================== قوائم سوق الطاقة ========================
const ENERGY_PRODUCT_TYPES: YRSelectOption[] = [
  { value: 'بطارية', label: 'بطارية' },
  { value: 'لوح شمسي', label: 'لوح شمسي' },
  { value: 'انفرتر', label: 'انفرتر' },
  { value: 'نظام كامل', label: 'نظام كامل' },
  { value: 'سخان شمسي', label: 'سخان شمسي' },
  { value: 'منظم شحن', label: 'منظم شحن' },
  { value: 'أخرى', label: 'أخرى' },
];

const SOLAR_TANK_CAPACITIES: YRSelectOption[] = [
  { value: '150 لتر', label: '150 لتر' },
  { value: '200 لتر', label: '200 لتر' },
  { value: '100 لتر', label: '100 لتر' },
  { value: '300 لتر', label: '300 لتر' },
  { value: 'أخرى', label: 'أخرى' },
];

const SOLAR_TUBE_TYPES: YRSelectOption[] = [
  { value: 'أنابيب مفرغة', label: 'أنابيب مفرغة' },
  { value: 'ألواح مسطحة', label: 'ألواح مسطحة' },
  { value: 'أخرى', label: 'أخرى' },
];

const SOLAR_WARRANTY_OPTIONS: YRSelectOption[] = [
  { value: 'سنة', label: 'سنة' },
  { value: 'سنتان', label: 'سنتان' },
  { value: '5 سنوات', label: '5 سنوات' },
  { value: '6 أشهر', label: '6 أشهر' },
  { value: 'أخرى', label: 'أخرى' },
];

const BATTERY_TYPES: YRSelectOption[] = [
  { value: 'ليثيوم LiFePO4', label: 'ليثيوم LiFePO4' },
  { value: 'جل', label: 'جل' },
  { value: 'ليثيوم أيون', label: 'ليثيوم أيون' },
  { value: 'AGM', label: 'AGM' },
  { value: 'أسيد', label: 'أسيد' },
  { value: 'أخرى', label: 'أخرى' },
];

const BATTERY_CAPACITIES: YRSelectOption[] = [
  { value: '200 أمبير', label: '200 أمبير' },
  { value: '150 أمبير', label: '150 أمبير' },
  { value: '100 أمبير', label: '100 أمبير' },
  { value: '250 أمبير', label: '250 أمبير' },
  { value: '300 أمبير', label: '300 أمبير' },
  { value: '5 كيلو واط', label: '5 كيلو واط' },
  { value: '10 كيلو واط', label: '10 كيلو واط' },
  { value: '15 كيلو واط', label: '15 كيلو واط' },
  { value: '50 أمبير', label: '50 أمبير' },
  { value: 'أخرى', label: 'أخرى' },
];

const BATTERY_VOLTAGES: YRSelectOption[] = [
  { value: '12 فولت', label: '12 فولت' },
  { value: '24 فولت', label: '24 فولت' },
  { value: '48 فولت', label: '48 فولت' },
  { value: '51.2 فولت', label: '51.2 فولت' },
  { value: 'أخرى', label: 'أخرى' },
];

const BATTERY_WARRANTIES: YRSelectOption[] = [
  { value: 'سنة', label: 'سنة' },
  { value: 'سنتان', label: 'سنتان' },
  { value: '3 سنوات', label: '3 سنوات' },
  { value: '5 سنوات', label: '5 سنوات' },
  { value: '6 أشهر', label: '6 أشهر' },
  { value: '10 سنوات', label: '10 سنوات' },
  { value: 'بدون ضمان', label: 'بدون ضمان' },
  { value: 'أخرى', label: 'أخرى' },
];

const SYSTEM_POWER_OPTIONS: YRSelectOption[] = [
  { value: '3 كيلو واط', label: '3 كيلو واط' },
  { value: '5 كيلو واط', label: '5 كيلو واط' },
  { value: '8 كيلو واط', label: '8 كيلو واط' },
  { value: '10 كيلو واط', label: '10 كيلو واط' },
  { value: '1 كيلو واط', label: '1 كيلو واط' },
  { value: '2 كيلو واط', label: '2 كيلو واط' },
  { value: '15 كيلو واط', label: '15 كيلو واط' },
  { value: '20 كيلو واط', label: '20 كيلو واط' },
  { value: '500 واط', label: '500 واط' },
  { value: 'أخرى', label: 'أخرى' },
];

const PANEL_WATT_OPTIONS: YRSelectOption[] = [
  { value: '550 واط', label: '550 واط' },
  { value: '450 واط', label: '450 واط' },
  { value: '300 واط', label: '300 واط' },
  { value: '200 واط', label: '200 واط' },
  { value: '150 واط', label: '150 واط' },
  { value: '600 واط', label: '600 واط' },
  { value: '100 واط', label: '100 واط' },
  { value: 'أخرى', label: 'أخرى' },
];

const PANEL_TYPE_OPTIONS: YRSelectOption[] = [
  { value: 'مونو كريستال', label: 'مونو كريستال' },
  { value: 'ثنائي الوجه', label: 'ثنائي الوجه' },
  { value: 'بولي كريستال', label: 'بولي كريستال' },
  { value: 'أخرى', label: 'أخرى' },
];

const SYSTEM_PANELS_COUNT_OPTIONS: YRSelectOption[] = [
  { value: '4 ألواح', label: '4 ألواح' },
  { value: '6 ألواح', label: '6 ألواح' },
  { value: '8 ألواح', label: '8 ألواح' },
  { value: '2 ألواح', label: 'لوحان' },
  { value: '10 ألواح', label: '10 ألواح' },
  { value: '12 لوح', label: '12 لوح' },
  { value: '16 لوح', label: '16 لوح' },
  { value: '20 لوح فأكثر', label: '20 لوح فأكثر' },
  { value: 'بدون ألواح', label: 'بدون ألواح' },
  { value: 'أخرى', label: 'أخرى' },
];

const CONTROLLER_AMP_OPTIONS: YRSelectOption[] = [
  { value: '60 أمبير', label: '60 أمبير' },
  { value: '40 أمبير', label: '40 أمبير' },
  { value: '30 أمبير', label: '30 أمبير' },
  { value: '80 أمبير', label: '80 أمبير' },
  { value: '100 أمبير', label: '100 أمبير' },
  { value: '20 أمبير', label: '20 أمبير' },
  { value: 'أخرى', label: 'أخرى' },
];

const CONTROLLER_TYPE_OPTIONS: YRSelectOption[] = [
  { value: 'MPPT', label: 'MPPT' },
  { value: 'PWM', label: 'PWM' },
  { value: 'أخرى', label: 'أخرى' },
];

const ENERGY_CONDITIONS: YRSelectOption[] = [
  { value: 'جديد', label: 'جديد' },
  { value: 'مستعمل نظيف', label: 'مستعمل نظيف' },
  { value: 'مستعمل فيه ملاحظة', label: 'مستعمل فيه ملاحظة' },
  { value: 'أخرى', label: 'أخرى' },
];

// ======================== قوائم سوق السيارات ========================
const VEHICLE_TYPES: YRSelectOption[] = [
  { value: 'سيارة', label: 'سيارة' },
  { value: 'دراجة نارية', label: 'دراجة نارية' },
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_BRAND_MODELS: Record<string, string[]> = {
  'تويوتا': ['هايلكس', 'كورولا', 'لاندكروزر', 'كامري', 'برادو', 'راف فور', 'يارس', 'فورتشنر', 'شاص', 'أفالون', 'أخرى'],
  'هيونداي': ['إلنترا', 'توسان', 'سوناتا', 'سانتافي', 'أكسنت', 'أزيرا', 'كريتا', 'H1 / ستاريا', 'أخرى'],
  'كيا': ['سبورتاج', 'سيراتو', 'أوبتيما / K5', 'سورينتو', 'ريو', 'بيكانتو', 'كارنيفال', 'أخرى'],
  'نيسان': ['باترول', 'صني', 'نافارا', 'ألتيما', 'سنترا', 'إكس تريل', 'باثفايندر', 'أخرى'],
  'ميتسوبيشي': ['باجيرو', 'L200', 'لانسر', 'أوتلاندر', 'مونتيرو', 'أتراج', 'أخرى'],
  'سوزوكي': ['جيمني', 'فيتارا', 'سويفت', 'إرتيجا', 'بالينو', 'أخرى'],
  'هوندا': ['أكورد', 'سيفيك', 'CR-V', 'بايلوت', 'سيتي', 'أخرى'],
  'مازدا': ['مازدا 6', 'مازدا 3', 'CX-5', 'CX-9', 'BT-50', 'أخرى'],
  'فورد': ['إكسبلورر', 'F-150', 'تورس', 'فيوجن', 'إيدج', 'موستانج', 'أخرى'],
  'مرسيدس': ['C-Class', 'E-Class', 'S-Class', 'G-Class', 'GLE', 'GLC', 'أخرى'],
  'بي ام دبليو': ['الفئة 5', 'الفئة 3', 'الفئة 7', 'X5', 'X3', 'X6', 'أخرى'],
  'أخرى': ['أخرى'],
};

const CAR_BRAND_OPTIONS: YRSelectOption[] = Object.keys(CAR_BRAND_MODELS).map((b) => ({
  value: b,
  label: b,
}));

const CAR_MODEL_YEAR_OPTIONS: YRSelectOption[] = [
  ...Array.from({ length: 2026 - 1990 + 1 }, (_, idx) => {
    const y = String(2026 - idx);
    return { value: y, label: y };
  }),
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_MILEAGE_OPTIONS: YRSelectOption[] = [
  { value: '10,000-50,000', label: '10,000-50,000' },
  { value: '50,000-100,000', label: '50,000-100,000' },
  { value: '100,000-200,000', label: '100,000-200,000' },
  { value: 'أقل من 10,000', label: 'أقل من 10,000' },
  { value: 'أكثر من 200,000 كم', label: 'أكثر من 200,000 كم' },
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_FUEL_OPTIONS: YRSelectOption[] = [
  { value: 'بنزين', label: 'بنزين' },
  { value: 'ديزل', label: 'ديزل' },
  { value: 'هجين', label: 'هجين' },
  { value: 'كهرباء', label: 'كهرباء' },
  { value: 'غاز', label: 'غاز' },
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_GEAR_OPTIONS: YRSelectOption[] = [
  { value: 'أوتوماتيك', label: 'أوتوماتيك' },
  { value: 'عادي', label: 'عادي' },
  { value: 'CVT', label: 'CVT' },
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_BODY_OPTIONS: YRSelectOption[] = [
  { value: 'سيدان', label: 'سيدان' },
  { value: 'دفع رباعي', label: 'دفع رباعي' },
  { value: 'بيك أب', label: 'بيك أب' },
  { value: 'هاتشباك', label: 'هاتشباك' },
  { value: 'فان', label: 'فان' },
  { value: 'أخرى', label: 'أخرى' },
];

const CAR_COLOR_OPTIONS: YRSelectOption[] = [
  { value: 'أبيض', label: 'أبيض' },
  { value: 'فضي', label: 'فضي' },
  { value: 'أسود', label: 'أسود' },
  { value: 'رمادي', label: 'رمادي' },
  { value: 'أزرق', label: 'أزرق' },
  { value: 'أحمر', label: 'أحمر' },
  { value: 'أخرى', label: 'أخرى' },
];

const MOTO_FUEL_OPTIONS: YRSelectOption[] = [
  { value: 'بنزين', label: 'بنزين' },
  { value: 'كهرباء', label: 'كهرباء' },
  { value: 'أخرى', label: 'أخرى' },
];

const MOTO_ENGINE_CC_OPTIONS: YRSelectOption[] = [
  { value: '150cc', label: '150cc' },
  { value: '125cc', label: '125cc' },
  { value: '200cc', label: '200cc' },
  { value: '250cc', label: '250cc' },
  { value: '100cc', label: '100cc' },
  { value: '50cc', label: '50cc' },
  { value: 'أكثر', label: 'أكثر' },
  { value: 'أخرى', label: 'أخرى' },
];

const MOTO_BATTERY_OPTIONS: YRSelectOption[] = [
  { value: '60 فولت', label: '60 فولت' },
  { value: '48 فولت', label: '48 فولت' },
  { value: '72 فولت', label: '72 فولت' },
  { value: 'أخرى', label: 'أخرى' },
];

const VEHICLE_CONDITIONS: YRSelectOption[] = [
  { value: 'مستعمل نظيف', label: 'مستعمل نظيف' },
  { value: 'جديد وكالة', label: 'جديد وكالة' },
  { value: 'مستعمل فيه ملاحظات', label: 'مستعمل فيه ملاحظات' },
  { value: 'أخرى', label: 'أخرى' },
];

const CTA_LABEL_OPTIONS: YRSelectOption[] = [
  { value: 'واتساب', label: 'واتساب' },
  { value: 'تواصل معنا', label: 'تواصل معنا' },
  { value: 'اطلب عبر واتساب', label: 'اطلب عبر واتساب' },
  { value: 'احصل عليه الآن', label: 'احصل عليه الآن' },
];

const SORT_OPTIONS: YRSelectOption[] = [
  { value: 'newest', label: 'الأحدث أولاً' },
  { value: 'oldest', label: 'الأقدم أولاً' },
  { value: 'price_low', label: 'الأقل سعراً' },
  { value: 'price_high', label: 'الأعلى سعراً' },
  { value: 'popular', label: 'الأكثر تفاعلاً' },
];

function fmtAmt(v: string): string {
  const raw = v.replace(/[^\d]/g, '');
  return raw ? Number(raw).toLocaleString('en-US') : '';
}

function parseAmt(v: string): number {
  return Number(v.replace(/[^\d]/g, '')) || 0;
}

function normalizeYemenPhone(v: string): string {
  return v.replace(/[^\d]/g, '').slice(0, 9);
}

function isValidYemenPhone(v: string): boolean {
  return /^7[01378]\d{7}$/.test(v);
}

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `منذ ${Math.max(1, mins)} د`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `منذ ${hrs} س`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'أمس';
  if (days < 7) return `منذ ${days} أيام`;
  return new Date(iso).toLocaleDateString('en-GB');
}

function getCacheKey(sectionId: string): string {
  return `yr_tab_listings_cache_v1_${sectionId}`;
}

function readCachedRows(sectionId: string): any[] {
  try {
    const raw = localStorage.getItem(getCacheKey(sectionId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedRows(sectionId: string, rows: any[]) {
  try {
    localStorage.setItem(getCacheKey(sectionId), JSON.stringify(rows));
  } catch {}
}

function readIdSet(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const TierMarketSectionView: React.FC<TierMarketSectionViewProps> = ({
  section,
  marketKind,
  searchQuery,
  cityFilter: initialCityFilter,
  sortBy: initialSortBy,
  externalOpenComposerSignal = 0,
  externalOpenFilterSignal = 0,
  onActiveFiltersCountChange,
}) => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const lastComposerSignalRef = useRef<number>(externalOpenComposerSignal);
  const lastFilterSignalRef = useRef<number>(externalOpenFilterSignal);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  const initialCached = useMemo(() => readCachedRows(section.id), [section.id]);
  const [rows, setRows] = useState<any[]>(initialCached);
  const [loading, setLoading] = useState<boolean>(initialCached.length === 0);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [myBusinessPage, setMyBusinessPage] = useState<BusinessPageRecord | null>(null);

  const [likedIds, setLikedIds] = useState<string[]>(() => readIdSet('yr_tab_liked_ids'));
  const [repostedIds, setRepostedIds] = useState<string[]>(() => readIdSet('yr_tab_reposted_ids'));
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => readIdSet('yr_tab_bookmarked_ids'));

  const [activeSubTab, setActiveSubTab] = useState<string>('all');
  const [filterBrand, setFilterBrand] = useState<string>('all');
  const [filterModel, setFilterModel] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterFuel, setFilterFuel] = useState<string>('all');
  const [filterGear, setFilterGear] = useState<string>('all');
  const [filterCondition, setFilterCondition] = useState<string>('all');
  const [filterWarranty, setFilterWarranty] = useState<string>('all');
  const [filterCity, setFilterCity] = useState<string>(initialCityFilter || 'all');
  const [localSortBy, setLocalSortBy] = useState<string>(initialSortBy || 'newest');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const [activeVipIdx, setActiveVipIdx] = useState(0);
  const [slot1AdId, setSlot1AdId] = useState<string | null | undefined>(undefined);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  useEffect(() => {
    if (selectedItemId || isLightboxOpen) {
      document.body.dataset.yrDetailOpen = '1';
    } else {
      document.body.dataset.yrDetailOpen = '0';
    }
    return () => { document.body.dataset.yrDetailOpen = '0'; };
  }, [selectedItemId, isLightboxOpen]);
  const [showLightboxControls, setShowLightboxControls] = useState(true);

  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    window.setTimeout(() => setToastMsg((prev) => (prev?.text === text ? null : prev)), 2800);
  };

  // ======================== حالة نموذج الإعلان ========================
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedTier, setSelectedTier] = useState<PhonePostTier>('basic');
  const [ctaLabel, setCtaLabel] = useState('واتساب');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerPhoneTouched, setSellerPhoneTouched] = useState(false);
  const [priceStr, setPriceStr] = useState('');
  const [governorate, setGovernorate] = useState('صنعاء');
  const [shortNote, setShortNote] = useState('');
  const [uploadedPreviews, setUploadedPreviews] = useState<string[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);

  // حقول سوق الطاقة
  const [energyProductType, setEnergyProductType] = useState('بطارية');
  const [solarTankCap, setSolarTankCap] = useState('150 لتر');
  const [solarTubeType, setSolarTubeType] = useState('أنابيب مفرغة');
  const [energyWarranty, setEnergyWarranty] = useState('سنة');
  const [batteryType, setBatteryType] = useState('ليثيوم LiFePO4');
  const [batteryCap, setBatteryCap] = useState('200 أمبير');
  const [batteryVoltage, setBatteryVoltage] = useState('24 فولت');
  const [systemPower, setSystemPower] = useState('5 كيلو واط');
  const [systemPanelsCount, setSystemPanelsCount] = useState('6 ألواح');
  const [panelWatt, setPanelWatt] = useState('550 واط');
  const [panelType, setPanelType] = useState('مونو كريستال');
  const [controllerAmp, setControllerAmp] = useState('60 أمبير');
  const [controllerType, setControllerType] = useState('MPPT');
  const [energyCondition, setEnergyCondition] = useState('جديد');

  // حقول سوق السيارات
  const [vehicleType, setVehicleType] = useState('سيارة');
  const [carBrand, setCarBrand] = useState('تويوتا');
  const [carTrim, setCarTrim] = useState('هايلكس');
  const [carModelYear, setCarModelYear] = useState('2022');
  const [carMileage, setCarMileage] = useState('10,000-50,000');
  const [carFuel, setCarFuel] = useState('بنزين');
  const [carGear, setCarGear] = useState('أوتوماتيك');
  const [carBody, setCarBody] = useState('سيدان');
  const [carColor, setCarColor] = useState('أبيض');
  const [motoFuel, setMotoFuel] = useState('بنزين');
  const [motoEngineCc, setMotoEngineCc] = useState('150cc');
  const [motoBatteryVolt, setMotoBatteryVolt] = useState('60 فولت');
  const [vehicleCondition, setVehicleCondition] = useState('مستعمل نظيف');

  const resetFilters = () => {
    setActiveSubTab('all');
    setFilterBrand('all');
    setFilterModel('all');
    setFilterYear('all');
    setFilterFuel('all');
    setFilterGear('all');
    setFilterCondition('all');
    setFilterWarranty('all');
    setFilterCity('all');
    setLocalSortBy('newest');
  };

  useEffect(() => {
    resetFilters();
    const cached = readCachedRows(section.id);
    setRows(cached);
    setLoading(cached.length === 0);
  }, [section.id, marketKind]);

  const loadListingsFast = async () => {
    try {
      const listingsData = await fetchTabListings(section.id);
      setRows(listingsData);
      writeCachedRows(section.id, listingsData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadListingsFast();
    supabase.auth.getSession().then(async ({ data: sessionData }) => {
      const u = sessionData?.session?.user;
      if (!u) return;
      setCurrentUserId(u.id);
      const [{ data: prof }, biz] = await Promise.all([
        supabase.from('profiles').select('id, full_name, username, phone, avatar_url').eq('id', u.id).maybeSingle(),
        getMyBusinessPage(u.id).catch(() => null),
      ]);
      if (prof) {
        setProfile(prof);
        setSellerPhone((prev) => prev || normalizeYemenPhone(prof.phone || ''));
      }
      if (biz) setMyBusinessPage(biz);
    });
  }, [section.id]);

  useEffect(() => {
    if (externalOpenComposerSignal > lastComposerSignalRef.current) {
      lastComposerSignalRef.current = externalOpenComposerSignal;
      if (section.allowPosting !== false && section.allowSpecializedAds !== false) {
        setIsComposerOpen(true);
      }
    }
  }, [externalOpenComposerSignal, section.allowPosting, section.allowSpecializedAds]);

  useEffect(() => {
    if (externalOpenFilterSignal > lastFilterSignalRef.current) {
      lastFilterSignalRef.current = externalOpenFilterSignal;
      setIsFilterModalOpen(true);
    }
  }, [externalOpenFilterSignal]);

  // إخفاء أزرار عارض الصور تلقائياً بعد فتح الصورة، وتظهر/تختفي عند النقر
  useEffect(() => {
    if (!isLightboxOpen) return;
    setShowLightboxControls(true);
    const t = window.setTimeout(() => setShowLightboxControls(false), 2000);
    return () => window.clearTimeout(t);
  }, [isLightboxOpen]);

  const handleCarBrandChange = (brand: string) => {
    setCarBrand(brand);
    const models = CAR_BRAND_MODELS[brand] || ['أخرى'];
    setCarTrim(models[0]);
  };

  const handleEnergyProductChange = (prod: string) => {
    setEnergyProductType(prod);
    if (prod === 'سخان شمسي') setEnergyWarranty('سنة');
    else if (prod === 'بطارية') setEnergyWarranty('سنتان');
  };

  const handleImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const remaining = 6 - uploadedPreviews.length;
    const picked = Array.from(files).slice(0, remaining);
    setUploadedFiles((prev) => [...prev, ...picked]);
    picked.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadedPreviews((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (idx: number) => {
    setUploadedPreviews((prev) => prev.filter((_, i) => i !== idx));
    setUploadedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const parsedListings = useMemo(() => {
    return rows
      .map((r) => {
        const fv = r.field_values && typeof r.field_values === 'object' ? r.field_values : {};
        if (fv.adTier === 'free') return null;

        const tier: PhonePostTier =
          fv.adTier === 'vip' || r.is_pinned
            ? 'vip'
            : fv.adTier === 'pro' || r.is_featured
              ? 'pro'
              : 'basic';

        const specs: PhoneCardSpec[] = Array.isArray(fv.specs) ? fv.specs : [];
        const idStr = String(r.id);

        const card: PhoneCardData = {
          id: idStr,
          name: String(r.title || section.label),
          brand: String(fv.brand || fv.primaryType || section.label),
          price: Number(r.price || 0),
          currency: r.currency || 'YER',
          condition: String(fv.condition || ''),
          storage: String(fv.capacity || fv.year || ''),
          city: String(r.city || fv.governorate || ''),
          sellerName: String(fv.sellerName || 'معلن'),
          sellerUsername: String(fv.sellerUsername || 'user'),
          sellerAvatar: fv.sellerAvatar || undefined,
          sellerPhone: String(r.phone || ''),
          isVerified: Boolean(fv.isVerified),
          badgeType: (fv.badgeType as BadgeType) || (fv.isVerified ? 'gold' : 'none'),
          businessId: r.business_id || undefined,
          authorId: r.user_id,
          images: Array.isArray(r.images) ? r.images : [],
          category: marketKind,
          adTier: tier,
          headline: String(r.title || ''),
          description: r.description || '',
          ctaLabel: String(fv.ctaLabel || 'واتساب'),
          contactType: 'whatsapp',
          createdAt: r.created_at,
          viewsCount: Number(r.views_count || 0),
          likesCount: Number(r.likes_count || 0),
          repostsCount: repostedIds.includes(idStr) ? 1 : 0,
          likedBy: likedIds.includes(idStr) && currentUserId ? [currentUserId] : [],
          repostedBy: repostedIds.includes(idStr) && currentUserId ? [currentUserId] : [],
          customSpecs: specs,
        };

        return { card, specs, fv, subType: String(fv.primaryType || '') };
      })
      .filter((x): x is { card: PhoneCardData; specs: PhoneCardSpec[]; fv: Record<string, any>; subType: string } => Boolean(x));
  }, [rows, marketKind, section.label, likedIds, repostedIds, currentUserId]);

  const openedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    const itemId = new URLSearchParams(window.location.search).get('itemId');
    if (!itemId || openedDeepLinkRef.current === itemId || parsedListings.length === 0) return;
    const matched = parsedListings.find((e) => String(e.card.id) === String(itemId));
    if (matched) {
      openedDeepLinkRef.current = itemId;
      setSelectedItemId(matched.card.id);
    }
  }, [parsedListings]);
  const selectedEntry = useMemo(
    () => (selectedItemId ? parsedListings.find((e) => e.card.id === selectedItemId) || null : null),
    [selectedItemId, parsedListings]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const arr = parsedListings.filter(({ card, specs, fv, subType }) => {
      if (activeSubTab !== 'all' && subType !== activeSubTab) return false;
      if (filterCity !== 'all' && !card.city.toLowerCase().includes(filterCity.toLowerCase())) return false;
      if (filterCondition !== 'all' && String(fv.condition || '') !== filterCondition) return false;

      if (marketKind === 'energy') {
        if (filterWarranty !== 'all' && String(fv.warranty || '') !== filterWarranty) return false;
      } else {
        if (filterBrand !== 'all' && String(fv.brand || '') !== filterBrand) return false;
        if (filterModel !== 'all' && String(fv.model || '') !== filterModel) return false;
        if (filterYear !== 'all' && String(fv.year || '') !== filterYear) return false;
        if (filterFuel !== 'all' && String(fv.fuel || '') !== filterFuel) return false;
        if (filterGear !== 'all' && String(fv.gear || '') !== filterGear) return false;
      }

      if (!q) return true;
      const blob = `${card.name} ${card.description || ''} ${card.city} ${card.sellerName} ${specs.map((s) => `${s.k} ${s.v}`).join(' ')}`.toLowerCase();
      return blob.includes(q);
    });

    arr.sort((a, b) => {
      const rank = (t?: PhonePostTier) => (t === 'vip' ? 0 : t === 'pro' ? 1 : 2);
      const rDiff = rank(a.card.adTier) - rank(b.card.adTier);
      if (rDiff !== 0) return rDiff;
      if (localSortBy === 'price_low') return a.card.price - b.card.price;
      if (localSortBy === 'price_high') return b.card.price - a.card.price;
      if (localSortBy === 'popular') return (b.card.likesCount || 0) - (a.card.likesCount || 0);
      const ta = new Date(a.card.createdAt).getTime();
      const tb = new Date(b.card.createdAt).getTime();
      return localSortBy === 'oldest' ? ta - tb : tb - ta;
    });

    return arr;
  }, [
    parsedListings,
    activeSubTab,
    filterCity,
    filterCondition,
    filterWarranty,
    filterBrand,
    filterModel,
    filterYear,
    filterFuel,
    filterGear,
    searchQuery,
    localSortBy,
    marketKind,
  ]);

  const activeFiltersCount =
    (activeSubTab !== 'all' ? 1 : 0) +
    (filterCity !== 'all' ? 1 : 0) +
    (filterCondition !== 'all' ? 1 : 0) +
    (localSortBy !== 'newest' ? 1 : 0) +
    (marketKind === 'energy'
      ? filterWarranty !== 'all'
        ? 1
        : 0
      : (filterBrand !== 'all' ? 1 : 0) +
        (filterModel !== 'all' ? 1 : 0) +
        (filterYear !== 'all' ? 1 : 0) +
        (filterFuel !== 'all' ? 1 : 0) +
        (filterGear !== 'all' ? 1 : 0));

  useEffect(() => {
    onActiveFiltersCountChange?.(activeFiltersCount);
  }, [activeFiltersCount, onActiveFiltersCountChange]);

  const vipEntries = useMemo(() => filteredEntries.filter((e) => e.card.adTier === 'vip'), [filteredEntries]);
  const feedEntries = useMemo(() => filteredEntries.filter((e) => e.card.adTier !== 'vip'), [filteredEntries]);
  const currentVip = vipEntries.length > 0 ? vipEntries[activeVipIdx % vipEntries.length] : null;

  const showTierCards = section.showTierCards !== false;
  const isEmptyState = !loading && filteredEntries.length === 0;

  // تسجيل مشاهدة حقيقية عند فتح التفاصيل أو الصورة
  const recordRealView = async (id: string) => {
    if (viewedIdsRef.current.has(id)) return;
    viewedIdsRef.current.add(id);
    setRows((prev) => {
      const next = prev.map((r) => (String(r.id) === id ? { ...r, views_count: Number(r.views_count || 0) + 1 } : r));
      writeCachedRows(section.id, next);
      return next;
    });
    try {
      const { data } = await supabase.rpc('increment_tab_listing_view', { p_listing_id: id });
      if (typeof data === 'number' && data > 0) {
        setRows((prev) => {
          const next = prev.map((r) => (String(r.id) === id ? { ...r, views_count: data } : r));
          writeCachedRows(section.id, next);
          return next;
        });
      }
    } catch {}
  };

  const handleToggleLike = async (item: PhoneCardData) => {
    const alreadyLiked = likedIds.includes(item.id);
    const delta = alreadyLiked ? -1 : 1;
    const nextLiked = alreadyLiked ? likedIds.filter((x) => x !== item.id) : [...likedIds, item.id];
    setLikedIds(nextLiked);
    try { localStorage.setItem('yr_tab_liked_ids', JSON.stringify(nextLiked)); } catch {}

    setRows((prev) => {
      const next = prev.map((r) =>
        String(r.id) === item.id
          ? { ...r, likes_count: Math.max(0, Number(r.likes_count || 0) + delta) }
          : r
      );
      writeCachedRows(section.id, next);
      return next;
    });

    try {
      const { data } = await supabase.rpc('toggle_tab_listing_like', { p_listing_id: item.id, p_delta: delta });
      if (typeof data === 'number') {
        setRows((prev) => {
          const next = prev.map((r) => (String(r.id) === item.id ? { ...r, likes_count: data } : r));
          writeCachedRows(section.id, next);
          return next;
        });
      }
    } catch {}
  };

  const handleToggleRepost = (item: PhoneCardData) => {
    const already = repostedIds.includes(item.id);
    const next = already ? repostedIds.filter((x) => x !== item.id) : [...repostedIds, item.id];
    setRepostedIds(next);
    try { localStorage.setItem('yr_tab_reposted_ids', JSON.stringify(next)); } catch {}
    showToast(already ? 'تم إلغاء إعادة النشر' : 'تمت إعادة النشر');
  };

  const handleToggleBookmark = (item: PhoneCardData) => {
    const already = bookmarkedIds.includes(item.id);
    const next = already ? bookmarkedIds.filter((x) => x !== item.id) : [...bookmarkedIds, item.id];
    setBookmarkedIds(next);
    try { localStorage.setItem('yr_tab_bookmarked_ids', JSON.stringify(next)); } catch {}
    if (!already) {
      void trackMarketEvent({
        eventType: 'bookmark',
        sectionSlug: section.id,
        categorySlug: item.category || null,
        entityType: 'listing',
        entityId: item.id,
        productKey: item.name,
        governorate: item.city || null,
        source: 'tier_market_bookmark',
        dedupWindow: 'hour',
      });
    }
    showToast(already ? 'تمت الإزالة من المحفوظات' : 'تم الحفظ في العلامات المرجعية');
  };

  const openDetail = (it: PhoneCardData) => {
    setSelectedItemId(it.id);
    setActiveImageIndex(0);
    void recordRealView(it.id);
    const cur = ['YER', 'USD', 'SAR'].includes(it.currency) ? (it.currency as 'YER' | 'USD' | 'SAR') : null;
    void trackMarketEvent({
      eventType: 'listing_view',
      sectionSlug: section.id,
      categorySlug: it.category || null,
      entityType: 'listing',
      entityId: it.id,
      productKey: it.name,
      governorate: it.city || null,
      priceAmount: it.price > 0 ? it.price : null,
      currency: cur,
      source: 'tier_market_detail',
      dedupWindow: 'hour',
    });
  };

  const openLightbox = (it: PhoneCardData) => {
    setSelectedItemId(it.id);
    setActiveImageIndex(0);
    setIsLightboxOpen(true);
    void recordRealView(it.id);
  };

  const openBusinessPage = (bizId: string) => {
    navigate(`/business-page/${bizId}`);
  };

  const filterModalFields = useMemo(() => {
    const govFilterOpts = [{ value: 'all', label: 'جميع المحافظات' }, ...GOV_OPTIONS];
    if (marketKind === 'energy') {
      return [
        { label: 'نوع المنتج', value: activeSubTab, options: [{ value: 'all', label: 'كل المنتجات' }, ...ENERGY_PRODUCT_TYPES], onChange: setActiveSubTab },
        { label: 'الحالة', value: filterCondition, options: [{ value: 'all', label: 'كل الحالات' }, ...ENERGY_CONDITIONS], onChange: setFilterCondition },
        { label: 'الضمان', value: filterWarranty, options: [{ value: 'all', label: 'كل الضمانات' }, ...BATTERY_WARRANTIES], onChange: setFilterWarranty },
        { label: 'المحافظة', value: filterCity, options: govFilterOpts, onChange: setFilterCity },
        { label: 'ترتيب العرض', value: localSortBy, options: SORT_OPTIONS, onChange: setLocalSortBy },
      ];
    }

    const modelOpts =
      filterBrand !== 'all'
        ? [{ value: 'all', label: 'كل الطرازات' }, ...(CAR_BRAND_MODELS[filterBrand] || ['أخرى']).map((m) => ({ value: m, label: m }))]
        : [{ value: 'all', label: 'اختر الشركة أولاً' }];

    return [
      {
        label: 'نوع المركبة',
        value: activeSubTab,
        options: [{ value: 'all', label: 'الكل' }, ...VEHICLE_TYPES],
        onChange: (v: string) => {
          setActiveSubTab(v);
          if (v !== 'سيارة' && v !== 'all') {
            setFilterBrand('all');
            setFilterModel('all');
            setFilterYear('all');
            setFilterGear('all');
          }
        },
      },
      {
        label: 'الشركة',
        value: filterBrand,
        options: [{ value: 'all', label: 'كل الشركات' }, ...CAR_BRAND_OPTIONS],
        onChange: (v: string) => {
          setFilterBrand(v);
          setFilterModel('all');
        },
      },
      { label: 'الطراز / الفئة', value: filterModel, options: modelOpts, onChange: setFilterModel },
      { label: 'الموديل', value: filterYear, options: [{ value: 'all', label: 'كل الموديلات' }, ...CAR_MODEL_YEAR_OPTIONS], onChange: setFilterYear },
      { label: 'نوع الوقود', value: filterFuel, options: [{ value: 'all', label: 'الكل' }, ...CAR_FUEL_OPTIONS], onChange: setFilterFuel },
      { label: 'نوع الجير', value: filterGear, options: [{ value: 'all', label: 'الكل' }, ...CAR_GEAR_OPTIONS], onChange: setFilterGear },
      { label: 'الحالة', value: filterCondition, options: [{ value: 'all', label: 'كل الحالات' }, ...VEHICLE_CONDITIONS], onChange: setFilterCondition },
      { label: 'المحافظة', value: filterCity, options: govFilterOpts, onChange: setFilterCity },
      { label: 'ترتيب العرض', value: localSortBy, options: SORT_OPTIONS, onChange: setLocalSortBy },
    ];
  }, [
    marketKind,
    activeSubTab,
    filterCondition,
    filterWarranty,
    filterCity,
    localSortBy,
    filterBrand,
    filterModel,
    filterYear,
    filterFuel,
    filterGear,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
      showToast('يجب تسجيل الدخول أولاً لنشر إعلان', 'error');
      return;
    }

    const perm = await checkUserActionAllowed(user.id, 'post');
    if (!perm.allowed) {
      showToast(perm.reason || 'تم تقييد النشر لهذا الحساب', 'error');
      return;
    }

    const cleanPhone = normalizeYemenPhone(sellerPhone);
    if (!isValidYemenPhone(cleanPhone)) {
      setSellerPhoneTouched(true);
      showToast('أدخل رقم واتساب يمني صحيح مكون من 9 أرقام يبدأ بـ 7', 'error');
      return;
    }

    const numericPrice = parseAmt(priceStr);
    if (numericPrice <= 0) {
      showToast('يرجى إدخال السعر بالريال اليمني', 'error');
      return;
    }

    if (uploadedFiles.length === 0) {
      showToast('يرجى إضافة صورة واحدة على الأقل للإعلان', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < uploadedFiles.length; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, 10));
        const url = await uploadSocialImage(uploadedFiles[i], 'posts');
        if (url) uploadedUrls.push(url);
      }

      if (uploadedUrls.length === 0) {
        showToast('تعذر رفع الصورة، حاول مرة أخرى', 'error');
        return;
      }

      let generatedTitle = '';
      let specs: PhoneCardSpec[] = [];
      let fieldValues: Record<string, any> = {};

      if (marketKind === 'energy') {
        if (energyProductType === 'سخان شمسي') {
          generatedTitle = `${energyProductType} · ${solarTankCap}`;
          specs = [
            { k: 'السعة', v: solarTankCap },
            { k: 'نوع الأنبوب', v: solarTubeType },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, capacity: solarTankCap, solarTubeType, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'بطارية') {
          generatedTitle = `${energyProductType} ${batteryType} · ${batteryCap}`;
          specs = [
            { k: 'النوع', v: batteryType },
            { k: 'السعة', v: batteryCap },
            { k: 'الجهد', v: batteryVoltage },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, batteryType, capacity: batteryCap, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'نظام كامل') {
          generatedTitle = `نظام طاقة شمسية متكامل · ${systemPower}`;
          specs = [
            { k: 'قدرة النظام', v: systemPower },
            { k: 'نوع البطارية', v: batteryType },
            { k: 'سعة البطارية', v: batteryCap },
            { k: 'الجهد', v: batteryVoltage },
            { k: 'الألواح', v: systemPanelsCount },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, systemPower, batteryType, capacity: batteryCap, voltage: batteryVoltage, systemPanelsCount, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'لوح شمسي') {
          generatedTitle = `لوح شمسي ${panelWatt} · ${panelType}`;
          specs = [
            { k: 'القدرة', v: panelWatt },
            { k: 'النوع', v: panelType },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, capacity: panelWatt, panelType, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'انفرتر') {
          generatedTitle = `انفرتر ${systemPower} · ${batteryVoltage}`;
          specs = [
            { k: 'القدرة', v: systemPower },
            { k: 'الجهد', v: batteryVoltage },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, capacity: systemPower, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'منظم شحن') {
          generatedTitle = `منظم شحن ${controllerType} · ${controllerAmp}`;
          specs = [
            { k: 'النوع', v: controllerType },
            { k: 'السعة', v: controllerAmp },
            { k: 'الجهد', v: batteryVoltage },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, controllerType, capacity: controllerAmp, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else {
          generatedTitle = `${energyProductType} · ${energyCondition}`;
          specs = [
            { k: 'المنتج', v: energyProductType },
            { k: 'الضمان', v: energyWarranty },
            { k: 'الحالة', v: energyCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: energyProductType, warranty: energyWarranty, condition: energyCondition, governorate };
        }
      } else {
        if (vehicleType === 'سيارة') {
          generatedTitle = `${carBrand} ${carTrim} ${carModelYear}`;
          specs = [
            { k: 'الموديل', v: carModelYear },
            { k: 'المشي', v: carMileage },
            { k: 'الوقود', v: carFuel },
            { k: 'الجير', v: carGear },
            { k: 'الهيكل', v: carBody },
            { k: 'اللون', v: carColor },
            { k: 'الحالة', v: vehicleCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: vehicleType, brand: carBrand, model: carTrim, year: carModelYear, mileage: carMileage, fuel: carFuel, gear: carGear, body: carBody, color: carColor, condition: vehicleCondition, governorate };
        } else if (vehicleType === 'دراجة نارية') {
          const powerLabel = motoFuel === 'بنزين' ? motoEngineCc : motoFuel === 'كهرباء' ? motoBatteryVolt : 'أخرى';
          generatedTitle = `دراجة نارية · ${motoFuel} (${powerLabel})`;
          specs = [
            { k: 'الوقود', v: motoFuel },
            { k: motoFuel === 'كهرباء' ? 'قدرة البطارية' : 'سعة المحرك', v: powerLabel },
            { k: 'الحالة', v: vehicleCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: vehicleType, fuel: motoFuel, power: powerLabel, condition: vehicleCondition, governorate };
        } else {
          generatedTitle = `${vehicleType} · ${vehicleCondition}`;
          specs = [
            { k: 'النوع', v: vehicleType },
            { k: 'الحالة', v: vehicleCondition },
            { k: 'المحافظة', v: governorate },
          ];
          fieldValues = { primaryType: vehicleType, condition: vehicleCondition, governorate };
        }
      }

      const sellerName = myBusinessPage?.name || profile?.full_name || 'معلن';
      const sellerUsername = myBusinessPage?.username || profile?.username || 'user';
      const sellerAvatar = myBusinessPage?.avatarUrl || profile?.avatar_url || '';
      const badgeType = myBusinessPage
        ? myBusinessPage.verificationType || (myBusinessPage.isVerified ? 'gold' : 'none')
        : 'none';

      const res = await createTabSpecializedListing({
        sectionId: section.id,
        userId: user.id,
        businessId: myBusinessPage?.id || null,
        title: generatedTitle,
        description: shortNote.trim() || undefined,
        price: numericPrice,
        currency: 'YER',
        city: governorate,
        phone: cleanPhone,
        images: uploadedUrls,
        fieldValues: {
          ...fieldValues,
          adTier: selectedTier,
          ctaLabel,
          specs,
          sellerName,
          sellerUsername,
          sellerAvatar,
          badgeType,
          isVerified: Boolean(myBusinessPage?.isVerified),
        },
        formSnapshot: specs.map((s) => ({ key: s.k, label: s.k, type: 'select' })),
      });

      if (!res.ok) {
        showToast(toArabicMarketError(res.error || 'تعذر نشر الإعلان'), 'error');
        return;
      }

      setShortNote('');
      setPriceStr('');
      setUploadedFiles([]);
      setUploadedPreviews([]);
      setIsComposerOpen(false);
      showToast('تم نشر الإعلان بنجاح', 'success');
      await loadListingsFast();
    } catch (err: any) {
      showToast(toArabicMarketError(err?.message || 'تعذر رفع الصورة أو نشر الإعلان'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCarTrims = (CAR_BRAND_MODELS[carBrand] || ['أخرى']).map((m) => ({ value: m, label: m }));
  const allowBanners = section.allowSponsorAndBanners !== false;

  return (
    <div dir="rtl" className="bg-black text-white pb-20">
      {toastMsg && (
        <div
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-[1000000] px-4 py-2 rounded-full border text-xs font-bold shadow-lg ${
            toastMsg.type === 'error'
              ? 'bg-rose-950 border-rose-500/50 text-rose-200'
              : 'bg-zinc-900 border-[#2F3336] text-white'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <XSpinner size={28} />
        </div>
      ) : !showTierCards ? (
        <div className="py-16 px-4 text-center text-xs text-[#71767B] space-y-1.5">
          <Layers size={22} className="mx-auto text-[#71767B]" />
          <p className="font-bold text-white">بطاقات الإعلانات مخفية مؤقتاً من الإدارة</p>
        </div>
      ) : isEmptyState ? (
        <div className="bg-black">
          {allowBanners && section.allowSlot1Banner !== false && (
            <div className="bg-black">
              <AdBanner section={section.id as any} slot="slot_1" onAdResolved={setSlot1AdId} className="!my-0 border-x-0" />
            </div>
          )}
          <div className="py-16 px-4 text-center text-xs text-[#71767B] space-y-2">
            <p className="font-bold text-white text-sm">
              {searchQuery || activeFiltersCount > 0
                ? 'لا توجد نتائج مطابقة لخيارات البحث الحالية'
                : `لا توجد إعلانات في ${section.label} حتى الآن`}
            </p>
            <p>
              {searchQuery || activeFiltersCount > 0
                ? 'جرّب تعديل كلمات البحث أو تصفير الفلاتر.'
                : 'اضغط على زر (+) لإضافة أول إعلان.'}
            </p>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 px-4 py-1.5 rounded-full border border-[#2F3336] text-white font-bold text-xs hover:border-white transition cursor-pointer"
              >
                إعادة ضبط الفلاتر
              </button>
            )}
          </div>
          {allowBanners && section.allowSlot2Banner !== false && (
            <div className="bg-black">
              <AdBanner
                section={section.id as any}
                slot="slot_2"
                enabled={slot1AdId !== undefined}
                excludeAdIds={slot1AdId ? [slot1AdId] : []}
                className="!my-0 border-x-0"
              />
            </div>
          )}
        </div>
      ) : (
        <div>
          {currentVip && (
            <PhoneVipBanner
              item={currentVip.card}
              categoryLabel={section.label}
              timeAgo={formatTimeAgo(currentVip.card.createdAt)}
              specs={currentVip.specs}
              currentUserId={currentUserId || undefined}
              onOpenDetail={openDetail}
              onOpenImage={openLightbox}
              onOpenBusiness={openBusinessPage}
              onLike={handleToggleLike}
              onRepost={handleToggleRepost}
              onBookmark={handleToggleBookmark}
              onShare={(it) => {
                navigator.clipboard?.writeText(`${it.name} - ${it.price.toLocaleString()} ر.ي`);
                showToast('تم نسخ تفاصيل الإعلان');
              }}
              totalVipCount={vipEntries.length}
              activeVipIndex={activeVipIdx % vipEntries.length}
              onSelectVipIndex={setActiveVipIdx}
            />
          )}

          <div className="divide-y divide-[#2F3336]/60">
            {feedEntries.map(({ card, specs }, idx) => (
              <React.Fragment key={card.id}>
                {card.adTier === 'pro' ? (
                  <PhoneProAdCard
                    item={card}
                    categoryLabel={section.label}
                    timeAgo={formatTimeAgo(card.createdAt)}
                    specs={specs}
                    currentUserId={currentUserId || undefined}
                    onOpenDetail={openDetail}
                    onOpenImage={openLightbox}
                    onOpenBusiness={openBusinessPage}
                    onLike={handleToggleLike}
                    onRepost={handleToggleRepost}
                    onBookmark={handleToggleBookmark}
                    onShare={(it) => {
                      navigator.clipboard?.writeText(`${it.name} - ${it.price.toLocaleString()} ر.ي`);
                      showToast('تم نسخ تفاصيل الإعلان');
                    }}
                  />
                ) : (
                  <PhoneBasicAdCard
                    item={card}
                    categoryLabel={section.label}
                    timeAgo={formatTimeAgo(card.createdAt)}
                    specs={specs}
                    currentUserId={currentUserId || undefined}
                    onOpenDetail={openDetail}
                    onOpenImage={openLightbox}
                    onOpenBusiness={openBusinessPage}
                    onLike={handleToggleLike}
                    onRepost={handleToggleRepost}
                    onBookmark={handleToggleBookmark}
                    onShare={(it) => {
                      navigator.clipboard?.writeText(`${it.name} - ${it.price.toLocaleString()} ر.ي`);
                      showToast('تم نسخ تفاصيل الإعلان');
                    }}
                  />
                )}

                {allowBanners && section.allowSlot1Banner !== false && idx === (feedEntries.length >= 6 ? 1 : 0) && (
                  <div className="bg-black">
                    <AdBanner section={section.id as any} slot="slot_1" onAdResolved={setSlot1AdId} className="!my-0 border-x-0" />
                  </div>
                )}
                {allowBanners && section.allowSlot2Banner !== false && idx === (feedEntries.length >= 2 ? feedEntries.length - 1 : -1) && (
                  <div className="bg-black">
                    <AdBanner
                      section={section.id as any}
                      slot="slot_2"
                      enabled={slot1AdId !== undefined}
                      excludeAdIds={slot1AdId ? [slot1AdId] : []}
                      className="!my-0 border-x-0"
                    />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* نافذة الفلاتر الخاصة بالقسم */}
      <XFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        title={`فلترة ${section.label}`}
        activeFiltersCount={activeFiltersCount}
        onReset={resetFilters}
        resultsCount={filteredEntries.length}
        fields={filterModalFields}
      />

      {/* صفحة تفاصيل الإعلان المستقلة (بدون هيدر وبدون شريط بحث وبدون +) */}
      {selectedEntry &&
        !isLightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-tab-swipe="true"
            dir="rtl"
            className="fixed inset-0 z-[99990] bg-black text-white overflow-y-auto pb-16"
          >
            <div className="sticky top-0 z-20 bg-black/95 backdrop-blur-md border-b border-[#2F3336]/60 px-3 py-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                aria-label="رجوع"
                className="w-8 h-8 rounded-full hover:bg-white/10 active:scale-95 text-white flex items-center justify-center transition cursor-pointer"
              >
                <ArrowRight size={17} />
              </button>
              <h2 className="text-[13.5px] font-bold text-white">تفاصيل الإعلان</h2>
            </div>

            <article className="max-w-2xl mx-auto px-4 pt-3">
              <div className="pb-2.5 flex items-center justify-between gap-2 bg-black">
                <div
                  onClick={() => {
                    if (selectedEntry.card.businessId) {
                      setSelectedItemId(null);
                      openBusinessPage(selectedEntry.card.businessId);
                    }
                  }}
                  className={`flex items-center gap-2.5 min-w-0 flex-1 ${selectedEntry.card.businessId ? 'cursor-pointer' : ''}`}
                >
                  <div className="w-10 h-10 rounded-full bg-black border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0 text-white font-bold text-xs">
                    {selectedEntry.card.sellerAvatar ? (
                      <img src={selectedEntry.card.sellerAvatar} alt={selectedEntry.card.sellerName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{selectedEntry.card.sellerName?.[0] || 'م'}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-bold text-[#E7E9EA] text-[14px] hover:underline truncate max-w-[180px] sm:max-w-[260px]">
                        {selectedEntry.card.sellerName}
                      </span>
                      <VerifiedBadge type={selectedEntry.card.badgeType || (selectedEntry.card.isVerified ? 'gold' : 'none')} size={14} className="shrink-0" />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#71767B] min-w-0">
                      <span className="truncate max-w-[120px]" dir="ltr">@{selectedEntry.card.sellerUsername || 'user'}</span>
                      <span>·</span>
                      <span className="shrink-0">{formatTimeAgo(selectedEntry.card.createdAt)}</span>
                    </div>
                  </div>
                </div>
                {selectedEntry.card.condition && (
                  <span className="shrink-0 text-[11px] font-medium text-[#71767B]">
                    {section.label} · {selectedEntry.card.condition}
                  </span>
                )}
              </div>

              {selectedEntry.card.images.length > 0 && (
                <div className="bg-black">
                  <div
                    className="relative bg-black cursor-pointer select-none overflow-hidden rounded-xl border border-[#2F3336]/80"
                    onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
                    onTouchEnd={(e) => {
                      if (touchStartX.current === null) return;
                      const diff = touchStartX.current - e.changedTouches[0].clientX;
                      if (Math.abs(diff) > 35 && selectedEntry.card.images.length > 1) {
                        setActiveImageIndex((prev) =>
                          diff > 0
                            ? (prev + 1) % selectedEntry.card.images.length
                            : (prev - 1 + selectedEntry.card.images.length) % selectedEntry.card.images.length
                        );
                      }
                      touchStartX.current = null;
                    }}
                    onClick={() => setIsLightboxOpen(true)}
                  >
                    <img
                      src={selectedEntry.card.images[activeImageIndex] || selectedEntry.card.images[0]}
                      alt={selectedEntry.card.name}
                      className="w-full h-auto block"
                    />
                  </div>
                  {selectedEntry.card.images.length > 1 && (
                    <div className="flex justify-center items-center gap-1.5 pt-2">
                      {selectedEntry.card.images.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImageIndex(idx)}
                          className={`h-1 rounded-none transition-all cursor-pointer ${activeImageIndex === idx ? 'w-5 bg-[#FFC500]' : 'w-1.5 bg-[#2F3336]'}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 flex items-baseline justify-between gap-3 flex-wrap">
                <h1 className="text-[15.5px] font-bold text-white leading-snug">{selectedEntry.card.name}</h1>
                {selectedEntry.card.price > 0 && (
                  <span className="text-[14px] font-bold text-[#FFC500] font-mono whitespace-nowrap">
                    {selectedEntry.card.price.toLocaleString()} ر.ي
                  </span>
                )}
              </div>

              {selectedEntry.specs.length > 0 && (
                <div className="pt-3 bg-black grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {selectedEntry.specs.map((r) => (
                    <div key={r.k} className="flex items-center gap-1.5 py-0.5 text-[11.5px] min-w-0">
                      <span className="text-[#71767B] shrink-0">{r.k}:</span>
                      <span className="text-[#E7E9EA] font-medium truncate">{r.v}</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedEntry.card.description && (
                <div dir="auto" className="pt-2.5 bg-black text-[12.5px] leading-[19px] text-[#D6D9DB] whitespace-pre-wrap break-words">
                  {selectedEntry.card.description}
                </div>
              )}

              {selectedEntry.card.sellerPhone && (
                <div className="pt-3.5 bg-black flex items-center gap-2">
                  <a
                    href={toWaLink(selectedEntry.card.sellerPhone, buildPhoneWaText(selectedEntry.card, section.label))}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => { void trackMarketEvent({ eventType: 'contact_click', sectionSlug: section.id, categorySlug: selectedEntry.card.category || null, entityType: 'listing', entityId: selectedEntry.card.id, productKey: selectedEntry.card.name, governorate: selectedEntry.card.city || null, source: 'tier_market_detail', dedupWindow: 'hour', metadata: { channel: 'whatsapp' } }); }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-none border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium"
                  >
                    <MessageCircle size={13.5} />
                    <span>واتساب</span>
                  </a>
                  <a
                    href={`tel:${selectedEntry.card.sellerPhone}`}
                    onClick={() => { void trackMarketEvent({ eventType: 'contact_click', sectionSlug: section.id, categorySlug: selectedEntry.card.category || null, entityType: 'listing', entityId: selectedEntry.card.id, productKey: selectedEntry.card.name, governorate: selectedEntry.card.city || null, source: 'tier_market_detail', dedupWindow: 'hour', metadata: { channel: 'phone' } }); }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-none border border-[#2F3336]/80 bg-transparent text-[#E7E9EA] hover:border-white/50 transition text-[12px] font-medium"
                  >
                    <Phone size={13.5} />
                    <span>اتصال</span>
                  </a>
                </div>
              )}

              <div className="mt-3 py-2.5 border-b border-[#2F3336]/60 text-[12px] text-[#71767B] flex items-center justify-between">
                <span>{formatTimeAgo(selectedEntry.card.createdAt)}{selectedEntry.card.city ? ` · ${selectedEntry.card.city}` : ''}</span>
                <span>{section.label}</span>
              </div>

              <div className="py-1 border-b border-[#2F3336]/60">
                <XActionBar
                  tweet={{
                    id: selectedEntry.card.id,
                    likes: selectedEntry.card.likesCount ?? 0,
                    likedBy: selectedEntry.card.likedBy ?? [],
                    reposts: selectedEntry.card.repostsCount ?? 0,
                    repostedBy: selectedEntry.card.repostedBy ?? [],
                    replies: 0,
                    views: selectedEntry.card.viewsCount ?? 0,
                    isBookmarked: bookmarkedIds.includes(selectedEntry.card.id),
                  }}
                  currentUserId={currentUserId || undefined}
                  onReply={() => showToast(selectedEntry.card.sellerPhone ? 'استخدم زر واتساب أو اتصال للتواصل المباشر' : 'تم تسجيل تفاعلك')}
                  onRepost={() => handleToggleRepost(selectedEntry.card)}
                  onLike={() => handleToggleLike(selectedEntry.card)}
                  onBookmark={() => handleToggleBookmark(selectedEntry.card)}
                  onShare={() => {
                    navigator.clipboard?.writeText(`${selectedEntry.card.name} - ${selectedEntry.card.price.toLocaleString()} ر.ي`);
                    showToast('تم نسخ التفاصيل للمشاركة');
                  }}
                />
              </div>
            </article>
          </div>,
          document.body
        )}

      {/* عارض الصور الكامل: يختفي زر الرجوع وتظهر الأدوات أو تختفي عند النقر */}
      {isLightboxOpen &&
        selectedEntry &&
        selectedEntry.card.images.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-tab-swipe="true"
            dir="rtl"
            className="fixed inset-0 z-[999999] bg-black flex flex-col justify-between select-none overflow-hidden"
            onClick={() => setShowLightboxControls((v) => !v)}
            onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const diff = touchStartX.current - e.changedTouches[0].clientX;
              if (Math.abs(diff) > 35) {
                setActiveImageIndex((prev) =>
                  diff > 0
                    ? (prev + 1) % selectedEntry.card.images.length
                    : (prev - 1 + selectedEntry.card.images.length) % selectedEntry.card.images.length
                );
              }
              touchStartX.current = null;
            }}
          >
            <div
              className={`w-full pt-4 pb-2 px-4 flex items-center justify-between z-50 transition-opacity duration-200 ${
                showLightboxControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="رجوع"
                className="w-11 h-11 rounded-full bg-[#192227]/90 hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/10 shadow-md cursor-pointer"
              >
                <ArrowRight size={20} />
              </button>
              {selectedEntry.card.images.length > 1 && (
                <span className="px-3 py-1.5 rounded-full bg-[#192227]/90 text-white text-xs font-mono border border-white/10">
                  {activeImageIndex + 1} / {selectedEntry.card.images.length}
                </span>
              )}
            </div>

            <div className="flex-1 flex items-center justify-center px-0 py-0">
              <img
                src={selectedEntry.card.images[activeImageIndex]}
                alt={selectedEntry.card.name}
                className="w-full max-h-[92vh] object-contain"
              />
            </div>

            <div
              className={`w-full px-4 pt-6 pb-5 flex flex-col gap-3 z-50 transition-opacity duration-200 ${
                showLightboxControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
              style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.8) 70%, rgba(0,0,0,0) 100%)' }}
              onClick={(e) => e.stopPropagation()}
            >
              {selectedEntry.card.images.length > 1 && (
                <div className="flex justify-center items-center gap-1.5">
                  {selectedEntry.card.images.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${activeImageIndex === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/30'}`}
                    />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`flex items-center gap-2.5 min-w-0 ${selectedEntry.card.businessId ? 'cursor-pointer' : ''}`}
                  onClick={() => {
                    if (selectedEntry.card.businessId) {
                      setIsLightboxOpen(false);
                      setSelectedItemId(null);
                      openBusinessPage(selectedEntry.card.businessId);
                    }
                  }}
                >
                  <div className="w-10 h-10 rounded-full bg-zinc-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0 text-white font-bold text-sm">
                    {selectedEntry.card.sellerAvatar ? (
                      <img src={selectedEntry.card.sellerAvatar} alt={selectedEntry.card.sellerName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{selectedEntry.card.sellerName?.[0] || 'م'}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-white font-bold text-[14px] truncate">{selectedEntry.card.sellerName}</span>
                      <VerifiedBadge type={selectedEntry.card.badgeType || (selectedEntry.card.isVerified ? 'gold' : 'none')} size={13.5} className="shrink-0" />
                    </div>
                    <div className="text-[#71767B] text-[12px] truncate">
                      {selectedEntry.card.name}{selectedEntry.card.price > 0 ? ` · ${selectedEntry.card.price.toLocaleString()} ر.ي` : ''}
                    </div>
                  </div>
                </div>
                {selectedEntry.card.sellerPhone && (
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={toWaLink(selectedEntry.card.sellerPhone, buildPhoneWaText(selectedEntry.card, section.label))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-full bg-[#192227] hover:bg-[#202b32] text-white border border-white/10 text-xs font-bold flex items-center gap-1.5"
                    >
                      <MessageCircle size={14} /><span>واتساب</span>
                    </a>
                    <a
                      href={`tel:${selectedEntry.card.sellerPhone}`}
                    onClick={() => { void trackMarketEvent({ eventType: 'contact_click', sectionSlug: section.id, categorySlug: selectedEntry.card.category || null, entityType: 'listing', entityId: selectedEntry.card.id, productKey: selectedEntry.card.name, governorate: selectedEntry.card.city || null, source: 'tier_market_detail', dedupWindow: 'hour', metadata: { channel: 'phone' } }); }}
                      className="px-3.5 py-2 rounded-full bg-[#192227] hover:bg-[#202b32] text-white border border-white/10 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Phone size={14} /><span>اتصال</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* نافذة إضافة إعلان: قوائم منسدلة + صورة + سعر + ملاحظة سطر واحد (ممنوع التغريد الحر) */}
      {isComposerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-no-tab-swipe="true"
            className="fixed inset-0 z-[99990] bg-black sm:bg-black/80 flex items-center justify-center sm:p-4"
            onClick={() => setIsComposerOpen(false)}
          >
            <form
              onSubmit={handleSubmit}
              className="bg-black sm:border sm:border-[#2F3336] sm:rounded-2xl w-full sm:max-w-md h-full sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden text-white"
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#2F3336]/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-white transition cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X size={18} />
                </button>
                <span className="text-[13px] font-bold text-white">نشر إعلان في {section.label}</span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-1.5 rounded-full bg-[#FFC500] hover:bg-[#e6b100] disabled:opacity-50 text-black font-bold text-[13px] transition cursor-pointer"
                >
                  {submitting ? 'جاري النشر...' : 'نشر'}
                </button>
              </div>

              <div className="px-4 py-2.5 border-b border-[#2F3336]/40 bg-black shrink-0">
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'basic' as PhonePostTier, label: 'الأساسية', sub: 'إعلان ممول' },
                    { id: 'pro' as PhonePostTier, label: 'الاحترافية', sub: 'إعلان مميز' },
                    { id: 'vip' as PhonePostTier, label: 'VIP مثبت', sub: 'للراعي' },
                  ].map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedTier(pkg.id)}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        selectedTier === pkg.id
                          ? 'border-[#FFC500] bg-[#FFC500]/15 text-white'
                          : 'border-[#2F3336] bg-zinc-950 text-zinc-400 hover:border-white/30'
                      }`}
                    >
                      <div className="text-[11.5px] font-black text-white">{pkg.label}</div>
                      <div className="text-[9.5px] text-[#FFC500]">{pkg.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                {marketKind === 'energy' ? (
                  <>
                    <div>
                      <YRSelect label="نوع المنتج *" value={energyProductType} onChange={handleEnergyProductChange} options={ENERGY_PRODUCT_TYPES} />
                    </div>

                    {energyProductType === 'سخان شمسي' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="سعة الخزان *" compact value={solarTankCap} onChange={setSolarTankCap} options={SOLAR_TANK_CAPACITIES} />
                        </div>
                        <div>
                          <YRSelect label="نوع الأنبوب *" compact value={solarTubeType} onChange={setSolarTubeType} options={SOLAR_TUBE_TYPES} />
                        </div>
                        <div className="col-span-2">
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={SOLAR_WARRANTY_OPTIONS} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'بطارية' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="نوع البطارية *" compact value={batteryType} onChange={setBatteryType} options={BATTERY_TYPES} />
                        </div>
                        <div>
                          <YRSelect label="السعة *" compact value={batteryCap} onChange={setBatteryCap} options={BATTERY_CAPACITIES} />
                        </div>
                        <div>
                          <YRSelect label="الجهد *" compact value={batteryVoltage} onChange={setBatteryVoltage} options={BATTERY_VOLTAGES} />
                        </div>
                        <div>
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'نظام كامل' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="قدرة النظام *" compact value={systemPower} onChange={setSystemPower} options={SYSTEM_POWER_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="عدد الألواح *" compact value={systemPanelsCount} onChange={setSystemPanelsCount} options={SYSTEM_PANELS_COUNT_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="نوع البطارية *" compact value={batteryType} onChange={setBatteryType} options={[{ value: 'بدون بطارية', label: 'بدون بطارية' }, ...BATTERY_TYPES]} />
                        </div>
                        <div>
                          <YRSelect label="سعة البطارية *" compact value={batteryCap} onChange={setBatteryCap} options={BATTERY_CAPACITIES} />
                        </div>
                        <div>
                          <YRSelect label="الجهد *" compact value={batteryVoltage} onChange={setBatteryVoltage} options={BATTERY_VOLTAGES} />
                        </div>
                        <div>
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'لوح شمسي' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="القدرة *" compact value={panelWatt} onChange={setPanelWatt} options={PANEL_WATT_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="نوع اللوح *" compact value={panelType} onChange={setPanelType} options={PANEL_TYPE_OPTIONS} />
                        </div>
                        <div className="col-span-2">
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'انفرتر' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="القدرة *" compact value={systemPower} onChange={setSystemPower} options={SYSTEM_POWER_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="الجهد *" compact value={batteryVoltage} onChange={setBatteryVoltage} options={BATTERY_VOLTAGES} />
                        </div>
                        <div className="col-span-2">
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'منظم شحن' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="السعة (أمبير) *" compact value={controllerAmp} onChange={setControllerAmp} options={CONTROLLER_AMP_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="النوع *" compact value={controllerType} onChange={setControllerType} options={CONTROLLER_TYPE_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="الجهد *" compact value={batteryVoltage} onChange={setBatteryVoltage} options={BATTERY_VOLTAGES} />
                        </div>
                        <div>
                          <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                        </div>
                      </div>
                    )}

                    {energyProductType === 'أخرى' && (
                      <div>
                        <YRSelect label="الضمان *" compact value={energyWarranty} onChange={setEnergyWarranty} options={BATTERY_WARRANTIES} />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <YRSelect label="الحالة *" compact value={energyCondition} onChange={setEnergyCondition} options={ENERGY_CONDITIONS} />
                      </div>
                      <div>
                        <YRSelect label="المحافظة *" compact value={governorate} onChange={setGovernorate} options={GOV_OPTIONS} />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <YRSelect label="نوع المركبة *" value={vehicleType} onChange={setVehicleType} options={VEHICLE_TYPES} />
                    </div>

                    {vehicleType === 'سيارة' && (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <YRSelect label="الشركة *" value={carBrand} onChange={handleCarBrandChange} options={CAR_BRAND_OPTIONS} />
                          </div>
                          <div>
                            <YRSelect label="الطراز / الفئة *" value={carTrim} onChange={setCarTrim} options={activeCarTrims} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <YRSelect label="الموديل *" compact value={carModelYear} onChange={setCarModelYear} options={CAR_MODEL_YEAR_OPTIONS} />
                          </div>
                          <div>
                            <YRSelect label="المشي *" compact value={carMileage} onChange={setCarMileage} options={CAR_MILEAGE_OPTIONS} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <YRSelect label="نوع الوقود *" compact value={carFuel} onChange={setCarFuel} options={CAR_FUEL_OPTIONS} />
                          </div>
                          <div>
                            <YRSelect label="نوع الجير *" compact value={carGear} onChange={setCarGear} options={CAR_GEAR_OPTIONS} />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <YRSelect label="نوع الهيكل *" compact value={carBody} onChange={setCarBody} options={CAR_BODY_OPTIONS} />
                          </div>
                          <div>
                            <YRSelect label="اللون *" compact value={carColor} onChange={setCarColor} options={CAR_COLOR_OPTIONS} />
                          </div>
                        </div>
                      </>
                    )}

                    {vehicleType === 'دراجة نارية' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <YRSelect label="نوع الوقود *" compact value={motoFuel} onChange={setMotoFuel} options={MOTO_FUEL_OPTIONS} />
                        </div>
                        {motoFuel === 'بنزين' ? (
                          <div>
                            <YRSelect label="سعة المحرك *" compact value={motoEngineCc} onChange={setMotoEngineCc} options={MOTO_ENGINE_CC_OPTIONS} />
                          </div>
                        ) : motoFuel === 'كهرباء' ? (
                          <div>
                            <YRSelect label="قدرة البطارية *" compact value={motoBatteryVolt} onChange={setMotoBatteryVolt} options={MOTO_BATTERY_OPTIONS} />
                          </div>
                        ) : (
                          <div />
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <YRSelect label="الحالة *" compact value={vehicleCondition} onChange={setVehicleCondition} options={VEHICLE_CONDITIONS} />
                      </div>
                      <div>
                        <YRSelect label="المحافظة *" compact value={governorate} onChange={setGovernorate} options={GOV_OPTIONS} />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-[11px] text-[#71767B] block mb-1">الصور (1 إلى 6 صور) *</label>
                  <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleImagesUpload} className="hidden" />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 rounded-xl border border-dashed border-[#2F3336] hover:border-white text-white/80 flex items-center justify-center gap-2 text-xs font-bold transition cursor-pointer"
                  >
                    <Upload size={14} className="text-[#FFC500]" />
                    <span>اختر الصور ({uploadedPreviews.length}/6)</span>
                  </button>
                  {uploadedPreviews.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 mt-2">
                      {uploadedPreviews.map((img, i) => (
                        <div key={i} className="relative h-16 rounded-xl overflow-hidden border border-[#2F3336]">
                          <img src={img} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeImage(i)}
                            className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] text-[#FFC500] font-bold block mb-1">السعر (ر.ي) *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="250,000"
                      value={priceStr}
                      onChange={(e) => setPriceStr(fmtAmt(e.target.value))}
                      className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#71767B] block mb-1">رقم الواتساب *</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={9}
                      required
                      placeholder="77xxxxxxx"
                      value={sellerPhone}
                      onChange={(e) => {
                        setSellerPhone(normalizeYemenPhone(e.target.value));
                        if (!sellerPhoneTouched) setSellerPhoneTouched(true);
                      }}
                      onBlur={() => setSellerPhoneTouched(true)}
                      className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                    />
                    {sellerPhoneTouched && !isValidYemenPhone(normalizeYemenPhone(sellerPhone)) && (
                      <p className="text-[10px] text-rose-400 mt-1">9 أرقام يبدأ بـ 7</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <YRSelect label="نص زر التواصل" compact value={ctaLabel} onChange={setCtaLabel} options={CTA_LABEL_OPTIONS} />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#71767B] block mb-1">ملاحظة قصيرة (سطر واحد)</label>
                    <input
                      type="text"
                      maxLength={90}
                      value={shortNote}
                      onChange={(e) => setShortNote(e.target.value.replace(/[\r\n]+/g, ' '))}
                      placeholder="ملاحظة مختصرة اختيارية"
                      className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white outline-none caret-white"
                    />
                  </div>
                </div>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
