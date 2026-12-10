import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Info, MessageCircle, Sparkles } from 'lucide-react';
import { trackMarketEvent } from '../../services/marketIntelligenceTracker';
import {
  adsDatabaseService,
  ExtendedAdRecord,
} from '../../services/adsDatabaseService';
import {
  MarketSectionId,
  MAX_ACTIVE_SPONSORS_PER_SECTION,
} from '../../utils/adGeneratorEngine';
import {
  getSectionConfigById,
  SECTIONS_UPDATED_EVENT,
} from '../../services/sectionsService';

interface MarketSponsorSlotProps {
  section: MarketSectionId;
  className?: string;
}

export const MarketSponsorSlot: React.FC<MarketSponsorSlotProps> = ({
  section,
  className = '',
}) => {
  const [sponsors, setSponsors] = useState<ExtendedAdRecord[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const recordedIdsRef = useRef<Set<string>>(new Set());
  const [sectionRev, setSectionRev] = useState(0);

  useEffect(() => {
    const onSecUpdate = () => setSectionRev((v) => v + 1);
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSecUpdate);
  }, []);

  const secCfg = getSectionConfigById(section);
  const isSponsorAllowed =
    !secCfg || (secCfg.allowSponsorAndBanners !== false && secCfg.allowHeaderSponsor !== false);

  useEffect(() => {
    if (!isSponsorAllowed) {
      setSponsors([]);
      return;
    }
    let mounted = true;
    setActiveIdx(0);
    adsDatabaseService
      .getEligibleAdsForSlot(
        section,
        'sponsor',
        MAX_ACTIVE_SPONSORS_PER_SECTION
      )
      .then((list) => {
        if (mounted) setSponsors(list || []);
      })
      .catch(() => {
        if (mounted) setSponsors([]);
      });
    return () => {
      mounted = false;
    };
  }, [section, isSponsorAllowed, sectionRev]);

  useEffect(() => {
    if (sponsors.length <= 1) return;
    const t = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % sponsors.length);
    }, 7500);
    return () => clearInterval(t);
  }, [sponsors.length]);

  const current = sponsors[activeIdx] || sponsors[0] || null;

  useEffect(() => {
    if (!current?.id) return;
    if (recordedIdsRef.current.has(current.id)) return;
    recordedIdsRef.current.add(current.id);
    adsDatabaseService.recordImpression(current.id);
  }, [current?.id]);

  if (!isSponsorAllowed || !current) return null;

  const d: any = current;
  const styles = d.styles || {};
  const bgColor = styles.bgColor || d.bgColor || '#090E1A';
  const accentColor = styles.accentColor || d.accentColor || '#F5C400';
  const textColor = styles.textColor || d.textColor || '#FFFFFF';
  const btnBg = styles.btnBgColor || d.btnBgColor || '#16A34A';
  const btnTxt = styles.btnTextColor || d.btnTextColor || '#FFFFFF';
  const animEffect = styles.animationEffect || d.animationEffect || 'shimmer';
  const customHeight = Number(styles.customHeight || d.customHeight || 130);
  const mediaUrl = d.mediaUrl || d.media_url || d.image_url || '';
  const mediaType =
    d.mediaType || (String(mediaUrl).endsWith('.mp4') ? 'video' : 'image');
  const logoUrl = d.logoUrl || d.sponsor_logo || '';
  const advertiserName = String(d.advertiserName || d.sponsor_name || '').trim();
  const sponsorTag = d.sponsorTag || d.sponsor_tag || 'الراعي الرسمي';
  const rawTitle = String(d.title || d.headline || '').trim();
  const title = rawTitle && rawTitle !== advertiserName ? rawTitle : '';
  const ctaText = d.ctaText || 'زيارة الراعي';
  const showTag = (styles.showTag ?? d.showTag) === true;
  const showButton = (styles.showButton ?? d.showButton) === true;
  const legacyShowText = (styles.showText ?? d.showText) === true;
  const showLogo = (styles.showLogo ?? d.showLogo) !== undefined ? Boolean(styles.showLogo ?? d.showLogo) : legacyShowText;
  const showName = (styles.showName ?? d.showName) !== undefined ? Boolean(styles.showName ?? d.showName) : legacyShowText;
  const showPromoText = (styles.showPromoText ?? d.showPromoText) !== undefined ? Boolean(styles.showPromoText ?? d.showPromoText) : legacyShowText;
  const showAdInfo = (styles.showAdInfo ?? d.showAdInfo) === true;
  const textSize = (styles.textSize || d.textSize || 'sm') as 'sm' | 'md' | 'lg';
  const btnShape = (styles.btnShape || d.btnShape || 'pill') as 'pill' | 'rounded' | 'square';
  const btnSize = (styles.btnSize || d.btnSize || 'sm') as 'xs' | 'sm' | 'md';
  const btnAnimation = (styles.btnAnimation || d.btnAnimation || 'none') as 'none' | 'pulse' | 'shimmer';
  const hasBottomText = (showName && Boolean(advertiserName)) || (showPromoText && Boolean(title));
  const nameCls = textSize === 'lg' ? 'text-xs sm:text-sm' : textSize === 'md' ? 'text-[11px] sm:text-xs' : 'text-[10px]';
  const promoCls = textSize === 'lg' ? 'text-[11px] sm:text-xs' : textSize === 'md' ? 'text-[10px]' : 'text-[9px]';
  const btnRadiusCls = btnShape === 'square' ? 'rounded-none' : btnShape === 'rounded' ? 'rounded-lg' : 'rounded-full';
  const btnSizeCls = btnSize === 'md' ? 'text-[10.5px] px-3 py-1' : btnSize === 'xs' ? 'text-[8px] px-1.5 py-[1px]' : 'text-[9px] px-2 py-[2px]';
  const btnIconSize = btnSize === 'md' ? 11 : btnSize === 'xs' ? 8 : 9;
  const bannerHeight = Math.min(Math.max(customHeight, 88), 160);
  const targetUrl =
    d.actionType === 'whatsapp' && d.whatsappPhone
      ? `https://wa.me/${String(d.whatsappPhone).replace(/\D/g, '')}?text=${encodeURIComponent(d.whatsappMessage || '')}`
      : d.actionType === 'call' && d.callPhone
      ? `tel:${d.callPhone}`
      : d.targetUrl || d.target_url || '#';
  const isInternal = targetUrl.startsWith('/');

  const onSponsorClick = () => {
    adsDatabaseService.recordClick(current.id);
    const rawLink = String(d.linkUrl || d.targetUrl || d.target_url || '');
    const bizMatch = rawLink.match(/\/business-page\/([a-zA-Z0-9-]+)/);
    const linkedBizId = d.businessId || d.business_id || (bizMatch ? bizMatch[1] : null);
    if (linkedBizId) {
      const ch = d.actionType === 'whatsapp' ? 'whatsapp' : d.actionType === 'call' ? 'phone' : 'website';
      void trackMarketEvent({
        eventType: 'contact_click',
        sectionSlug: section || 'sponsor',
        entityType: 'business',
        entityId: linkedBizId,
        source: 'sponsor_slot',
        dedupWindow: 'hour',
        metadata: { channel: ch, ad_id: current.id },
      });
    }
  };

  const innerContent = (
    <>
      <style>{`
        @keyframes yrSpPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.025); } }
        @keyframes yrSpGlow { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.08); } }
        @keyframes yrSpShimmer { 0% { transform: translateX(-160%) skewX(-18deg); } 100% { transform: translateX(260%) skewX(-18deg); } }
        @keyframes yrSpBtnPulse { 0%,100% { transform: scale(1); box-shadow: 0 0 0 rgba(255,255,255,0); } 50% { transform: scale(1.04); box-shadow: 0 0 10px rgba(255,255,255,0.28); } }
        @keyframes yrSpBtnShine { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        .yr-sp-pulse { animation: yrSpPulse 10s ease-in-out infinite; }
        .yr-sp-glow { animation: yrSpGlow 6s ease-in-out infinite; }
        .yr-sp-shimmer {
          position: absolute; top: 0; bottom: 0; width: 32%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent);
          animation: yrSpShimmer 5.2s infinite ease-in-out;
          pointer-events: none; z-index: 5;
        }
        .yr-sp-btn-pulse { animation: yrSpBtnPulse 2.6s ease-in-out infinite; }
        .yr-sp-btn-shimmer {
          background-size: 200% 100% !important;
          background-image: linear-gradient(110deg, transparent 35%, rgba(255,255,255,0.32) 50%, transparent 65%) !important;
          animation: yrSpBtnShine 3.2s infinite linear !important;
        }
      `}</style>
      {mediaUrl ? (
        <div className="relative w-full bg-[#0B101D] overflow-hidden" style={{ height: `${bannerHeight}px` }}>
          {mediaType === 'video' ? (
            <video
              src={mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              className={`w-full h-full object-cover ${
                animEffect === 'pulse'
                  ? 'yr-sp-pulse'
                  : animEffect === 'glow'
                  ? 'yr-sp-glow'
                  : ''
              }`}
            />
          ) : (
            <img
              src={mediaUrl}
              alt={advertiserName || 'الراعي الرسمي'}
              className={`w-full h-full object-cover ${
                animEffect === 'pulse'
                  ? 'yr-sp-pulse'
                  : animEffect === 'glow'
                  ? 'yr-sp-glow'
                  : ''
              }`}
            />
          )}
          {animEffect === 'shimmer' && <div className="yr-sp-shimmer" />}
          <div className={`absolute inset-0 flex flex-col justify-between p-1.5 z-10 ${hasBottomText ? 'bg-gradient-to-t from-black/50 via-transparent to-transparent' : ''}`}>
            <div className="flex items-center justify-between gap-1.5">
              {showTag ? (
                <span
                  style={{
                    backgroundColor: `${accentColor}25`,
                    color: accentColor,
                  }}
                  className="px-1.5 py-[1px] text-[8px] font-bold rounded-full backdrop-blur-sm flex items-center gap-1 shrink-0"
                >
                  <Sparkles size={8} />
                  <span>{sponsorTag}</span>
                </span>
              ) : <span />}
              <div className="flex items-center gap-1 shrink-0">
                {showAdInfo && (
                  <span className="text-[7px] text-white/85 bg-black/35 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5">
                    <Info size={7} />
                    <span>إعلان الراعي</span>
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-end justify-between gap-2">
              {(showLogo && logoUrl) || (showName && advertiserName) ? (
                <div className="flex items-center gap-1.5 min-w-0">
                  {showLogo && logoUrl && (
                    <img
                      src={logoUrl}
                      alt="logo"
                      className="w-5 h-5 rounded-full object-cover bg-black shrink-0"
                    />
                  )}
                  {showName && advertiserName && (
                    <h4 style={{ color: textColor }} className={`${nameCls} font-bold truncate`}>
                      {advertiserName}
                    </h4>
                  )}
                </div>
              ) : <span />}
              <div className="flex items-center gap-1.5 shrink-0">
                {showPromoText && title && (
                  <p
                    style={{ color: textColor }}
                    className={`${promoCls} font-bold text-left truncate max-w-[150px] sm:max-w-[230px]`}
                  >
                    {title}
                  </p>
                )}
                {showButton && (
                  <span
                    style={{ backgroundColor: btnBg, color: btnTxt }}
                    className={`${btnSizeCls} ${btnRadiusCls} font-bold flex items-center gap-1 shrink-0 relative overflow-hidden ${
                      btnAnimation === 'pulse' ? 'yr-sp-btn-pulse' : btnAnimation === 'shimmer' ? 'yr-sp-btn-shimmer' : ''
                    }`}
                  >
                    {(targetUrl.includes('wa.me') || ctaText.includes('واتساب')) ? (
                      <MessageCircle size={btnIconSize} />
                    ) : (
                      <ExternalLink size={btnIconSize} />
                    )}
                    <span>{ctaText}</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {showTag && (
              <span
                style={{ color: accentColor, backgroundColor: `${accentColor}20` }}
                className="px-1.5 py-0.5 text-[8.5px] font-bold rounded-full flex items-center gap-1 shrink-0"
              >
                <Sparkles size={9} />
                <span>{sponsorTag}</span>
              </span>
            )}
            {showLogo && logoUrl && (
              <img
                src={logoUrl}
                alt="logo"
                className="w-5 h-5 rounded-full object-cover shrink-0"
              />
            )}
            {showName && advertiserName && (
              <span style={{ color: textColor }} className={`${nameCls} font-bold truncate`}>
                {advertiserName}
              </span>
            )}
            {showPromoText && title && (
              <span style={{ color: textColor }} className={`${promoCls} opacity-90 truncate`}>
                {title}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {showButton && (
              <span
                style={{ backgroundColor: btnBg, color: btnTxt }}
                className={`${btnSizeCls} ${btnRadiusCls} font-bold flex items-center gap-1 relative overflow-hidden ${
                  btnAnimation === 'pulse' ? 'yr-sp-btn-pulse' : btnAnimation === 'shimmer' ? 'yr-sp-btn-shimmer' : ''
                }`}
              >
                {(targetUrl.includes('wa.me') || ctaText.includes('واتساب')) ? (
                  <MessageCircle size={btnIconSize} />
                ) : (
                  <ExternalLink size={btnIconSize} />
                )}
                <span>{ctaText}</span>
              </span>
            )}
            {showAdInfo && (
              <span className="text-[7px] text-white/80 bg-black/35 px-1.5 py-[1px] rounded-full inline-flex items-center gap-0.5">
                <Info size={7} />
                <span>إعلان الراعي</span>
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );

  const boxClass =
    'block relative w-full rounded-none overflow-hidden transition-all duration-300 group hover:brightness-105';
  const boxStyle: React.CSSProperties = {
    backgroundColor: bgColor,
    borderRadius: '0px',
    border: 'none',
    boxShadow: 'none',
    minHeight: mediaUrl ? `${bannerHeight}px` : '52px',
  };

  if (isInternal) {
    return (
      <div dir="rtl" className={`w-full mt-1.5 ${className}`}>
        <Link
          to={targetUrl}
          onClick={onSponsorClick}
          className={boxClass}
          style={boxStyle}
        >
          {innerContent}
        </Link>
      </div>
    );
  }

  return (
    <div dir="rtl" className={`w-full mt-1.5 ${className}`}>
      <a
        href={targetUrl}
        target={targetUrl.startsWith('tel:') ? '_self' : '_blank'}
        rel="noopener noreferrer"
        onClick={onSponsorClick}
        className={boxClass}
        style={boxStyle}
      >
        {innerContent}
      </a>
    </div>
  );
};

export default MarketSponsorSlot;
