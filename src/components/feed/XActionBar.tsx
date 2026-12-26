import React, { useState } from 'react';
import { ShareNetwork, Star } from '@phosphor-icons/react';
import { XLikeBurst } from './XLikeBurst';

interface XActionBarProps {
  tweet: any;
  onReply?: (tweet: any) => void;
  onRepost?: (tweet: any) => void;
  onViewEngagements?: (tweet: any) => void;
  onLike?: (tweet: any) => void;
  onBookmark?: (tweet: any) => void;
  onRate?: (tweet: any) => void;
  onShare?: (tweet: any) => void;
  currentUserId?: string;
  isBusinessPost?: boolean;
  forceBookmark?: boolean;
}

const formatCountArabic = (count?: number) => {
  if (!count || count <= 0) return '·';
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let str = count.toString();
  if (count >= 1000000) {
    str = (count / 1000000).toFixed(1).replace(/\.0$/, '') + 'م';
  } else if (count >= 1000) {
    str = (count / 1000).toFixed(1).replace(/\.0$/, '') + 'ألف';
  }
  return str.replace(/[0-9]/g, (w) => arabicDigits[+w]);
};

const xIconStyle: React.CSSProperties = {
  width: '14.5px',
  height: '14.5px',
  minWidth: '14.5px',
  minHeight: '14.5px',
  display: 'block',
  pointerEvents: 'none',
};

const ReplyIcon = () => (
  <svg viewBox="0 0 24 24" style={{ ...xIconStyle, transform: 'scaleX(-1)' }} aria-hidden="true" fill="currentColor">
    <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.133-3.544-8.133-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.312 2.688 6 6.005 6h2.067v2.31l5.854-3.24c1.876-1.04 3.034-2.99 3.034-5.03 0-3.316-2.689-6-6.129-6H9.756z" />
  </svg>
);

const RepostIcon = () => (
  <svg viewBox="0 0 24 24" style={{ ...xIconStyle, width: '15px', height: '14px', minWidth: '15px', minHeight: '14px' }} aria-hidden="true" fill="currentColor">
    <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z" />
  </svg>
);

const AnalyticsIcon = () => (
  <svg viewBox="0 0 24 24" style={xIconStyle} aria-hidden="true" fill="currentColor">
    <path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10H6V21H4zm9.248 0v-7H15.25v7h-2.002z" />
  </svg>
);

const BookmarkIcon = ({ isBookmarked }: { isBookmarked?: boolean }) => (
  <svg viewBox="0 0 24 24" style={{ ...xIconStyle, width: '13.5px', height: '14.5px', minWidth: '13.5px', minHeight: '14.5px' }} aria-hidden="true" fill="currentColor">
    {isBookmarked ? (
      <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5z" />
    ) : (
      <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z" />
    )}
  </svg>
);

