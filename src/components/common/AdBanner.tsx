import React, { useState, useEffect } from 'react';
import { ArrowRight, Sparkles, MessageCircle, Phone, Award, Flame, Clock, ShieldCheck, Star, QrCode, ExternalLink, Info } from 'lucide-react';
import { PublishedAd } from '../../pages/admin/ads/AdGeneratorStudio';
import { adsDatabaseService } from '../../services/adsDatabaseService';
import { trackMarketEvent } from '../../services/marketIntelligenceTracker';
import {
  AdSlotKey,
  LEGACY_PLACEMENT_TO_SECTION,
  MarketSectionId,
} from '../../utils/adGeneratorEngine';
import {
  getSectionConfigById,
  SECTIONS_UPDATED_EVENT,
} from '../../services/sectionsService';

interface AdBannerProps {
  placementId?: string;
  section?: MarketSectionId;
  slot?: AdSlotKey;
  excludeAdIds?: string[];
  enabled?: boolean;
  onAdResolved?: (adId: string | null) => void;
  className?: string;
}

export const AdBanner: React.FC<AdBannerProps> = ({
  placementId = '1',
  section,
  slot = 'all',
  excludeAdIds = [],
  enabled = true,
  onAdResolved,
  className = '',
}) => {
  const [adData, setAdData] = useState<PublishedAd | null>(null);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [sectionRev, setSectionRev] = useState(0);
  const [slideState, setSlideState] = useState<{ idx: number; prevIdx: number | null }>({ idx: 0, prevIdx: null });
  const slideIdx = slideState.idx;
  const prevSlideIdx = slideState.prevIdx;
  const excludeKey = excludeAdIds.join(',');

  useEffect(() => {
    const onSecUpdate = () => setSectionRev((v) => v + 1);
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);
  }, []);

  const resolvedSection = section || LEGACY_PLACEMENT_TO_SECTION[String(placementId || '')];
  const secCfg = resolvedSection ? getSectionConfigById(resolvedSection) : undefined;
  const isBannerAllowedBySection =
    !secCfg ||
    (secCfg.allowSponsorAndBanners !== false &&
      (slot !== 'slot_1' || secCfg.allowSlot1Banner !== false) &&
      (slot !== 'slot_2' || secCfg.allowSlot2Banner !== false));

  useEffect(() => {
    if (!isBannerAllowedBySection) {
      setAdData(null);
      onAdResolved?.(null);
      return;
    }
    if (!enabled) return;
    let isMounted = true;

    const loadAd = async () => {
      try {
        const mappedSec =
          section || LEGACY_PLACEMENT_TO_SECTION[String(placementId || '')];

        let chosen: PublishedAd | null = null;
        if (mappedSec) {
          chosen = await adsDatabaseService.getEligibleAdForSlot(
            mappedSec,
            slot,
            'banner',
            excludeAdIds
          );
        } else {
          const liveAds = await adsDatabaseService.getActiveAds(placementId);
          const valid = (liveAds || []).filter(
            (a) =>
              String(a.placementId) === String(placementId) &&
              a.mediaUrl &&
              !a.mediaUrl.startsWith('blob:')
          );
          if (valid.length > 0) {
            const pool = valid.filter((a) => !excludeAdIds.includes(a.id));
            const arr = pool.length > 0 ? pool : valid;
            arr.sort((a, b) => (a.views || 0) - (b.views || 0));
            chosen = arr[0];
            adsDatabaseService.recordImpression(chosen.id);
          }
        }

        if (isMounted) {
          setAdData(chosen);
          onAdResolved?.(chosen ? chosen.id : null);
        }
      } catch (err) {
        console.error('AdBanner fetch error:', err);
        if (isMounted) onAdResolved?.(null);
      }
    };

    loadAd();
    return () => {
      isMounted = false;
    };
  }, [placementId, section, slot, excludeKey, enabled, isBannerAllowedBySection, sectionRev]);

  const bannerSlides: string[] = adData
    ? (Array.isArray(adData.mediaUrls) && adData.mediaUrls.length > 0
        ? adData.mediaUrls
        : adData.mediaUrl
          ? [adData.mediaUrl]
          : []
      ).filter((u) => u && !String(u).startsWith('blob:'))
    : [];
  const slideDirection = adData?.slideDirection || 'right';
  const slideSpeedMs = Math.max(200, Number(adData?.slideSpeedMs || 600));
  const slideIntervalSec = Math.max(1, Number(adData?.slideIntervalSec || 4));

  useEffect(() => {
    setSlideState({ idx: 0, prevIdx: null });
  }, [adData?.id, bannerSlides.length]);

  useEffect(() => {
    if (!adData || adData.mediaType === 'video' || bannerSlides.length <= 1) return;
    const t = setInterval(() => {
      setSlideState((curr) => ({
        prevIdx: curr.idx,
        idx: (curr.idx + 1) % bannerSlides.length,
      }));
    }, slideIntervalSec * 1000);
    return () => clearInterval(t);
  }, [adData?.id, adData?.mediaType, bannerSlides.length, slideIntervalSec]);

  if (!isBannerAllowedBySection || !adData || isDismissed) return null;

  const isFooterSticky = placementId === '10';

  const getBtnRadius = () => {
    if (adData.btnShape === 'pill') return '9999px';
    if (adData.btnShape === 'square') return '0px';
    return `${adData.borderRadius ? Math.min(adData.borderRadius, 12) : 8}px`;
  };

  return (
    <div
      dir="rtl"
      className={`relative overflow-hidden transition-all duration-300 w-full flex flex-col ${
          isFooterSticky ? '' : 'my-1.5'
        } ${className}`}
        style={{
          borderRadius: '0px',
          border: 'none',
          backgroundColor: (!adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing && bannerSlides.length > 0) ? '#FFFFFF' : (adData.bgColor || '#F9FAFB'),
          backgroundImage: (!adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing && bannerSlides.length > 0) ? 'none' : (adData.bgStyle === 'gradient' ? `linear-gradient(135deg, ${adData.bgColor || '#F9FAFB'} 0%, #E5E7EB 100%)` : 'none'),
          boxShadow: 'none',
        minHeight: isFooterSticky ? '48px' : (!adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing ? '44px' : '66px')
      }}
    >
      <style>{`
        @keyframes yrContinuousSlideRight {
          0% { opacity: 0; transform: translateX(25px); }
          15% { opacity: 1; transform: translateX(0); }
          85% { opacity: 1; transform: translateX(0); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes yrContinuousSlideUp {
          0% { opacity: 0; transform: translateY(15px); }
          15% { opacity: 1; transform: translateY(0); }
          85% { opacity: 1; transform: translateY(0); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes yrPulseGlowActive {
          0%, 100% { transform: scale(1); box-shadow: 0 0 8px rgba(255,197,0,0.3); }
          50% { transform: scale(1.03); box-shadow: 0 0 20px rgba(255,197,0,0.8); }
        }
        @keyframes yrShineContinuous {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        @keyframes yrKenBurnsMotion {
          0% { transform: scale(1); }
          50% { transform: scale(1.12) translate(-1%, -1%); }
          100% { transform: scale(1); }
        }
        @keyframes yrAdProgress {
          0% { transform: scaleX(0); }
          100% { transform: scaleX(1); }
        }

        .yr-live-slide-right { animation: yrContinuousSlideRight 6s ease-in-out infinite; }
        .yr-live-slide-up { animation: yrContinuousSlideUp 6s ease-in-out infinite; }
        .yr-live-pulse { animation: yrPulseGlowActive 2.5s infinite ease-in-out; }
        .yr-live-shimmer {
          background-size: 200% 100% !important;
          background-image: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.45) 50%, transparent 70%) !important;
          animation: yrShineContinuous 2.8s infinite linear !important;
        }
        @keyframes yrBannerSlideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @keyframes yrBannerSlideOutLeft { from { transform: translateX(0); } to { transform: translateX(-100%); } }
        @keyframes yrBannerSlideInLeft { from { transform: translateX(-100%); } to { transform: translateX(0); } }
        @keyframes yrBannerSlideOutRight { from { transform: translateX(0); } to { transform: translateX(100%); } }
        .yr-live-kenburns { animation: yrKenBurnsMotion 18s ease-in-out infinite alternate !important; }
      `}</style>

      {adData.hasProgressBar && (
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/20 z-30 overflow-hidden">
          <div
            style={{
              backgroundColor: adData.progressBarColor || '#E5B800',
              animation: `yrAdProgress ${adData.progressDuration || 8}s linear infinite`
            }}
            className="h-full w-full origin-left"
          />
        </div>
      )}

      {bannerSlides.length > 0 && adData.layoutStyle !== 'text_only' && (() => {
        const currentSlideUrl = bannerSlides[slideIdx] || bannerSlides[0];
        const prevSlideUrl = prevSlideIdx !== null && prevSlideIdx !== slideIdx ? bannerSlides[prevSlideIdx] : null;
        const inAnim = slideDirection === 'left' ? 'yrBannerSlideInLeft' : 'yrBannerSlideInRight';
        const outAnim = slideDirection === 'left' ? 'yrBannerSlideOutRight' : 'yrBannerSlideOutLeft';
        return (
        <div className="absolute inset-0 z-0 overflow-hidden flex items-center justify-center">
          {adData.imageFit === 'contain' && adData.useBlurBackground && adData.mediaType === 'image' && (
            <img
              src={currentSlideUrl}
              alt="Blur fill"
              className="absolute inset-0 w-full h-full object-cover blur-lg scale-125 opacity-15"
            />
          )}

          {adData.mediaType === 'video' ? (
            <video
              src={currentSlideUrl}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover relative z-10"
            />
          ) : (
            <>
              {prevSlideUrl && (
                  <div
                    key={`out-${slideIdx}-${prevSlideIdx}`}
                    style={{ animation: `${outAnim} ${slideSpeedMs}ms ease-in-out forwards` }}
                    className="absolute inset-0 w-full h-full z-10 overflow-hidden"
                  >
                    <img
                      src={prevSlideUrl}
                      alt="Ad prev"
                      style={{
                        objectFit: (!adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing) ? 'cover' : (adData.imageFit || 'cover'),
                        objectPosition: `${adData.imgPosX ?? 50}% ${adData.imgPosY ?? 50}%`,
                        transform: `scale(${(adData.imgScale ?? 100) / 100})`,
                        filter: `brightness(${adData.brightness ?? 100}%) contrast(${adData.contrast ?? 100}%)`,
                      }}
                      className="w-full h-full"
                    />
                  </div>
                )}
                <div
                  key={`in-${slideIdx}-${currentSlideUrl}`}
                  style={{ animation: prevSlideUrl ? `${inAnim} ${slideSpeedMs}ms ease-in-out forwards` : undefined }}
                  className="absolute inset-0 w-full h-full z-10 overflow-hidden"
                >
                  <img
                    src={currentSlideUrl}
                    alt="Ad"
                    style={{
                      objectFit: (!adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing) ? 'cover' : (adData.imageFit || 'cover'),
                      objectPosition: `${adData.imgPosX ?? 50}% ${adData.imgPosY ?? 50}%`,
                      transform: `scale(${(adData.imgScale ?? 100) / 100})`,
                      filter: `brightness(${adData.brightness ?? 100}%) contrast(${adData.contrast ?? 100}%)`,
                    }}
                    className={`w-full h-full ${adData.mediaMotion === 'kenBurns' ? 'yr-live-kenburns' : ''}`}
                  />
                </div>
            </>
          )}

          {(adData.showHeadline || adData.showDescription) && (
            <div
              className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent z-10"
              style={{ opacity: Math.max((adData.imgOverlay ?? 30) / 100, 0.4) }}
            />
          )}
        </div>
        );
      })()}

      {!isFooterSticky && !adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing && bannerSlides.length > 0 && (
        <img
          src={bannerSlides[slideIdx] || bannerSlides[0]}
          alt=""
          aria-hidden="true"
          className="yr-banner-sizer w-full h-auto max-h-[100px] sm:max-h-[135px] object-cover invisible pointer-events-none block"
        />
      )}
      <div className={`${!isFooterSticky && !adData.showHeadline && !adData.showDescription && !adData.showButton && !adData.showPricing && bannerSlides.length > 0 ? 'absolute inset-0 z-20 p-1 flex flex-col justify-between pointer-events-none' : 'relative z-20 p-1.5 flex-1 flex flex-col justify-between w-full'}`}>
        {/* شارة التوثيق وشارة جوجل الرسمية + زر الإغلاق ✕ حصراً في الفوتر الثابت */}
        <div className="flex items-center justify-between gap-2 pb-0.5">
          <div className="flex items-center gap-1 flex-wrap">
            {adData.showVerifiedBadge && (
              <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-none bg-[#C8102E]/30 text-[#4ADE80] text-[7.5px] font-bold whitespace-nowrap">
                <ShieldCheck size={10} /> موثّق YR
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 pointer-events-auto">
            <span className="absolute top-0 left-0 z-30 inline-flex items-center gap-[2px] text-[6px] leading-none font-mono bg-black/20 text-white/85 px-1 py-[2px] rounded-none" dir="ltr"><svg viewBox="0 0 16 16" className="w-[7px] h-[7px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><circle cx="8" cy="4.6" r="0.85" fill="currentColor" stroke="none" /><line x1="8" y1="7" x2="8" y2="11.5" /></svg><span>Ad</span></span>
            {isFooterSticky && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setIsDismissed(true);
                }}
                className="w-4 h-4 rounded bg-[#F9FAFB]/45 hover:bg-red-600 text-zinc-200 hover:text-white flex items-center justify-center text-[8.5px] font-bold transition-colors cursor-pointer"
                title="إغلاق هذا الإعلان"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {((adData.showHeadline && adData.headline) || (adData.showDescription && adData.description)) && (
          <div className="space-y-0.5 max-w-lg my-0.5">
          {adData.showHeadline && adData.headline && (
            <h3
              style={{
                color: adData.headlineColor || '#FFFFFF',
                fontFamily: adData.headlineFont || 'Cairo',
                textShadow: '0 2px 10px rgba(0,0,0,0.95)'
              }}
              className={`leading-tight font-black text-xs truncate ${
                adData.headlineMotion === 'slideRight' ? 'yr-live-slide-right' :
                adData.headlineMotion === 'slideUp' ? 'yr-live-slide-up' : ''
              }`}
            >
              {adData.headline}
            </h3>
          )}

          {adData.showDescription && adData.description && (
            <p
              style={{
                color: adData.descColor || '#E5E7EB',
                textShadow: '0 1px 6px rgba(0,0,0,0.95)'
              }}
              className="text-[9.5px] text-gray-200 line-clamp-1 leading-normal font-normal"
            >
              {adData.description}
            </p>
          )}
        </div>
        )}

        {(adData.showPricing || adData.showButton) && (<div className="mt-auto pt-1 flex items-center justify-between flex-wrap gap-1.5 shrink-0">
          {adData.showPricing && (
            <div className="flex items-center gap-1 font-mono">
              <span className="text-xs font-black text-[#C8102E]">{adData.currentPrice} {adData.currency || 'YER'}</span>
              {adData.oldPrice && <span className="text-[9px] text-gray-400 line-through">{adData.oldPrice}</span>}
              {adData.discountPercentage && <span className="text-[8px] px-1 rounded bg-red-600 text-white font-bold">-{adData.discountPercentage}</span>}
            </div>
          )}

          {adData.showButton && (() => {
            const cleanWa = String(adData.whatsappPhone || '').replace(/[^\d]/g, '');
            const resolvedHref =
              adData.actionType === 'whatsapp' && cleanWa
                ? `https://wa.me/${cleanWa}${adData.whatsappMessage ? `?text=${encodeURIComponent(adData.whatsappMessage)}` : ''}`
                : adData.actionType === 'call' && adData.callPhone
                  ? `tel:${adData.callPhone}`
                  : adData.targetUrl || '#';
            const resolvedTarget = adData.actionType === 'link' || adData.actionType === 'whatsapp' ? '_blank' : '_self';
            return (
              <a
                href={resolvedHref}
                target={resolvedTarget}
                rel="noopener noreferrer"
                onClick={() => {
                  adsDatabaseService.recordClick(adData.id);
                  const dAny: any = adData;
                  const rawLink = String(dAny.linkUrl || dAny.targetUrl || '');
                  const bizMatch = rawLink.match(/\/business-page\/([a-zA-Z0-9-]+)/);
                  const linkedBizId = dAny.businessId || dAny.business_id || (bizMatch ? bizMatch[1] : null);
                  if (linkedBizId) {
                    const ch = adData.actionType === 'whatsapp' ? 'whatsapp' : adData.actionType === 'call' ? 'phone' : 'website';
                    void trackMarketEvent({
                      eventType: 'contact_click',
                      sectionSlug: resolvedSection || 'ads',
                      entityType: 'business',
                      entityId: linkedBizId,
                      source: 'ad_banner',
                      dedupWindow: 'hour',
                      metadata: { channel: ch, ad_id: adData.id },
                    });
                  }
                }}
                style={{
                  backgroundColor: adData.btnBgColor || '#C8102E',
                  color: adData.btnTextColor || '#FFFFFF',
                  borderRadius: getBtnRadius()
                }}
                className={`px-2 py-[2px] font-bold text-[9px] flex items-center gap-1 hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0 ${
                  adData.btnAnimation === 'pulse' ? 'yr-live-pulse' :
                  adData.btnAnimation === 'shimmer' ? 'yr-live-shimmer' : ''
                }`}
              >
                {adData.actionType === 'whatsapp' && <MessageCircle size={10} />}
                {adData.actionType === 'call' && <Phone size={10} />}
                <span>{adData.ctaText || 'اطلب الآن'}</span>
                <ArrowRight size={9} className="rtl:rotate-180" />
              </a>
            );
          })()}
        </div>)}
      </div>
    </div>
  );
};
