import { XVideoPlayer } from './XVideoPlayer';
import React from 'react';
import { MessageCircle, Repeat2, MoreHorizontal } from 'lucide-react';
import { XActionBar } from './XActionBar';

interface TweetCardProps {
  tweet: any;
  currentUserId: string;
  onLike: (id: string) => void;
  onRepost: (tweet: any) => void;
  onComment: (tweet: any) => void;
  onMenu: (tweet: any) => void;
  onOpenProfile: (authorId: string, data: any) => void;
  onOpenDetail: (tweet: any) => void;
  formatTimeAgo: (date: string) => any;
}

export const TweetCard: React.FC<TweetCardProps> = ({
  tweet,
  currentUserId,
  onLike,
  onRepost,
  onComment,
  onMenu,
  onOpenProfile,
  onOpenDetail,
  formatTimeAgo,
}) => {
  const hasUserLiked = tweet.likedBy?.includes(currentUserId) || tweet.isLiked;
  const hasUserReposted = tweet.repostedBy?.includes(currentUserId);

  return (
    <article
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest('button') && !target.closest('a')) {
          onOpenDetail(tweet);
        }
      }}
      className="p-4  cursor-pointer transition select-none border-b border-[#E5E7EB]"
    >
      {/* رأس الاقتباس أو إعادة النشر */}
      {tweet.isRepost && (
        <div className="flex items-center gap-2 text-xs font-bold text-[#6B7280] mb-2 mr-12">
          {tweet.quote_text ? (
            <><MessageCircle size={14} className="text-[#1D9BF0]" /><span>{tweet.reposterName} اقتبس</span></>
          ) : (
            <><Repeat2 size={14} className="text-emerald-400" /><span>{tweet.reposterName} أعاد النشر</span></>
          )}
        </div>
      )}

      <div className={tweet.isRepost ? "border-4 border-red-600 rounded-2xl p-3 mt-1" : ""}>
      <div className="flex gap-3">
        {/* الصورة الشخصية */}
        <button onClick={() => onOpenProfile(tweet.authorId || tweet.user_id, tweet)} className="shrink-0 self-start">
          <div className="w-12 h-12 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden flex items-center justify-center font-bold">
            {tweet.authorAvatar ? (
              <img src={tweet.authorAvatar} alt={tweet.authorName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-[#171717]">{tweet.authorName?.[0] || '؟'}</span>
            )}
          </div>
        </button>

        <div className="flex-1 min-w-0">
          {/* الاسم والوقت */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span onClick={() => onOpenProfile(tweet.authorId || tweet.user_id, tweet)} className="font-bold text-[#171717] text-[15px] hover:underline cursor-pointer truncate">
                {tweet.authorName}
              </span>
              <span className="text-[#6B7280] text-[14px] truncate">@{tweet.authorUsername}</span>
              <span className="text-[#6B7280] text-[14px]">·</span>
              <span className="text-[#6B7280] text-[13px]" title={tweet.createdAtDisplay || tweet.createdAt}>
                {formatTimeAgo(tweet.createdAt || tweet.created_at).relative}
              </span>
            </div>
            <button onClick={(e) => { e.stopPropagation(); onMenu(tweet); }} className="text-[#6B7280] hover:text-[#1D9BF0] p-1.5 rounded-full hover:bg-[#1D9BF0]/10 transition shrink-0">
              <MoreHorizontal size={18} />
            </button>
          </div>

          {/* النص والاقتباس */}
          {tweet.isRepost && tweet.quote_text ? (
            <div className="mt-1">
              <p className="text-[15px] leading-5 text-[#374151] whitespace-pre-wrap">{tweet.quote_text}</p>
              {tweet.original && (
                <div className="mt-2 border border-[#1a2331] rounded-xl p-3  transition">
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-6 h-6 rounded-full bg-[#F9FAFB] overflow-hidden flex-shrink-0">
                      {tweet.original.authorAvatar ? <img src={tweet.original.authorAvatar} alt="" className="w-full h-full object-cover" /> : <span className="text-[#171717] text-[10px] font-bold flex items-center justify-center w-full h-full">{tweet.original.authorName?.[0]}</span>}
                    </div>
                    <span className="font-bold text-[#171717] text-xs">{tweet.original.authorName}</span>
                    <span className="text-[#6B7280] text-[11px]">@{tweet.original.authorUsername}</span>
                  </div>
                  <p className="text-[#171717] text-sm whitespace-pre-wrap">{tweet.original.text}</p>
                  {tweet.original.image && <img src={tweet.original.image} alt="" className="w-full rounded-lg mt-2 max-h-48 object-cover" />}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-1 text-[15px] leading-5 text-[#374151] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{tweet.text}</p>
          )}

          {/* فيديو التغريدة العادية */}
          {!tweet.isRepost && (tweet.video_url || tweet.video) && (
            <div className="mt-3">
              <XVideoPlayer src={tweet.video_url || tweet.video} />
            </div>
          )}

          {/* صورة التغريدة العادية */}
          {!tweet.isRepost && tweet.image && (
            <div className="mt-3 rounded-2xl overflow-hidden border border-[#E5E7EB]/30 max-h-96">
              <img src={tweet.image} alt="الصورة" className="w-full h-full object-cover" />
            </div>
          )}

          {/* الأزرار */}
          <XActionBar
            tweet={tweet}
            currentUserId={currentUserId}
            onReply={onComment}
            onRepost={onRepost}
            onLike={() => onLike(tweet.id)}
          />
        </div>
      </div>
    </div>
</article>
  );
};
