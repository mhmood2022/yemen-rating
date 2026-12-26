import React, { useState } from 'react';
import { ShareNetwork } from '@phosphor-icons/react';
import { XLikeBurst } from './XLikeBurst';

interface XImagePlayerProps {
  src: string;
  tweet: any;
  authorName?: string;
  authorUsername?: string;
  authorAvatar?: string;
  currentUserAvatar?: string;
  onClose: () => void;
  onLike?: () => void;
  onRepost?: () => void;
  onReply?: () => void;
  onBookmark?: () => void;
  onShare?: (tweet?: any) => void;
}

export const XImagePlayer: React.FC<XImagePlayerProps> = ({
  src,
  tweet,
  authorName,
  authorUsername,
  authorAvatar,
  currentUserAvatar,
  onClose,
  onLike,
  onRepost,
  onReply,
  onBookmark,
  onShare,
}) => {
  const [showControls, setShowControls] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [isLiked, setIsLiked] = useState<boolean>(
    tweet?.likedBy?.includes(tweet?.currentUserId) || tweet?.isLiked || false
  );
  const [likesCount, setLikesCount] = useState<number>(tweet?.likes ?? tweet?.likes_count ?? 0);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(tweet?.isBookmarked || false);

  const badgeType = tweet?.original?.authorBadge || tweet?.original?.badgeType || tweet?.authorBadge || tweet?.badgeType || 'none';
  const repliesCount = tweet?.replies ?? tweet?.replies_count ?? tweet?.comments?.length ?? 0;
  const repostsCount = tweet?.reposts ?? tweet?.reposts_count ?? 0;
  const cleanHandle = (authorUsername || 'user').replace(/^@+/, '');

  const handleDownloadImage = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowMenu(false);
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `x-image-${Date.now()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      const link = document.createElement('a');
      link.href = src;
      link.target = '_blank';
      link.download = `image-${Date.now()}.jpg`;
      link.click();
    }
  };

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsLiked(!isLiked);
    setLikesCount(prev => (isLiked ? Math.max(0, prev - 1) : prev + 1));
    if (onLike) onLike();
  };

  const handleBookmarkClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsBookmarked(!isBookmarked);
    if (onBookmark) onBookmark();
  };

  return (
    <div
      className="fixed inset-0 z-[99999] bg-black flex flex-col justify-between select-none overflow-hidden"
      dir="rtl"
      onClick={() => {
        setShowControls(prev => !prev);
        if (showMenu) setShowMenu(false);
      }}
    >
      {/* 1. الشريط العلوي: #192227 */}
      <div
        className={`w-full pt-4 pb-2 px-4 flex items-center justify-between z-50 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-[#192227] hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/5 shadow-md"
          title="رجوع"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="w-5 h-5 fill-white">
            <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8-8-8z"></path>
          </svg>
        </button>

        <div className="relative">
          <button
            onClick={() => setShowMenu(prev => !prev)}
            className="w-11 h-11 rounded-full bg-[#192227] hover:bg-[#202b32] active:scale-95 transition flex items-center justify-center text-white border border-white/5 shadow-md"
            title="خيارات"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="w-5 h-5 fill-white">
              <path d="M12 7a2 2 0 100-4 2 2 0 000 4zm0 7a2 2 0 100-4 2 2 0 000 4zm0 7a2 2 0 100-4 2 2 0 000 4z"></path>
            </svg>
          </button>

          {showMenu && (
            <div
              className="absolute left-0 top-13 bg-[#192227] text-white rounded-[14px] p-2 shadow-2xl border border-white/10 min-w-[125px] flex flex-col gap-1 z-50"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={handleDownloadImage}
                className="flex items-center justify-between w-full px-3 py-2 text-sm font-bold text-white hover:bg-white/10 rounded-[10px] transition"
              >
                <span>حفظ</span>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4 h-4 fill-white">
                  <path d="M12 16.5l-5-5h3V4h4v7.5h3l-5 5zm-8 2h16v2H4v-2z"></path>
                </svg>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. منطقة الصورة الكاملة: الصور الرأسية تملأ الشاشة بالكامل بدون مناطق فارغة */}
      <div className="absolute inset-0 flex items-center justify-center w-full h-[100dvh] p-0 z-0 bg-black">
        <img
          src={src}
          alt=""
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalHeight > img.naturalWidth) {
              setIsPortrait(true);
            } else {
              setIsPortrait(false);
            }
          }}
          className={
            isPortrait
              ? 'w-full h-[100dvh] object-cover'
              : 'w-full h-auto max-h-[100dvh] object-contain'
          }
        />
      </div>

      {/* 3. الشريط السفلي: أيقونات X الموحّدة مع الخلفية #192227 */}
      <div
        className={`w-full px-4 pt-6 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3.5 z-50 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.8) 70%, rgba(0,0,0,0) 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5">
          <img
            src={authorAvatar || 'https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png'}
            alt=""
            className="w-10 h-10 rounded-full object-cover shrink-0"
          />
          <div className="flex flex-col text-right overflow-hidden">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-white text-[14.5px] truncate">{authorName || 'مستخدم'}</span>
              {badgeType && badgeType !== 'none' && (
                <svg
                  className="w-4 h-4 fill-current shrink-0"
                  style={{ color: badgeType === 'gold' ? '#E5B800' : badgeType === 'silver' || badgeType === 'grey' ? '#7A828A' : '#1D9BF0' }}
                  viewBox="0 0 24 24"
                >
                  <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.79-4-4-4-.495 0-.965.084-1.4.238C14.55 2.475 13.18 1.6 11.6 1.6c-1.58 0-2.95.875-3.6 2.148-.435-.154-.905-.238-1.4-.238-2.21 0-4 1.79-4 4 0 .495.084.965.238 1.4C1.575 9.55.7 10.92.7 12.5c0 1.58.875 2.95 2.148 3.6-.154.435-.238.905-.238 1.4 0 2.21 1.79 4 4 4 .495 0 .965-.084 1.4-.238 1.05 1.273 2.42 2.148 4 2.148 1.58 0 2.95-.875 3.6-2.148.435.154.905.238 1.4.238 2.21 0 4-1.79 4-4 0-.495-.084-.965-.238-1.4 1.273-1.05 2.148-2.42 2.148-4zm-12.7 3.7l-3.3-3.3 1.4-1.4 1.9 1.9 5.3-5.3 1.4 1.4-6.7 6.7z" />
                </svg>
              )}
            </div>
            <span className="text-[12.5px] text-[#7A828A] text-right" dir="ltr">@{cleanHandle}</span>
          </div>
        </div>

        {(tweet?.text || tweet?.content) && (
          <p className="text-[#E7E9EA] text-[14px] leading-snug max-h-24 overflow-y-auto whitespace-pre-line text-right">
            {tweet.text || tweet.content}
          </p>
        )}

        {/* أيقونات التفاعل الخمس الموحدة بنفس أسلوب الفيديو والتغريدات */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            onClick={(e) => { e.stopPropagation(); if (onReply) onReply(); }}
            className="h-10 px-4 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 active:scale-95 transition flex items-center justify-center gap-1.5 text-white"
            title="الردود"
          >
            <svg viewBox="0 0 24 24" style={{ transform: 'scaleX(-1)' }} aria-hidden="true" className="w-[18px] h-[18px] fill-white">
              <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.133-3.544-8.133-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.312 2.688 6 6.005 6h2.067v2.31l5.854-3.24c1.876-1.04 3.034-2.99 3.034-5.03 0-3.316-2.689-6-6.129-6H9.756z" />
            </svg>
            {repliesCount > 0 && <span className="text-[13px] font-medium">{repliesCount}</span>}
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); if (onRepost) onRepost(); }}
            className="h-10 px-4 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 active:scale-95 transition flex items-center justify-center gap-1.5 text-white"
            title="إعادة النشر"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[18.5px] h-[17.5px] fill-white">
              <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z" />
            </svg>
            {repostsCount > 0 && <span className="text-[13px] font-medium">{repostsCount}</span>}
          </button>

          <button
            onClick={handleLikeClick}
            className={`h-10 px-4 rounded-full bg-[#192227] border border-white/5 active:scale-95 flex items-center justify-center gap-1.5 ${
              isLiked ? 'text-[#F91880]' : 'text-white'
            }`}
            title="الإعجاب"
          >
            <XLikeBurst liked={isLiked} count={likesCount} size={18} />
            {likesCount > 0 && <span className="text-[13px] font-medium">{likesCount}</span>}
          </button>

          <button
            onClick={handleBookmarkClick}
            className={`w-10 h-10 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 active:scale-95 transition flex items-center justify-center shrink-0 ${
              'text-white'
            }`}
            title="حفظ"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className={`w-[17px] h-[18px] fill-current ${'text-white'}`}>
              {isBookmarked ? (
                <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z" />
              ) : (
                <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z" />
              )}
            </svg>
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); if (onShare) onShare(tweet); }}
            className="w-10 h-10 rounded-full bg-[#192227] hover:bg-[#202b32] border border-white/5 active:scale-95 transition flex items-center justify-center shrink-0 text-white"
            title="مشاركة"
          >
            <ShareNetwork size={18} weight="regular" className="text-white" />
          </button>
        </div>

        {/* شريط نشر ردّك السفلي */}
        <div
          onClick={(e) => { e.stopPropagation(); if (onReply) onReply(); }}
          className="flex items-center justify-between bg-[#111417]/95 border border-white/10 rounded-full px-3.5 py-2 cursor-pointer hover:border-white/25 transition mt-1 shadow-lg"
        >
          <div className="flex items-center gap-2.5">
            <img
              src={currentUserAvatar || 'https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png'}
              alt=""
              className="w-6 h-6 rounded-full object-cover shrink-0"
            />
            <span className="text-[13px] text-[#7A828A]">نشر ردّك</span>
          </div>

          <div className="flex items-center gap-3 text-white/60">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[18px] h-[18px] fill-current">
              <path d="M3 5.5C3 4.119 4.119 3 5.5 3h13C19.881 3 21 4.119 21 5.5v13c0 1.381-1.119 2.5-2.5 2.5h-13C4.119 21 3 19.881 3 18.5v-13zM5.5 5c-.276 0-.5.224-.5.5v9.086l3-3 3 3 5-5 3 3V5.5c0-.276-.224-.5-.5-.5h-13z"></path>
            </svg>
            <span className="text-[10px] font-bold border border-white/40 px-1 py-0.5 rounded leading-none">GIF</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="w-4 h-4 fill-current">
              <path d="M3 3h6v2H5v4H3V3zm12 0h6v6h-2V5h-4V3zM3 15h2v4h4v2H3v-6zm16 4h-4v2h6v-6h-2v4z"></path>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
