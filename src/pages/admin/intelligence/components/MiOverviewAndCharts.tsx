import React, { useState } from 'react';
import {
  Search, Eye, PhoneCall, Bookmark, Megaphone, Store,
  AlertCircle, TrendingUp, TrendingDown, Layers, ChevronLeft, type LucideIcon
} from 'lucide-react';
import type { MiDashboardData, LiveMarketSector } from '../../../../services/marketIntelligenceService';
import { MiMetricDetailModal, type MiDetailModalConfig } from './MiMetricDetailModal';

function calcGrowth(cur: number, prev: number): number | null {
  if (!prev || prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

export const MiOverviewAndCharts: React.FC<{
  data: MiDashboardData;
  sectors: LiveMarketSector[];
  section?: string;
  governorate?: string;
  onNavigateTab?: (tab: 'search' | 'products' | 'sectors' | 'geo' | 'reports') => void;
}> = ({ data, sectors, section = 'all', governorate = 'all', onNavigateTab }) => {
  const [detailCfg, setDetailCfg] = useState<MiDetailModalConfig | null>(null);
  const [selectedDay, setSelectedDay] = useState<{ day: string; searches: number; views: number; contacts: number; bookmarks: number } | null>(null);

  const k = data.kpis;
  const searchGrowth = calcGrowth(k.total_searches, k.prev_searches);
  const viewGrowth = calcGrowth(k.total_views, k.prev_views);
  const contactGrowth = calcGrowth(k.total_contacts, k.prev_contacts);
  const topSector = [...sectors].sort((a, b) => (b.businessesCount + b.activeAdsCount) - (a.businessesCount + a.activeAdsCount))[0];
  const maxDayVal = Math.max(1, ...data.timeline.map((d) => Math.max(d.searches, d.views, d.contacts)));

  const periodLabel = `آخر ${data.period_days} يوماً`;
  const sectionLabel = section === 'all' ? 'جميع الأسواق' : (sectors.find((s) => s.slug === section)?.label || section);
  const govLabel = governorate === 'all' ? 'جميع المحافظات' : governorate;

  const cards: Array<{
    key: string;
    label: string;
    val: number;
    growth: number | null;
    icon: LucideIcon;
    color: string;
    source: string;
    formula: string;
    targetTab?: 'search' | 'products' | 'sectors' | 'geo' | 'reports';
    targetLabel?: string;
  }> = [
    {
      key: 'searches',
      label: 'إجمالي عمليات البحث',
      val: k.total_searches,
      growth: searchGrowth,
      icon: Search,
      color: 'text-[#FFC500]',
      source: 'جدول سجل البحث (mi_search_logs)',
      formula: 'مجموع عمليات البحث الفعلية المرسلة من البحث الرئيسي وأشرطة الأسواق (مع منع التكرار في نفس الجلسة/الساعة).',
      targetTab: 'search',
      targetLabel: 'فتح تبويب البحث والطلب',
    },
    {
      key: 'unique_products',
      label: 'المنتجات المبحوث عنها',
      val: k.unique_products_searched,
      growth: null,
      icon: Layers,
      color: 'text-sky-400',
      source: 'جدول سجل البحث (mi_search_logs)',
      formula: 'عدد المواضيع الموحدة الفريدة (COUNT DISTINCT canonical_topic) بعد ربط مرادفات السوق اليمني.',
      targetTab: 'search',
      targetLabel: 'استعراض المواضيع والمرادفات',
    },
    {
      key: 'views',
      label: 'مشاهدات المنتجات والمنشآت',
      val: k.total_views,
      growth: viewGrowth,
      icon: Eye,
      color: 'text-emerald-400',
      source: 'جدول الأحداث (mi_events)',
      formula: 'مجموع أحداث business_view و listing_view و ad_view فقط (لا تُحتسب كشراء ولا تندمج مع التواصل).',
      targetTab: 'products',
      targetLabel: 'فتح تحليل المنتجات والسلع',
    },
    {
      key: 'contacts',
      label: 'عمليات التواصل مع التجار',
      val: k.total_contacts,
      growth: contactGrowth,
      icon: PhoneCall,
      color: 'text-amber-400',
      source: 'جدول الأحداث (mi_events: contact_click)',
      formula: `مجموع نقرات التواصل الفعلية: واتساب (${k.whatsapp_contacts ?? 0}) + اتصال (${k.phone_contacts ?? 0}) + مراسلة (${k.dm_contacts ?? 0}). لا تُحتسب كعملية شراء.`,
      targetTab: 'products',
      targetLabel: 'عرض المنتجات الأعلى تواصلاً',
    },
    {
      key: 'bookmarks',
      label: 'المنتجات المحفوظة',
      val: k.total_bookmarks,
      growth: null,
      icon: Bookmark,
      color: 'text-purple-400',
      source: 'جدول الأحداث (mi_events: bookmark)',
      formula: 'عدد عمليات الحفظ الفعلية للمنشآت والإعلانات في العلامات المرجعية.',
      targetTab: 'products',
      targetLabel: 'عرض الأكثر حفظاً',
    },
    {
      key: 'active_ads',
      label: 'الإعلانات النشطة',
      val: k.active_ads_count,
      growth: null,
      icon: Megaphone,
      color: 'text-cyan-400',
      source: 'جدول طلبات الإعلانات (ad_subscription_orders)',
      formula: 'عدد طلبات الإعلانات المعتمدة والنشطة حالياً (status IN active, approved).',
      targetTab: 'sectors',
      targetLabel: 'توزيع الإعلانات حسب القطاعات',
    },
    {
      key: 'active_merchants',
      label: 'التجار النشطون',
      val: k.active_merchants_count,
      growth: null,
      icon: Store,
      color: 'text-lime-400',
      source: 'دليل المنشآت (businesses)',
      formula: 'عدد المنشآت الظاهرة غير المخفية في قاعدة البيانات.',
      targetTab: 'geo',
      targetLabel: 'توزيع المنشآت حسب المحافظات',
    },
    {
      key: 'zero_results',
      label: 'الطلبات غير الملباة (0 نتائج)',
      val: k.zero_result_searches,
      growth: null,
      icon: AlertCircle,
      color: 'text-rose-400',
      source: 'سجل البحث (mi_search_logs: had_results = false)',
      formula: 'عمليات البحث الحقيقية التي أعادت 0 نتائج مطابقة، وتكشف نقص المعروض.',
      targetTab: 'search',
      targetLabel: 'عرض الكلمات غير الملباة',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setDetailCfg({
                title: c.label,
                value: c.val.toLocaleString(),
                source: c.source,
                periodLabel,
                sectionLabel,
                governorateLabel: govLabel,
                formula: c.formula,
                metricKey: c.key,
                actionLabel: onNavigateTab && c.targetTab ? c.targetLabel : undefined,
                onAction: onNavigateTab && c.targetTab ? () => onNavigateTab(c.targetTab!) : undefined,
              })}
              className="text-right p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] hover:border-[#FFC500]/60 active:scale-[0.99] transition space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1 text-[11px] text-[#9CA3AF]">
                <span className="truncate">{c.label}</span>
                <Icon size={14} className={`${c.color} shrink-0`} />
              </div>
              <div className="text-xl font-black text-white">{c.val.toLocaleString()}</div>
              {c.growth !== null ? (
                <div className={`text-[10px] font-bold flex items-center justify-between gap-1 ${c.growth >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  <span className="flex items-center gap-1">
                    {c.growth >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                    <span>{c.growth >= 0 ? `+${c.growth}%` : `${c.growth}%`}</span>
                  </span>
                  <ChevronLeft size={12} className="text-zinc-500" />
                </div>
              ) : (
                <div className="text-[10px] text-zinc-500 flex items-center justify-between">
                  <span>تفاصيل المؤشر</span>
                  <ChevronLeft size={12} className="text-zinc-500" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* تفصيل القنوات والجلسات الفريدة */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#2F3336] flex items-center justify-between">
          <span className="text-[#9CA3AF] text-[11px]">جلسات فريدة</span>
          <strong className="text-white">{(k.unique_sessions ?? 0).toLocaleString()}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#2F3336] flex items-center justify-between">
          <span className="text-[#9CA3AF] text-[11px]">نقرات واتساب</span>
          <strong className="text-emerald-400">{(k.whatsapp_contacts ?? 0).toLocaleString()}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#2F3336] flex items-center justify-between">
          <span className="text-[#9CA3AF] text-[11px]">نقرات اتصال</span>
          <strong className="text-[#FFC500]">{(k.phone_contacts ?? 0).toLocaleString()}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#2F3336] flex items-center justify-between">
          <span className="text-[#9CA3AF] text-[11px]">فتح نتائج بحث</span>
          <strong className="text-sky-400">{(k.search_clicks_count ?? 0).toLocaleString()}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#2F3336] flex items-center justify-between col-span-2 sm:col-span-1">
          <span className="text-[#9CA3AF] text-[11px]">إعلانات منشورة</span>
          <strong className="text-cyan-400">{(k.published_ads_count ?? 0).toLocaleString()}</strong>
        </div>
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
            <h3 className="text-xs font-black text-white">الحركة الزمنية اليومية (اضغط على أي يوم للتفاصيل)</h3>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#FFC500]" />بحث</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" />مشاهدة</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" />تواصل</span>
            </div>
          </div>
          {data.timeline.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">لا توجد أحداث مسجلة في هذه الفترة الزمنية بعد.</div>
          ) : (
            <>
              <div className="overflow-x-auto pb-1">
                <div className="flex items-end gap-1.5 h-36 min-w-[420px]">
                  {data.timeline.slice(-21).map((d) => {
                    const isSel = selectedDay?.day === d.day;
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => setSelectedDay(d)}
                        className={`flex-1 flex flex-col items-center gap-1 h-full justify-end rounded-lg px-0.5 cursor-pointer transition ${isSel ? 'bg-white/10 ring-1 ring-[#FFC500]' : 'hover:bg-white/5'}`}
                      >
                        <div className="w-full flex items-end justify-center gap-0.5 h-28">
                          <div className="w-1.5 bg-[#FFC500] rounded-t" style={{ height: `${Math.max(3, Math.round((d.searches / maxDayVal) * 100))}%` }} />
                          <div className="w-1.5 bg-emerald-400 rounded-t" style={{ height: `${Math.max(3, Math.round((d.views / maxDayVal) * 100))}%` }} />
                          <div className="w-1.5 bg-sky-400 rounded-t" style={{ height: `${Math.max(3, Math.round((d.contacts / maxDayVal) * 100))}%` }} />
                        </div>
                        <span className="text-[9px] text-zinc-500 font-mono">{d.day.slice(5)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {selectedDay && (
                <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-black text-white">تاريخ: {selectedDay.day}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[#FFC500] font-bold">بحث: {selectedDay.searches}</span>
                    <span className="text-emerald-400 font-bold">مشاهدة: {selectedDay.views}</span>
                    <span className="text-sky-400 font-bold">تواصل: {selectedDay.contacts}</span>
                    <span className="text-purple-400 font-bold">حفظ: {selectedDay.bookmarks}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <MiMetricDetailModal
        config={detailCfg}
        days={data.period_days}
        section={section}
        governorate={governorate}
        onClose={() => setDetailCfg(null)}
      />
    </div>
  );
};