export const XActionBar: React.FC<XActionBarProps> = ({
  tweet, onReply, onRepost, onViewEngagements, onLike, onBookmark, onRate, onShare, currentUserId, isBusinessPost, forceBookmark,
}) => {
  const isLiked = Boolean(tweet.isLiked || tweet.liked || (tweet.likedBy && currentUserId && tweet.likedBy.includes(currentUserId)));
  const isReposted = tweet.isReposted || tweet.retweeted || (tweet.repostedBy && currentUserId && tweet.repostedBy.includes(currentUserId));
  const isBookmarked = tweet.isBookmarked || tweet.bookmarked || (tweet.bookmarkedBy && currentUserId && tweet.bookmarkedBy.includes(currentUserId));
  const isRated = Boolean(tweet.isRated || tweet.userRating);
  const showBusinessStar = Boolean(
    isBusinessPost ||
    tweet?.isBusinessPost ||
    tweet?.authorType === 'business' ||
    tweet?.business_id ||
    tweet?.businessId
  );

  const repliesCount = tweet.repliesCount ?? tweet.replies ?? 0;
  const repostsCount = tweet.retweetsCount ?? tweet.repostsCount ?? tweet.reposts ?? tweet.retweets ?? 0;
  const likesCount = tweet.likesCount ?? tweet.likes ?? 0;
  const [likeTrigger, setLikeTrigger] = useState(0);
  const viewsCount = tweet.viewsCount ?? tweet.views ?? 0;

  return (
    <div className="flex items-center justify-between text-[#6B7280] w-full mt-2.5 pt-0 pb-0 px-0 select-none leading-none" dir="rtl">
      <button onClick={(e) => { e.stopPropagation(); onReply && onReply(tweet); }} className="flex items-center gap-1 hover:text-[#1D9BF0] transition-colors group cursor-pointer p-0" title="رد">
        <ReplyIcon />
        <span className="text-[11px] font-normal leading-none transition-colors group-hover:text-[#1D9BF0]">{formatCountArabic(repliesCount)}</span>
      </button>

      <a
        href={`/post/${tweet.originalId || tweet.id.replace('repost-', '')}/engagements`}
        onClick={(e) => { e.stopPropagation(); }}
        className={`flex items-center gap-1 transition-colors group p-0 relative cursor-pointer ${isReposted ? 'text-[#00BA7C]' : 'hover:text-[#00BA7C]'}`}
      >
        <button
          onPointerDown={(e) => { e.stopPropagation(); }}
          onTouchStart={(e) => { e.stopPropagation(); }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (onRepost) onRepost(tweet);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            window.location.href = `/post/${tweet.originalId || tweet.id.replace('repost-', '')}/engagements`;
          }}
          className="cursor-pointer border-0 bg-transparent p-0 flex items-center select-none"
        >
          <RepostIcon />
        </button>
        <span className="text-[11px] font-normal leading-none">
          {formatCountArabic(repostsCount)}
        </span>
      </a>

      <button type="button" onClick={(e) => { e.stopPropagation(); if (!isLiked) setLikeTrigger((n) => n + 1); onLike && onLike(tweet); }} className={`flex items-center gap-1 cursor-pointer p-0 ${isLiked ? 'text-[#F91880]' : 'text-[#6B7280]'}`} title="إعجاب">
        <XLikeBurst liked={isLiked} count={likesCount} triggerKey={likeTrigger} size={14.5} unlikedClassName="text-[#6B7280]" className="shrink-0" />
        <span className={`text-[11px] font-normal leading-none ${isLiked ? 'text-[#F91880]' : 'text-[#6B7280]'}`}>{formatCountArabic(likesCount)}</span>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onViewEngagements) onViewEngagements(tweet);
        }}
        className="flex items-center gap-1 text-[#6B7280] hover:text-[#171717] active:text-[#171717] group cursor-pointer p-0"
        title="المشاهدات"
      >
        <AnalyticsIcon />
        <span className="text-[11px] font-normal leading-none group-hover:text-[#171717] group-active:text-[#171717]">{formatCountArabic(viewsCount)}</span>
      </button>

      <div className="flex items-center gap-5 p-0">
        {showBusinessStar && !forceBookmark ? (
          <button
            onClick={(e) => { e.stopPropagation(); onRate && onRate(tweet); }}
            className={`hover:text-[#C8102E] transition-colors group cursor-pointer p-0 ${isRated ? 'text-[#C8102E]' : ''}`}
            title="تقييم المنشأة"
          >
            <Star size={14.5} weight={isRated ? 'fill' : 'regular'} className="shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onBookmark && onBookmark(tweet); }}
            className={`cursor-pointer p-0 ${isBookmarked ? 'text-[#171717]' : 'text-[#6B7280] active:text-[#171717]'}`}
            title="حفظ"
          >
            <BookmarkIcon isBookmarked={isBookmarked} />
          </button>
        )}
        <button onClick={(e) => { e.stopPropagation(); onShare && onShare(tweet); }} className="hover:text-[#1D9BF0] transition-colors group cursor-pointer p-0" title="مشاركة">
          <ShareNetwork size={14.5} weight="regular" className="shrink-0" />
        </button>
      </div>
    </div>
  );
};
