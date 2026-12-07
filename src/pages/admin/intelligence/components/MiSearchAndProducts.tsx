import React, { useEffect, useState } from 'react';
import {
  Search, AlertTriangle, TrendingUp, TrendingDown, Plus, Tag,
  Eye, Bookmark, PhoneCall, Pencil, Trash2, Check, X, ChevronLeft
} from 'lucide-react';
import { marketIntelligenceService, type MiDashboardData } from '../../../../services/marketIntelligenceService';
import { useAuth } from '../../../../context/AuthContext';
import { MiMetricDetailModal, type MiDetailModalConfig } from './MiMetricDetailModal';

export const MiSearchAndProducts: React.FC<{
  data: MiDashboardData;
  mode: 'search' | 'products';
  section?: string;
  governorate?: string;
}> = ({ data, mode, section = 'all', governorate = 'all' }) => {
  const { can } = useAuth();
  const [aliases, setAliases] = useState<any[]>([]);
  const [aliasInput, setAliasInput] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [sectionInput, setSectionInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAlias, setEditAlias] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [aliasMsg, setAliasMsg] = useState<string | null>(null);
  const [detailCfg, setDetailCfg] = useState<MiDetailModalConfig | null>(null);

  const periodLabel = `آخر ${data.period_days} يوماً`;
  const govLabel = governorate === 'all' ? 'جميع المحافظات' : governorate;

  const reloadAliases = async () => {
    setAliases(await marketIntelligenceService.fetchAliases());
  };

  useEffect(() => {
    if (mode === 'search') {
      void reloadAliases();
    }
  }, [mode]);

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aliasInput.trim() || !topicInput.trim()) return;
    setSaving(true);
    setAliasMsg(null);
    const { error } = await marketIntelligenceService.addAlias(aliasInput, topicInput, sectionInput, noteInput);
    if (error) {
      setAliasMsg(`تعذر الإضافة: ${error.message}`);
    } else {
      setAliasInput('');
      setTopicInput('');
      setSectionInput('');
      setNoteInput('');
      await reloadAliases();
    }
    setSaving(false);
  };

  const handleSaveEdit = async (id: string, existingSection?: string) => {
    if (!editAlias.trim() || !editTopic.trim()) return;
    setSaving(true);
    setAliasMsg(null);
    const { error } = await marketIntelligenceService.updateAlias(id, editAlias, editTopic, existingSection, editNote);
    if (error) {
      setAliasMsg(`تعذر التعديل: ${error.message}`);
    } else {
      setEditingId(null);
      await reloadAliases();
    }
    setSaving(false);
  };

  const handleDeleteAlias = async (id: string) => {
    setSaving(true);
    setAliasMsg(null);
    const { error } = await marketIntelligenceService.deleteAlias(id);
    if (error) setAliasMsg(`تعذر الحذف: ${error.message}`);
    else await reloadAliases();
    setSaving(false);
  };

  if (mode === 'products') {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-[11px] text-[#9CA3AF]">
          يتم فصل <strong className="text-white">المشاهدة</strong> عن <strong className="text-purple-400">الحفظ</strong> وعن <strong className="text-emerald-400">التواصل</strong> بدقة، ولا تُحسب المشاهدة كعملية شراء. اضغط على أي صف لعرض تفاصيل المؤشر.
        </div>
        {data.top_products.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500 bg-[#0B0F17] rounded-2xl border border-[#2F3336]">
            لا توجد بيانات تفاعل على المنتجات والمنشآت في هذه الفترة بعد.
          </div>
        ) : (
          <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[520px]">
              <thead className="bg-black text-[#9CA3AF] border-b border-[#2F3336]">
                <tr>
                  <th className="py-3 px-4">المنتج / المنشأة</th>
                  <th className="py-3 px-4">القسم</th>
                  <th className="py-3 px-4"><span className="inline-flex items-center gap-1"><Eye size={12} /> مشاهدات</span></th>
                  <th className="py-3 px-4"><span className="inline-flex items-center gap-1"><Bookmark size={12} /> حفظ</span></th>
                  <th className="py-3 px-4"><span className="inline-flex items-center gap-1"><PhoneCall size={12} /> تواصل</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2F3336] text-white">
                {data.top_products.map((p, idx) => (
                  <tr
                    key={`${p.item_name}-${idx}`}
                    onClick={() => setDetailCfg({
                      title: `تحليل المنتج/المنشأة: ${p.item_name}`,
                      value: `${p.views_count} مشاهدة • ${p.contacts_count} تواصل`,
                      source: 'جدول الأحداث الفعلي (mi_events)',
                      periodLabel,
                      sectionLabel: p.section_slug || 'عام',
                      governorateLabel: govLabel,
                      formula: 'ترتيب تفاعل مفصول لكل حدث: مشاهدات (view) + حفظ (bookmark) + نقرات تواصل (contact_click). لا تُحسب كشراء.',
                      localRows: [
                        { label: 'المشاهدات (listing_view / business_view)', value: p.views_count },
                        { label: 'عمليات الحفظ (bookmark)', value: p.bookmarks_count },
                        { label: 'نقرات التواصل (واتساب / اتصال / مراسلة)', value: p.contacts_count },
                      ],
                    })}
                    className="hover:bg-black/60 cursor-pointer transition"
                  >
                    <td className="py-3 px-4 font-bold">{p.item_name}</td>
                    <td className="py-3 px-4 text-[#9CA3AF]">{p.section_slug || 'عام'}</td>
                    <td className="py-3 px-4 text-emerald-400 font-bold">{p.views_count}</td>
                    <td className="py-3 px-4 text-purple-400 font-bold">{p.bookmarks_count}</td>
                    <td className="py-3 px-4 text-[#FFC500] font-black">{p.contacts_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <MiMetricDetailModal config={detailCfg} days={data.period_days} section={section} governorate={governorate} onClose={() => setDetailCfg(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Search size={14} className="text-[#FFC500]" /> الكلمات والمواضيع الأكثر بحثاً</h3>
          {data.top_searches.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">لا توجد عمليات بحث مسجلة في هذه الفترة.</div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.top_searches.map((s) => {
                const diff = s.current_count - s.prev_count;
                return (
                  <button
                    key={s.topic}
                    type="button"
                    onClick={() => setDetailCfg({
                      title: `تفاصيل البحث: ${s.topic}`,
                      value: `${s.current_count} عملية بحث`,
                      source: 'سجل البحث الفعلي (mi_search_logs)',
                      periodLabel,
                      sectionLabel: section === 'all' ? 'جميع الأسواق' : section,
                      governorateLabel: govLabel,
                      formula: 'عدد عمليات البحث الموحدة عبر mi_normalize_arabic ومرادفات السوق مع مقارنة بالفترة السابقة.',
                      localRows: [
                        { label: 'عمليات البحث في الفترة الحالية', value: s.current_count },
                        { label: 'عمليات البحث في الفترة السابقة', value: s.prev_count },
                        { label: 'مرات البحث بدون نتائج (طلب غير ملبى)', value: s.zero_results_count },
                      ],
                    })}
                    className="w-full text-right p-2.5 rounded-xl bg-black border border-[#2F3336] hover:border-[#FFC500]/60 flex items-center justify-between gap-2 text-xs cursor-pointer transition"
                  >
                    <div>
                      <div className="font-bold text-white">{s.topic}</div>
                      <div className="text-[10px] text-zinc-400">سابقاً: {s.prev_count} • بدون نتائج: {s.zero_results_count}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {diff > 0 && <span className="text-[10px] text-emerald-400 flex items-center gap-0.5"><TrendingUp size={11} />+{diff}</span>}
                      {diff < 0 && <span className="text-[10px] text-rose-400 flex items-center gap-0.5"><TrendingDown size={11} />{diff}</span>}
                      <span className="px-2 py-0.5 rounded-md bg-[#FFC500]/15 text-[#FFC500] font-black">{s.current_count}</span>
                      <ChevronLeft size={13} className="text-zinc-500" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-rose-400 flex items-center gap-1.5"><AlertTriangle size={14} /> طلبات غير ملباة (بحث بدون نتائج)</h3>
          {data.zero_result_queries.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">لا توجد عمليات بحث بدون نتائج في هذه الفترة.</div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.zero_result_queries.map((z) => (
                <button
                  key={z.topic}
                  type="button"
                  onClick={() => setDetailCfg({
                    title: `طلب غير ملبى: ${z.topic}`,
                    value: `${z.count} مرة بدون نتائج`,
                    source: 'سجل البحث الفعلي (mi_search_logs: had_results = false)',
                    periodLabel,
                    sectionLabel: section === 'all' ? 'جميع الأسواق' : section,
                    governorateLabel: govLabel,
                    formula: 'عمليات البحث الحقيقية التي أعادت 0 نتائج، وتوضح فرصاً لإضافة منتجات أو تجار جدد.',
                    localRows: [
                      { label: 'عدد المحاولات بدون نتائج', value: z.count },
                      { label: 'آخر بحث مسجل', value: z.last_seen ? new Date(z.last_seen).toLocaleString('ar-YE') : '—' },
                    ],
                  })}
                  className="w-full text-right p-2.5 rounded-xl bg-black border border-rose-500/20 hover:border-rose-400 flex items-center justify-between gap-2 text-xs cursor-pointer transition"
                >
                  <span className="font-bold text-white">{z.topic}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-400 font-black">{z.count} مرة</span>
                    <ChevronLeft size={13} className="text-zinc-500" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Tag size={14} className="text-[#FFC500]" /> إدارة مرادفات السوق اليمني (بدون خلط المنتجات المختلفة)</h3>
        {aliasMsg && <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">{aliasMsg}</div>}
        {can('intelligence.manage') && (
          <form onSubmit={handleAddAlias} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={aliasInput} onChange={(e) => setAliasInput(e.target.value)} placeholder="اللفظ المتداول (مثل: جالكسي)" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={topicInput} onChange={(e) => setTopicInput(e.target.value)} placeholder="الموضوع الموحد (مثل: سامسونج)" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={sectionInput} onChange={(e) => setSectionInput(e.target.value)} placeholder="القسم اختياري (مثل: phones)" className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <div className="flex gap-2">
              <input value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="ملاحظة محلية" className="flex-1 min-w-0 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
              <button type="submit" disabled={saving} className="px-3.5 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center justify-center gap-1 shrink-0 cursor-pointer">
                <Plus size={14} /> ربط
              </button>
            </div>
          </form>
        )}
        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {aliases.map((a) => (
            <div key={a.id} className="p-2.5 rounded-xl bg-black border border-[#2F3336] text-[11px] flex flex-wrap items-center justify-between gap-2">
              {editingId === a.id ? (
                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <input value={editAlias} onChange={(e) => setEditAlias(e.target.value)} className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2 py-1 text-white text-xs w-32" />
                  <input value={editTopic} onChange={(e) => setEditTopic(e.target.value)} className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2 py-1 text-white text-xs w-32" />
                  <input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="ملاحظة" className="bg-[#0B0F17] border border-[#2F3336] rounded-lg px-2 py-1 text-white text-xs flex-1 min-w-[120px]" />
                  <button type="button" disabled={saving} onClick={() => handleSaveEdit(a.id, a.section_slug)} className="p-1.5 rounded-lg bg-emerald-500 text-black cursor-pointer"><Check size={13} /></button>
                  <button type="button" onClick={() => setEditingId(null)} className="p-1.5 rounded-lg bg-zinc-800 text-white cursor-pointer"><X size={13} /></button>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <span className="text-zinc-300 font-bold">{a.alias_normalized}</span>
                    <span className="text-zinc-500 mx-1.5">←</span>
                    <strong className="text-[#FFC500]">{a.canonical_topic}</strong>
                    {a.section_slug && <span className="mr-2 px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 text-[10px]">{a.section_slug}</span>}
                    {a.local_term_note && <span className="mr-2 text-zinc-500">({a.local_term_note})</span>}
                  </div>
                  {can('intelligence.manage') && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => { setEditingId(a.id); setEditAlias(a.alias_normalized); setEditTopic(a.canonical_topic); setEditNote(a.local_term_note || ''); }}
                        className="p-1.5 rounded-lg bg-[#0B0F17] border border-[#2F3336] text-zinc-300 hover:text-[#FFC500] cursor-pointer"
                        title="تعديل"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDeleteAlias(a.id)}
                        className="p-1.5 rounded-lg bg-[#0B0F17] border border-[#2F3336] text-zinc-300 hover:text-rose-400 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <MiMetricDetailModal config={detailCfg} days={data.period_days} section={section} governorate={governorate} onClose={() => setDetailCfg(null)} />
    </div>
  );
};
