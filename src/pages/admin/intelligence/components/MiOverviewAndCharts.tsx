import React from 'react';
import {
  Search, Eye, PhoneCall, Bookmark, Megaphone, Store,
  AlertCircle, TrendingUp, TrendingDown, Layers
} from 'lucide-react';
import type { MiDashboardData, LiveMarketSector } from '../../../../services/marketIntelligenceService';

function calcGrowth(cur: number, prev: number): number | null {
  if (!prev || prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

export const MiOverviewAndCharts: React.FC<{
  data: MiDashboardData;
  sectors: LiveMarketSector[];
}> = ({ data, sectors }) => {
  const k = data.kpis;
  const searchGrowth = calcGrowth(k.total_searches, k.prev_searches);
  const viewGrowth = calcGrowth(k.total_views, k.prev_views);
  const contactGrowth = calcGrowth(k.total_contacts, k.prev_contacts);
  const topSector = [...sectors].sort((a, b) => (b.businessesCount + b.activeAdsCount) - (a.businessesCount + a.activeAdsCount))[0];
  const maxDayVal = Math.max(1, ...data.timeline.map((d) => Math.max(d.searches, d.views, d.contacts)));

  const cards = [
    { label: 'إجمالي عمليات البحث', val: k.total_searches, growth: searchGrowth, icon: Search, color: 'text-[#FFC500]' },
    { label: 'المنتجات المبحوث عنها', val: k.unique_products_searched, growth: null, icon: Layers, color: 'text-sky-400' },
    { label: 'مشاهدات المنتجات والمنشآت', val: k.total_views, growth: viewGrowth, icon: Eye, color: 'text-emerald-400' },
    { label: 'عمليات التواصل مع التجار', val: k.total_contacts, growth: contactGrowth, icon: PhoneCall, color: 'text-amber-400' },
    { label: 'المنتجات المحفوظة', val: k.total_bookmarks, growth: null, icon: Bookmark, color: 'text-purple-400' },
    { label: 'الإعلانات النشطة', val: k.active_ads_count, growth: null, icon: Megaphone, color: 'text-cyan-400' },
    { label: 'التجار النشطون', val: k.active_merchants_count, growth: null, icon: Store, color: 'text-lime-400' },
    { label: 'الطلبات غير الملباة (0 نتائج)', val: k.zero_result_searches, growth: null, icon: AlertCircle, color: 'text-rose-400' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[11px] text-[#9CA3AF]">
                <span className="truncate">{c.label}</span>
                <Icon size={14} className={`${c.color} shrink-0`} />
              </div>
              <div className="text-xl font-black text-white">{c.val.toLocaleString()}</div>
              {c.growth !== null ? (
                <div className={`text-[10px] font-bold flex items-center gap-1 ${c.growth >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {c.growth >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  <span>{c.growth >= 0 ? `+${c.growth}%` : `${c.growth}%`} عن الفترة السابقة</span>
                </div>
              ) : (
                <div className="text-[10px] text-zinc-500">المصدر: قاعدة المنصة</div>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-2">
          <div className="text-xs font-bold text-[#9CA3AF]">معدل نمو الاهتمام التجاري والقطاع الأنشط</div>
          <div className="text-sm font-black text-white">
            نمو البحث: {searchGrowth === null ? 'بانتظار توفر فترة مقارنة سابقة' : `${searchGrowth >= 0 ? '+' : ''}${searchGrowth}%`}
          </div>
          <div className="text-xs text-[#FFC500]">
            القطاع الأنشط حالياً: {topSector ? `${topSector.label} (${topSector.businessesCount} منشأة)` : 'لا توجد بيانات'}
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            تنبيه منهجي: المشاهدات والبحث والتواصل تقيس الاهتمام التجاري فقط ولا تُحسب كعمليات بيع مؤكدة.
          </p>
        </div>

        <div className="lg:col-span-2 p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-xs font-black text-white">الحركة الزمنية اليومية (بحث / مشاهدات / تواصل)</h3>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FFC500]" />بحث</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" />مشاهدة</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />تواصل</span>
            </div>
          </div>
          {data.timeline.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">لا توجد أحداث مسجلة في هذه الفترة الزمنية بعد.</div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="flex items-end gap-1.5 h-36 min-w-[420px]">
                {data.timeline.slice(-21).map((d) => (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${d.day}: بحث ${d.searches} | مشاهدة ${d.views} | تواصل ${d.contacts}`}>
                    <div className="w-full flex items-end justify-center gap-0.5 h-28">
                      <div className="w-1.5 bg-[#FFC500] rounded-t" style={{ height: `${Math.max(3, Math.round((d.searches / maxDayVal) * 100))}%` }} />
                      <div className="w-1.5 bg-emerald-400 rounded-t" style={{ height: `${Math.max(3, Math.round((d.views / maxDayVal) * 100))}%` }} />
                      <div className="w-1.5 bg-sky-400 rounded-t" style={{ height: `${Math.max(3, Math.round((d.contacts / maxDayVal) * 100))}%` }} />
                    </div>
                    <span className="text-[9px] text-zinc-500 font-mono">{d.day.slice(5)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
