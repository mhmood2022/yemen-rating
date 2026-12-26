import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, Root } from 'react-dom/client';
import {
  ArrowRight,
  MoreVertical,
} from 'lucide-react';
import { ShareNetwork } from '@phosphor-icons/react';
import { XLikeBurst } from './XLikeBurst';

export interface XVideoPlayerProps {
  src?: string | null;
  className?: string;
  tweet?: any;
  authorName?: string;
  authorUsername?: string;
  authorAvatar?: string;
  content?: string;
  likesCount?: number;
  repostsCount?: number;
  commentsCount?: number;
  currentUserAvatar?: string;
  isFollowing?: boolean;
  onFollow?: () => void;
  onLike?: () => void;
  onRepost?: () => void;
  onReply?: () => void;
  onViewEngagements?: () => void;
  onShare?: (tweet?: any) => void;
  onBookmark?: () => void;
}

const formatVideoTime = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

const SPEED_OPTIONS = [1, 1.25, 1.5, 2, 0.5];

/* =========================================================
   مشغّل الفيديو الكامل (Modal) مشترك بين التغذية والنافذة العائمة
   ========================================================= */
interface XVideoModalViewProps {
  src: string;
  initialTime: number;
  initialMuted: boolean;
  initialPlaybackRateIdx: number;
  tweet?: any;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  content: string;
  badgeType: string;
  repostsCount: number;
  commentsCount: number;
  initialLikesCount: number;
  initialIsLiked: boolean;
  initialIsBookmarked: boolean;
  initialFollowed: boolean;
  onClose: (currentTime: number, muted: boolean, rateIdx: number) => void;
  onEnterPip: (currentTime: number, muted: boolean, rateIdx: number) => void;
  onFollow?: () => void;
  onLike?: () => void;
  onRepost?: () => void;
  onReply?: () => void;
  onShare?: (tweet?: any) => void;
  onBookmark?: () => void;
}

