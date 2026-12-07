import React, { useEffect, useState } from 'react';
import { Search, AlertTriangle, TrendingUp, TrendingDown, Plus, Tag, Eye, Bookmark, PhoneCall } from 'lucide-react';
import { marketIntelligenceService, type MiDashboardData } from '../../../../services/marketIntelligenceService';
import { useAuth } from '../../../../context/AuthContext';

export const MiSearchAndProducts: React.FC<{ data: MiDashboardData; mode: 'search' | 'products' }> = ({ data, mode }) => {
  const { can } = useAuth();
  const [aliases, setAliases] = useState<any[]>([]);
  const [aliasInput, setAliasInput] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mode === 'search') {
      marketIntelligenceService.fetchAliases().then(setAliases);
    }
  }, [mode]);

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aliasInput.trim() || !topicInput.trim()) return;
    setSaving(true);
    await marketIntelligenceService.addAlias(aliasInput, topicInput);
    setAliasInput('');
    setTopicInput('');
    setAliases(await marketIntelligenceService.fetchAliases());
    setSaving(false);
  };

  if (mode === 'products') {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-[11px] text-[#9CA3AF]">
          يتم فصل <strong className="text-white">المشاهدة</strong> عن <strong className="text-purple-400">الحفظ</strong> وعن <strong className="text-emerald-400">التواصل</strong> بدقة، ولا تُحسب المشاهدة كعملية شراء.
        </div>
        {data.top_products.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500 bg-[#0B0F17] rounded-2xl border border-[#2F3336]">لا توجد بيانات تفاعل على المنتجات والمنشآت في هذه الفترة بعد.</div>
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
                  <tr key={`${p.item_name}-${idx}`} className="hover:bg-black/40">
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
                  <div key={s.topic} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-white">{s.topic}</div>
                      <div className="text-[10px] text-zinc-400">سابقاً: {s.prev_count} • بدون نتائج: {s.zero_results_count}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {diff > 0 && <span className="text-[10px] text-emerald-400 flex items-center gap-0.5"><TrendingUp size={11} />+{diff}</span>}
                      {diff < 0 && <span className="text-[10px] text-rose-400 flex items-center gap-0.5"><TrendingDown size={11} />{diff}</span>}
                      <span className="px-2 py-0.5 rounded-md bg-[#FFC500]/15 text-[#FFC500] font-black">{s.current_count}</span>
                    </div>
                  </div>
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
                <div key={z.topic} className="p-2.5 rounded-xl bg-black border border-rose-500/20 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white">{z.topic}</span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-400 font-black">{z.count} مرة</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-black text-white flex items-center gap-1.5"><Tag size={14} className="text-[#FFC500]" /> توحيد المصطلحات المتشابهة (مع حفظ المصطلح اليمني)</h3>
        {can('intelligence.manage') && (
          <form onSubmit={handleAddAlias} className="flex flex-col sm:flex-row gap-2">
            <input value={aliasInput} onChange={(e) => setAliasInput(e.target.value)} placeholder="اللفظ المتداول (مثل: جالكسي)" className="flex-1 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <input value={topicInput} onChange={(e) => setTopicInput(e.target.value)} placeholder="الموضوع الموحد (مثل: سامسونج)" className="flex-1 bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center justify-center gap-1 cursor-pointer">
              <Plus size={14} /> ربط
            </button>
          </form>
        )}
        <div className="flex flex-wrap gap-1.5">
          {aliases.map((a) => (
            <span key={a.id} className="px-2.5 py-1 rounded-lg bg-black border border-[#2F3336] text-[11px] text-zinc-300">
              {a.alias_normalized} ← <strong className="text-[#FFC500]">{a.canonical_topic}</strong>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
