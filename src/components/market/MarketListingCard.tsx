import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, ShoppingCart, Store, Zap } from 'lucide-react';
import { toast } from 'sonner';
import {
  addToMarketCart,
  formatMarketPrice,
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
  const [addingCart, setAddingCart] = useState(false);

  const eff = getEffectivePrice(listing);
  const promoActive = isListingPromotionActive(listing);
  const coverImg =
    listing.thumbnail_urls?.[0] ||
    listing.images?.[0] ||
    listing.catalog_product?.images?.[0] ||
    '';
  const hasNumericPrice = eff.price !== null && eff.price !== undefined && Number(eff.price) > 0;
  const businessCity = listing.governorate || listing.business?.city || '';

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

  const handleQuickCart = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (addingCart) return;
    setAddingCart(true);
    try {
      await addToMarketCart(listing.id, listing.min_order_qty || 1);
      window.dispatchEvent(new Event('yr-cart-updated'));
      toast.success('تمت الإضافة إلى السلة');
    } catch (err: any) {
      toast.error(err?.message || 'سجّل الدخول لإضافة المنتج للسلة');
    } finally {
      setAddingCart(false);
    }
  };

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
      className="group flex flex-col bg-white rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.10)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.14)] transition cursor-pointer select-none overflow-hidden"
      dir="rtl"
    >
      {/* صندوق الصورة الأبيض المطابق لـ Mercado Libre */}
      <div className="relative aspect-square w-full bg-white p-2 overflow-hidden flex items-center justify-center">
        {coverImg && !imgError ? (
          <>
            {!imgLoaded && <div className="absolute inset-0 bg-[#F5F5F5] animate-pulse" />}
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
          <div className="w-full h-full flex items-center justify-center text-[#CCCCCC]">
            <Store size={26} strokeWidth={1.4} />
          </div>
        )}

        {/* أيقونة المفضلة أعلى اليسار */}
        {onToggleFavorite && (
          <button
            type="button"
            aria-label="المفضلة"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(listing);
            }}
            className="absolute top-2 left-2 w-7 h-7 rounded-full bg-white/95 shadow-xs flex items-center justify-center text-[#3483FA]"
          >
            <Heart size={14} className={isFavorite ? 'fill-[#3483FA] text-[#3483FA]' : 'text-[#3483FA]'} />
          </button>
        )}

        {/* أيقونة مروج خفيفة أعلى اليمين */}
        {promoActive && (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#E3EDFB] text-[#3483FA] text-[9px] font-bold">
            مميز
          </span>
        )}

        {/* شارة العرض الزرقاء أسفل يمين الصورة مثل OFERTA IMPERDIBLE */}
        {eff.hasActiveOffer && (
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-[4px] bg-[#3483FA] text-white text-[9.5px] font-bold shadow-xs">
            عرض لا يُفوّت
          </span>
        )}

        {/* زر السلة الدائري الأبيض بعلامة زرقاء مثل الصورة */}
        {listing.listing_kind === 'product' && (listing as any).listing_format !== 'vehicle' && (listing as any).listing_format !== 'classified' && (
          <button
            type="button"
            aria-label="أضف للسلة"
            disabled={addingCart}
            onClick={handleQuickCart}
            className="absolute bottom-2 left-2 w-8 h-8 rounded-full bg-white shadow-[0_1px_5px_rgba(0,0,0,0.18)] hover:bg-[#E3EDFB] flex items-center justify-center text-[#3483FA] transition active:scale-95"
          >
            <ShoppingCart size={15} strokeWidth={2} />
          </button>
        )}
      </div>

      {/* تفاصيل السعر والخصم والشحن المطابقة لـ Mercado Libre */}
      <div className="px-2.5 pb-2.5 pt-1 flex flex-col flex-1 justify-between gap-1 bg-white border-t border-[#F5F5F5]">
        <div className="space-y-1">
          <h3 className="text-[12.5px] font-normal text-[#333333] line-clamp-2 leading-[1.3] min-h-[32px]">
            {listing.title}
          </h3>

          {eff.hasActiveOffer && eff.previousPrice !== null && (
            <p className="text-[10.5px] text-[#999999] line-through tabular-nums leading-none">
              {formatMarketPrice(eff.previousPrice, listing.currency)}
            </p>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[17px] sm:text-[18px] font-normal text-[#333333] leading-none tabular-nums">
              {!hasNumericPrice ? 'عرض سعر' : formatMarketPrice(eff.price, listing.currency)}
            </span>
            {eff.hasActiveOffer && eff.discountPercent > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#E6F7EE] text-[#00A650] text-[10px] font-bold leading-none">
                {eff.discountPercent}% OFF
              </span>
            )}
          </div>

          {listing.delivery_available && (
            <p className="text-[11px] font-bold text-[#00A650] flex items-center gap-1">
              <span>توصيل متاح</span>
              <span className="inline-flex items-center italic font-black text-[10px]">
                <Zap size={10} className="fill-[#00A650]" /> سريع
              </span>
            </p>
          )}
        </div>

        <p className="text-[10px] text-[#888888] truncate pt-0.5">
          {listing.business?.name || 'بائع معتمد'}{businessCity ? ` · ${businessCity}` : ''}
        </p>
      </div>
    </article>
  );
};
