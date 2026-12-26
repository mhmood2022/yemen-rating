import { supabase } from '../lib/supabase';
import {
  Factory,
  Smartphone,
  Briefcase,
  Building,
  Gavel,
  Store,
  Car,
  Coins,
  Sparkles,
  Tag,
  ShoppingBag,
  Compass,
  Layers,
  Megaphone,
  Globe,
  HeartHandshake,
  Wrench,
  Truck,
  Bus,
  Package,
  Wifi,
  Utensils,
  Hospital,
  Pill,
  School,
  GraduationCap,
  Waves,
  Scissors,
  Hotel,
  Award,
  type LucideIcon,
} from 'lucide-react';

export type SpecializedCardStyle = 'showcase' | 'phone' | 'energy' | 'cars' | 'property' | 'job' | 'auction' | 'custom';

export interface CommunitySection {
  id: string;
  label: string;
  iconName: string;
  isOpen: boolean;
  isBuiltIn: boolean;
  sortOrder: number;
  parentId?: string | null;
  description?: string;
  targetRoute?: string;
  // الإعدادات المتطورة المستقلة لكل تبويب
  isVisiblePublic?: boolean;
  allowPosting?: boolean;
  allowFreeTweets?: boolean;
  allowSpecializedAds?: boolean;
  allowSponsorAndBanners?: boolean;
  allowHeaderSponsor?: boolean;
  allowSlot1Banner?: boolean;
  allowSlot2Banner?: boolean;
  specializedCardStyle?: SpecializedCardStyle;
  showTierCards?: boolean;
  requireApproval?: boolean;
  isArchived?: boolean;
}

export const SECTIONS_SETTING_KEY = 'community_sections';
export const SECTIONS_STORAGE_KEY = 'yr_community_sections';
export const SECTIONS_UPDATED_EVENT = 'yr-sections-updated';

const DEFAULT_CARD_STYLE_MAP: Record<string, SpecializedCardStyle> = {
  phones: 'phone',
  jobs: 'job',
  properties: 'property',
  auctions: 'auction',
};

