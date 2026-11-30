import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, Trash2, ExternalLink, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  BookmarkRecord,
  BookmarkSnapshot,
  getUserBookmarks,
  removeBookmarkById,
} from '../services/bookmarksService';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { yrToast } from '../components/ui/Toast';

export const BookmarksPage: React.FC = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string>('');
  const [items, setItems] = useState<BookmarkRecord[]>([]);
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
    setUserId(session.user.id);
    const res = await getUserBookmarks(session.user.id);
    setItems(res.items);
    setTableMissing(res.tableMissing);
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
      setItems((prev) => prev.filter((x) => x.id !== bm.id));
      yrToast.bookmark(false);
    } else {
      yrToast.error('تعذر إلغاء الحفظ');
    }
  };

  const handleOpenItem = (bm: BookmarkRecord) => {
    if (bm.item_type === 'business') {
      navigate(`/business-page/${bm.item_id}`);
      return;
    }
    const postId = bm.snapshot?.originalId || bm.item_id;
    navigate(`/post/${encodeURIComponent(postId)}/engagements`);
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
        ) : items.length === 0 ? (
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
            {items.map((bm) => {
              const s: BookmarkSnapshot = bm.snapshot || { id: bm.item_id };
              return (
                <div
                  key={bm.id}
                  className="p-4 hover:bg-white/[0.02] transition flex items-start gap-3"
                >
                  <div
                    onClick={() => handleOpenItem(bm)}
                    className="w-10 h-10 rounded-full bg-[#111] border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {s.authorAvatar ? (
                      <img src={s.authorAvatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-sm font-bold text-white">{(s.authorName || 'م')[0]}</span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div
                      onClick={() => handleOpenItem(bm)}
                      className="cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-sm text-white truncate">
                          {s.authorName || (bm.item_type === 'business' ? 'صفحة نشاط تجاري' : 'منشور محفوظ')}
                        </span>
                        {s.authorBadge && s.authorBadge !== 'none' && (
                          <VerifiedBadge type={s.authorBadge as any} size={14} />
                        )}
                        {s.authorUsername && (
                          <span className="text-xs text-[#71767B] truncate" dir="ltr">@{s.authorUsername}</span>
                        )}
                      </div>

                      {s.text && (
                        <p className="mt-1.5 text-sm text-[#E7E9EA] leading-relaxed whitespace-pre-wrap break-words line-clamp-4">
                          {s.text}
                        </p>
                      )}

                      {s.image && (
                        <div className="mt-2.5 rounded-xl overflow-hidden border border-[#2F3336] max-h-56">
                          <img src={s.image} alt="" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-[#71767B]">
                      <button
                        type="button"
                        onClick={() => handleOpenItem(bm)}
                        className="inline-flex items-center gap-1 text-white hover:text-[#FFC500] font-bold transition"
                      >
                        <ExternalLink size={13} />
                        <span>فتح العنصر الأصلي</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemove(bm)}
                        className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 font-bold transition"
                      >
                        <Trash2 size={13} />
                        <span>إلغاء الحفظ</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
