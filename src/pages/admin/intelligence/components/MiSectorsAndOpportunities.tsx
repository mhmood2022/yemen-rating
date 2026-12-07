import React, { useState } from 'react';
import { Sparkles, ArrowUpRight, Store, ChevronLeft } from 'lucide-react';
import { buildRealOpportunities, type LiveMarketSector, type MiDashboardData } from '../../../../services/marketIntelligenceService';
import { MiMetricDetailModal, type MiDetailModalConfig } from './MiMetricDetailModal';

export const MiSectorsAndOpportunities: React.FC<{
  data: MiDashboardData;
  sectors: LiveMarketSector[];
  mode: 'sectors' | 'opportunities';
  section?: string;
  governorate?: string;
  onSelectSector: (slug: string) => void;
}> = ({ data, sectors, mode, section = 'all', governorate = 'all', onSelectSector }) => {
  const [detailCfg, setDetailCfg] = useState<MiDetailModalConfig | null>(null);
  const periodLabel = `آخر ${data.period_days} يوماً`;
  const govLabel = governorate === 'all' ? 'جميع المحافظات' : governorate;

  if (mode === 'sectors') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setDetailCfg({
              title: 'القطاعات الحية المكتشفة',
              value: sectors.length,
              source: 'أقسام المنصة الفعلية (community_sections)',
              periodLabel,
              sectionLabel: 'جميع القطاعات',
              governorateLabel: govLabel,
              formula: 'جميع الأقسام النشطة وغير المؤرشفة في المنصة مع عدد المنشآت والإعلانات المرتبطة.',
              localRows: sectors.map((s) => ({
                label: s.label,
                sub: `المعرف: ${s.slug} • الحالة: ${s.isOpen ? 'مفتوح' : 'مغلق'}`,
                badge: `${s.activeAdsCount} إعلان`,
                value: `${s.businessesCount} منشأة`,
              })),
            })}
            className="text-right p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] hover:border-[#FFC500]/60 transition cursor-pointer"
          >
            <div className="text-[11px] text-[#9CA3AF] flex items-center justify-between"><span>القطاعات الحية المكتشفة</span><ChevronLeft size={12} /></div>
            <div className="text-xl font-black text-white mt-1">{sectors.length}</div>
          </button>

          <button
            type="button"
            onClick={() => setDetailCfg({
              title: 'التجار النشطون (مجمع)',
              value: data.kpis.active_merchants_count,
              source: 'دليل المنشآت (businesses)',
              periodLabel,
              sectionLabel: section === 'all' ? 'جميع القطاعات' : section,
              governorateLabel: govLabel,
              formula: 'عدد المنشآت الظاهرة غير المخفية موزعة حسب المدينة/النشاط.',
              metricKey: 'active_merchants',
            })}
            className="text-right p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] hover:border-[#FFC500]/60 transition cursor-pointer"
          >
            <div className="text-[11px] text-[#9CA3AF] flex items-center justify-between"><span>التجار النشطون (مجمع)</span><ChevronLeft size={12} /></div>
            <div className="text-xl font-black text-[#FFC500] mt-1">{data.kpis.active_merchants_count}</div>
          </button>

          <button
            type="button"
            onClick={() => setDetailCfg({
              title: 'الحملات الإعلانية النشطة',
              value: data.kpis.active_ads_count,
              source: 'طلبات الإعلانات (ad_subscription_orders)',
              periodLabel,
              sectionLabel: section === 'all' ? 'جميع القطاعات' : section,
              governorateLabel: govLabel,
              formula: 'عدد طلبات الإعلانات المعتمدة والنشطة حالياً حسب القسم ونوع الإعلان.',
              metricKey: 'active_ads',
            })}
            className="text-right p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] hover:border-[#FFC500]/60 transition col-span-2 sm:col-span-1 cursor-pointer"
          >
            <div className="text-[11px] text-[#9CA3AF] flex items-center justify-between"><span>الحملات الإعلانية النشطة</span><ChevronLeft size={12} /></div>
            <div className="text-xl font-black text-emerald-400 mt-1">{data.kpis.active_ads_count}</div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectors.map((sec) => (
            <div key={sec.slug} className="p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Store size={15} className="text-[#FFC500] shrink-0" />
                  <span className="font-black text-sm text-white truncate">{sec.label}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sec.isOpen ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'}`}>
                  {sec.isOpen ? 'مفتوح' : 'مغلق'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>المنشآت: <strong className="text-white">{sec.businessesCount}</strong></span>
                <span>الإعلانات النشطة: <strong className="text-[#FFC500]">{sec.activeAdsCount}</strong></span>
              </div>
              <button
                type="button"
                onClick={() => onSelectSector(sec.slug)}
                className="w-full py-2 rounded-xl bg-black border border-[#2F3336] hover:border-[#FFC500] text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>تحليل هذا السوق</span>
                <ArrowUpRight size={13} className="text-[#FFC500]" />
              </button>
            </div>
          ))}
        </div>

        <MiMetricDetailModal config={detailCfg} days={data.period_days} section={section} governorate={governorate} onClose={() => setDetailCfg(null)} />
      </div>
    );
  }

  const opportunities = buildRealOpportunities(data);
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-[11px] text-[#9CA3AF]">
        تُستنتج الفرص التجارية آلياً من المؤشرات الفعلية المسجلة فقط (الطلبات غير الملباة، نمو البحث، فجوات المحافظات) مع ذكر السبب ومستوى الثقة دون اختلاق تنبؤات غير مؤكدة.
      </div>
      {opportunities.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-400 bg-[#0B0F17] rounded-2xl border border-[#2F3336] px-4 space-y-1">
          <div className="font-bold text-white">المؤشر غير كافٍ لاستخلاص فرص تجارية حالياً</div>
          <p className="text-[11px] text-zinc-500">لا تتوفر بيانات تاريخية أو عينات بحث كافية في هذه الفترة، ولن تُعرض توقعات غير مبنية على أرقام فعلية.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {opportunities.map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => setDetailCfg({
                title: op.title,
                value: op.confidence,
                source: op.source,
                periodLabel: op.periodLabel,
                sectionLabel: section === 'all' ? 'جميع الأسواق' : section,
                governorateLabel: govLabel,
                formula: 'مؤشر تحليلي مبني على سجلات الفترة الحالية ومقارنتها بالفترة السابقة أو بعدد المنشآت المسجلة (ليس توقعاً مضموناً).',
                localRows: [
                  { label: 'سبب ظهور الفرصة', sub: op.reason, value: op.kind },
                  { label: 'درجة الثقة الإحصائية', value: op.confidence },
                  { label: 'المصدر المعتمد', value: op.source },
                ],
              })}
              className="text-right p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] hover:border-[#FFC500]/60 transition space-y-2 text-xs cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-black text-sm text-white flex items-center gap-1.5"><Sparkles size={14} className="text-[#FFC500] shrink-0" /> {op.title}</span>
                <span className="px-2 py-0.5 rounded-md bg-[#FFC500]/15 text-[#FFC500] text-[10px] font-bold shrink-0">{op.confidence}</span>
              </div>
              <p className="text-zinc-300 leading-relaxed">{op.reason}</p>
              <div className="text-[10px] text-[#9CA3AF] pt-1 border-t border-[#2F3336]/60 flex justify-between">
                <span>المصدر: {op.source}</span>
                <span className="flex items-center gap-1">{op.periodLabel} <ChevronLeft size={11} /></span>
              </div>
            </button>
          ))}
        </div>
      )}

      <MiMetricDetailModal config={detailCfg} days={data.period_days} section={section} governorate={governorate} onClose={() => setDetailCfg(null)} />
    </div>
  );
};