const XVideoModalView: React.FC<XVideoModalViewProps> = ({
  src,
  initialTime,
  initialMuted,
  initialPlaybackRateIdx,
  tweet,
  authorName,
  authorUsername,
  authorAvatar,
  content,
  badgeType,
  repostsCount,
  commentsCount,
  initialLikesCount,
  initialIsLiked,
  initialIsBookmarked,
  initialFollowed,
  onClose,
  onEnterPip,
  onFollow,
  onLike,
  onRepost,
  onReply,
  onShare,
  onBookmark,
}) => {
  const modalVideoRef = useRef<HTMLVideoElement>(null);
  const modalContainerRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const [isModalPlaying, setIsModalPlaying] = useState<boolean>(false);
  const [isModalMuted, setIsModalMuted] = useState<boolean>(initialMuted);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(initialTime);
  const [duration, setDuration] = useState<number>(0);
  const [playbackRateIdx, setPlaybackRateIdx] = useState<number>(initialPlaybackRateIdx);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [isLiked, setIsLiked] = useState<boolean>(initialIsLiked);
  const [likesCount, setLikesCount] = useState<number>(initialLikesCount);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(initialIsBookmarked);
  const [followed, setFollowed] = useState<boolean>(initialFollowed);

  const playbackRate = SPEED_OPTIONS[playbackRateIdx] || 1;

  useEffect(() => {
    const timer = setTimeout(() => {
      if (modalVideoRef.current) {
        modalVideoRef.current.currentTime = initialTime;
        modalVideoRef.current.playbackRate = SPEED_OPTIONS[initialPlaybackRateIdx] || 1;
        modalVideoRef.current.muted = initialMuted;
        modalVideoRef.current
          .play()
          .then(() => setIsModalPlaying(true))
          .catch(() => setIsModalPlaying(false));
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [src]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  });

  const handleClose = () => {
    const t = modalVideoRef.current ? modalVideoRef.current.currentTime : currentTime;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (modalVideoRef.current) {
      modalVideoRef.current.pause();
    }
    setIsModalPlaying(false);
    onClose(t, isModalMuted, playbackRateIdx);
  };

  const toggleModalPlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!modalVideoRef.current) return;
    if (isModalPlaying) {
      modalVideoRef.current.pause();
      setIsModalPlaying(false);
    } else {
      modalVideoRef.current
        .play()
        .then(() => setIsModalPlaying(true))
        .catch(() => {});
    }
  };

  const toggleModalMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isModalMuted;
    setIsModalMuted(nextMuted);
    if (modalVideoRef.current) modalVideoRef.current.muted = nextMuted;
  };

  const handleCycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (playbackRateIdx + 1) % SPEED_OPTIONS.length;
    setPlaybackRateIdx(nextIdx);
    if (modalVideoRef.current) {
      modalVideoRef.current.playbackRate = SPEED_OPTIONS[nextIdx];
    }
  };

  const handleToggleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!modalContainerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (modalContainerRef.current.requestFullscreen) {
      modalContainerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const handlePipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const t = modalVideoRef.current ? modalVideoRef.current.currentTime : currentTime;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (modalVideoRef.current) {
      modalVideoRef.current.pause();
    }
    setIsModalPlaying(false);
    onEnterPip(t, isModalMuted, playbackRateIdx);
  };

  const seekAtClientX = (clientX: number) => {
    if (!progressBarRef.current || !modalVideoRef.current || !duration) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (rect.right - clientX) / Math.max(1, rect.width)));
    const nextTime = ratio * duration;
    setCurrentTime(nextTime);
    modalVideoRef.current.currentTime = nextTime;
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={modalContainerRef}
      onClick={(e) => {
        e.stopPropagation();
        setShowControls((prev) => !prev);
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[99995] bg-black select-none overflow-hidden flex flex-col justify-between"
      dir="rtl"
    >
      {/* الهيدر العلوي بلون #192227 */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-0 left-0 right-0 z-40 px-4 pt-3.5 pb-2 flex items-center justify-between transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          className="w-11 h-11 rounded-full bg-[#192227] hover:bg-[#202b32] text-white flex items-center justify-center transition border border-white/5 shadow-md"
          title="رجوع"
        >
          <ArrowRight className="w-5 h-5 text-white" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onShare) onShare(tweet);
          }}
          className="w-11 h-11 rounded-full bg-[#192227] hover:bg-[#202b32] text-white flex items-center justify-center transition border border-white/5 shadow-md"
          title="خيارات"
        >
          <MoreVertical className="w-5 h-5 text-white" />
        </button>
      </div>

      {/* مساحة الفيديو بدون زر تشغيل دائري في المنتصف */}
      <div className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden bg-black">
        <video
          ref={modalVideoRef}
          src={src}
          muted={isModalMuted}
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          onPlay={() => setIsModalPlaying(true)}
          onPause={() => setIsModalPlaying(false)}
          onEnded={() => setIsModalPlaying(false)}
          className="w-full h-full object-contain mx-auto block cursor-pointer"
        />
      </div>

      {/* الطبقة السفلية */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black via-black/90 to-transparent pt-12 pb-[max(10px,env(safe-area-inset-bottom))] px-3.5 flex flex-col gap-3 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* صف الكاتب + زر تابع */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-zinc-800 overflow-hidden shrink-0">
              {authorAvatar ? (
                <img src={authorAvatar} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="w-full h-full flex items-center justify-center text-white font-bold text-sm">
                  {authorName?.[0] || '؟'}
                </span>
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-bold text-white text-[14.5px] leading-tight truncate">
                  {authorName}
                </span>
                {badgeType && badgeType !== 'none' && (
                  <svg
                    viewBox="0 0 22 22"
                    className="w-[15px] h-[15px] shrink-0"
                    style={{ fill: badgeType === 'gold' ? '#E5B800' : badgeType === 'silver' || badgeType === 'grey' ? '#7A828A' : '#1D9BF0' }}
                  >
                    <path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.136 2.136 5.378-5.379 1.302 1.293-6.68 6.68z" />
                  </svg>
                )}
              </div>
              <span className="text-[#7A828A] text-[12.5px] font-normal truncate text-right" dir="ltr">
                @{authorUsername}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFollowed((prev) => !prev);
              if (onFollow) onFollow();
            }}
            className="px-5 py-1.5 rounded-full bg-[#192227] hover:bg-[#202b32] text-white text-[13px] font-bold transition shrink-0 active:scale-95 border border-white/5"
          >
            {followed ? 'مُتابَع' : 'تابِع'}
          </button>
        </div>

        {/* نص التغريدة */}
        {content && (
          <p className="text-[#E7E9EA] text-[14px] leading-relaxed line-clamp-2 select-text font-normal">
            {content}
          </p>
        )}

        {/* كبسولات التفاعل الخمس بلون #192227 */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
              if (onReply) onReply();
            }}
            className="h-10 px-4 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 flex items-center gap-1.5 text-white transition text-[13px] font-medium active:scale-95"
            title="الردود"
          >
            <svg viewBox="0 0 24 24" style={{ transform: 'scaleX(-1)' }} className="w-[18px] h-[18px] text-white fill-current">
              <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.133-3.544-8.133-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.312 2.688 6 6.005 6h2.067v2.31l5.854-3.24c1.876-1.04 3.034-2.99 3.034-5.03 0-3.316-2.689-6-6.129-6H9.756z" />
            </svg>
            {commentsCount > 0 && <span>{commentsCount >= 1000 ? (commentsCount / 1000).toFixed(1) + 'K' : commentsCount}</span>}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleClose();
              if (onRepost) onRepost();
            }}
            className="h-10 px-4 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 flex items-center gap-1.5 text-white transition text-[13px] font-medium active:scale-95"
            title="إعادة النشر"
          >
            <svg viewBox="0 0 24 24" className="w-[18.5px] h-[17.5px] text-white fill-current">
              <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z" />
            </svg>
            {repostsCount > 0 && <span>{repostsCount >= 1000 ? (repostsCount / 1000).toFixed(1) + 'K' : repostsCount}</span>}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLiked((prev) => !prev);
              setLikesCount((prev) => (isLiked ? Math.max(0, prev - 1) : prev + 1));
              if (onLike) onLike();
            }}
            className={`h-10 px-4 rounded-full bg-[#192227] border border-white/5 flex items-center gap-1.5 text-[13px] font-medium active:scale-95 ${
              isLiked ? 'text-[#F91880]' : 'text-white'
            }`}
            title="الإعجاب"
          >
            <XLikeBurst liked={isLiked} count={likesCount} size={18} />
            {likesCount > 0 && <span>{likesCount >= 1000 ? (likesCount / 1000).toFixed(1) + 'K' : likesCount}</span>}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsBookmarked((prev) => !prev);
              if (onBookmark) onBookmark();
            }}
            className={`w-10 h-10 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 flex items-center justify-center transition active:scale-95 ${
              'text-white'
            }`}
            title="حفظ"
          >
            <svg viewBox="0 0 24 24" className={`w-[17px] h-[18px] fill-current ${'text-white'}`}>
              {isBookmarked ? (
                <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z" />
              ) : (
                <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z" />
              )}
            </svg>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onShare) onShare(tweet);
            }}
            className="w-10 h-10 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 flex items-center justify-center text-white transition active:scale-95"
            title="مشاركة"
          >
            <ShareNetwork size={18} weight="regular" className="text-white" />
          </button>
        </div>

        {/* شريط التقدم الرفيع + أزرار التحكم المطابقة للصورة 2 */}
        <div className="pt-1 space-y-2">
          <div
            ref={progressBarRef}
            onClick={(e) => {
              e.stopPropagation();
              seekAtClientX(e.clientX);
            }}
            onTouchMove={(e) => {
              e.stopPropagation();
              if (e.touches[0]) seekAtClientX(e.touches[0].clientX);
            }}
            className="w-full py-2 flex items-center cursor-pointer touch-none"
          >
            <div className="w-full h-[2.5px] bg-white/25 rounded-full relative overflow-hidden">
              <div
                className="absolute top-0 bottom-0 right-0 bg-white rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between w-full text-white pb-0.5 px-1">
            {/* اليمين: زر التشغيل/الإيقاف الحاد + الوقت بجانبه */}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={toggleModalPlay}
                className="p-1.5 hover:bg-white/10 rounded-full transition"
                title={isModalPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {isModalPlaying ? (
                  <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-white block">
                    <rect x="5" y="3.5" width="4.5" height="17" />
                    <rect x="14.5" y="3.5" width="4.5" height="17" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-white block">
                    <polygon points="5,3 20,12 5,21" />
                  </svg>
                )}
              </button>

              <span className="text-[14px] text-[#7A828A] tabular-nums font-medium" dir="ltr">
                {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
              </span>
            </div>

            {/* اليسار: السرعة + كتم الصوت + ملء الشاشة + تصغير للنافذة العائمة */}
            <div className="flex items-center gap-5 sm:gap-7">
              <button
                type="button"
                onClick={handleCycleSpeed}
                className="px-1.5 py-1 rounded hover:bg-white/10 text-[15px] font-bold text-white/90 transition"
                title="سرعة التشغيل"
                dir="ltr"
              >
                {playbackRate}x
              </button>

              <button
                type="button"
                onClick={toggleModalMute}
                className="p-1.5 hover:bg-white/10 rounded-full transition"
                title={isModalMuted ? 'تشغيل الصوت' : 'كتم'}
              >
                {isModalMuted ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter" className="w-[21px] h-[21px] text-white/90">
                    <polygon points="11,5 6,9 3,9 3,15 6,15 11,19" />
                    <line x1="20" y1="4" x2="4" y2="20" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter" className="w-[21px] h-[21px] text-white/90">
                    <polygon points="11,5 6,9 3,9 3,15 6,15 11,19" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                    <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="p-1.5 hover:bg-white/10 rounded-full transition"
                title="ملء الشاشة"
              >
                {isFullscreen ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter" className="w-[20px] h-[20px] text-white/90">
                    <polyline points="4,14 10,14 10,20" />
                    <line x1="10" y1="14" x2="4" y2="20" />
                    <polyline points="20,10 14,10 14,4" />
                    <line x1="14" y1="10" x2="20" y2="4" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter" className="w-[20px] h-[20px] text-white/90">
                    <polyline points="14,4 20,4 20,10" />
                    <line x1="20" y1="4" x2="14.5" y2="9.5" />
                    <polyline points="10,20 4,20 4,14" />
                    <line x1="4" y1="20" x2="9.5" y2="14.5" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                onClick={handlePipClick}
                className="p-1.5 hover:bg-white/10 rounded-full transition"
                title="تشغيل في نافذة عائمة فوق التغريدات"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-[22px] h-[22px] text-white/90">
                  <path d="M12 5H17.5C19.1569 5 20.5 6.34315 20.5 8V16.5C20.5 18.1569 19.1569 19.5 17.5 19.5H8.5C6.84315 19.5 5.5 18.1569 5.5 16.5V12.5" />
                  <polyline points="12,7 12,12 7,12" />
                  <line x1="4" y1="4" x2="12" y2="12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   مدير النافذة العائمة العالمية (تبقى فوق كل الصفحات والتغريدات)
   ========================================================= */
interface GlobalPipState {
  mode: 'floating' | 'modal';
  src: string;
  startTime: number;
  muted: boolean;
  playbackRateIdx: number;
  tweet?: any;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  content: string;
  badgeType: string;
  repostsCount: number;
  commentsCount: number;
  likesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  followed: boolean;
  onFollow?: () => void;
  onLike?: () => void;
  onRepost?: () => void;
  onReply?: () => void;
  onShare?: (tweet?: any) => void;
  onBookmark?: () => void;
}

let globalPipState: GlobalPipState | null = null;
let globalPipRoot: Root | null = null;
const globalPipSubscribers = new Set<() => void>();

const notifyGlobalPip = () => {
  globalPipSubscribers.forEach((fn) => fn());
};

const closeGlobalPip = () => {
  globalPipState = null;
  notifyGlobalPip();
};

const openGlobalPip = (nextState: GlobalPipState) => {
  globalPipState = nextState;
  if (typeof document !== 'undefined' && !globalPipRoot) {
    let host = document.getElementById('x-global-pip-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'x-global-pip-host';
      document.body.appendChild(host);
    }
    globalPipRoot = createRoot(host);
    globalPipRoot.render(<GlobalPipHost />);
  } else {
    notifyGlobalPip();
  }
};

const GlobalPipHost: React.FC = () => {
  const [state, setState] = useState<GlobalPipState | null>(() => globalPipState);
  const floatingVideoRef = useRef<HTMLVideoElement>(null);
  const [isFloatingPlaying, setIsFloatingPlaying] = useState<boolean>(true);
  const [showFloatingControls, setShowFloatingControls] = useState<boolean>(false);

  const [floatingWidth, setFloatingWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 256;
    return Math.min(280, Math.max(200, Math.round(window.innerWidth * 0.68)));
  });
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 120 };
    const w = Math.min(280, Math.max(200, Math.round(window.innerWidth * 0.68)));
    return {
      x: Math.max(12, Math.round((window.innerWidth - w) / 2 - 20)),
      y: 110,
    };
  });

  const suppressClickRef = useRef<boolean>(false);

  useEffect(() => {
    const sync = () => setState(globalPipState ? { ...globalPipState } : null);
    globalPipSubscribers.add(sync);
    sync();
    return () => {
      globalPipSubscribers.delete(sync);
    };
  }, []);

  useEffect(() => {
    if (!state || state.mode !== 'floating') return;
    setShowFloatingControls(false);
    const timer = setTimeout(() => {
      if (floatingVideoRef.current) {
        floatingVideoRef.current.currentTime = state.startTime;
        floatingVideoRef.current.playbackRate = SPEED_OPTIONS[state.playbackRateIdx] || 1;
        floatingVideoRef.current.muted = state.muted;
        floatingVideoRef.current
          .play()
          .then(() => setIsFloatingPlaying(true))
          .catch(() => setIsFloatingPlaying(false));
      }
    }, 45);
    return () => clearTimeout(timer);
  }, [state?.mode, state?.src, state?.startTime]);

  if (!state) return null;

  if (state.mode === 'modal') {
    return (
      <XVideoModalView
        src={state.src}
        initialTime={state.startTime}
        initialMuted={state.muted}
        initialPlaybackRateIdx={state.playbackRateIdx}
        tweet={state.tweet}
        authorName={state.authorName}
        authorUsername={state.authorUsername}
        authorAvatar={state.authorAvatar}
        content={state.content}
        badgeType={state.badgeType}
        repostsCount={state.repostsCount}
        commentsCount={state.commentsCount}
        initialLikesCount={state.likesCount}
        initialIsLiked={state.isLiked}
        initialIsBookmarked={state.isBookmarked}
        initialFollowed={state.followed}
        onClose={() => closeGlobalPip()}
        onEnterPip={(t, muted, rateIdx) => {
          openGlobalPip({
            ...state,
            mode: 'floating',
            startTime: t,
            muted,
            playbackRateIdx: rateIdx,
          });
        }}
        onFollow={state.onFollow}
        onLike={state.onLike}
        onRepost={state.onRepost}
        onReply={state.onReply}
        onShare={state.onShare}
        onBookmark={state.onBookmark}
      />
    );
  }

  const startDrag = (startX: number, startY: number) => {
    const origX = floatingPos.x;
    const origY = floatingPos.y;
    let moved = false;

    const handleMove = (clientX: number, clientY: number) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (Math.hypot(dx, dy) > 5) moved = true;
      const h = (floatingWidth * 9) / 16;
      const maxX = Math.max(8, window.innerWidth - floatingWidth - 8);
      const maxY = Math.max(8, window.innerHeight - h - 8);
      setFloatingPos({
        x: Math.max(8, Math.min(maxX, origX + dx)),
        y: Math.max(8, Math.min(maxY, origY + dy)),
      });
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (!ev.touches[0]) return;
      ev.preventDefault();
      handleMove(ev.touches[0].clientX, ev.touches[0].clientY);
    };
    const onMouseMove = (ev: MouseEvent) => {
      handleMove(ev.clientX, ev.clientY);
    };
    const cleanup = () => {
      if (moved) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', cleanup);
      window.removeEventListener('touchcancel', cleanup);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', cleanup);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', cleanup);
    window.addEventListener('touchcancel', cleanup);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', cleanup);
  };

  const startResize = (startX: number, startY: number) => {
    const origX = floatingPos.x;
    const origY = floatingPos.y;
    const origW = floatingWidth;
    let moved = false;

    const handleMove = (clientX: number, clientY: number) => {
      const dx = clientX - startX;
      const dy = clientY - startY;
      if (Math.hypot(dx, dy) > 4) moved = true;

      // السحب لليسار أو للأسفل يُكبّر، ولليمين أو للأعلى يُصغّر مع ثبات الزاوية العلوية اليمنى قدر الإمكان
      const deltaW = Math.abs(dy) > Math.abs(dx) ? dy * (16 / 9) : -dx;
      const maxW = Math.min(350, window.innerWidth - 16);
      const newW = Math.max(150, Math.min(maxW, origW + deltaW));
      const newH = (newW * 9) / 16;

      const rightEdge = origX + origW;
      const newX = Math.max(8, Math.min(window.innerWidth - newW - 8, rightEdge - newW));
      const newY = Math.max(8, Math.min(window.innerHeight - newH - 8, origY));

      setFloatingWidth(newW);
      setFloatingPos({ x: newX, y: newY });
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (!ev.touches[0]) return;
      ev.preventDefault();
      handleMove(ev.touches[0].clientX, ev.touches[0].clientY);
    };
    const onMouseMove = (ev: MouseEvent) => {
      handleMove(ev.clientX, ev.clientY);
    };
    const cleanup = () => {
      if (moved) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', cleanup);
      window.removeEventListener('touchcancel', cleanup);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', cleanup);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', cleanup);
    window.addEventListener('touchcancel', cleanup);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', cleanup);
  };

  const seekFloatingBy = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!floatingVideoRef.current) return;
    const dur = floatingVideoRef.current.duration || 0;
    const next = Math.max(0, Math.min(dur > 0 ? dur : Infinity, floatingVideoRef.current.currentTime + delta));
    floatingVideoRef.current.currentTime = next;
  };

  const toggleFloatingPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!floatingVideoRef.current) return;
    if (isFloatingPlaying) {
      floatingVideoRef.current.pause();
      setIsFloatingPlaying(false);
    } else {
      floatingVideoRef.current
        .play()
        .then(() => setIsFloatingPlaying(true))
        .catch(() => {});
    }
  };

  return (
    <div
      style={{ left: `${floatingPos.x}px`, top: `${floatingPos.y}px`, width: `${floatingWidth}px` }}
      onTouchStart={(e) => {
        e.stopPropagation();
        if (!e.touches[0]) return;
        startDrag(e.touches[0].clientX, e.touches[0].clientY);
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        startDrag(e.clientX, e.clientY);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (suppressClickRef.current) return;
        setShowFloatingControls((prev) => !prev);
      }}
      className="fixed z-[99990] aspect-video rounded-xl overflow-hidden bg-black shadow-[0_12px_40px_rgba(0,0,0,0.85)] select-none touch-none cursor-grab active:cursor-grabbing"
      dir="ltr"
    >
      <video
        ref={floatingVideoRef}
        src={state.src}
        muted={state.muted}
        playsInline
        onPlay={() => setIsFloatingPlaying(true)}
        onPause={() => setIsFloatingPlaying(false)}
        onEnded={() => setIsFloatingPlaying(false)}
        className="w-full h-full object-contain bg-black pointer-events-none"
      />

      {showFloatingControls && (
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
          {/* التظليل العلوي + زر الإغلاق (يسار) وزر التوسيع (يمين) */}
          <div className="w-full px-2.5 pt-2.5 pb-6 bg-gradient-to-b from-black/60 via-black/25 to-transparent flex items-center justify-between">
            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (floatingVideoRef.current) floatingVideoRef.current.pause();
                closeGlobalPip();
              }}
              className="pointer-events-auto p-1 text-white/85 hover:text-white transition active:scale-90"
              title="إغلاق"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="butt" className="w-[19px] h-[19px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                <line x1="5" y1="5" x2="19" y2="19" />
                <line x1="19" y1="5" x2="5" y2="19" />
              </svg>
            </button>

            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                const t = floatingVideoRef.current ? floatingVideoRef.current.currentTime : state.startTime;
                if (floatingVideoRef.current) floatingVideoRef.current.pause();
                openGlobalPip({
                  ...state,
                  mode: 'modal',
                  startTime: t,
                });
              }}
              className="pointer-events-auto p-1 text-white/85 hover:text-white transition active:scale-90"
              title="توسيع"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-[20px] h-[20px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                <path d="M12.5 5H17.5C19.1569 5 20.5 6.34315 20.5 8V16.5C20.5 18.1569 19.1569 19.5 17.5 19.5H8.5C6.84315 19.5 5.5 18.1569 5.5 16.5V12.5" />
                <polyline points="4,10 4,4 10,4" />
                <line x1="4" y1="4" x2="12" y2="12" />
              </svg>
            </button>
          </div>

          {/* المنتصف: ترجيع 10 ثوانٍ + زر التشغيل الحاد + تقديم 10 ثوانٍ */}
          <div className="flex items-center justify-center gap-6 px-3">
            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => seekFloatingBy(-10, e)}
              className="pointer-events-auto p-1 text-white/90 hover:text-white transition active:scale-90"
              title="ترجيع 10 ثوانٍ"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-[27px] h-[27px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                <path d="M5.5 9.25 A7.5 7.5 0 1 0 12.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <polygon points="9.2,5.5 13.5,2.9 13.5,8.1" fill="currentColor" />
                <text x="12" y="15.8" textAnchor="middle" fill="currentColor" fontSize="8.2" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">10</text>
              </svg>
            </button>

            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={toggleFloatingPlay}
              className="pointer-events-auto p-1 text-white/90 hover:text-white transition active:scale-90"
              title={isFloatingPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            >
              {isFloatingPlaying ? (
                <svg viewBox="0 0 24 24" className="w-[28px] h-[28px] fill-current drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] block">
                  <rect x="5" y="3.5" width="4.5" height="17" />
                  <rect x="14.5" y="3.5" width="4.5" height="17" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-[30px] h-[30px] fill-current drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] block">
                  <polygon points="5,3 20,12 5,21" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => seekFloatingBy(10, e)}
              className="pointer-events-auto p-1 text-white/90 hover:text-white transition active:scale-90"
              title="تقديم 10 ثوانٍ"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-[27px] h-[27px] drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                <path d="M18.5 9.25 A7.5 7.5 0 1 1 11.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <polygon points="14.8,5.5 10.5,2.9 10.5,8.1" fill="currentColor" />
                <text x="12" y="15.8" textAnchor="middle" fill="currentColor" fontSize="8.2" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">10</text>
              </svg>
            </button>
          </div>

          {/* التظليل السفلي + رمز زاوية تغيير الحجم أسفل اليسار */}
          <div className="w-full px-2 pb-1.5 pt-5 bg-gradient-to-t from-black/60 via-black/25 to-transparent flex items-center justify-start">
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                e.stopPropagation();
                if (!e.touches[0]) return;
                startResize(e.touches[0].clientX, e.touches[0].clientY);
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                startResize(e.clientX, e.clientY);
              }}
              className="pointer-events-auto p-2 text-white/85 hover:text-white cursor-nesw-resize touch-none"
              title="تغيير الحجم"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter" className="w-[19px] h-[19px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
                <polyline points="5,5 5,19 19,19" />
                <polyline points="10.5,10.5 10.5,13.5 13.5,13.5" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* =========================================================
   المكوّن الرئيسي للفيديو داخل التغريدة
   ========================================================= */
export const XVideoPlayer: React.FC<XVideoPlayerProps> = ({
  src,
  className = '',
  tweet,
  authorName: propAuthorName,
  authorUsername: propAuthorUsername,
  authorAvatar: propAuthorAvatar,
  content: propContent,
  likesCount: propLikesCount,
  repostsCount: propRepostsCount,
  commentsCount: propCommentsCount,
  isFollowing: propIsFollowing,
  onFollow,
  onLike,
  onRepost,
  onReply,
  onShare,
  onBookmark,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalStartTime, setModalStartTime] = useState<number>(0);
  const [modalRateIdx, setModalRateIdx] = useState<number>(0);

  if (!src) return null;

  const finalAuthorName = propAuthorName || tweet?.authorName || tweet?.userName || tweet?.original?.authorName || 'مستخدم';
  const finalAuthorUsername = (propAuthorUsername || tweet?.authorUsername || tweet?.userUsername || tweet?.original?.authorUsername || 'user').replace(/^@+/, '');
  const finalAuthorAvatar = propAuthorAvatar || tweet?.authorAvatar || tweet?.userAvatar || tweet?.original?.authorAvatar || '';
  const finalContent = propContent || tweet?.content || tweet?.text || tweet?.original?.text || '';
  const finalReposts = propRepostsCount ?? tweet?.reposts_count ?? tweet?.reposts ?? 0;
  const finalComments = propCommentsCount ?? tweet?.comments_count ?? tweet?.comments ?? 0;
  const finalLikes = propLikesCount ?? tweet?.likes_count ?? tweet?.likes ?? 0;
  const initialIsLiked = Boolean(tweet?.isLiked || tweet?.is_liked || tweet?.has_liked);
  const initialIsBookmarked = Boolean(tweet?.isBookmarked);
  const badgeType = tweet?.original?.authorBadge || tweet?.original?.badgeType || tweet?.authorBadge || tweet?.badgeType || 'none';

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const openModal = (e: React.MouseEvent) => {
    e.stopPropagation();
    closeGlobalPip();
    if (videoRef.current && isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    const t = videoRef.current ? videoRef.current.currentTime : 0;
    setModalStartTime(t);
    setIsModalOpen(true);
  };

  return (
    <>
      <div
        onClick={openModal}
        className={`relative w-full max-h-[520px] bg-black rounded-[14px] overflow-hidden cursor-pointer select-none border border-[#2F3336]/30 group shadow-sm ${className}`}
      >
        <video
          ref={videoRef}
          src={src}
          muted={isMuted}
          playsInline
          preload="metadata"
          onEnded={() => setIsPlaying(false)}
          className="w-full max-h-[520px] object-contain mx-auto block rounded-[14px]"
        />

        {!isPlaying && (
          <div
            onClick={openModal}
            className="absolute inset-0 flex items-center justify-center pointer-events-auto"
          >
            <button
              type="button"
              onClick={openModal}
              className="w-[58px] h-[58px] sm:w-[62px] sm:h-[62px] rounded-full flex items-center justify-center transition-all duration-150 active:scale-95 hover:scale-105 select-none"
              style={{ backgroundColor: 'rgba(0, 0, 0, 0.62)', boxShadow: '0 4px 14px rgba(0,0,0,0.45)' }}
              title="تشغيل"
            >
              <svg viewBox="0 0 100 100" className="w-full h-full block">
                <polygon points="35,23.5 78,50 35,76.5" fill="#ffffff" />
              </svg>
            </button>
          </div>
        )}

        {isPlaying && (
          <button
            type="button"
            onClick={toggleMute}
            className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/10 flex items-center justify-center text-white transition z-10"
            title={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
          >
            {isMuted ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter" className="w-4 h-4 text-white">
                <polygon points="11,5 6,9 3,9 3,15 6,15 11,19" />
                <line x1="20" y1="4" x2="4" y2="20" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" strokeLinejoin="miter" className="w-4 h-4 text-white">
                <polygon points="11,5 6,9 3,9 3,15 6,15 11,19" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              </svg>
            )}
          </button>
        )}
      </div>

      {isModalOpen && typeof document !== 'undefined' && createPortal(
        <XVideoModalView
          src={src}
          initialTime={modalStartTime}
          initialMuted={isMuted}
          initialPlaybackRateIdx={modalRateIdx}
          tweet={tweet}
          authorName={finalAuthorName}
          authorUsername={finalAuthorUsername}
          authorAvatar={finalAuthorAvatar}
          content={finalContent}
          badgeType={badgeType}
          repostsCount={finalReposts}
          commentsCount={finalComments}
          initialLikesCount={finalLikes}
          initialIsLiked={initialIsLiked}
          initialIsBookmarked={initialIsBookmarked}
          initialFollowed={Boolean(propIsFollowing)}
          onClose={(t, muted, rateIdx) => {
            setIsModalOpen(false);
            setIsMuted(muted);
            setModalRateIdx(rateIdx);
            if (videoRef.current) {
              videoRef.current.currentTime = t;
              videoRef.current.muted = muted;
            }
          }}
          onEnterPip={(t, muted, rateIdx) => {
            setIsModalOpen(false);
            setIsMuted(muted);
            setModalRateIdx(rateIdx);
            openGlobalPip({
              mode: 'floating',
              src,
              startTime: t,
              muted,
              playbackRateIdx: rateIdx,
              tweet,
              authorName: finalAuthorName,
              authorUsername: finalAuthorUsername,
              authorAvatar: finalAuthorAvatar,
              content: finalContent,
              badgeType,
              repostsCount: finalReposts,
              commentsCount: finalComments,
              likesCount: finalLikes,
              isLiked: initialIsLiked,
              isBookmarked: initialIsBookmarked,
              followed: Boolean(propIsFollowing),
              onFollow,
              onLike,
              onRepost,
              onReply,
              onShare,
              onBookmark,
            });
          }}
          onFollow={onFollow}
          onLike={onLike}
          onRepost={onRepost}
          onReply={onReply}
          onShare={onShare}
          onBookmark={onBookmark}
        />,
        document.body
      )}
    </>
  );
};
