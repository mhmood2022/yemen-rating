import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Lock, ShoppingBag } from 'lucide-react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { JobsPage } from '../components/pages/JobsPage';
import { RealEstatePage } from '../components/pages/RealEstatePage';
import { AuctionsPage } from '../components/pages/AuctionsPage';
import { ComprehensiveMarketView } from '../components/market/ComprehensiveMarketView';
import {
  fetchCommunitySections,
  getCachedCommunitySections,
  isSectionVisible,
  SECTIONS_UPDATED_EVENT,
  type CommunitySection,
} from '../services/sectionsService';

interface Props {
  marketId?: 'phones' | 'jobs' | 'properties' | 'auctions';
}

export const SpecializedMarketShell: React.FC<Props> = ({ marketId }) => {
  const { sectionId } = useParams<{ sectionId: string }>();
  const navigate = useNavigate();
  const activeId = marketId || sectionId || 'market';

  const [sections, setSections] = useState<CommunitySection[]>(() => getCachedCommunitySections());

  useEffect(() => {
    fetchCommunitySections().then(setSections).catch(() => {});
    const onSec = () => setSections(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);

  const currentSection = useMemo(
    () => sections.find((s) => s.id === activeId),
    [sections, activeId]
  );

  const visible = useMemo(
    () => isSectionVisible(activeId, sections),
    [activeId, sections]
  );

  const defaultLabels: Record<string, string> = {
    phones: 'سوق الهواتف والإلكترونيات',
    energy: 'سوق الطاقة الشمسية',
    cars: 'سوق السيارات وقطع الغيار',
    clothing: 'سوق الملابس والأزياء',
    jobs: 'الوظائف',
    properties: 'العقارات',
    auctions: 'المزادات',
  };
  const pageTitle = currentSection?.label || defaultLabels[activeId] || 'السوق المركزي';

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/market');
  };

  return (
    <div className="yr-commercial-light min-h-screen bg-[#F2F3F5] text-[#171717] pb-24 font-['Cairo',sans-serif]" dir="rtl">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E01923]/30">
        <div className="px-3 py-2.5 flex items-center justify-between gap-2 max-w-5xl mx-auto">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label="رجوع"
              className="w-9 h-9 rounded-full bg-[#E01923] hover:bg-[#C4141D] flex items-center justify-center text-white shrink-0 active:scale-95 transition shadow-xs"
            >
              <ArrowRight size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[14px] sm:text-base font-black text-[#171717] truncate">{pageTitle}</h1>
              <p className="text-[10px] text-[#6B7280] truncate">السوق المركزي الموحد · Yemen Rating</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/market')}
            className="px-3 py-1.5 rounded-xl bg-[#E01923] hover:bg-[#A30B24] text-white text-[11px] font-extrabold flex items-center gap-1 shrink-0 transition"
          >
            <ShoppingBag size={13} />
            <span>السوق المركزي</span>
          </button>
        </div>
      </header>

      {!visible ? (
        <div className="min-h-[65vh] flex flex-col items-center justify-center p-6 text-center gap-3">
          <Lock size={34} className="text-[#E01923]" />
          <p className="text-sm font-black text-[#171717]">هذا القسم مخفي مؤقتاً من الإدارة العامة</p>
          <button
            type="button"
            onClick={() => navigate('/market')}
            className="px-5 py-2 rounded-xl bg-[#E01923] text-white text-xs font-extrabold"
          >
            العودة للسوق المركزي
          </button>
        </div>
      ) : (
        <div className="max-w-5xl mx-auto">
          {activeId === 'jobs' ? (
            <JobsPage embedded />
          ) : activeId === 'properties' ? (
            <RealEstatePage embedded />
          ) : activeId === 'auctions' ? (
            <AuctionsPage embedded />
          ) : (
            <ComprehensiveMarketView embedded initialDeptSlug={activeId} onOpenOffers={() => navigate('/offers')} />
          )}
        </div>
      )}

      <MobileBottomNav variant="light" />
    </div>
  );
};
