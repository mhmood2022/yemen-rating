import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Upload,
  Trash2,
  Layers,
  Lock,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { trackMarketEvent } from '../../services/marketIntelligenceTracker';
import {
  checkUserActionAllowed,
  uploadSocialImage,
} from '../../services/socialService';
import { getMyBusinessPage, type BusinessPageRecord } from '../../services/businessPageService';
import { getSavedIdentityScope } from '../../services/identityService';
import {
  createTabSpecializedListing,
  fetchTabFormSchema,
  fetchTabListings,
  type TabFormField,
} from '../../services/communityTabsAdminService';
import { getUserBookmarkedPostIds, toggleBookmarkItem } from '../../services/bookmarksService';
import { resolveAdminFieldConfig, getAdminExtraFields } from '../../utils/marketDynamicSchema';
import type { CommunitySection, SpecializedMarketKind } from '../../services/sectionsService';
import { YRSelect, type YRSelectOption } from '../common/YRSelect';
import {
  XFilterModal,
  toArabicMarketError,
} from '../common/XMarketUI';
import { AdBanner } from '../common/AdBanner';
import { AdSubscriptionWizardModal } from '../ads/AdSubscriptionWizardModal';
import { adSubscriptionsService, type AdSubscriptionOrder } from '../../services/adSubscriptionsService';
import { type BadgeType } from '../common/VerifiedBadge';
import { XSpinner } from '../ui/LoadingSpinner';
import {
  type PhoneCardData,
  type PhoneCardSpec,
  type PhonePostTier,
  PhoneVipCarousel,
  PhoneProAdCard,
  PhoneBasicAdCard,
  UnifiedMarketAdDetail,
  UnifiedMarketLightbox,
  formatXTimeAgo,
} from '../phones/PhoneTierCards';
import { RealViewObserver } from '../common/RealViewObserver';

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
  { value: 'منظومة كاملة', label: 'منظومة كاملة' },
  { value: 'سخان شمسي', label: 'سخان شمسي' },
  { value: 'منظم شحن', label: 'منظم شحن' },
  { value: 'غطاس شمسي', label: 'غطاس شمسي' },
  { value: 'أخرى', label: 'أخرى' },
];

const SOLAR_TANK_CAPACITIES: YRSelectOption[] = [
  { value: '150 لتر', label: '150 لتر' },
  { value: '200 لتر', label: '200 لتر' },
  { value: '100 لتر', label: '100 لتر' },
  { value: '300 لتر', label: '300 لتر' },
  { value: 'أخرى', label: 'أخرى' },
];

const ENERGY_BRAND_OPTIONS: YRSelectOption[] = [
  { value: 'لورينتز', label: 'لورينتز (Lorentz)' },
  { value: 'شيمجي', label: 'شيمجي (Shimge)' },
  { value: 'ليو', label: 'ليو (Leo)' },
  { value: 'ديي', label: 'ديي (Deye)' },
  { value: 'جروات', label: 'جروات (Growatt)' },
  { value: 'ماست', label: 'ماست (Must)' },
  { value: 'لونجي', label: 'لونجي (LONGi)' },
  { value: 'جينكو', label: 'جينكو (Jinko)' },
  { value: 'ترينا', label: 'ترينا (Trina)' },
  { value: 'كانديان سولار', label: 'كانديان سولار' },
  { value: 'جيا سولار', label: 'جيا سولار' },
  { value: 'كوبكس', label: 'كوبكس' },
  { value: 'جي بي', label: 'جي بي' },
  { value: 'لوتس', label: 'لوتس' },
  { value: 'أوربت', label: 'أوربت' },
  { value: 'رامس', label: 'رامس' },
];

const PUMP_POWER_OPTIONS: YRSelectOption[] = [
  { value: '١ حصان', label: '١ حصان' },
  { value: '٢ حصان', label: '٢ حصان' },
  { value: '٣ حصان', label: '٣ حصان' },
  { value: '٥ حصان', label: '٥ حصان' },
  { value: '٧.٥ حصان', label: '٧.٥ حصان' },
  { value: '١٠ حصان', label: '١٠ حصان' },
  { value: '١٥ حصان', label: '١٥ حصان' },
  { value: '٢٠ حصان', label: '٢٠ حصان' },
  { value: '٧٥٠ واط', label: '٧٥٠ واط' },
  { value: '١٥٠٠ واط', label: '١٥٠٠ واط' },
  { value: '٢٢٠٠ واط', label: '٢٢٠٠ واط' },
];

const PUMP_DEPTH_OPTIONS: YRSelectOption[] = [
  { value: '٥٠ متر', label: '٥٠ متر' },
  { value: '٨٠ متر', label: '٨٠ متر' },
  { value: '١٠٠ متر', label: '١٠٠ متر' },
  { value: '١٢٠ متر', label: '١٢٠ متر' },
  { value: '١٥٠ متر', label: '١٥٠ متر' },
  { value: '٢٠٠ متر', label: '٢٠٠ متر' },
  { value: '٢٥٠ متر', label: '٢٥٠ متر' },
];

const PUMP_OUTLET_OPTIONS: YRSelectOption[] = [
  { value: '١.٥ بوصة', label: '١.٥ بوصة' },
  { value: '٢ بوصة', label: '٢ بوصة' },
  { value: '٢.٥ بوصة', label: '٢.٥ بوصة' },
  { value: '٣ بوصة', label: '٣ بوصة' },
  { value: '٤ بوصة', label: '٤ بوصة' },
];

const PUMP_VOLTAGE_OPTIONS: YRSelectOption[] = [
  { value: '٢٤ فولت', label: '٢٤ فولت' },
  { value: '٤٨ فولت', label: '٤٨ فولت' },
  { value: '٧٢ فولت', label: '٧٢ فولت' },
  { value: '١١٠ فولت', label: '١١٠ فولت' },
  { value: '٢٢٠ فولت', label: '٢٢٠ فولت' },
  { value: '٣٨٠ فولت (٣ فاز)', label: '٣٨٠ فولت (٣ فاز)' },
];

const CURRENCY_OPTIONS: YRSelectOption[] = [
  { value: 'YER', label: 'ريال يمني' },
  { value: 'USD', label: 'دولار' },
  { value: 'SAR', label: 'ريال سعودي' },
];

const MOTO_BRAND_OPTIONS: YRSelectOption[] = [
  { value: 'هوندا', label: 'هوندا' },
  { value: 'ياماها', label: 'ياماها' },
  { value: 'سوزوكي', label: 'سوزوكي' },
  { value: 'كاواساكي', label: 'كاواساكي' },
  { value: 'باجاج', label: 'باجاج' },
  { value: 'تي في إس', label: 'تي في إس' },
  { value: 'هاوجي', label: 'هاوجي' },
  { value: 'ليفان', label: 'ليفان' },
  { value: 'دايون', label: 'دايون' },
];

