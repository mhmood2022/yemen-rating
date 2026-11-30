import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  BookmarkRecord,
  BookmarkSnapshot,
  getUserBookmarks,
  removeBookmarkById,
} from '../services/bookmarksService';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { HashtagText } from '../components/common/HashtagText';
import { XActionBar } from '../components/feed/XActionBar';
import { yrToast } from '../components/ui/Toast';

interface EnrichedBookmark {
  bm: BookmarkRecord;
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
  const [userId, setUserId] = useState<string>('');
  const [entries, setEntries] = useState<EnrichedBookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);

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
    const res = await getUserBookmarks(uid);
    setTableMissing(res.tableMissing);

    const items = res.items || [];
    const postIds = Array.from(new Set(
      items
        .filter((bm) => bm.item_type !== 'business')
        .map((bm) => String(bm.snapshot?.originalId || bm.item_id || '').trim())
        .filter(Boolean)
    ));

    let postsMap = new Map<string, any>();
    let profilesMap = new Map<string, any>();
    let businessesMap = new Map<string, any>();
    let likedSet = new Set<string>();
    let repostedSet = new Set<string>();

    if (postIds.length > 0) {
      const [postsRes, likesRes, repostsRes] = await Promise.all([
        supabase
          .from('posts')
          .select('id, user_id, business_id, content, image_url, video_url, likes_count, comments_count, reposts_count, created_at, views_count')
          .in('id', postIds),
        supabase.from('post_likes').select('post_id').eq('user_id', uid).in('post_id', postIds),
        supabase.from('post_reposts').select('post_id').eq('user_id', uid).in('post_id', postIds),
      ]);

      const postRows = postsRes.data || [];
      postRows.forEach((p: any) => postsMap.set(String(p.id), p));
      (likesRes.data || []).forEach((l: any) => likedSet.add(String(l.post_id)));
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

    const enriched: EnrichedBookmark[] = items.map((bm) => {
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

      return { bm, tweet, targetPath };
    });

    setEntries(enriched);
    setLoading(false);
  }, [navigate]);

  useEffect(() => {
    load();
    const onChange = () => load();
    window.addEventListener('yr-bookmarks-change', onChange);
    return () => window.removeEventListener('yr-bookmarks-change', onChange);
  }, [load]);

  const handleRemove = async (bm: BookmarkRecord) => {
    if (!userId) return;
    const ok = await removeBookmarkById(userId, bm.id, bm.item_id);
    if (ok) {
      setEntries((prev) => prev.filter((x) => x.bm.id !== bm.id));
      yrToast.bookmark(false);
    } else {
      yrToast.error('تعذر إلغاء الحفظ');
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!userId || !postId) return;
    const target = entries.find((e) => e.tweet.id === postId);
    if (!target) return;
    const wasLiked = Boolean(target.tweet.isLiked);
    setEntries((prev) => prev.map((e) => e.tweet.id === postId
      ? {
          ...e,
          tweet: {
            ...e.tweet,
            isLiked: !wasLiked,
            likesCount: Math.max(0, Number(e.tweet.likesCount || 0) + (wasLiked ? -1 : 1)),
          },
        }
      : e));

    if (wasLiked) {
      await supabase.from('post_likes').delete().eq('post_id', postId).eq('user_id', userId);
    } else {
      await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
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

  return (
    <div className="min-h-screen bg-black text-white pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336]/60 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center transition"
          >
            <ArrowRight size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-black text-white truncate">السجل</h1>
            <p className="text-[11px] text-[#71767B] truncate">المنشورات والعناصر التي قمت بحفظها</p>
          </div>
        </div>
        <Bookmark size={18} className="text-[#FFC500] shrink-0" />
      </header>

      <main className="max-w-xl mx-auto">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#71767B]">جاري تحميل السجل...</div>
        ) : tableMissing ? (
          <div className="m-4 p-4 rounded-2xl bg-[#111] border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
            <AlertCircle size={18} className="text-[#FFC500] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white mb-1">جدول المحفوظات غير مفعّل في قاعدة البيانات بعد</p>
              <p className="text-[#71767B]">بمجرد تطبيق ملف التحديث على Supabase ستعمل ميزة الحفظ والسجل بالكامل.</p>
            </div>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-20 px-6 text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#111] border border-[#2F3336] flex items-center justify-center text-[#71767B]">
              <Bookmark size={24} />
            </div>
            <h2 className="text-sm font-black text-white">لا توجد عناصر محفوظة بعد</h2>
            <p className="text-xs text-[#71767B] max-w-xs mx-auto">
              اضغط على أيقونة العلامة المرجعية في أي منشور لحفظه هنا والرجوع إليه في أي وقت.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#2F3336]/50">
            {entries.map(({ bm, tweet, targetPath }) => (
              <article
                key={bm.id}
                onClick={(e) => {
                  const t = e.target as HTMLElement;
                  if (!t.closest('button') && !t.closest('a') && !t.closest('video')) {
                    navigate(targetPath);
                  }
                }}
                className="px-4 py-3.5 hover:bg-white/[0.02] transition cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#111] border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0">
                    {tweet.authorAvatar ? (
                      <img src={tweet.authorAvatar} alt={tweet.authorName} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-sm font-bold text-white">{(tweet.authorName || 'م')[0]}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span className="font-bold text-[14px] text-white truncate max-w-[160px]">
                        {tweet.authorName}
                      </span>
                      {tweet.authorBadge && tweet.authorBadge !== 'none' && (
                        <VerifiedBadge type={tweet.authorBadge as any} size={14} />
                      )}
                      {tweet.authorUsername && (
                        <span className="text-[12.5px] text-[#71767B] truncate" dir="ltr">
                          @{tweet.authorUsername}
                        </span>
                      )}
                      <span className="text-[#71767B] text-xs">·</span>
                      <span className="text-[12px] text-[#71767B]">
                        {formatArabicRelative(tweet.createdAt)}
                      </span>
                    </div>

                    {tweet.text && (
                      <p className="mt-1 text-[13.5px] leading-[20px] text-[#D6D9DB] whitespace-pre-wrap break-words font-normal select-text">
                        <HashtagText text={tweet.text} />
                      </p>
                    )}

                    {tweet.video && (
                      <div className="mt-2.5 rounded-2xl overflow-hidden bg-black">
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

                    {bm.item_type !== 'business' && (
                      <div className="mt-1.5">
                        <XActionBar
                          tweet={tweet}
                          currentUserId={userId}
                          forceBookmark
                          onReply={() => navigate(targetPath)}
                          onRepost={() => navigate(targetPath)}
                          onLike={() => handleToggleLike(tweet.id)}
                          onBookmark={() => handleRemove(bm)}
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
