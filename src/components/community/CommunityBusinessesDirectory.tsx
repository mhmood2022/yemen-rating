import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2 } from 'lucide-react';
import { CustomSectionSpecializedFeed } from './CustomSectionSpecializedFeed';
import { MarketSponsorSlot } from '../ads/MarketSponsorSlot';
import { AdBanner } from '../common/AdBanner';
import { XFilterModal, XSearchFilterBar, YEMEN_GOV_FILTER_OPTIONS } from '../common/XMarketUI';
import { MobileBottomNav } from '../navigation/MobileBottomNav';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  SECTIONS_UPDATED_EVENT,
  type CommunitySection,
} from '../../services/sectionsService';

interface Props {
  embedded?: boolean;
}

export const CommunityBusinessesDirectory: React.FC<Props> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCat = searchParams.get('category') || 'all';

  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('rating');
  const [bizTypeFilter, setBizTypeFilter] = useState(initialCat);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [meta, setMeta] = useState<{
    categories: [string, number][];
    totalCount: number;
    filteredCount: number;
  }>({ categories: [], totalCount: 0, filteredCount: 0 });

  useEffect(() => {
    fetchCommunitySections().then(setSections).catch(() => {});
    const onSec = () => setSections(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);

  useEffect(() => {
    const paramCat = searchParams.get('category') || 'all';
    if (paramCat === 'all') {
      setBizTypeFilter('all');
      return;
    }
    const matched = meta.categories.find(([cat]) => cat.toLowerCase() === paramCat.toLowerCase());
    setBizTypeFilter(matched ? matched[0] : paramCat);
  }, [searchParams, meta.categories]);

  const directorySection = useMemo<CommunitySection>(() => {
    const existing = sections.find((s) => s.specializedCardStyle === 'showcase');
    if (existing) {
      return { ...existing, specializedCardStyle: 'showcase', allowPosting: false, allowFreeTweets: false };
    }
    return {
      id: 'businesses',
      label: 'دليل المنشآت',
      iconName: 'Building',
      isOpen: true,
      isBuiltIn: true,
      sortOrder: 1,
      parentId: null,
      description: 'دليل المنشآت التجارية والخدمية المعتمدة في اليمن',
      targetRoute: '/businesses',
      isVisiblePublic: true,
      allowPosting: false,
      allowFreeTweets: false,
      allowSpecializedAds: true,
      allowSponsorAndBanners: true,
      allowHeaderSponsor: true,
      allowSlot1Banner: true,
      allowSlot2Banner: true,
      specializedCardStyle: 'showcase',
    };
  }, [sections]);

  const activeFiltersCount =
    (bizTypeFilter !== 'all' ? 1 : 0) +
    (cityFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'rating' ? 1 : 0);

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#F2F3F5] text-[#1F2937] pb-24 font-['Cairo',sans-serif]" dir="rtl">
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E01923]/30">
          <div className="max-w-5xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                aria-label="رجوع"
                className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] flex items-center justify-center text-white active:scale-95 transition shrink-0 shadow-xs"
              >
                <ArrowRight size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-black text-[#171717] truncate">دليل المنشآت</h1>
                <p className="text-[10.5px] text-[#6B7280] truncate">المنشآت التجارية والخدمية المعتمدة</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#FFFFFF] text-[#E01923] text-[11px] font-extrabold shrink-0">
              {meta.filteredCount} منشأة
            </span>
          </div>
        </header>
      )}

      <div className="max-w-3xl mx-auto">
        <MarketSponsorSlot section={directorySection.id} />

        <div className="px-3 pt-2.5 pb-2.5 bg-[#FFFFFF] border-b border-[#E5E7EB]">
          <XSearchFilterBar
            theme="light"
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            placeholder="ابحث باسم المنشأة، النشاط، أو المدينة..."
            activeFiltersCount={activeFiltersCount}
            onOpenFilter={() => setShowFilterModal(true)}
            sectionIcon={<Building2 size={18} className="text-[#E01923]" />}
            trackingSection={directorySection.id}
            trackingGovernorate={cityFilter}
            trackingResultsCount={meta.filteredCount}
          />
        </div>

        <AdBanner section={directorySection.id} slot="slot_1" className="!my-0 border-x-0" />

        <CustomSectionSpecializedFeed
          section={directorySection}
          searchQuery={searchQuery}
          cityFilter={cityFilter}
          sortBy={sortBy}
          bizTypeFilter={bizTypeFilter}
          onShowcaseMetaChange={setMeta}
        />

        <XFilterModal
          isOpen={showFilterModal}
          onClose={() => setShowFilterModal(false)}
          title="فلترة دليل المنشآت"
          activeFiltersCount={activeFiltersCount}
          onReset={() => {
            setBizTypeFilter('all');
            setCityFilter('all');
            setSortBy('rating');
          }}
          resultsCount={meta.filteredCount}
          fields={[
            ...(meta.categories.length > 0
              ? [
                  {
                    label: 'نوع المنشأة / التصنيف',
                    value: bizTypeFilter,
                    options: [
                      { value: 'all', label: 'الكل' },
                      ...meta.categories.map(([cat]) => ({ value: cat, label: cat })),
                    ],
                    onChange: setBizTypeFilter,
                  },
                ]
              : []),
            {
              label: 'المحافظة / المدينة',
              value: cityFilter,
              options: YEMEN_GOV_FILTER_OPTIONS,
              onChange: setCityFilter,
            },
            {
              label: 'ترتيب العرض',
              value: sortBy,
              options: [
                { value: 'rating', label: 'الأعلى تقييماً' },
                { value: 'reviews', label: 'الأكثر تقييماً' },
                { value: 'newest', label: 'الأحدث أولاً' },
              ],
              onChange: setSortBy,
            },
          ]}
        />
      </div>

      {!embedded && <MobileBottomNav variant="light" />}
    </div>
  );
};