export const DEFAULT_COMMUNITY_SECTIONS: CommunitySection[] = [
  {
    id: 'market',
    label: 'السوق المركزي',
    iconName: 'ShoppingBag',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 0,
    parentId: null,
    description: 'السوق المركزي الذي يجمع المنتجات والأسواق المتخصصة',
    targetRoute: '/market',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'community',
    label: 'المجتمع والمنشورات',
    iconName: 'Globe',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 0,
    parentId: null,
    description: 'منشورات وتغريدات المجتمع والتفاعل العام',
    targetRoute: '/community',
    isVisiblePublic: false,
    allowPosting: true,
    allowFreeTweets: true,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'wedding_guide',
    label: 'دليل العرسان',
    iconName: 'HeartHandshake',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 1,
    parentId: null,
    description: 'دليل العرسان المتكامل في اليمن: قاعات، فنادق، مجوهرات، أزياء، تجميل، تصوير، سيارات وهدايا',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'factories',
    label: 'دليل المصانع',
    iconName: 'Factory',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 3,
    parentId: null,
    description: 'دليل المصانع والمنشآت الإنتاجية الوطنية في اليمن',
    targetRoute: '/factories',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'workshops',
    label: 'دليل الورش والخدمات',
    iconName: 'Wrench',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 4,
    parentId: null,
    description: 'دليل الورش الفنية ومقدمي الخدمات المهنية والصيانة',
    targetRoute: '/workshops',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'transport',
    label: 'دليل النقل',
    iconName: 'Truck',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 5,
    parentId: null,
    description: 'دليل شركات النقل والشحن والتوصيل والمنافسة بينها',
    targetRoute: '/transport',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'restaurants',
    label: 'دليل المطاعم',
    iconName: 'Utensils',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 6,
    parentId: null,
    description: 'دليل المطاعم والمأكولات والكافيهات مع الترتيب والمقارنة',
    targetRoute: '/restaurants',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'universities',
    label: 'دليل الجامعات',
    iconName: 'GraduationCap',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 7,
    parentId: null,
    description: 'دليل الجامعات والكليات ومعايير الجودة والتقييم',
    targetRoute: '/universities',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'schools',
    label: 'دليل المدارس',
    iconName: 'School',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 8,
    parentId: null,
    description: 'دليل المدارس الأهلية والنموذجية والترتيب الحقيقي',
    targetRoute: '/schools',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'hospitals',
    label: 'دليل المستشفيات',
    iconName: 'Hospital',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 9,
    parentId: null,
    description: 'دليل المستشفيات والمراكز الطبية والعيادات والمقارنة بينها',
    targetRoute: '/hospitals',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'banks',
    label: 'دليل البنوك والصرافة',
    iconName: 'Landmark',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 6,
    parentId: null,
    description: 'دليل البنوك وشركات الصرافة والمحافظ الإلكترونية والتأمين',
    targetRoute: '/banks',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'education',
    label: 'دليل التعليم',
    iconName: 'GraduationCap',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 7,
    parentId: null,
    description: 'دليل الجامعات والمدارس والمعاهد ومراكز التدريب',
    targetRoute: '/education',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'auto-services',
    label: 'دليل السيارات وخدماتها',
    iconName: 'Car',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 8,
    parentId: null,
    description: 'معارض السيارات، قطع الغيار، التأجير، البناشرة والزيوت وورش السيارات',
    targetRoute: '/auto-services',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'cars',
    label: 'سوق السيارات',
    iconName: 'Car',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 7,
    parentId: null,
    description: 'السيارات وقطع الغيار بنظام السوق المركزي',
    targetRoute: '/cars',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'cars',
  },
  {
    id: 'energy',
    label: 'سوق الطاقة',
    iconName: 'Sparkles',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 8,
    parentId: null,
    description: 'الطاقة الشمسية والبطاريات والإنفرترات بنظام السوق المركزي',
    targetRoute: '/energy',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'energy',
  },
  {
    id: 'offers',
    label: 'العروض',
    iconName: 'Tag',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 2,
    parentId: null,
    description: 'العروض والتخفيضات الحقيقية المحددة المدة',
    isVisiblePublic: true,
    allowPosting: false,
    allowFreeTweets: false,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'custom',
  },
  {
    id: 'phones',
    label: 'سوق الهواتف',
    iconName: 'Smartphone',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 1,
    parentId: null,
    description: 'عروض الهواتف والأجهزة الذكية في اليمن',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: true,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'phone',
  },
  {
    id: 'jobs',
    label: 'الوظائف',
    iconName: 'Briefcase',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 2,
    parentId: null,
    description: 'فرص العمل والتوظيف في الشركات والمنشآت',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: true,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'job',
  },
  {
    id: 'properties',
    label: 'العقارات',
    iconName: 'Building',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 3,
    parentId: null,
    description: 'عقارات للبيع والإيجار والاستثمار العقاري',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: true,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'property',
  },
  {
    id: 'auctions',
    label: 'المزادات',
    iconName: 'Gavel',
    isOpen: true,
    isBuiltIn: true,
    sortOrder: 4,
    parentId: null,
    description: 'المزادات العلنية والصفقات المباشرة',
    isVisiblePublic: true,
    allowPosting: true,
    allowFreeTweets: true,
    allowSpecializedAds: true,
    allowSponsorAndBanners: true,
    allowHeaderSponsor: true,
    allowSlot1Banner: true,
    allowSlot2Banner: true,
    specializedCardStyle: 'auction',
  },
];

export const SECTION_ICON_MAP: Record<string, LucideIcon> = {
  Smartphone,
  Briefcase,
  Building,
  Gavel,
  Store,
  Car,
  Coins,
  Sparkles,
  Tag,
  ShoppingBag,
  Compass,
  Layers,
  Megaphone,
  Globe,
  HeartHandshake,
  Wrench,
  Truck,
  Bus,
  Package,
  Wifi,
  Utensils,
  Hospital,
  Pill,
  School,
  GraduationCap,
  Waves,
  Scissors,
  Hotel,
  Award,
};

