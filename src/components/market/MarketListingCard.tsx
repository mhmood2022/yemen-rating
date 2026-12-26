import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, Sparkles, Star, Store } from 'lucide-react';
import {
  formatMarketPrice,
  getAdTierBadgeLabel,
  getEffectivePrice,
  isListingPromotionActive,
} from '../../services/marketplaceService';
import type { MarketListing } from '../../types/marketplace';

interface Props {
  listing: MarketListing;
  isFavorite?: boolean;
  onToggleFavorite?: (listing: MarketListing) => void;
  isCompared?: boolean;
  onToggleCompare?: (listing: MarketListing) => void;
  onOpen?: (listing: MarketListing) => void;
}

export const MarketListingCard: React.FC<Props> = ({
  listing,
  isFavorite = false,
  onToggleFavorite,
  onOpen,
}) => {
  const navigate = useNavigate();
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const eff = getEffectivePrice(listing);
  const promoActive = isListingPromotionActive(listing);
  const adLabel = promoActive ? getAdTierBadgeLabel(listing.ad_tier) : null;
  const coverImg =
    listing.thumbnail_urls?.[0] ||
    listing.images?.[0] ||
    listing.catalog_product?.images?.[0] ||
    '';
  const isFeatured = Boolean(promoActive || eff.isSponsoredOffer);

  const handleOpen = () => {
    if (onOpen) {
      onOpen(listing);
      return;
    }
    if (listing.listing_kind === 'product' && listing.catalog_product_id) {
      navigate(`/market/product/${listing.catalog_product_id}`);
    } else {
      navigate(`/market/listing/${listing.id}`);
    }
  };

  const openBusinessPage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (listing.business?.id || listing.business_id) {
      navigate(`/business-page/${listing.business?.id || listing.business_id}`);
    }
  };

  const bizRating = Number(listing.business?.rating || 0);
  const bizReviewCount = Number(listing.business?.review_count || 0);
  const hasRealRatings = bizReviewCount > 0 && bizRating > 0;
  const businessName = listing.business?.name || 'منشأة تجارية';
  const businessCity = listing.governorate || listing.business?.city || '';
  const hasNumericPrice = eff.price !== null && eff.price !== undefined && Number(eff.price) > 0;

  return (
    <article
      onClick={handleOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
      className="group flex flex-col bg-[#FFFFFF] rounded-2xl shadow-[0_2px_8px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_16px_rgba(224,25,35,0.10)] transition cursor-pointer select-none overflow-hidden"
      dir="rtl"
    >
      {/* صورة كاملة غير مقصوصة داخل مربع أبيض نظيف */}
      <div className="relative aspect-square w-full bg-[#FFFFFF] border-b border-[#F2F3F5] p-1.5 overflow-hidden flex items-center justify-center">
        {coverImg && !imgError ? (
          <>
            {!imgLoaded && <div className="absolute inset-0 bg-[#F2F3F5] animate-pulse" />}
            <img
              src={coverImg}
              alt={listing.title}
              loading="lazy"
              decoding="async"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgError(true)}
              className={`w-full h-full object-contain group-hover:scale-[1.03] transition-all duration-300 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#9CA3AF]">
            <Store size={20} strokeWidth={1.5} />
          </div>
        )}

        {onToggleFavorite && (
          <button
            type="button"
            aria-label="المفضلة"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(listing);
            }}
            className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-[#FFFFFF] shadow-xs flex items-center justify-center text-[#6B7280] hover:text-[#E01923] transition"
          >
            <Heart size={12} className={isFavorite ? 'fill-[#E01923] text-[#E01923]' : ''} />
          </button>
        )}

        {eff.hasActiveOffer && (
          <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 bg-[#FACC15] text-[#E01923] text-[8.5px] font-extrabold rounded-full shadow-xs">
            {eff.discountPercent > 0 ? `-${eff.discountPercent}%` : 'عرض'}
          </span>
        )}

        {isFeatured && (
          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 bg-[#E01923] text-white text-[8px] font-bold flex items-center gap-0.5 rounded-full">
            <Sparkles size={7.5} />
            {adLabel || 'مميز'}
          </span>
        )}
      </div>

      {/* تفاصيل مضغوطة ومرتبة بدون فراغ أو تطويل */}
      <div className="p-1.5 flex flex-col gap-0.5 bg-[#FFFFFF]">
        <button
          type="button"
          onClick={openBusinessPage}
          className="truncate text-[8.5px] font-medium text-[#6B7280] hover:text-[#E01923] transition text-right"
        >
          {businessName}
        </button>

        <h3 className="text-[11px] font-bold text-[#111827] line-clamp-1 leading-tight">
          {listing.title}
        </h3>

        <div className="flex items-baseline gap-1 flex-wrap pt-0.5">
          <span className="text-[11px] sm:text-[12px] font-extrabold text-[#E01923] leading-tight tabular-nums truncate">
            {!hasNumericPrice
              ? 'عرض سعر'
              : formatMarketPrice(eff.price, listing.currency)}
          </span>
          {eff.hasActiveOffer && eff.previousPrice !== null && (
            <span className="text-[8.5px] text-[#9CA3AF] line-through leading-tight tabular-nums">
              {formatMarketPrice(eff.previousPrice, listing.currency)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 pt-0.5">
          <div className="flex items-center gap-[1px] shrink-0">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={7}
                className={
                  hasRealRatings && n <= Math.round(bizRating)
                    ? 'fill-[#E01923] text-[#E01923]'
                    : 'text-[#D1D5DB]'
                }
              />
            ))}
          </div>
          <span className="text-[8.5px] font-bold text-[#111827] tabular-nums">
            {hasRealRatings ? bizRating.toFixed(1) : 'جديد'}
          </span>
        </div>

        {businessCity && (
          <div className="flex items-center gap-0.5 truncate text-[8.5px] text-[#6B7280]">
            <MapPin size={8.5} className="text-[#E01923] shrink-0" />
            <span className="truncate">{businessCity}</span>
          </div>
        )}
      </div>
    </article>
  );
};