const MOTO_STYLE_OPTIONS: YRSelectOption[] = [
  { value: 'عادي / كلاسيك', label: 'عادي / كلاسيك' },
  { value: 'رياضي (سبورت)', label: 'رياضي (سبورت)' },
  { value: 'سكوتر', label: 'سكوتر' },
  { value: 'صحراوي', label: 'صحراوي' },
  { value: 'ثلاث عجلات / نقل', label: 'ثلاث عجلات / نقل' },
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
  { value: '700 واط', label: '700 واط' },
  { value: '650 واط', label: '650 واط' },
  { value: '620 واط', label: '620 واط' },
  { value: '600 واط', label: '600 واط' },
  { value: '580 واط', label: '580 واط' },
  { value: '550 واط', label: '550 واط' },
  { value: '450 واط', label: '450 واط' },
  { value: '300 واط', label: '300 واط' },
  { value: '200 واط', label: '200 واط' },
  { value: '150 واط', label: '150 واط' },
  { value: '100 واط', label: '100 واط' },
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
  'مرسيدس': ['جي كلاس', 'سي كلاس', 'إي كلاس', 'إس كلاس', 'GLE', 'GLC', 'أخرى'],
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
  { value: 'جديد (0 كم)', label: 'جديد (0 كم)' },
  { value: 'أقل من 10,000 كم', label: 'أقل من 10,000 كم' },
  { value: 'أقل من 50,000 كم', label: 'أقل من 50,000 كم' },
  { value: 'أقل من 100,000 كم', label: 'أقل من 100,000 كم' },
  { value: 'أقل من 200,000 كم', label: 'أقل من 200,000 كم' },
  { value: 'أكثر من 200,000 كم', label: 'أكثر من 200,000 كم' },
  { value: 'أخرى', label: 'أخرى' },
];