export const SECTION_ICON_OPTIONS: Array<{ name: string; label: string }> = [
  { name: 'Smartphone', label: 'هواتف' },
  { name: 'Briefcase', label: 'وظائف' },
  { name: 'Building', label: 'عقارات' },
  { name: 'Gavel', label: 'مزادات' },
  { name: 'Car', label: 'سيارات' },
  { name: 'Bus', label: 'نقل' },
  { name: 'Truck', label: 'نقل ثقيل' },
  { name: 'Package', label: 'شحن' },
  { name: 'Wifi', label: 'اتصالات' },
  { name: 'Utensils', label: 'مطاعم' },
  { name: 'Hospital', label: 'مستشفيات' },
  { name: 'Pill', label: 'صيدليات' },
  { name: 'School', label: 'مدارس' },
  { name: 'GraduationCap', label: 'جامعات' },
  { name: 'Waves', label: 'حمام بخار' },
  { name: 'Sparkles', label: 'كوافير' },
  { name: 'Scissors', label: 'حلاقة' },
  { name: 'Hotel', label: 'فنادق' },
  { name: 'Award', label: 'أعلى تقييم' },
  { name: 'Store', label: 'متاجر' },
  { name: 'Coins', label: 'ذهب وصرف' },
  { name: 'ShoppingBag', label: 'تسوق' },
  { name: 'Tag', label: 'عروض' },
  { name: 'HeartHandshake', label: 'خدمات' },
  { name: 'Wrench', label: 'صيانة' },
  { name: 'Megaphone', label: 'إعلانات' },
  { name: 'Compass', label: 'استكشاف' },
  { name: 'Globe', label: 'عام' },
  { name: 'Layers', label: 'أقسام' },
];

export function getSectionIcon(iconName?: string): LucideIcon {
  if (!iconName) return Layers;
  return SECTION_ICON_MAP[iconName] || Layers;
}

export function normalizeSections(raw: unknown): CommunitySection[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_COMMUNITY_SECTIONS.map((s) => ({ ...s }));
  }

  const valid: CommunitySection[] = raw
    .filter((item): item is Partial<CommunitySection> =>
      Boolean(item && typeof item === 'object' && typeof (item as any).id === 'string' && typeof (item as any).label === 'string')
    )
    .map((item, idx) => {
      const rawId = String(item.id).trim();
      const id = rawId;
      const isOpen = typeof item.isOpen === 'boolean' ? item.isOpen : true;
      const isVisiblePublic = typeof item.isVisiblePublic === 'boolean' ? item.isVisiblePublic : isOpen;
      return {
        id,
        label: String(item.label).trim(),
        iconName: typeof item.iconName === 'string' && SECTION_ICON_MAP[item.iconName] ? item.iconName : 'Layers',
        isOpen,
        isBuiltIn: Boolean(item.isBuiltIn),
        sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : idx + 1,
        parentId: typeof item.parentId === 'string' && item.parentId.trim() ? item.parentId.trim() : null,
        description: typeof item.description === 'string' ? item.description : '',
        targetRoute: typeof item.targetRoute === 'string' ? item.targetRoute : '',
        isVisiblePublic,
        allowPosting: typeof item.allowPosting === 'boolean' ? item.allowPosting : true,
        allowFreeTweets: typeof item.allowFreeTweets === 'boolean' ? item.allowFreeTweets : true,
        allowSpecializedAds: typeof item.allowSpecializedAds === 'boolean' ? item.allowSpecializedAds : true,
        allowSponsorAndBanners: typeof item.allowSponsorAndBanners === 'boolean' ? item.allowSponsorAndBanners : true,
        allowHeaderSponsor: typeof item.allowHeaderSponsor === 'boolean' ? item.allowHeaderSponsor : true,
        allowSlot1Banner: typeof item.allowSlot1Banner === 'boolean' ? item.allowSlot1Banner : true,
        allowSlot2Banner: typeof item.allowSlot2Banner === 'boolean' ? item.allowSlot2Banner : true,
        specializedCardStyle: item.specializedCardStyle || DEFAULT_CARD_STYLE_MAP[id] || 'custom',
        showTierCards: typeof item.showTierCards === 'boolean' ? item.showTierCards : true,
        requireApproval: Boolean(item.requireApproval),
        isArchived: Boolean(item.isArchived),
      };
    });

  if (valid.length === 0) {
    return DEFAULT_COMMUNITY_SECTIONS.map((s) => ({ ...s }));
  }

  const byId = new Map<string, CommunitySection>();
  for (const s of valid) {
    byId.set(s.id, s);
  }
  for (const def of DEFAULT_COMMUNITY_SECTIONS) {
    if (!byId.has(def.id)) byId.set(def.id, { ...def });
  }

  return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getCachedCommunitySections(): CommunitySection[] {
  try {
    const raw = localStorage.getItem(SECTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_COMMUNITY_SECTIONS.map((s) => ({ ...s }));
    return normalizeSections(JSON.parse(raw));
  } catch {
    return DEFAULT_COMMUNITY_SECTIONS.map((s) => ({ ...s }));
  }
}

export function getSectionConfigById(sectionId: string, list?: CommunitySection[]): CommunitySection | undefined {
  const sections = list || getCachedCommunitySections();
  const normalizedId = sectionId === 'realestate' ? 'properties' : sectionId;
  return sections.find((s) => s.id === normalizedId || s.id === sectionId);
}

export function resolveAdSectionId(sectionId: string): string {
  if (sectionId === 'properties') return 'realestate';
  return sectionId;
}

export async function fetchCommunitySections(): Promise<CommunitySection[]> {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', SECTIONS_SETTING_KEY)
      .maybeSingle();

    if (!error && data?.value) {
      const parsed = normalizeSections(JSON.parse(data.value));
      try {
        localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(parsed));
        window.dispatchEvent(new CustomEvent(SECTIONS_UPDATED_EVENT, { detail: parsed }));
      } catch {}
      return parsed;
    }
  } catch {}
  return getCachedCommunitySections();
}

