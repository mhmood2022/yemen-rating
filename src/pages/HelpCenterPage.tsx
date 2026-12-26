import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, HelpCircle, Search, ChevronDown, ChevronUp, Headphones, AlertCircle } from 'lucide-react';
import { getPublishedHelpArticles, HelpArticleRecord } from '../services/helpService';

export const HelpCenterPage: React.FC = () => {
  const navigate = useNavigate();
  const [articles, setArticles] = useState<HelpArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await getPublishedHelpArticles();
      setArticles(res.articles);
      setTableMissing(res.tableMissing);
      if (res.articles.length > 0) setOpenId(res.articles[0].id);
      setLoading(false);
    })();
  }, []);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(articles.map((a) => a.category)));
    return ['all', ...cats];
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (selectedCat !== 'all' && a.category !== selectedCat) return false;
      if (!q) return true;
      const inFaqs = a.faq_items.some((f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q));
      return a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.content.toLowerCase().includes(q) || inFaqs;
    });
  }, [articles, search, selectedCat]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717] pb-24" dir="rtl">
      <header className="sticky top-0 z-20 bg-black/90 backdrop-blur-md border-b border-[#2F3336]/60 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center transition"
          >
            <ArrowRight size={19} />
          </button>
          <div>
            <h1 className="text-base font-black text-[#171717]">مركز المساعدة</h1>
            <p className="text-[11px] text-[#6B7280]">الأسئلة الشائعة وأدلة استخدام يمن ريتنج</p>
          </div>
        </div>
        <HelpCircle size={18} className="text-[#C8102E]" />
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        <div className="relative">
          <Search size={16} className="text-[#6B7280] absolute right-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في مقالات المساعدة والأسئلة الشائعة..."
            className="w-full pr-10 pl-3 py-2.5 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] focus:border-white text-xs text-[#171717] outline-none"
          />
        </div>

        {categories.length > 1 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                  selectedCat === cat ? 'bg-[#C8102E] text-white' : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#374151]'
                }`}
              >
                {cat === 'all' ? 'الكل' : cat}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="py-14 text-center text-xs text-[#6B7280]">جاري تحميل مركز المساعدة...</div>
        ) : tableMissing ? (
          <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
            <AlertCircle size={18} className="text-[#C8102E] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#171717] mb-1">جدول مركز المساعدة غير مفعّل في قاعدة البيانات بعد</p>
              <p className="text-[#6B7280]">بمجرد تطبيق ملف التحديث على Supabase ستظهر جميع المقالات والأسئلة الشائعة وإدارتها من لوحة الإدارة.</p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6B7280]">لا توجد مقالات مطابقة لبحثك.</div>
        ) : (
          <div className="space-y-3">
            {filtered.map((art) => {
              const isOpen = openId === art.id;
              return (
                <div key={art.id} className="rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : art.id)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-[#F3F4F6] transition"
                  >
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-bold text-[#C8102E] mb-1">{art.category}</span>
                      <h2 className="text-sm font-black text-[#171717]">{art.title}</h2>
                      {art.summary && <p className="text-xs text-[#6B7280] mt-1">{art.summary}</p>}
                    </div>
                    {isOpen ? <ChevronUp size={17} className="text-[#6B7280] shrink-0" /> : <ChevronDown size={17} className="text-[#6B7280] shrink-0" />}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 border-t border-[#E5E7EB]/60 space-y-3 text-xs">
                      <p className="text-[#374151] leading-relaxed whitespace-pre-wrap">{art.content}</p>
                      {art.faq_items.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#E5E7EB]/50">
                          <div className="font-black text-[#C8102E]">أسئلة شائعة:</div>
                          {art.faq_items.map((faq, idx) => (
                            <div key={idx} className="p-3 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] space-y-1">
                              <div className="font-bold text-[#171717]">{faq.q}</div>
                              <div className="text-[#4B5563] leading-relaxed">{faq.a}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="p-4 rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-black text-[#171717]">لم تجد إجابة لسؤالك؟</div>
            <div className="text-[#6B7280] mt-0.5">تواصل مباشرة مع فريق الدعم الفني</div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/support')}
            className="px-3.5 py-2 rounded-xl bg-[#C8102E] text-white font-black text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <Headphones size={14} />
            <span>الدعم الفني</span>
          </button>
        </div>
      </main>
    </div>
  );
};