const VEHICLE_CUSTOMS_OPTIONS: YRSelectOption[] = [
  { value: 'مجمرك ومرقم', label: 'مجمرك ومرقم' },
  { value: 'مجمرك', label: 'مجمرك' },
  { value: 'مرقم', label: 'مرقم' },
  { value: 'مغفر', label: 'مغفر' },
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
  { value: '150 سي سي', label: '150 سي سي' },
  { value: '125 سي سي', label: '125 سي سي' },
  { value: '200 سي سي', label: '200 سي سي' },
  { value: '250 سي سي', label: '250 سي سي' },
  { value: '100 سي سي', label: '100 سي سي' },
  { value: '50 سي سي', label: '50 سي سي' },
  { value: 'أكثر', label: 'أكثر' },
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
  return formatXTimeAgo(iso) || 'الآن';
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

  const [visibleCount, setVisibleCount] = useState(12);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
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
  const [tabSchema, setTabSchema] = useState<TabFormField[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>({});
  const [defectsNote, setDefectsNote] = useState<string>('');

  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    window.setTimeout(() => setToastMsg((prev) => (prev?.text === text ? null : prev)), 2800);
  };

  // ======================== حالة نموذج الإعلان ========================
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isSubWizardOpen, setIsSubWizardOpen] = useState(false);
  const [activeMarketOrders, setActiveMarketOrders] = useState<AdSubscriptionOrder[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [selectedTier, setSelectedTier] = useState<PhonePostTier>('basic');

  const activeMarketOrder = useMemo(() => {
    const matching = activeMarketOrders.filter(
      (o) => o.section_id === section.id || o.section_id === 'all'
    );
    return matching.find((o) => o.remaining_posts > 0) || matching[0] || null;
  }, [activeMarketOrders, section.id]);

  const marketTierLimits = useMemo(() => {
    const vt = (activeMarketOrder?.package_visual_tier || '').toLowerCase();
    const hasActiveOrder = Boolean(activeMarketOrder && activeMarketOrder.remaining_posts > 0);
    const canBasic = hasActiveOrder;
    const canPro = hasActiveOrder && (vt === 'pro' || vt === 'vip' || vt === 'featured');
    const canVip = hasActiveOrder && (vt === 'vip' || vt === 'exclusive');
    return {
      hasActiveOrder,
      monthlyFeatured: activeMarketOrder?.post_quota ?? 0,
      remainingPosts: activeMarketOrder?.remaining_posts ?? 0,
      adPackageName: activeMarketOrder?.package_name_snapshot || null,
      canBasic,
      canPro,
      canVip,
    };
  }, [activeMarketOrder]);

  const maxImagesForTier = selectedTier === 'vip' ? 8 : selectedTier === 'pro' ? 6 : 4;

  useEffect(() => {
    if (marketTierLimits.canVip) {
      setSelectedTier((prev) => (prev === 'basic' || prev === 'pro' || prev === 'vip' ? prev : 'vip'));
    } else if (marketTierLimits.canPro) {
      setSelectedTier((prev) => (prev === 'vip' ? 'pro' : prev));
    } else if (marketTierLimits.canBasic) {
      setSelectedTier('basic');
    }
  }, [marketTierLimits.canBasic, marketTierLimits.canPro, marketTierLimits.canVip]);
  const [ctaLabel, setCtaLabel] = useState('واتساب');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerPhoneTouched, setSellerPhoneTouched] = useState(false);
  const [priceStr, setPriceStr] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState<'YER' | 'USD' | 'SAR'>('YER');
  const [energyBrand, setEnergyBrand] = useState('');
  const [pumpPower, setPumpPower] = useState('');
  const [pumpDepth, setPumpDepth] = useState('');
  const [pumpOutlet, setPumpOutlet] = useState('');
  const [motoBrand, setMotoBrand] = useState('');
  const [motoStyle, setMotoStyle] = useState('');
  const [motoYear, setMotoYear] = useState('');
  const [motoColor, setMotoColor] = useState('');
  const [governorate, setGovernorate] = useState('');
  const [shortNote, setShortNote] = useState('');
  const [uploadedPreviews, setUploadedPreviews] = useState<string[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);

  // حقول سوق الطاقة (تبدأ فارغة افتراضياً)
  const [energyProductType, setEnergyProductType] = useState('');
  const [solarTankCap, setSolarTankCap] = useState('');
  const [solarTubeType, setSolarTubeType] = useState('');
  const [energyWarranty, setEnergyWarranty] = useState('');
  const [batteryType, setBatteryType] = useState('');
  const [batteryCap, setBatteryCap] = useState('');
  const [batteryVoltage, setBatteryVoltage] = useState('');
  const [systemPower, setSystemPower] = useState('');
  const [systemPanelsCount, setSystemPanelsCount] = useState('');
  const [panelWatt, setPanelWatt] = useState('');
  const [panelType, setPanelType] = useState('');
  const [controllerAmp, setControllerAmp] = useState('');
  const [controllerType, setControllerType] = useState('');
  const [energyCondition, setEnergyCondition] = useState('');

  // حقول سوق السيارات (تبدأ فارغة افتراضياً)
  const [vehicleType, setVehicleType] = useState('');
  const [carBrand, setCarBrand] = useState('');
  const [carTrim, setCarTrim] = useState('');
  const [carModelYear, setCarModelYear] = useState('');
  const [carMileage, setCarMileage] = useState('');
  const [carFuel, setCarFuel] = useState('');
  const [carGear, setCarGear] = useState('');
  const [carBody, setCarBody] = useState('');
  const [carColor, setCarColor] = useState('');
  const [motoFuel, setMotoFuel] = useState('');
  const [motoEngineCc, setMotoEngineCc] = useState('');
  const [motoBatteryVolt, setMotoBatteryVolt] = useState('');
  const [vehicleCondition, setVehicleCondition] = useState('');
  const [vehicleCustoms, setVehicleCustoms] = useState('');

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
    fetchTabFormSchema(section.id).then(setTabSchema).catch(() => {});
  }, [section.id]);

  useEffect(() => {
    const onBmChange = (e: any) => {
      const itemId = e?.detail?.itemId;
      const saved = e?.detail?.saved;
      if (!itemId) return;
      setBookmarkedIds((prev) => {
        const next = saved ? (prev.includes(itemId) ? prev : [...prev, itemId]) : prev.filter((x) => x !== itemId);
        try { localStorage.setItem('yr_tab_bookmarked_ids', JSON.stringify(next)); } catch {}
        return next;
      });
    };
    window.addEventListener('yr-bookmarks-change', onBmChange);
    return () => window.removeEventListener('yr-bookmarks-change', onBmChange);
  }, []);

  useEffect(() => {
    const syncId = () => {
      supabase.auth.getSession().then(async ({ data: sessionData }) => {
        const u = sessionData?.session?.user;
        if (!u) return;
        const biz = await getMyBusinessPage(u.id).catch(() => null);
        setMyBusinessPage(getSavedIdentityScope() === 'business' ? biz : null);
      });
    };
    window.addEventListener('yr-identity-change', syncId);
    return () => window.removeEventListener('yr-identity-change', syncId);
  }, []);

  useEffect(() => {
    void loadListingsFast();
    supabase.auth.getSession().then(async ({ data: sessionData }) => {
      const u = sessionData?.session?.user;
      if (!u) return;
      setCurrentUserId(u.id);
      const [{ data: prof }, biz, bmIds, myAdOrders] = await Promise.all([
        supabase.from('profiles').select('id, full_name, username, phone, avatar_url').eq('id', u.id).maybeSingle(),
        getMyBusinessPage(u.id).catch(() => null),
        getUserBookmarkedPostIds(u.id).catch(() => new Set<string>()),
        adSubscriptionsService.getMyActivePhoneOrders(u.id).catch(() => [] as AdSubscriptionOrder[]),
      ]);
      if (prof) {
        setProfile(prof);
        setSellerPhone((prev) => prev || normalizeYemenPhone(prof.phone || ''));
      }
      const activeBiz = getSavedIdentityScope() === 'business' ? biz : null;
      setMyBusinessPage(activeBiz);
      (window as any).__yrTierOwnedBiz = biz || null;
      setActiveMarketOrders(myAdOrders || []);
      if (bmIds.size > 0) {
        const arr = Array.from(bmIds);
        setBookmarkedIds(arr);
        try { localStorage.setItem('yr_tab_bookmarked_ids', JSON.stringify(arr)); } catch {}
      }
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

  const handleCarBrandChange = (brand: string) => {
    setCarBrand(brand);
    setCarTrim('');
  };

  const handleEnergyProductChange = (prod: string) => {
    setEnergyProductType(prod);
    setEnergyBrand('');
    setPumpPower('');
    setPumpDepth('');
    setPumpOutlet('');
    setSolarTankCap('');
    setSolarTubeType('');
    setBatteryType('');
    setBatteryCap('');
    setBatteryVoltage('');
    setSystemPower('');
    setSystemPanelsCount('');
    setPanelWatt('');
    setPanelType('');
    setControllerAmp('');
    setControllerType('');
    setEnergyWarranty('');
  };

  const handleImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const remaining = Math.max(0, maxImagesForTier - uploadedPreviews.length);
      const picked = Array.from(files).slice(0, remaining);
      if (files.length > remaining) {
        showToast(`الحد الأقصى للصور في هذه الباقة هو ${maxImagesForTier} صور`, 'error');
      }
      if (picked.length > 0) {
        const previewUrls = picked.map((file) => URL.createObjectURL(file));
        setUploadedFiles((prev) => [...prev, ...picked]);
        setUploadedPreviews((prev) => [...prev, ...previewUrls]);
      }
    }
    e.target.value = '';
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
          isBookmarked: bookmarkedIds.includes(idStr),
          customSpecs: specs,
        };

        return { card, specs, fv, subType: String(fv.primaryType || '') };
      })
      .filter((x): x is { card: PhoneCardData; specs: PhoneCardSpec[]; fv: Record<string, any>; subType: string } => Boolean(x));
  }, [rows, marketKind, section.label, likedIds, repostedIds, bookmarkedIds, currentUserId]);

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
      if (activeSubTab !== 'all' && subType !== activeSubTab && !(activeSubTab === 'منظومة كاملة' && subType === 'نظام كامل')) return false;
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

  useEffect(() => {
    setVisibleCount(12);
    setIsLoadingMore(false);
  }, [section.id, searchQuery, activeSubTab, filterCity, localSortBy]);

  useEffect(() => {
    const el = bottomSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && visibleCount < feedEntries.length && !isLoadingMore) {
          setIsLoadingMore(true);
          window.setTimeout(() => {
            setVisibleCount((prev) => prev + 12);
            setIsLoadingMore(false);
          }, 350);
        }
      },
      { rootMargin: '140px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [visibleCount, feedEntries.length, isLoadingMore]);

  const showTierCards = section.showTierCards !== false;
  const isEmptyState = !loading && filteredEntries.length === 0;

  // تسجيل مشاهدة حقيقية عند ظهور الإعلان أو فتح التفاصيل (مرة واحدة لكل جلسة)
  const recordRealView = async (id: string) => {
    if (!id || viewedIdsRef.current.has(id)) return;
    const sessKey = `yr_viewed_tab_${id}`;
    try {
      if (sessionStorage.getItem(sessKey) === '1') {
        viewedIdsRef.current.add(id);
        return;
      }
      sessionStorage.setItem(sessKey, '1');
    } catch {}
    viewedIdsRef.current.add(id);
    setRows((prev) => {
      const next = prev.map((r) => (String(r.id) === id ? { ...r, views_count: Number(r.views_count || 0) + 1 } : r));
      writeCachedRows(section.id, next);
      return next;
    });
    const matchedRow = rows.find((r) => String(r.id) === id);
    if (matchedRow?.business_id) {
      void trackMarketEvent({
        eventType: 'ad_view',
        sectionSlug: section.id,
        entityType: 'business',
        entityId: matchedRow.business_id,
        source: 'market_feed_ad',
        dedupWindow: 'hour',
        metadata: { listing_id: id },
      });
    }
    try {
      const { data, error } = await supabase.rpc('increment_tab_listing_view', { p_listing_id: id });
      if (!error && typeof data === 'number' && data > 0) {
        setRows((prev) => {
          const next = prev.map((r) => (String(r.id) === id ? { ...r, views_count: data } : r));
          writeCachedRows(section.id, next);
          return next;
        });
      }
    } catch {}
  };

  const tabLikeLockRef = useRef<Set<string>>(new Set());
  const handleToggleLike = async (item: PhoneCardData) => {
    if (tabLikeLockRef.current.has(item.id)) return;
    tabLikeLockRef.current.add(item.id);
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
    } catch {} finally {
      tabLikeLockRef.current.delete(item.id);
    }
  };

  const handleToggleRepost = (item: PhoneCardData) => {
    const already = repostedIds.includes(item.id);
    const next = already ? repostedIds.filter((x) => x !== item.id) : [...repostedIds, item.id];
    setRepostedIds(next);
    try { localStorage.setItem('yr_tab_reposted_ids', JSON.stringify(next)); } catch {}
    showToast(already ? 'تم إلغاء إعادة النشر' : 'تمت إعادة النشر');
  };

  const handleToggleBookmark = async (item: PhoneCardData) => {
    const already = bookmarkedIds.includes(item.id);
    const next = already ? bookmarkedIds.filter((x) => x !== item.id) : [...bookmarkedIds, item.id];
    setBookmarkedIds(next);
    try { localStorage.setItem('yr_tab_bookmarked_ids', JSON.stringify(next)); } catch {}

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
        showToast(res.error, 'error');
        return;
      }
      showToast(res.saved ? 'تم الحفظ في العلامات المرجعية' : 'تمت الإزالة من المحفوظات');
      return;
    }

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

    if (!activeMarketOrder || activeMarketOrder.remaining_posts <= 0) {
      showToast(`يلزم اشتراك نشط في باقات ${section.label} للنشر هنا`, 'error');
      return;
    }
    if ((selectedTier === 'pro' && !marketTierLimits.canPro) || (selectedTier === 'vip' && !marketTierLimits.canVip)) {
      showToast('هذه الباقة مقفلة، يرجى الترقية أو اختيار باقتك المتاحة', 'error');
      return;
    }

    const numericPrice = parseAmt(priceStr);
    if (numericPrice <= 0) {
      showToast('يرجى إدخال السعر بالريال اليمني', 'error');
      return;
    }

    if (marketKind === 'energy') {
      if (!energyProductType.trim()) {
        showToast('يرجى اختيار نوع المنتج أولاً', 'error');
        return;
      }
      if (!energyCondition.trim()) {
        showToast('يرجى اختيار حالة المنتج', 'error');
        return;
      }
    } else {
      if (!vehicleType.trim()) {
        showToast('يرجى اختيار نوع المركبة أولاً', 'error');
        return;
      }
      if (vehicleType === 'سيارة' && (!carBrand.trim() || !carTrim.trim())) {
        showToast('يرجى اختيار الشركة والطراز / الفئة', 'error');
        return;
      }
      if (!vehicleCondition.trim()) {
        showToast('يرجى اختيار حالة المركبة', 'error');
        return;
      }
    }

    if (!governorate.trim()) {
      showToast('يرجى اختيار المحافظة', 'error');
      return;
    }

    if (uploadedFiles.length === 0) {
      showToast('يرجى إضافة صورة واحدة على الأقل للإعلان', 'error');
      return;
    }

    const missingCustom = extraAdminFields.find(
      (f) => f.is_required && !String(customFieldValues[f.field_key] || '').trim()
    );
    if (missingCustom) {
      showToast(`يرجى تعبئة الحقل الإجباري: ${missingCustom.label}`, 'error');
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

      const pushSpec = (k: string, v?: string) => {
        const clean = String(v || '').trim();
        if (clean) specs.push({ k, v: clean });
      };

      if (marketKind === 'energy') {
        if (energyProductType === 'سخان شمسي') {
          generatedTitle = 'سخان شمسي';
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('السعة', solarTankCap && /^\d+$/.test(solarTankCap.trim()) ? `${solarTankCap.trim()} لتر` : solarTankCap);
          pushSpec('نوع الأنبوب', solarTubeType);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, capacity: solarTankCap, solarTubeType, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'بطارية') {
          generatedTitle = 'بطارية طاقة شمسية';
          pushSpec('الشركة', energyBrand);
          pushSpec('نوع البطارية', batteryType);
          pushSpec('الحالة', energyCondition);
          pushSpec('السعة', batteryCap);
          pushSpec('الجهد', batteryVoltage);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, batteryType, capacity: batteryCap, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'منظومة كاملة' || energyProductType === 'نظام كامل') {
          generatedTitle = 'منظومة طاقة شمسية متكاملة';
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('قدرة المنظومة', systemPower);
          pushSpec('الألواح', systemPanelsCount);
          pushSpec('قدرة اللوح', panelWatt);
          pushSpec('نوع البطارية', batteryType);
          pushSpec('سعة البطارية', batteryCap);
          pushSpec('الجهد', batteryVoltage);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: 'منظومة كاملة', energyBrand, systemPower, panelWatt, batteryType, capacity: batteryCap, voltage: batteryVoltage, systemPanelsCount, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'لوح شمسي') {
          generatedTitle = 'لوح شمسي';
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('القدرة', panelWatt);
          pushSpec('النوع', panelType);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, capacity: panelWatt, panelType, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'انفرتر') {
          generatedTitle = 'انفرتر طاقة شمسية';
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('القدرة', systemPower);
          pushSpec('الجهد', batteryVoltage);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, capacity: systemPower, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'منظم شحن') {
          generatedTitle = 'منظم شحن شمسي';
          pushSpec('الشركة', energyBrand);
          pushSpec('النوع', controllerType);
          pushSpec('الحالة', energyCondition);
          pushSpec('السعة', controllerAmp);
          pushSpec('الجهد', batteryVoltage);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, controllerType, capacity: controllerAmp, voltage: batteryVoltage, warranty: energyWarranty, condition: energyCondition, governorate };
        } else if (energyProductType === 'غطاس شمسي') {
          generatedTitle = 'غطاس طاقة شمسية';
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('القدرة', pumpPower);
          pushSpec('العمق', pumpDepth);
          pushSpec('الجهد', batteryVoltage);
          pushSpec('مقاس المخرج', pumpOutlet);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, capacity: pumpPower, pumpDepth, voltage: batteryVoltage, pumpOutlet, warranty: energyWarranty, condition: energyCondition, governorate };
        } else {
          generatedTitle = energyProductType || section.label;
          pushSpec('الشركة', energyBrand);
          pushSpec('الحالة', energyCondition);
          pushSpec('الضمان', energyWarranty);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: energyProductType, energyBrand, warranty: energyWarranty, condition: energyCondition, governorate };
        }
      } else {
        if (vehicleType === 'سيارة') {
          generatedTitle = [carBrand, carTrim].filter(Boolean).join(' ');
          pushSpec('الحالة', vehicleCondition);
          pushSpec('الجمارك', vehicleCustoms);
          pushSpec('الموديل', carModelYear);
          pushSpec('الممشى', carMileage);
          pushSpec('الوقود', carFuel);
          pushSpec('الجير', carGear);
          pushSpec('الهيكل', carBody);
          pushSpec('اللون', carColor);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: vehicleType, brand: carBrand, model: carTrim, year: carModelYear, mileage: carMileage, fuel: carFuel, gear: carGear, body: carBody, color: carColor, customs: vehicleCustoms, condition: vehicleCondition, governorate };
        } else if (vehicleType === 'دراجة نارية') {
          const powerLabel = motoFuel === 'بنزين' ? motoEngineCc : motoFuel === 'كهرباء' ? motoBatteryVolt : '';
          generatedTitle = 'دراجة نارية';
          pushSpec('الشركة', motoBrand);
          pushSpec('الفئة', motoStyle);
          pushSpec('الحالة', vehicleCondition);
          pushSpec('الجمارك', vehicleCustoms);
          pushSpec('الوقود', motoFuel);
          pushSpec(motoFuel === 'كهرباء' ? 'قدرة البطارية' : 'سعة المحرك', powerLabel);
          pushSpec('الموديل', motoYear);
          pushSpec('اللون', motoColor);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: vehicleType, brand: motoBrand, style: motoStyle, year: motoYear, color: motoColor, fuel: motoFuel, power: powerLabel, customs: vehicleCustoms, condition: vehicleCondition, governorate };
        } else {
          generatedTitle = vehicleType || section.label;
          pushSpec('الحالة', vehicleCondition);
          pushSpec('الجمارك', vehicleCustoms);
          pushSpec('المحافظة', governorate);
          fieldValues = { primaryType: vehicleType, customs: vehicleCustoms, condition: vehicleCondition, governorate };
        }
      }

      if (defectsNote.trim()) {
        pushSpec('الملاحظات', defectsNote.trim());
      }
      extraAdminFields.forEach((ef) => {
        const val = String(customFieldValues[ef.field_key] || '').trim();
        if (val) {
          pushSpec(ef.label, val);
          fieldValues[ef.field_key] = val;
        }
      });

      const sellerName = myBusinessPage?.name || profile?.full_name || 'معلن';
      const sellerUsername = myBusinessPage?.username || profile?.username || 'user';
      const sellerAvatar = myBusinessPage?.avatarUrl || profile?.avatar_url || '';
      const badgeType = myBusinessPage
        ? myBusinessPage.verificationType || (myBusinessPage.isVerified ? 'gold' : 'none')
        : 'none';

      const safeTier = (selectedTier === 'free' ? 'basic' : selectedTier) as 'basic' | 'pro' | 'vip';
      await adSubscriptionsService.publishTabFeaturedListing({
        orderId: activeMarketOrder.id,
        sectionId: section.id,
        adTier: safeTier,
        title: generatedTitle,
        description: shortNote.trim() || undefined,
        price: numericPrice,
        currency: selectedCurrency,
        city: governorate,
        phone: cleanPhone,
        images: uploadedUrls.slice(0, maxImagesForTier),
        fieldValues: {
          ...fieldValues,
          adTier: safeTier,
          ctaLabel,
          specs,
          sellerName,
          sellerUsername,
          sellerAvatar,
          badgeType,
          isVerified: Boolean(myBusinessPage?.isVerified),
        },
        formSnapshot: specs.map((s) => ({ key: s.k, label: s.k, type: 'select' })),
        businessId: myBusinessPage?.id || null,
      });

      setActiveMarketOrders((prev) =>
        prev.map((o) =>
          o.id === activeMarketOrder.id
            ? { ...o, remaining_posts: Math.max(0, o.remaining_posts - 1) }
            : o
        )
      );

      setShortNote('');
      setPriceStr('');
      setSelectedCurrency('YER');
      setEnergyBrand('');
      setPumpPower('');
      setPumpDepth('');
      setPumpOutlet('');
      setMotoBrand('');
      setMotoStyle('');
      setMotoYear('');
      setMotoColor('');
      setVehicleCustoms('');
      setDefectsNote('');
      setCustomFieldValues({});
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

  const TM_BUILTIN_KEYS = useMemo(
    () =>
      new Set([
        'primaryType', 'energyBrand', 'batteryType', 'capacity', 'voltage', 'warranty', 'condition', 'governorate',
        'brand', 'model', 'year', 'mileage', 'fuel', 'gear', 'body', 'color', 'defects',
      ]),
    []
  );
  const extraAdminFields = useMemo(
    () => getAdminExtraFields(tabSchema, TM_BUILTIN_KEYS),
    [tabSchema, TM_BUILTIN_KEYS]
  );

  const primaryTypeCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'primaryType', marketKind === 'energy' ? 'نوع المنتج' : 'نوع المركبة', marketKind === 'energy' ? ENERGY_PRODUCT_TYPES : VEHICLE_TYPES, true),
    [tabSchema, marketKind]
  );
  const conditionFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'condition', 'الحالة', marketKind === 'energy' ? ENERGY_CONDITIONS : VEHICLE_CONDITIONS, true),
    [tabSchema, marketKind]
  );
  const warrantyFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'warranty', 'الضمان', BATTERY_WARRANTIES, false),
    [tabSchema]
  );
  const energyBrandFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'energyBrand', 'الشركة / الماركة', ENERGY_BRAND_OPTIONS, false, 'اختر الشركة أو اكتبها يدوياً...'),
    [tabSchema]
  );
  const batteryTypeFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'batteryType', 'نوع البطارية', BATTERY_TYPES, false),
    [tabSchema]
  );
  const capacityFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'capacity', 'السعة', BATTERY_CAPACITIES, false),
    [tabSchema]
  );
  const voltageFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'voltage', 'الجهد', BATTERY_VOLTAGES, false),
    [tabSchema]
  );
  const govFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'governorate', 'المحافظة', GOV_OPTIONS, true),
    [tabSchema]
  );
  const carBrandFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'brand', 'الشركة', CAR_BRAND_OPTIONS, true),
    [tabSchema]
  );
  const activeCarTrims = useMemo(() => {
    const raw = carBrand ? (CAR_BRAND_MODELS[carBrand] || []) : [];
    return raw.map((m) => ({ value: m, label: m }));
  }, [carBrand]);
  const carTrimFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'model', 'الطراز / الفئة', activeCarTrims, true),
    [tabSchema, activeCarTrims]
  );
  const carYearFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'year', 'الموديل', CAR_MODEL_YEAR_OPTIONS, false),
    [tabSchema]
  );
  const carMileageFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'mileage', 'الممشى', CAR_MILEAGE_OPTIONS, false),
    [tabSchema]
  );
  const carFuelFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'fuel', 'نوع الوقود', CAR_FUEL_OPTIONS, false),
    [tabSchema]
  );
  const carGearFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'gear', 'نوع الجير', CAR_GEAR_OPTIONS, false),
    [tabSchema]
  );
  const carBodyFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'body', 'نوع الهيكل', CAR_BODY_OPTIONS, false),
    [tabSchema]
  );
  const carColorFieldCfg = useMemo(
    () => resolveAdminFieldConfig(tabSchema, 'color', 'اللون', CAR_COLOR_OPTIONS, false),
    [tabSchema]
  );
  const defectsFieldCfg = useMemo(
    () =>
      resolveAdminFieldConfig(
        tabSchema,
        'defects',
        'الملاحظات والعيوب',
        [
          { value: 'سليم بدون أي عيوب', label: 'سليم بدون أي عيوب' },
          { value: 'خدوش خفيفة', label: 'خدوش خفيفة' },
          { value: 'يحتاج صيانة بسيطة', label: 'يحتاج صيانة بسيطة' },
        ],
        false,
        'اختر أو اكتب أي ملاحظة...'
      ),
    [tabSchema]
  );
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
          {vipEntries.length > 0 && (
            <PhoneVipCarousel
              slides={vipEntries.map((ve) => ({
                item: ve.card,
                specs: ve.specs,
                timeAgo: formatTimeAgo(ve.card.createdAt),
              }))}
              categoryLabel={section.label}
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
              onSlideVisible={recordRealView}
            />
          )}

          <div>
            {feedEntries.slice(0, visibleCount).map(({ card, specs }, idx) => (
              <React.Fragment key={card.id}>
                <RealViewObserver id={card.id} onVisible={recordRealView}>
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
                </RealViewObserver>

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

          {feedEntries.length > 0 && (
            <div ref={bottomSentinelRef} className="py-3.5 flex items-center justify-center">
              {isLoadingMore || visibleCount < feedEntries.length ? (
                <XSpinner ariaLabel="جاري تحميل المزيد" />
              ) : (
                <span className="text-[11px] text-[#71767B]">تم عرض كل النتائج</span>
              )}
            </div>
          )}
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

      {/* صفحة تفاصيل الإعلان الموحّدة (مطابقة لسوق الهاتف) */}
      {selectedEntry && !isLightboxOpen && (
        <UnifiedMarketAdDetail
          item={selectedEntry.card}
          categoryLabel={section.label}
          timeAgo={formatTimeAgo(selectedEntry.card.createdAt)}
          specs={selectedEntry.specs}
          activeImageIndex={activeImageIndex}
          onChangeImageIndex={setActiveImageIndex}
          currentUserId={currentUserId || undefined}
          onClose={() => setSelectedItemId(null)}
          onOpenLightbox={() => setIsLightboxOpen(true)}
          onOpenBusiness={openBusinessPage}
          onLike={() => handleToggleLike(selectedEntry.card)}
          onRepost={() => handleToggleRepost(selectedEntry.card)}
          onBookmark={() => { void handleToggleBookmark(selectedEntry.card); }}
          onReply={() => showToast(selectedEntry.card.sellerPhone ? 'استخدم زر واتساب أو اتصال للتواصل المباشر' : 'تم تسجيل تفاعلك')}
          onShare={() => {
            navigator.clipboard?.writeText(`${selectedEntry.card.name} - ${selectedEntry.card.price.toLocaleString()} ر.ي`);
            showToast('تم نسخ التفاصيل للمشاركة');
          }}
          onContactClick={(channel) => {
            void trackMarketEvent({
              eventType: 'contact_click',
              sectionSlug: section.id,
              categorySlug: selectedEntry.card.category || null,
              entityType: 'listing',
              entityId: selectedEntry.card.id,
              productKey: selectedEntry.card.name,
              governorate: selectedEntry.card.city || null,
              source: 'tier_market_detail',
              dedupWindow: 'hour',
              metadata: { channel },
            });
          }}
        />
      )}

      {/* عارض الصور الكامل الموحّد */}
      {isLightboxOpen && selectedEntry && (
        <UnifiedMarketLightbox
          item={selectedEntry.card}
          categoryLabel={section.label}
          activeImageIndex={activeImageIndex}
          onChangeImageIndex={setActiveImageIndex}
          onClose={() => setIsLightboxOpen(false)}
          onOpenBusiness={openBusinessPage}
          onContactClick={(channel) => {
            void trackMarketEvent({
              eventType: 'contact_click',
              sectionSlug: section.id,
              categorySlug: selectedEntry.card.category || null,
              entityType: 'listing',
              entityId: selectedEntry.card.id,
              productKey: selectedEntry.card.name,
              governorate: selectedEntry.card.city || null,
              source: 'tier_market_detail',
              dedupWindow: 'hour',
              metadata: { channel },
            });
          }}
        />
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
                  disabled={submitting || !marketTierLimits.canBasic}
                  className="px-5 py-1.5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-black text-[13px] transition cursor-pointer"
                >
                  {!marketTierLimits.canBasic ? 'يتطلب اشتراك' : submitting ? 'جاري النشر...' : 'نشر'}
                </button>
              </div>

              <div className="px-4 py-2.5 border-b border-[#2F3336]/40 bg-black shrink-0 space-y-2">
                {marketTierLimits.canBasic ? (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-400 font-bold truncate">
                      الباقة: {marketTierLimits.adPackageName}
                    </span>
                    <span className="text-[#71767B] tabular-nums shrink-0">
                      المتبقي: <strong className="text-white">{marketTierLimits.remainingPosts}</strong> من {marketTierLimits.monthlyFeatured}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl border border-[#2F3336] bg-[#0B0B0B]">
                    <span className="text-[11px] text-zinc-300">
                      النشر في {section.label} يتطلب باقة إعلانات نشطة
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsSubWizardOpen(true)}
                      className="px-3 py-1 rounded-full bg-white hover:bg-zinc-200 text-black text-[10.5px] font-black shrink-0 cursor-pointer transition"
                    >
                      اشترك الآن
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'basic' as PhonePostTier, label: 'إعلان مميز', sub: 'فضي · 4 صور', allowed: marketTierLimits.canBasic },
                    { id: 'pro' as PhonePostTier, label: 'إعلان ممول', sub: 'أزرق · 6 صور', allowed: marketTierLimits.canPro },
                    { id: 'vip' as PhonePostTier, label: 'VIP مثبت', sub: 'بنفسجي · 8 صور', allowed: marketTierLimits.canVip },
                  ].map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => {
                        if (!pkg.allowed) {
                          setIsSubWizardOpen(true);
                          return;
                        }
                        setSelectedTier(pkg.id);
                      }}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        !pkg.allowed
                          ? 'border-[#2F3336]/60 bg-black text-zinc-500 opacity-70 hover:border-white/30'
                          : selectedTier === pkg.id
                            ? 'border-white bg-white/10 text-white'
                            : 'border-[#2F3336] bg-[#0B0B0B] text-zinc-300 hover:border-white/40'
                      }`}
                    >
                      <div className="text-[11px] font-black text-white flex items-center justify-center gap-1">
                        {!pkg.allowed && <Lock size={10} className="text-zinc-400 shrink-0" />}
                        <span>{pkg.label}</span>
                      </div>
                      <div className="text-[9.5px] text-[#71767B]">{pkg.allowed ? pkg.sub : 'اضغط للاشتراك'}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                {marketKind === 'energy' ? (
                  <>
                    {primaryTypeCfg.visible && (
                      <div>
                        <YRSelect
                          label={`${primaryTypeCfg.label} *`}
                          placeholder={primaryTypeCfg.placeholder}
                          allowCustom
                          value={energyProductType}
                          onChange={handleEnergyProductChange}
                          options={primaryTypeCfg.options}
                        />
                      </div>
                    )}

                    {energyProductType && energyBrandFieldCfg.visible && (
                      <div>
                        <YRSelect
                          label={energyBrandFieldCfg.label}
                          compact
                          allowCustom
                          placeholder={energyBrandFieldCfg.placeholder}
                          value={energyBrand}
                          onChange={setEnergyBrand}
                          options={energyBrandFieldCfg.options}
                        />
                      </div>
                    )}

                    {energyProductType === 'سخان شمسي' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="سعة الخزان" compact allowCustom placeholder="اختر السعة..." value={solarTankCap} onChange={setSolarTankCap} options={SOLAR_TANK_CAPACITIES} />
                        </div>
                        <div>
                          <YRSelect label="نوع الأنبوب" compact allowCustom placeholder="اختر نوع الأنبوب..." value={solarTubeType} onChange={setSolarTubeType} options={SOLAR_TUBE_TYPES} />
                        </div>
                        {warrantyFieldCfg.visible && (
                          <div className="col-span-2">
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={SOLAR_WARRANTY_OPTIONS} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType === 'بطارية' && (
                      <div className="grid grid-cols-3 gap-2">
                        {batteryTypeFieldCfg.visible && (
                          <div>
                            <YRSelect label={batteryTypeFieldCfg.label} compact allowCustom placeholder={batteryTypeFieldCfg.placeholder} value={batteryType} onChange={setBatteryType} options={batteryTypeFieldCfg.options} />
                          </div>
                        )}
                        {capacityFieldCfg.visible && (
                          <div>
                            <YRSelect label={capacityFieldCfg.label} compact allowCustom placeholder={capacityFieldCfg.placeholder} value={batteryCap} onChange={setBatteryCap} options={capacityFieldCfg.options} />
                          </div>
                        )}
                        {voltageFieldCfg.visible && (
                          <div>
                            <YRSelect label={voltageFieldCfg.label} compact allowCustom placeholder={voltageFieldCfg.placeholder} value={batteryVoltage} onChange={setBatteryVoltage} options={voltageFieldCfg.options} />
                          </div>
                        )}
                        {warrantyFieldCfg.visible && (
                          <div>
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {(energyProductType === 'منظومة كاملة' || energyProductType === 'نظام كامل') && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="قدرة المنظومة" compact allowCustom placeholder="اختر القدرة..." value={systemPower} onChange={setSystemPower} options={SYSTEM_POWER_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="عدد الألواح" compact allowCustom placeholder="اختر عدد الألواح..." value={systemPanelsCount} onChange={setSystemPanelsCount} options={SYSTEM_PANELS_COUNT_OPTIONS} />
                        </div>
                        <div className="col-span-2">
                          <YRSelect label="قدرة اللوح" compact allowCustom placeholder="اختر قدرة اللوح (واط)..." value={panelWatt} onChange={setPanelWatt} options={PANEL_WATT_OPTIONS} />
                        </div>
                        {batteryTypeFieldCfg.visible && (
                          <div>
                            <YRSelect label={batteryTypeFieldCfg.label} compact allowCustom placeholder={batteryTypeFieldCfg.placeholder} value={batteryType} onChange={setBatteryType} options={[{ value: 'بدون بطارية', label: 'بدون بطارية' }, ...batteryTypeFieldCfg.options]} />
                          </div>
                        )}
                        {capacityFieldCfg.visible && (
                          <div>
                            <YRSelect label="سعة البطارية" compact allowCustom placeholder={capacityFieldCfg.placeholder} value={batteryCap} onChange={setBatteryCap} options={capacityFieldCfg.options} />
                          </div>
                        )}
                        {voltageFieldCfg.visible && (
                          <div>
                            <YRSelect label={voltageFieldCfg.label} compact allowCustom placeholder={voltageFieldCfg.placeholder} value={batteryVoltage} onChange={setBatteryVoltage} options={voltageFieldCfg.options} />
                          </div>
                        )}
                        {warrantyFieldCfg.visible && (
                          <div>
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType === 'لوح شمسي' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="القدرة" compact allowCustom placeholder="اختر القدرة..." value={panelWatt} onChange={setPanelWatt} options={PANEL_WATT_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="نوع اللوح" compact allowCustom placeholder="اختر نوع اللوح..." value={panelType} onChange={setPanelType} options={PANEL_TYPE_OPTIONS} />
                        </div>
                        {warrantyFieldCfg.visible && (
                          <div className="col-span-2">
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType === 'انفرتر' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="القدرة" compact allowCustom placeholder="اختر القدرة..." value={systemPower} onChange={setSystemPower} options={SYSTEM_POWER_OPTIONS} />
                        </div>
                        {voltageFieldCfg.visible && (
                          <div>
                            <YRSelect label={voltageFieldCfg.label} compact allowCustom placeholder={voltageFieldCfg.placeholder} value={batteryVoltage} onChange={setBatteryVoltage} options={voltageFieldCfg.options} />
                          </div>
                        )}
                        {warrantyFieldCfg.visible && (
                          <div className="col-span-2">
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType === 'منظم شحن' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="السعة (أمبير)" compact allowCustom placeholder="اختر السعة..." value={controllerAmp} onChange={setControllerAmp} options={CONTROLLER_AMP_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="النوع" compact allowCustom placeholder="اختر النوع..." value={controllerType} onChange={setControllerType} options={CONTROLLER_TYPE_OPTIONS} />
                        </div>
                        {voltageFieldCfg.visible && (
                          <div>
                            <YRSelect label={voltageFieldCfg.label} compact allowCustom placeholder={voltageFieldCfg.placeholder} value={batteryVoltage} onChange={setBatteryVoltage} options={voltageFieldCfg.options} />
                          </div>
                        )}
                        {warrantyFieldCfg.visible && (
                          <div>
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType === 'غطاس شمسي' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <YRSelect label="قدرة الغطاس" compact allowCustom placeholder="اختر القدرة (حصان / واط)..." value={pumpPower} onChange={setPumpPower} options={PUMP_POWER_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="العمق (المتر)" compact allowCustom placeholder="اختر العمق..." value={pumpDepth} onChange={setPumpDepth} options={PUMP_DEPTH_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="الجهد" compact allowCustom placeholder="اختر الجهد..." value={batteryVoltage} onChange={setBatteryVoltage} options={PUMP_VOLTAGE_OPTIONS} />
                        </div>
                        <div>
                          <YRSelect label="مقاس المخرج" compact allowCustom placeholder="اختر البوصة..." value={pumpOutlet} onChange={setPumpOutlet} options={PUMP_OUTLET_OPTIONS} />
                        </div>
                        {warrantyFieldCfg.visible && (
                          <div className="col-span-2">
                            <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                          </div>
                        )}
                      </div>
                    )}

                    {energyProductType && !['سخان شمسي', 'بطارية', 'منظومة كاملة', 'نظام كامل', 'لوح شمسي', 'انفرتر', 'منظم شحن', 'غطاس شمسي'].includes(energyProductType) && warrantyFieldCfg.visible && (
                      <div>
                        <YRSelect label={warrantyFieldCfg.label} compact allowCustom placeholder={warrantyFieldCfg.placeholder} value={energyWarranty} onChange={setEnergyWarranty} options={warrantyFieldCfg.options} />
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                      {conditionFieldCfg.visible && (
                        <div>
                          <YRSelect label={`${conditionFieldCfg.label} *`} compact allowCustom placeholder={conditionFieldCfg.placeholder} value={energyCondition} onChange={setEnergyCondition} options={conditionFieldCfg.options} />
                        </div>
                      )}
                      {govFieldCfg.visible && (
                        <div>
                          <YRSelect label={`${govFieldCfg.label} *`} compact allowCustom placeholder={govFieldCfg.placeholder} value={governorate} onChange={setGovernorate} options={govFieldCfg.options} />
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {primaryTypeCfg.visible && (
                      <div>
                        <YRSelect label={`${primaryTypeCfg.label} *`} allowCustom placeholder={primaryTypeCfg.placeholder} value={vehicleType} onChange={setVehicleType} options={primaryTypeCfg.options} />
                      </div>
                    )}

                    {vehicleType === 'سيارة' && (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          {carBrandFieldCfg.visible && (
                            <div>
                              <YRSelect label={`${carBrandFieldCfg.label} *`} allowCustom placeholder={carBrandFieldCfg.placeholder} value={carBrand} onChange={handleCarBrandChange} options={carBrandFieldCfg.options} />
                            </div>
                          )}
                          {carTrimFieldCfg.visible && (
                            <div>
                              <YRSelect label={`${carTrimFieldCfg.label} *`} allowCustom placeholder={carBrand ? carTrimFieldCfg.placeholder : 'اختر الشركة أولاً أو اكتب يدوياً...'} value={carTrim} onChange={setCarTrim} options={carTrimFieldCfg.options} />
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {carYearFieldCfg.visible && (
                            <div>
                              <YRSelect label={carYearFieldCfg.label} compact allowCustom placeholder={carYearFieldCfg.placeholder} value={carModelYear} onChange={setCarModelYear} options={carYearFieldCfg.options} />
                            </div>
                          )}
                          {carMileageFieldCfg.visible && (
                            <div>
                              <YRSelect label={carMileageFieldCfg.label} compact allowCustom placeholder={carMileageFieldCfg.placeholder} value={carMileage} onChange={setCarMileage} options={carMileageFieldCfg.options} />
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {carFuelFieldCfg.visible && (
                            <div>
                              <YRSelect label={carFuelFieldCfg.label} compact allowCustom placeholder={carFuelFieldCfg.placeholder} value={carFuel} onChange={setCarFuel} options={carFuelFieldCfg.options} />
                            </div>
                          )}
                          {carGearFieldCfg.visible && (
                            <div>
                              <YRSelect label={carGearFieldCfg.label} compact allowCustom placeholder={carGearFieldCfg.placeholder} value={carGear} onChange={setCarGear} options={carGearFieldCfg.options} />
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {carBodyFieldCfg.visible && (
                            <div>
                              <YRSelect label={carBodyFieldCfg.label} compact allowCustom placeholder={carBodyFieldCfg.placeholder} value={carBody} onChange={setCarBody} options={carBodyFieldCfg.options} />
                            </div>
                          )}
                          {carColorFieldCfg.visible && (
                            <div>
                              <YRSelect label={carColorFieldCfg.label} compact allowCustom placeholder={carColorFieldCfg.placeholder} value={carColor} onChange={setCarColor} options={carColorFieldCfg.options} />
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {vehicleType === 'دراجة نارية' && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <YRSelect label="الشركة / الماركة" compact allowCustom placeholder="اختر الشركة..." value={motoBrand} onChange={setMotoBrand} options={MOTO_BRAND_OPTIONS} />
                          </div>
                          <div>
                            <YRSelect label="النوع / الفئة" compact allowCustom placeholder="اختر الفئة..." value={motoStyle} onChange={setMotoStyle} options={MOTO_STYLE_OPTIONS} />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <YRSelect label="نوع الوقود" compact allowCustom placeholder="اختر الوقود..." value={motoFuel} onChange={setMotoFuel} options={MOTO_FUEL_OPTIONS} />
                          </div>
                          {motoFuel === 'بنزين' ? (
                            <div>
                              <YRSelect label="سعة المحرك" compact allowCustom placeholder="اختر السعة..." value={motoEngineCc} onChange={setMotoEngineCc} options={MOTO_ENGINE_CC_OPTIONS} />
                            </div>
                          ) : motoFuel === 'كهرباء' ? (
                            <div>
                              <YRSelect label="قدرة البطارية" compact allowCustom placeholder="اختر القدرة..." value={motoBatteryVolt} onChange={setMotoBatteryVolt} options={MOTO_BATTERY_OPTIONS} />
                            </div>
                          ) : (
                            <div>
                              <YRSelect label="الموديل (السنة)" compact allowCustom placeholder="اختر السنة..." value={motoYear} onChange={setMotoYear} options={CAR_MODEL_YEAR_OPTIONS} />
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(motoFuel === 'بنزين' || motoFuel === 'كهرباء') && (
                            <div>
                              <YRSelect label="الموديل (السنة)" compact allowCustom placeholder="اختر السنة..." value={motoYear} onChange={setMotoYear} options={CAR_MODEL_YEAR_OPTIONS} />
                            </div>
                          )}
                          <div>
                            <YRSelect label="اللون" compact allowCustom placeholder="اختر اللون..." value={motoColor} onChange={setMotoColor} options={CAR_COLOR_OPTIONS} />
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <YRSelect label="الجمارك / الترقيم" compact allowCustom placeholder="مجمرك / مرقم / مغفر..." value={vehicleCustoms} onChange={setVehicleCustoms} options={VEHICLE_CUSTOMS_OPTIONS} />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {conditionFieldCfg.visible && (
                        <div>
                          <YRSelect label={`${conditionFieldCfg.label} *`} compact allowCustom placeholder={conditionFieldCfg.placeholder} value={vehicleCondition} onChange={setVehicleCondition} options={conditionFieldCfg.options} />
                        </div>
                      )}
                      {govFieldCfg.visible && (
                        <div>
                          <YRSelect label={`${govFieldCfg.label} *`} compact allowCustom placeholder={govFieldCfg.placeholder} value={governorate} onChange={setGovernorate} options={govFieldCfg.options} />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {defectsFieldCfg.visible && (
                  <div>
                    <YRSelect
                      label={`${defectsFieldCfg.label} (اختياري)`}
                      compact
                      allowCustom
                      placeholder={defectsFieldCfg.placeholder}
                      customPlaceholder="اكتب أي ملاحظة أو عيب يدوياً..."
                      value={defectsNote}
                      onChange={setDefectsNote}
                      options={defectsFieldCfg.options}
                    />
                  </div>
                )}

                {extraAdminFields.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#2F3336]/40">
                    {extraAdminFields.map((ef) => (
                      <div key={ef.id} className={ef.field_type === 'textarea' ? 'col-span-2' : ''}>
                        <label className="text-[11px] text-[#71767B] block mb-1">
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

                <div>
                  <label className="text-[11px] text-[#71767B] block mb-1">الصور (1 إلى 8 صور — يمكنك تحديد عدة صور معاً) *</label>
                  <label className="relative overflow-hidden w-full py-2.5 rounded-xl border border-dashed border-[#2F3336] hover:border-white text-white/80 flex items-center justify-center gap-2 text-xs font-bold transition cursor-pointer">
                    <Upload size={14} className="text-[#E5B800]" />
                    <span>اختر الصور ({uploadedPreviews.length}/8)</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImagesUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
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

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-[#E5B800] font-bold block mb-1">السعر *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="مثال: 600"
                      value={priceStr}
                      onChange={(e) => setPriceStr(fmtAmt(e.target.value))}
                      className="w-full bg-black border border-[#2F3336] focus:border-white rounded-xl p-2 text-xs text-white font-mono outline-none caret-white"
                    />
                  </div>
                  <div>
                    <YRSelect
                      label="العملة *"
                      compact
                      value={selectedCurrency}
                      onChange={(v) => setSelectedCurrency((v as 'YER' | 'USD' | 'SAR') || 'YER')}
                      options={CURRENCY_OPTIONS}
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

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <YRSelect label="نص زر التواصل" compact value={ctaLabel} onChange={setCtaLabel} options={CTA_LABEL_OPTIONS} />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#71767B] block mb-1">ملاحظة قصيرة (اختياري)</label>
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

      <AdSubscriptionWizardModal
        isOpen={isSubWizardOpen}
        onClose={() => setIsSubWizardOpen(false)}
        initialAdType="phone_feed"
        initialSectionId={section.id}
        businessId={myBusinessPage?.id || null}
      />
    </div>
  );
};
