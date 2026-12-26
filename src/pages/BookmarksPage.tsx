import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bookmark, Heart, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { syncPostLikeToggle } from '../services/socialService';
import {
  BookmarkRecord,
  BookmarkSnapshot,
  getUserBookmarks,
  removeBookmarkById,
  toggleBookmarkItem,
} from '../services/bookmarksService';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { HashtagText } from '../components/common/HashtagText';
import { XActionBar } from '../components/feed/XActionBar';
import { yrToast } from '../components/ui/Toast';

interface EnrichedPostEntry {
  key: string;
  bm?: BookmarkRecord;
  tweet: any;
  targetPath: string;
}

function formatArabicRelative(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return 'الآن';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} د`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} س`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay} ي`;
    return d.toLocaleDateString('ar-YE', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export const BookmarksPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'bookmarks' | 'likes'>(
    searchParams.get('tab') === 'likes' ? 'likes' : 'bookmarks'
  );
  const [userId, setUserId] = useState<string>('');
  const [entries, setEntries] = useState<EnrichedPostEntry[]>([]);
  const [likedEntries, setLikedEntries] = useState<EnrichedPostEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);

  const swipeRef = useRef<{ startX: number; startY: number }>({ startX: 0, startY: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoading(false);
      navigate('/account');
      return;
    }
    const uid = session.user.id;
    setUserId(uid);

    const [bmRes, myLikesRowsRes] = await Promise.all([
      getUserBookmarks(uid),
      supabase
        .from('post_likes')
        .select('post_id, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    setTableMissing(bmRes.tableMissing);

    const items = bmRes.items || [];
    const bmPostIds = items
      .filter((bm) => bm.item_type !== 'business')
      .map((bm) => String(bm.snapshot?.originalId || bm.item_id || '').trim())
      .filter(Boolean);

    const likedRows = myLikesRowsRes.data || [];
    const likedPostIds = likedRows.map((l: any) => String(l.post_id)).filter(Boolean);
    const allPostIds = Array.from(new Set([...bmPostIds, ...likedPostIds]));

    const postsMap = new Map<string, any>();
    const profilesMap = new Map<string, any>();
    const businessesMap = new Map<string, any>();
    const likedSet = new Set<string>(likedPostIds);
    const repostedSet = new Set<string>();
    const bookmarkedPostSet = new Set<string>(bmPostIds);

    if (allPostIds.length > 0) {
      const [postsRes, repostsRes] = await Promise.all([
        supabase
          .from('posts')
          .select('id, user_id, business_id, content, image_url, video_url, likes_count, comments_count, reposts_count, created_at, views_count, is_hidden')
          .in('id', allPostIds),
        supabase.from('post_reposts').select('post_id').eq('user_id', uid).in('post_id', allPostIds),
      ]);

      const postRows = (postsRes.data || []).filter((p: any) => !p.is_hidden);
      postRows.forEach((p: any) => postsMap.set(String(p.id), p));
      (repostsRes.data || []).forEach((r: any) => repostedSet.add(String(r.post_id)));

      const authorIds = Array.from(new Set(postRows.map((p: any) => p.user_id).filter(Boolean)));
      const bizIds = Array.from(new Set(postRows.map((p: any) => p.business_id).filter(Boolean)));

      const [profRes, bizRes] = await Promise.all([
        authorIds.length > 0
          ? supabase.from('profiles').select('id, full_name, username, avatar_url, verification_type, is_verified').in('id', authorIds)
          : Promise.resolve({ data: [] as any[] }),
        bizIds.length > 0
          ? supabase.from('businesses').select('id, name, slug, logo_url, verification_type').in('id', bizIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      (profRes.data || []).forEach((pr: any) => profilesMap.set(String(pr.id), pr));
      (bizRes.data || []).forEach((b: any) => businessesMap.set(String(b.id), b));
    }

    const enrichedBookmarks: EnrichedPostEntry[] = items.map((bm) => {
      const s: BookmarkSnapshot = bm.snapshot || { id: bm.item_id };
      const postId = String(s.originalId || bm.item_id);
      const livePost = postsMap.get(postId);
      const liveProf = livePost?.user_id ? profilesMap.get(String(livePost.user_id)) : null;
      const liveBiz = livePost?.business_id ? businessesMap.get(String(livePost.business_id)) : null;

      const isBiz = bm.item_type === 'business' || Boolean(livePost?.business_id || s.isBusinessPost || bm.business_id);
      const authorName = liveBiz?.name || liveProf?.full_name || s.authorName || (bm.item_type === 'business' ? 'صفحة نشاط تجاري' : 'مستخدم يمن ريتنج');
      const authorUsername = liveBiz?.slug || liveProf?.username || s.authorUsername || '';
      const authorAvatar = liveBiz?.logo_url || liveProf?.avatar_url || s.authorAvatar || '';
      const authorBadge = liveBiz?.verification_type || liveProf?.verification_type || (liveProf?.is_verified ? 'blue' : '') || s.authorBadge || 'none';

      const tweet = {
        id: postId,
        originalId: postId,
        authorId: livePost?.user_id || s.authorId || '',
        businessId: livePost?.business_id || bm.business_id || s.businessId || null,
        isBusinessPost: isBiz,
        authorName,
        authorUsername,
        authorAvatar,
        authorBadge,
        text: livePost?.content ?? s.text ?? '',
        image: livePost?.image_url ?? s.image ?? '',
        video: livePost?.video_url ?? s.video ?? '',
        createdAt: livePost?.created_at || s.createdAt || bm.created_at,
        likesCount: Number(livePost?.likes_count ?? 0),
        commentsCount: Number(livePost?.comments_count ?? 0),
        repliesCount: Number(livePost?.comments_count ?? 0),
        repostsCount: Number(livePost?.reposts_count ?? 0),
        retweetsCount: Number(livePost?.reposts_count ?? 0),
        viewsCount: Number(livePost?.views_count ?? 1),
        isLiked: likedSet.has(postId),
        isReposted: repostedSet.has(postId),
        isBookmarked: true,
      };

      const targetPath = bm.item_type === 'business'
        ? `/business-page/${bm.item_id}`
        : `/post/${encodeURIComponent(postId)}/engagements`;

      return { key: `bm-${bm.id}`, bm, tweet, targetPath };
    });

    const enrichedLikes: EnrichedPostEntry[] = likedRows
      .map((l: any) => {
        const postId = String(l.post_id);
        const livePost = postsMap.get(postId);
        if (!livePost) return null;
        const liveProf = livePost.user_id ? profilesMap.get(String(livePost.user_id)) : null;
        const liveBiz = livePost.business_id ? businessesMap.get(String(livePost.business_id)) : null;
        const isBiz = Boolean(livePost.business_id);

        const tweet = {
          id: postId,
          originalId: postId,
          authorId: livePost.user_id || '',
          businessId: livePost.business_id || null,
          isBusinessPost: isBiz,
          authorName: liveBiz?.name || liveProf?.full_name || 'مستخدم يمن ريتنج',
          authorUsername: liveBiz?.slug || liveProf?.username || '',
          authorAvatar: liveBiz?.logo_url || liveProf?.avatar_url || '',
          authorBadge: liveBiz?.verification_type || liveProf?.verification_type || (liveProf?.is_verified ? 'blue' : '') || 'none',
          text: livePost.content || '',
          image: livePost.image_url || '',
          video: livePost.video_url || '',
          createdAt: livePost.created_at || l.created_at,
          likesCount: Number(livePost.likes_count ?? 1),
          commentsCount: Number(livePost.comments_count ?? 0),
          repliesCount: Number(livePost.comments_count ?? 0),
          repostsCount: Number(livePost.reposts_count ?? 0),
          retweetsCount: Number(livePost.reposts_count ?? 0),
          viewsCount: Number(livePost.views_count ?? 1),
          isLiked: true,
          isReposted: repostedSet.has(postId),
          isBookmarked: bookmarkedPostSet.has(postId),
        };

        return {
          key: `like-${postId}`,
          tweet,
          targetPath: `/post/${encodeURIComponent(postId)}/engagements`,
        };
      })
      .filter(Boolean) as EnrichedPostEntry[];

    setEntries(enrichedBookmarks);
    setLikedEntries(enrichedLikes);
    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    load();
    const onChange = () => load();
    window.addEventListener('yr-bookmarks-change', onChange);
    return () => window.removeEventListener('yr-bookmarks-change', onChange);
  }, [load]);

  const handleRemoveBookmark = async (bm: BookmarkRecord) => {
    if (!userId) return;
    const ok = await removeBookmarkById(userId, bm.id, bm.item_id);
    if (ok) {
      setEntries((prev) => prev.filter((x) => x.bm?.id !== bm.id));
      setLikedEntries((prev) =>
        prev.map((x) =>
          x.tweet.id === String(bm.snapshot?.originalId || bm.item_id)
            ? { ...x, tweet: { ...x.tweet, isBookmarked: false } }
            : x
        )
      );
      yrToast.bookmark(false);
    } else {
      yrToast.error('تعذر إلغاء الحفظ');
    }
  };

  const handleToggleBookmarkFromLikes = async (tweet: any) => {
    if (!userId || !tweet?.id) return;
    const res = await toggleBookmarkItem({
      userId,
      itemType: 'post',
      itemId: tweet.id,
      businessId: tweet.businessId || null,
      snapshot: {
        id: tweet.id,
        originalId: tweet.id,
        authorName: tweet.authorName,
        authorUsername: tweet.authorUsername,
        authorAvatar: tweet.authorAvatar,
        text: tweet.text,
        image: tweet.image,
        video: tweet.video,
        createdAt: tweet.createdAt,
      },
    });
    if (res.error) {
      yrToast.error(res.error);
      return;
    }
    yrToast.bookmark(res.saved);
    await load();
  };

  const bmLikeSeqRef = useRef<Record<string, number>>({});
  const handleToggleLike = async (postId: string) => {
    if (!userId || !postId) return;
    const cleanId = String(postId).replace(/^repost-/, '');
    const inBm = entries.find((e) => e.tweet.id === postId || e.tweet.id === cleanId);
    const inLikes = likedEntries.find((e) => e.tweet.id === postId || e.tweet.id === cleanId);
    const refTweet = inBm?.tweet || inLikes?.tweet;
    if (!refTweet) return;

    const wasLiked = Boolean(refTweet.isLiked);
    const prevCount = Number(refTweet.likesCount || 0);
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));
    const seq = (bmLikeSeqRef.current[cleanId] || 0) + 1;
    bmLikeSeqRef.current[cleanId] = seq;

    const patchEntries = (likedVal: boolean, countVal: number) => {
      setEntries((prev) =>
        prev.map((e) =>
          (e.tweet.id === postId || e.tweet.id === cleanId)
            ? { ...e, tweet: { ...e.tweet, isLiked: likedVal, likesCount: countVal } }
            : e
        )
      );
      setLikedEntries((prev) =>
        prev.map((e) =>
          (e.tweet.id === postId || e.tweet.id === cleanId)
            ? { ...e, tweet: { ...e.tweet, isLiked: likedVal, likesCount: countVal } }
            : e
        )
      );
    };

    patchEntries(nextLiked, nextCount);

    const res = await syncPostLikeToggle(cleanId, userId, nextLiked);
    if (!res.ok) {
      if (bmLikeSeqRef.current[cleanId] === seq) {
        patchEntries(wasLiked, prevCount);
      }
      yrToast.info(res.reason || 'فشل حفظ الإعجاب، يرجى المحاولة مرة أخرى');
      return;
    }

    if (bmLikeSeqRef.current[cleanId] === seq) {
      patchEntries(res.liked, res.likesCount);
      if (!res.liked) {
        setLikedEntries((prev) => prev.filter((e) => e.tweet.id !== postId && e.tweet.id !== cleanId));
      }
    }
  };

  const handleShare = async (tweet: any) => {
    const shareUrl = `${window.location.origin}/post/${encodeURIComponent(tweet.id)}/engagements`;
    try {
      if (navigator.share) {
        await navigator.share({ title: tweet.authorName, text: (tweet.text || '').slice(0, 120), url: shareUrl });
      } else {
        await navigator.clipboard?.writeText(shareUrl);
        yrToast.success('تم نسخ رابط المنشور');
      }
    } catch {}
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    swipeRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const dx = e.changedTouches[0].clientX - swipeRef.current.startX;
    const dy = e.changedTouches[0].clientY - swipeRef.current.startY;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    if (tab === 'bookmarks' && dx > 55) setTab('likes');
    else if (tab === 'likes' && dx < -55) setTab('bookmarks');
  };

  const activeList = tab === 'bookmarks' ? entries : likedEntries;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] pb-24" dir="rtl">
      {/* رأس موحد بدون أيقونة صفراء */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="رجوع"
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <div className="min-w-0">
          <h1 className="text-base font-black text-[#171717] truncate">السجل</h1>
          <p className="text-[11px] text-[#6B7280] truncate">المحفوظات والإعجابات الخاصة بك</p>
        </div>
      </header>

      {/* تبويبا المحفوظات والإعجابات مع شريط منزلق نحيف وطويل */}
      <div className="max-w-xl mx-auto px-4">
        <div className="relative grid grid-cols-2">
          <button
            type="button"
            onClick={() => setTab('bookmarks')}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'bookmarks' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <Bookmark size={13} />
            <span>{entries.length > 0 ? `المحفوظات (${entries.length})` : 'المحفوظات'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('likes')}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'likes' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <Heart size={13} />
            <span>{likedEntries.length > 0 ? `الإعجابات (${likedEntries.length})` : 'الإعجابات'}</span>
          </button>

          <div
            className={`pointer-events-none absolute bottom-0 right-0 w-1/2 flex justify-center transition-transform duration-300 ease-out ${
              tab === 'likes' ? '-translate-x-full' : 'translate-x-0'
            }`}
          >
            <span className="h-[2px] w-[82%] bg-white rounded-full" />
          </div>
        </div>
      </div>

      <main
        className="max-w-xl mx-auto min-h-[60vh]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {loading ? (
          <div className="py-16 text-center text-xs text-[#6B7280]">جاري تحميل السجل...</div>
        ) : tab === 'bookmarks' && tableMissing ? (
          <div className="m-4 p-4 rounded-2xl bg-[#1F2429] text-amber-200 text-xs flex items-start gap-2.5">
            <AlertCircle size={18} className="text-[#C8102E] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#171717] mb-1">جدول المحفوظات غير مفعّل في قاعدة البيانات بعد</p>
              <p className="text-[#4B5563]">بمجرد تطبيق ملف التحديث على Supabase ستعمل ميزة الحفظ والسجل بالكامل.</p>
            </div>
          </div>
        ) : activeList.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#1F2429] flex items-center justify-center text-[#4B5563]">
              {tab === 'bookmarks' ? <Bookmark size={20} /> : <Heart size={20} />}
            </div>
            <h2 className="text-sm font-black text-[#171717]">
              {tab === 'bookmarks' ? 'لا توجد عناصر محفوظة بعد' : 'لا توجد إعجابات بعد'}
            </h2>
            <p className="text-xs text-[#6B7280] max-w-xs mx-auto">
              {tab === 'bookmarks'
                ? 'اضغط على أيقونة العلامة المرجعية في أي منشور لحفظه هنا.'
                : 'المنشورات التي تضغط فيها على زر الإعجاب ستظهر هنا.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]/50">
            {activeList.map(({ key, bm, tweet, targetPath }) => (
              <article
                key={key}
                onClick={(e) => {
                  const t = e.target as HTMLElement;
                  if (!t.closest('button') && !t.closest('a') && !t.closest('video')) {
                    navigate(targetPath);
                  }
                }}
                className="px-4 py-3.5  transition cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (tweet.businessId) navigate(`/business-page/${tweet.businessId}`);
                      else if (tweet.authorId) navigate(`/account?id=${tweet.authorId}`);
                    }}
                    className="w-10 h-10 rounded-full bg-[#1F2429] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {tweet.authorAvatar ? (
                      <img src={tweet.authorAvatar} alt={tweet.authorName} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-sm font-bold text-[#171717]">{(tweet.authorName || 'م')[0]}</span>
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span className="font-bold text-[14px] text-[#171717] truncate max-w-[160px]">
                        {tweet.authorName}
                      </span>
                      {tweet.authorBadge && tweet.authorBadge !== 'none' && (
                        <VerifiedBadge type={tweet.authorBadge as any} size={14} />
                      )}
                      {tweet.authorUsername && (
                        <span className="text-[12.5px] text-[#6B7280] truncate" dir="ltr">
                          @{tweet.authorUsername}
                        </span>
                      )}
                      <span className="text-[#6B7280] text-xs">·</span>
                      <span className="text-[12px] text-[#6B7280]">
                        {formatArabicRelative(tweet.createdAt)}
                      </span>
                    </div>

                    {tweet.text && (
                      <p className="mt-1 text-[13.5px] leading-[20px] text-[#374151] whitespace-pre-wrap break-words font-normal select-text">
                        <HashtagText text={tweet.text} />
                      </p>
                    )}

                    {tweet.video && (
                      <div className="mt-2.5 rounded-2xl overflow-hidden bg-[#FFFFFF]">
                        <video
                          src={tweet.video}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-96 object-contain"
                        />
                      </div>
                    )}

                    {!tweet.video && tweet.image && (
                      <div className="mt-2.5 rounded-2xl overflow-hidden max-h-96">
                        <img src={tweet.image} alt="" className="w-full h-full object-cover" />
                      </div>
                    )}

                    {(!bm || bm.item_type !== 'business') && (
                      <div className="mt-1.5">
                        <XActionBar
                          tweet={tweet}
                          currentUserId={userId}
                          forceBookmark={tab === 'bookmarks' ? true : Boolean(tweet.isBookmarked)}
                          onReply={() => navigate(targetPath)}
                          onRepost={() => navigate(targetPath)}
                          onLike={() => handleToggleLike(tweet.id)}
                          onBookmark={() =>
                            tab === 'bookmarks' && bm
                              ? handleRemoveBookmark(bm)
                              : handleToggleBookmarkFromLikes(tweet)
                          }
                          onShare={() => handleShare(tweet)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
