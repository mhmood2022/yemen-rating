import React from 'react';
import { Building2, Sparkles, ArrowUpRight, Store } from 'lucide-react';
import { buildRealOpportunities, type LiveMarketSector, type MiDashboardData } from '../../../../services/marketIntelligenceService';

export const MiSectorsAndOpportunities: React.FC<{
  data: MiDashboardData;
  sectors: LiveMarketSector[];
  mode: 'sectors' | 'opportunities';
  onSelectSector: (slug: string) => void;
}> = ({ data, sectors, mode, onSelectSector }) => {
  if (mode === 'sectors') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
            <div className="text-[11px] text-[#9CA3AF]">القطاعات الحية المكتشفة</div>
            <div className="text-xl font-black text-white mt-1">{sectors.length}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
            <div className="text-[11px] text-[#9CA3AF]">التجار النشطون (مجمع)</div>
            <div className="text-xl font-black text-[#FFC500] mt-1">{data.kpis.active_merchants_count}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] col-span-2 sm:col-span-1">
            <div className="text-[11px] text-[#9CA3AF]">الحملات الإعلانية النشطة</div>
            <div className="text-xl font-black text-emerald-400 mt-1">{data.kpis.active_ads_count}</div>
          </div>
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
      </div>
    );
  }

  const opportunities = buildRealOpportunities(data);
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-[11px] text-[#9CA3AF]">
        تُستنتج الفرص التجارية آلياً من البيانات الحقيقية المسجلة فقط، مع ذكر السبب ومصدر البيانات ومستوى الثقة الإحصائية دون أي توقعات غير موثقة.
      </div>
      {opportunities.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-500 bg-[#0B0F17] rounded-2xl border border-[#2F3336]">
          لم تتجمع مؤشرات فرص كافية في هذه الفترة الزمنية بعد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {opportunities.map((op) => (
            <div key={op.id} className="p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="font-black text-sm text-white flex items-center gap-1.5"><Sparkles size={14} className="text-[#FFC500] shrink-0" /> {op.title}</span>
                <span className="px-2 py-0.5 rounded-md bg-[#FFC500]/15 text-[#FFC500] text-[10px] font-bold shrink-0">{op.confidence}</span>
              </div>
              <p className="text-zinc-300 leading-relaxed">{op.reason}</p>
              <div className="text-[10px] text-[#9CA3AF] pt-1 border-t border-[#2F3336]/60 flex justify-between">
                <span>المصدر: {op.source}</span>
                <span>الفترة: {op.periodLabel}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
