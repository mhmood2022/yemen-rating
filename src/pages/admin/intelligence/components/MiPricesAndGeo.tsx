import React from 'react';
import { Coins, MapPin, ShieldAlert } from 'lucide-react';
import type { MiDashboardData } from '../../../../services/marketIntelligenceService';

export const MiPricesAndGeo: React.FC<{ data: MiDashboardData; mode: 'prices' | 'geo' }> = ({ data, mode }) => {
  if (mode === 'prices') {
    return (
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300">
          تنبيه: جميع الأسعار المعروضة هي <strong>الأسعار المعلنة</strong> في المنصة ومفصولة تماماً حسب العملة (YER / USD / SAR) دون خلط أو افتراض أنها أسعار بيع نهائية.
        </div>
        {data.price_stats.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500 bg-[#0B0F17] rounded-2xl border border-[#2F3336]">
            لا توجد بيانات أسعار معلنة كافية في هذه الفترة بعد.
          </div>
        ) : (
          <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[560px]">
              <thead className="bg-black text-[#9CA3AF] border-b border-[#2F3336]">
                <tr>
                  <th className="py-3 px-4">المنتج / الإعلان</th>
                  <th className="py-3 px-4">القسم</th>
                  <th className="py-3 px-4">العملة</th>
                  <th className="py-3 px-4">متوسط السعر المعلن</th>
                  <th className="py-3 px-4">أقل سعر</th>
                  <th className="py-3 px-4">أعلى سعر</th>
                  <th className="py-3 px-4">العينات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2F3336] text-white">
                {data.price_stats.map((p, idx) => (
                  <tr key={`${p.item_name}-${p.currency}-${idx}`} className="hover:bg-black/40">
                    <td className="py-3 px-4 font-bold">{p.item_name}</td>
                    <td className="py-3 px-4 text-[#9CA3AF]">{p.section_slug}</td>
                    <td className="py-3 px-4 font-black text-[#FFC500]">{p.currency}</td>
                    <td className="py-3 px-4 font-bold">{Number(p.avg_declared_price).toLocaleString()}</td>
                    <td className="py-3 px-4 text-emerald-400">{Number(p.min_declared_price).toLocaleString()}</td>
                    <td className="py-3 px-4 text-rose-400">{Number(p.max_declared_price).toLocaleString()}</td>
                    <td className="py-3 px-4 text-[#9CA3AF]">{p.observations_count}</td>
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
      <div className="p-3 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-[11px] text-[#9CA3AF] flex items-center gap-2">
        <ShieldAlert size={14} className="text-[#FFC500] shrink-0" />
        <span>حماية الخصوصية: المحافظات ذات العينات الصغيرة جداً (&lt; 3 جلسات مستقلة) تُحجب أرقامها التفصيلية تلقائياً لمنع كشف الأفراد.</span>
      </div>
      {data.governorates.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-500 bg-[#0B0F17] rounded-2xl border border-[#2F3336]">
          لا توجد بيانات جغرافية مسجلة في هذه الفترة بعد.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.governorates.map((g) => (
            <div key={g.governorate} className="p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-black text-white flex items-center gap-1.5"><MapPin size={14} className="text-[#FFC500]" /> {g.governorate}</span>
                <span className="text-[11px] text-zinc-400">{g.active_merchants} منشأة</span>
              </div>
              {g.privacy_suppressed ? (
                <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] text-[11px] text-zinc-400">
                  عينة صغيرة محجوبة لحماية الخصوصية (&lt; 3 جلسات)
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="p-2 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-zinc-400">بحث</div><div className="font-black text-[#FFC500]">{g.searches ?? 0}</div></div>
                  <div className="p-2 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-zinc-400">مشاهدة</div><div className="font-black text-emerald-400">{g.views ?? 0}</div></div>
                  <div className="p-2 rounded-xl bg-black border border-[#2F3336]"><div className="text-[10px] text-zinc-400">تواصل</div><div className="font-black text-sky-400">{g.contacts ?? 0}</div></div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
