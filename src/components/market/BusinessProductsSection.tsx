import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, Store } from 'lucide-react';
import { MarketListingCard } from './MarketListingCard';
import type { MarketListing } from '../../types/marketplace';

interface Props {
  listings: MarketListing[];
  isOwner?: boolean;
  isMarketStoreHidden?: boolean;
  onAddProduct?: () => void;
}

type SortFilterMode = 'default' | 'offers' | 'price_asc' | 'price_desc';

export const BusinessProductsSection: React.FC<Props> = ({
  listings,
  isOwner = false,
  isMarketStoreHidden = false,
}) => {
  const [filterOpen, setFilterOpen] = useState(false);
  const [mode, setMode] = useState<SortFilterMode>('default');

  const visibleListings = useMemo(() => {
    let arr = [...listings];
    if (mode === 'offers') {
      arr = arr.filter((it) => Boolean(it.active_offer));
    } else if (mode === 'price_asc') {
      arr.sort((a, b) => (Number(a.price) || Number.MAX_SAFE_INTEGER) - (Number(b.price) || Number.MAX_SAFE_INTEGER));
    } else if (mode === 'price_desc') {
      arr.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    }
    return arr;
  }, [listings, mode]);

  return (
    <div className="yr-commercial-light text-[#111827] px-2.5 py-2.5 space-y-2.5" dir="rtl">
      {isOwner && isMarketStoreHidden && (
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold">
          ملاحظة: متجر هذه المنشأة مخفي حالياً من السوق العام بقرار الإدارة العامة، ولا يظهر للزوار.
        </div>
      )}

      {!isOwner && listings.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-label="ترتيب وتصفية منتجات المنشأة"
            className={`px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 transition ${
              filterOpen || mode !== 'default'
                ? 'bg-[#FFFFFF] border-[#E01923] text-[#E01923]'
                : 'bg-[#FFFFFF] border-[#E5E7EB] text-[#171717] hover:border-[#E01923]'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>تصفية</span>
          </button>
        </div>
      )}

      {!isOwner && filterOpen && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-2 border-b border-[#E5E7EB]">
          {[
            { id: 'default', label: 'الكل' },
            { id: 'offers', label: 'عليها عروض' },
            { id: 'price_asc', label: 'الأقل سعراً' },
            { id: 'price_desc', label: 'الأعلى سعراً' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id as SortFilterMode)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                mode === opt.id
                  ? 'bg-[#E01923] text-white'
                  : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#4B5563] hover:border-[#E01923]/50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {visibleListings.length === 0 ? (
        <div className="text-center min-h-[30vh] flex flex-col items-center justify-center px-4 text-[#6B7280] text-xs gap-2">
          <Store size={28} className="text-[#9CA3AF]" />
          <span>
            {mode === 'offers'
              ? 'لا توجد عروض نشطة على منتجات هذه المنشأة حالياً'
              : 'لا توجد منتجات أو خدمات مدرجة لهذه المنشأة في السوق بعد'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
          {visibleListings.map((item) => (
            <MarketListingCard key={item.id} listing={item} />
          ))}
        </div>
      )}
    </div>
  );
};
