import React, { useEffect, useRef, useState } from 'react';

const STYLE_ID = 'x-like-burst-unified-v12';

const ensureBurstStyles = () => {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes xLikeHeartPopA {
      0% { transform: scale(0.36); }
      42% { transform: scale(1.22); }
      72% { transform: scale(0.94); }
      100% { transform: scale(1); }
    }
    @keyframes xLikeHeartPopB {
      0% { transform: scale(0.36); }
      42% { transform: scale(1.22); }
      72% { transform: scale(0.94); }
      100% { transform: scale(1); }
    }
    @keyframes xLikePlusOneFadeV12 {
      0% { opacity: 0; }
      15% { opacity: 1; }
      78% { opacity: 1; }
      100% { opacity: 0; }
    }
    @keyframes xLikeSvgRingV12 {
      0% { transform: scale(0.32); opacity: 0.9; stroke-width: 1.3px; }
      55% { transform: scale(1); opacity: 0.8; stroke-width: 0.9px; }
      100% { transform: scale(1.14); opacity: 0; stroke-width: 0px; }
    }
    @keyframes xLikeBubbleOuterV12 {
      0% { transform: translateX(4.0px) scale(0.4); opacity: 0; }
      18% { opacity: 1; }
      68% { transform: translateX(11.5px) scale(1); opacity: 0.95; }
      100% { transform: translateX(13.5px) scale(0.18); opacity: 0; }
    }
    @keyframes xLikeBubbleMidV12 {
      0% { transform: translateX(3.8px) scale(0.4); opacity: 0; }
      20% { opacity: 0.96; }
      68% { transform: translateX(10.2px) scale(1); opacity: 0.92; }
      100% { transform: translateX(12.0px) scale(0.18); opacity: 0; }
    }
    @keyframes xLikeBubbleInnerV12 {
      0% { transform: translateX(3.5px) scale(0.4); opacity: 0; }
      20% { opacity: 0.95; }
      68% { transform: translateX(8.8px) scale(1); opacity: 0.88; }
      100% { transform: translateX(10.5px) scale(0.18); opacity: 0; }
    }
    @keyframes xLikeSvgPlusCenterV12 {
      0% { transform: translate(0px, 1px) scale(0.45); opacity: 0; }
      22% { opacity: 0.95; }
      65% { transform: translate(0px, -12px) scale(1); opacity: 0.78; }
      100% { transform: translate(0px, -17px) scale(0.75); opacity: 0; }
    }
    @keyframes xLikeSvgPlusLeftV12 {
      0% { transform: translate(0px, 1px) scale(0.45); opacity: 0; }
      22% { opacity: 0.95; }
      65% { transform: translate(-8px, -10px) scale(1); opacity: 0.88; }
      100% { transform: translate(-10px, -14px) scale(0.78); opacity: 0; }
    }
    @keyframes xLikeSvgPlusRightV12 {
      0% { transform: translate(0px, 1px) scale(0.45); opacity: 0; }
      22% { opacity: 1; }
      65% { transform: translate(8px, -9.5px) scale(1); opacity: 0.95; }
      100% { transform: translate(10px, -13.5px) scale(0.78); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
};

// توزيع غير موحد الأحجام (صغير جداً 0.7-0.95px، وسط 1.25-1.55px، أكبر 1.85-2.0px) على 3 مستويات انتشار
const BUBBLES: Array<{ angle: number; color: string; diameter: number; layer: 'inner' | 'mid' | 'outer'; delay: number }> = [
  { angle: -96, color: '#CC8EF5', diameter: 1.95, layer: 'outer', delay: 0 },
  { angle: -82, color: '#9CD8C3', diameter: 0.8,  layer: 'inner', delay: 15 },
  { angle: -62, color: '#F48EA7', diameter: 1.35, layer: 'mid',   delay: 10 },
  { angle: -42, color: '#FAE882', diameter: 0.75, layer: 'outer', delay: 20 },
  { angle: -28, color: '#F5B762', diameter: 1.85, layer: 'mid',   delay: 0 },
  { angle: -10, color: '#CC8EF5', diameter: 0.9,  layer: 'inner', delay: 20 },
  { angle: 18,  color: '#F5D08A', diameter: 2.0,  layer: 'outer', delay: 5 },
  { angle: 34,  color: '#91D2FA', diameter: 0.85, layer: 'mid',   delay: 15 },
  { angle: 56,  color: '#9CD8C3', diameter: 1.4,  layer: 'inner', delay: 10 },
  { angle: 78,  color: '#6EB5F7', diameter: 1.9,  layer: 'outer', delay: 0 },
  { angle: 95,  color: '#F48EA7', diameter: 0.75, layer: 'mid',   delay: 20 },
  { angle: 118, color: '#91D2FA', diameter: 1.25, layer: 'inner', delay: 10 },
  { angle: 140, color: '#A3E4A8', diameter: 1.95, layer: 'outer', delay: 5 },
  { angle: 158, color: '#FAE882', diameter: 0.8,  layer: 'mid',   delay: 15 },
  { angle: 178, color: '#9CD8C3', diameter: 1.5,  layer: 'mid',   delay: 0 },
  { angle: 202, color: '#91D2FA', diameter: 0.9,  layer: 'outer', delay: 20 },
  { angle: 222, color: '#CC8EF5', diameter: 1.35, layer: 'inner', delay: 10 },
  { angle: 238, color: '#F48EA7', diameter: 2.0,  layer: 'outer', delay: 0 },
];

export interface XLikeBurstProps {
  liked: boolean;
  count?: number;
  triggerKey?: number;
  size?: number;
  unlikedClassName?: string;
  likedClassName?: string;
  className?: string;
}

export const XLikeBurst: React.FC<XLikeBurstProps> = ({
  liked,
  count,
  triggerKey = 0,
  size = 18,
  unlikedClassName = 'text-white',
  likedClassName = 'text-[#F91880]',
  className = '',
}) => {
  const prevLikedRef = useRef<boolean>(liked);
  const prevCountRef = useRef<number | undefined>(count);
  const prevTriggerRef = useRef<number>(triggerKey);
  const lastBurstAtRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [burstId, setBurstId] = useState<number>(0);
  const [burstMode, setBurstMode] = useState<'none' | 'first' | 'normal'>('none');
  const [showPlusOne, setShowPlusOne] = useState<boolean>(false);

  useEffect(() => {
    ensureBurstStyles();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const launchBurst = (isFirst: boolean) => {
    const now = Date.now();
    if (now - lastBurstAtRef.current < 220) return;
    lastBurstAtRef.current = now;
    ensureBurstStyles();

    setShowPlusOne(isFirst);
    setBurstId((id) => id + 1);
    setBurstMode(isFirst ? 'first' : 'normal');

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setBurstMode('none');
      setShowPlusOne(false);
    }, isFirst ? 650 : 550);
  };

  useEffect(() => {
    const triggerChanged = triggerKey !== prevTriggerRef.current;
    const becameLiked = !prevLikedRef.current && liked;
    const becameUnliked = prevLikedRef.current && !liked;

    if (triggerChanged && triggerKey > 0) {
      const isFirst =
        (count ?? 0) === 0 ||
        (count === 1 && (prevCountRef.current === 0 || prevCountRef.current === undefined));
      launchBurst(isFirst);
    } else if (becameLiked) {
      const isFirst =
        count === 1 ||
        (prevCountRef.current === 0 && (count === undefined || count <= 1));
      launchBurst(isFirst);
    } else if (becameUnliked) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setBurstMode('none');
      setShowPlusOne(false);
    }

    prevTriggerRef.current = triggerKey;
    prevLikedRef.current = liked;
    prevCountRef.current = count;
  }, [liked, count, triggerKey]);

  const popAnim = burstId % 2 === 0 ? 'xLikeHeartPopA' : 'xLikeHeartPopB';

  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-visible ${className}`}
      style={{ width: size, height: size, contain: 'layout' }}
    >
      {burstMode !== 'none' && (
        <svg
          key={`${burstMode}-${burstId}`}
          viewBox="-26 -26 52 52"
          width={52}
          height={52}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 overflow-visible"
        >
          {burstMode === 'first' ? (
            <g style={{ transform: `scale(${size / 15})`, transformOrigin: '0px 0px' }}>
              <g style={{ animation: 'xLikeSvgPlusCenterV12 650ms ease-out 0ms both' }}>
                <path d="M0 -3.2V3.2M-3.2 0H3.2" stroke="#F91880" strokeWidth="2.0" strokeLinecap="butt" />
              </g>
              <g style={{ animation: 'xLikeSvgPlusLeftV12 650ms ease-out 70ms both' }}>
                <path d="M0 -3.2V3.2M-3.2 0H3.2" stroke="#F91880" strokeWidth="2.0" strokeLinecap="butt" />
              </g>
              <g style={{ animation: 'xLikeSvgPlusRightV12 650ms ease-out 135ms both' }}>
                <path d="M0 -3.2V3.2M-3.2 0H3.2" stroke="#F91880" strokeWidth="2.0" strokeLinecap="butt" />
              </g>
            </g>
          ) : (
            <g>
              <circle
                cx="0"
                cy="0"
                r={Math.round(size * 0.62)}
                fill="none"
                stroke="#C98AF2"
                style={{ animation: 'xLikeSvgRingV12 300ms ease-out forwards', transformOrigin: '0px 0px' }}
              />
              {BUBBLES.map((b, idx) => {
                const animName =
                  b.layer === 'outer'
                    ? 'xLikeBubbleOuterV12'
                    : b.layer === 'mid'
                    ? 'xLikeBubbleMidV12'
                    : 'xLikeBubbleInnerV12';
                const dur = Math.max(460, 550 - b.delay);
                return (
                  <g key={idx} transform={`rotate(${b.angle})`}>
                    <circle
                      cx="0"
                      cy="0"
                      r={b.diameter / 2}
                      fill={b.color}
                      style={{
                        animation: `${animName} ${dur}ms cubic-bezier(0.16, 1, 0.3, 1) ${b.delay}ms both`,
                      }}
                    />
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      )}

      <span
        className="inline-flex items-center justify-center"
        style={{
          width: size,
          height: size,
          animation:
            burstMode !== 'none'
              ? `${popAnim} 340ms cubic-bezier(0.175, 0.885, 0.32, 1.275)`
              : 'none',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          aria-hidden="true"
          className={`block ${liked ? likedClassName : unlikedClassName}`}
          fill="currentColor"
        >
          {liked ? (
            <>
              <path d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />
              {showPlusOne && (
                <text
                  x="12"
                  y="15.2"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="9.2"
                  fontWeight="900"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  direction="ltr"
                  unicodeBidi="bidi-override"
                  style={{
                    letterSpacing: '-0.4px',
                    animation: 'xLikePlusOneFadeV12 650ms ease-out forwards',
                  }}
                >
                  +1
                </text>
              )}
            </>
          ) : (
            <path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z" />
          )}
        </svg>
      </span>
    </span>
  );
};
