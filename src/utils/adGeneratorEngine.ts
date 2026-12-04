import { getCachedCommunitySections, type CommunitySection } from '../services/sectionsService';

export interface AdPlacement {
  id: string;
  name: string;
  width: number;
  height: number;
  sectionId?: string;
}

export type MarketSectionId = string;
export type AdSlotKey = 'all' | 'slot_1' | 'slot_2' | 'header_sponsor';

export const MAX_ACTIVE_SPONSORS_PER_SECTION = 4;

export interface DynamicMarketSectionOption {
  id: string;
  label: string;
  legacyPlacementId: string;
  isBuiltIn?: boolean;
  isDynamic?: boolean;
}

export const MARKET_SECTIONS: DynamicMarketSectionOption[] = [
  { id: 'phones', label: 'سوق الهواتف', legacyPlacementId: '9', isBuiltIn: true },
  { id: 'jobs', label: 'الوظائف', legacyPlacementId: '7', isBuiltIn: true },
  { id: 'realestate', label: 'العقارات', legacyPlacementId: '5', isBuiltIn: true },
  { id: 'auctions', label: 'المزادات', legacyPlacementId: '6', isBuiltIn: true },
  { id: 'community', label: 'المجتمع', legacyPlacementId: '1', isBuiltIn: true },
  { id: 'all', label: 'جميع الأقسام', legacyPlacementId: '10', isBuiltIn: true },
];

export const AD_SLOT_OPTIONS: { id: AdSlotKey; label: string }[] = [
  { id: 'all', label: 'كل وحدات البانر داخل القسم (تدوير تلقائي)' },
  { id: 'slot_1', label: 'الوحدة الإعلانية الأولى (بين المنشورات - أعلى)' },
  { id: 'slot_2', label: 'الوحدة الإعلانية الثانية (بين المنشورات - وسط/أسفل)' },
];

export const SECTION_LABEL_MAP: Record<string, string> = {
  phones: 'سوق الهواتف',
  jobs: 'الوظائف',
  realestate: 'العقارات',
  properties: 'العقارات',
  auctions: 'المزادات',
  community: 'المجتمع',
  all: 'جميع الأقسام',
};

// للتوافق مع أي صفوف قديمة في قاعدة البيانات فقط
export const LEGACY_PLACEMENT_TO_SECTION: Record<string, MarketSectionId> = {
  '1': 'community',
  '2': 'community',
  '5': 'realestate',
  '6': 'auctions',
  '7': 'jobs',
  '9': 'phones',
  '10': 'all',
  home_sponsor: 'all',
};

// المواضع الحديثة المرتبطة بالمجتمع وتبويباته فقط (بعد حذف القوالب القديمة وأسعار الصرف والفوتر)
export const YR_AD_PLACEMENTS: AdPlacement[] = [
  { id: '1', name: 'المجتمع — أعلى الخلاصة', width: 1200, height: 160, sectionId: 'community' },
  { id: '2', name: 'المجتمع — بين المنشورات', width: 800, height: 250, sectionId: 'community' },
  { id: '9', name: 'سوق الهواتف', width: 850, height: 200, sectionId: 'phones' },
  { id: '7', name: 'الوظائف', width: 850, height: 200, sectionId: 'jobs' },
  { id: '5', name: 'العقارات', width: 850, height: 200, sectionId: 'realestate' },
  { id: '6', name: 'المزادات', width: 850, height: 200, sectionId: 'auctions' },
];

export function getDynamicMarketSections(sectionsList?: CommunitySection[]): DynamicMarketSectionOption[] {
  const dynamic = (sectionsList || getCachedCommunitySections()).filter(
    (s) => !s.isArchived && s.allowSponsorAndBanners !== false
  );
  const byId = new Map<string, DynamicMarketSectionOption>();

  for (const base of MARKET_SECTIONS) {
    byId.set(base.id, { ...base });
  }

  for (const sec of dynamic) {
    const mappedId = sec.id === 'properties' ? 'realestate' : sec.id;
    const existing = byId.get(mappedId);
    if (existing) {
      byId.set(mappedId, { ...existing, label: sec.label || existing.label });
    } else {
      byId.set(mappedId, {
        id: sec.id,
        label: sec.label,
        legacyPlacementId: '2',
        isBuiltIn: false,
        isDynamic: true,
      });
    }
  }

  const allOpt = byId.get('all');
  const result = Array.from(byId.values()).filter((x) => x.id !== 'all');
  if (allOpt) result.push(allOpt);
  return result;
}

export function buildDynamicAdPlacements(sectionsList?: CommunitySection[]): AdPlacement[] {
  const sections = getDynamicMarketSections(sectionsList);
  const list: AdPlacement[] = [];
  const seen = new Set<string>();

  for (const p of YR_AD_PLACEMENTS) {
    list.push(p);
    if (p.sectionId) seen.add(p.sectionId);
  }

  for (const sec of sections) {
    if (sec.id === 'all' || seen.has(sec.id)) continue;
    list.push({
      id: `sec_${sec.id}`,
      name: sec.label,
      width: 850,
      height: 200,
      sectionId: sec.id,
    });
    seen.add(sec.id);
  }

  return list;
}

export function getDynamicSectionLabel(sectionId: string, sectionsList?: CommunitySection[]): string {
  if (SECTION_LABEL_MAP[sectionId]) return SECTION_LABEL_MAP[sectionId];
  const dynamic = sectionsList || getCachedCommunitySections();
  const found = dynamic.find((s) => s.id === sectionId || (sectionId === 'realestate' && s.id === 'properties'));
  return found?.label || sectionId;
}

export function normalizeAdTargetSection(sectionId: string): string {
  return sectionId === 'properties' ? 'realestate' : sectionId;
}
