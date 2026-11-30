import React, { useEffect, useState } from 'react';
import { HelpCircle, Plus, Trash2, Edit3, Save, X } from 'lucide-react';
import {
  adminDeleteHelpArticle,
  adminGetAllHelpArticles,
  adminUpsertHelpArticle,
  HelpArticleRecord,
} from '../../../services/helpService';
import { yrToast } from '../../../components/ui/Toast';

export const HelpCenterManager: React.FC = () => {
  const [articles, setArticles] = useState<HelpArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [editing, setEditing] = useState<Partial<HelpArticleRecord> | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const res = await adminGetAllHelpArticles();
    setArticles(res.articles);
    setTableMissing(res.tableMissing);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim() || !editing?.category?.trim() || !editing?.content?.trim()) {
      yrToast.error('يرجى إدخال القسم والعنوان والمحتوى');
      return;
    }
    setSaving(true);
    const slug = editing.slug?.trim() || `art-${Date.now()}`;
    const res = await adminUpsertHelpArticle({
      id: editing.id,
      slug,
      category: editing.category,
      title: editing.title,
      summary: editing.summary || '',
      content: editing.content,
      faq_items: editing.faq_items || [],
      sort_order: Number(editing.sort_order || 0),
      is_published: editing.is_published !== false,
    });
    setSaving(false);
    if (res.ok) {
      yrToast.success('تم حفظ المقال بنجاح');
      setEditing(null);
      load();
    } else {
      yrToast.error(res.error || 'تعذر حفظ المقال');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await adminDeleteHelpArticle(id);
    if (res.ok) {
      yrToast.success('تم حذف المقال');
      load();
    } else {
      yrToast.error(res.error || 'تعذر الحذف');
    }
  };

  return (
    <div dir="rtl" className="space-y-5 text-white">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black flex items-center gap-2">
            <HelpCircle className="text-[#FFC500]" size={22} />
            <span>إدارة مركز المساعدة والأسئلة الشائعة</span>
          </h1>
          <p className="text-xs text-[#71767B] mt-0.5">إضافة وتعديل مقالات المساعدة المعروضة للمستخدمين</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ category: 'إنشاء الحساب وإدارته', title: '', summary: '', content: '', is_published: true, sort_order: articles.length + 1, faq_items: [] })}
          className="px-3.5 py-2 rounded-xl bg-[#FFC500] text-black font-black text-xs flex items-center gap-1.5"
        >
          <Plus size={15} />
          <span>مقال جديد</span>
        </button>
      </div>

      {tableMissing && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
          جدول `help_articles` غير موجود في قاعدة البيانات بعد. نفّذ ملف الهجرة لإتاحة الإدارة المباشرة.
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="p-4 rounded-xl bg-[#0B0B0B] border border-[#2F3336] space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black text-[#FFC500]">{editing.id ? 'تعديل مقال' : 'إضافة مقال جديد'}</span>
            <button type="button" onClick={() => setEditing(null)} className="text-zinc-400 hover:text-white"><X size={16} /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={editing.category || ''} onChange={(e) => setEditing({ ...editing, category: e.target.value })} placeholder="القسم" className="px-3 py-2 rounded bg-black border border-[#2F3336] text-white" />
            <input value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="عنوان المقال" className="px-3 py-2 rounded bg-black border border-[#2F3336] text-white" />
          </div>
          <input value={editing.summary || ''} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} placeholder="ملخص مختصر" className="w-full px-3 py-2 rounded bg-black border border-[#2F3336] text-white" />
          <textarea rows={4} value={editing.content || ''} onChange={(e) => setEditing({ ...editing, content: e.target.value })} placeholder="محتوى المقال التفصيلي" className="w-full px-3 py-2 rounded bg-black border border-[#2F3336] text-white" />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editing.is_published !== false} onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })} />
              <span>منشور للعامة</span>
            </label>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#FFC500] text-black font-black flex items-center gap-1.5">
              <Save size={14} />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-[#71767B]">جاري التحميل...</div>
      ) : (
        <div className="space-y-2.5">
          {articles.map((art) => (
            <div key={art.id} className="p-3.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="text-[11px] text-[#FFC500] font-bold">{art.category}</div>
                <div className="font-black text-white truncate">{art.title}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => setEditing(art)} className="p-2 rounded bg-[#16181C] text-white hover:text-[#FFC500]"><Edit3 size={14} /></button>
                <button type="button" onClick={() => handleDelete(art.id)} className="p-2 rounded bg-rose-500/10 text-rose-400"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