export async function saveCommunitySections(
  sections: CommunitySection[]
): Promise<{ ok: boolean; syncedToCloud: boolean; rlsBlocked?: boolean; error?: string }> {
  const reordered = sections.map((s, idx) => ({
    ...s,
    sortOrder: idx + 1,
    isVisiblePublic: typeof s.isVisiblePublic === 'boolean' ? s.isVisiblePublic : s.isOpen,
  }));
  const normalized = normalizeSections(reordered);

  try {
    localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(SECTIONS_UPDATED_EVENT, { detail: normalized }));
  } catch {}

  try {
    const { error } = await supabase
      .from('platform_settings')
      .upsert(
        {
          key: SECTIONS_SETTING_KEY,
          value: JSON.stringify(normalized),
          description: 'أقسام المجتمع وإعداداتها المستقلة ومفاتيح النشر والإعلانات',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );

    if (error) {
      const isRls = error.code === '42501' || /row-level security|permission/i.test(error.message || '');
      return {
        ok: true,
        syncedToCloud: false,
        rlsBlocked: isRls,
        error: error.message,
      };
    }

    return { ok: true, syncedToCloud: true };
  } catch (err: any) {
    return {
      ok: true,
      syncedToCloud: false,
      error: err?.message || 'تعذر المزامنة السحابية',
    };
  }
}


export type SpecializedMarketKind = 'energy' | 'cars' | null;

export function resolveSpecializedMarketKind(section?: CommunitySection | null): SpecializedMarketKind {
  if (!section) return null;
  if (section.specializedCardStyle === 'energy') return 'energy';
  if (section.specializedCardStyle === 'cars') return 'cars';
  const hay = `${section.id || ''} ${section.label || ''}`.toLowerCase();
  if (/طاقة|شمس|انفرتر|بطاري|energy|solar/.test(hay)) return 'energy';
  if (/سيار|حراج|مركب|دراج|cars|car|auto|vehicle/.test(hay)) return 'cars';
  return null;
}


export function isSectionVisible(sectionId: string, list?: CommunitySection[]): boolean {
  const src = list || getCachedCommunitySections();
  const found = src.find((s) => s.id === sectionId);
  if (!found) return true;
  return Boolean(found.isOpen && !found.isArchived && found.isVisiblePublic !== false);
}

export function isCommunityVisible(list?: CommunitySection[]): boolean {
  return isSectionVisible('community', list);
}
