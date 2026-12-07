import React, { useEffect, useState } from 'react';
import { X, Database, Calendar, Calculator, ArrowUpRight, Filter } from 'lucide-react';
import { marketIntelligenceService, type MiMetricDetailRow } from '../../../../services/marketIntelligenceService';

export interface MiDetailModalConfig {
  title: string;
  value: string | number;
  source: string;
  periodLabel: string;
  sectionLabel: string;
  governorateLabel: string;
  formula: string;
  metricKey?: string;
  localRows?: Array<{ label: string; sub?: string; badge?: string; value?: string | number }>;
  actionLabel?: string;
  onAction?: () => void;
}

export const MiMetricDetailModal: React.FC<{
  config: MiDetailModalConfig | null;
  days: number;
  section: string;
  governorate: string;
  onClose: () => void;
}> = ({ config, days, section, governorate, onClose }) => {
  const [rows, setRows] = useState<MiMetricDetailRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!config?.metricKey) {
      setRows([]);
      setErr(null);
      return;
    }
    let active = true;
    setLoading(true);
    setErr(null);
    marketIntelligenceService
      .fetchMetricDetails(config.metricKey, days, section, governorate)
      .then((res) => {
        if (!active) return;
        if (res.error) setErr(res.error);
        setRows(res.data?.rows || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [config?.metricKey, days, section, governorate]);

  if (!config) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col bg-[#0B0F17] border-t sm:border border-[#2F3336] rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#2F3336] flex items-center justify-between gap-2 bg-black">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-white truncate">{config.title}</h3>
            <p className="text-lg font-black text-[#FFC500] mt-0.5">{config.value}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-[#16181C] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] space-y-1">
              <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1"><Database size={11} className="text-[#FFC500]" /> مصدر الرقم</div>
              <div className="font-bold text-white">{config.source}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] space-y-1">
              <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1"><Calendar size={11} className="text-sky-400" /> الفترة الزمنية</div>
              <div className="font-bold text-white">{config.periodLabel}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] space-y-1">
              <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1"><Filter size={11} className="text-emerald-400" /> السوق / المحافظة</div>
              <div className="font-bold text-white">{config.sectionLabel} • {config.governorateLabel}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-black border border-[#2F3336] space-y-1">
              <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1"><Calculator size={11} className="text-purple-400" /> طريقة الاحتساب</div>
              <div className="text-[11px] text-zinc-200 leading-relaxed">{config.formula}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-black text-[#9CA3AF]">البيانات المجمعة التي أنتجت النتيجة (بدون بيانات شخصية):</div>
            {loading ? (
              <div className="py-6 text-center text-zinc-500">جارٍ تحميل السجلات المجمعة من Supabase...</div>
            ) : err ? (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">{err}</div>
            ) : config.localRows && config.localRows.length > 0 ? (
              <div className="space-y-1.5">
                {config.localRows.map((r, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{r.label}</div>
                      {r.sub && <div className="text-[10px] text-zinc-400 mt-0.5">{r.sub}</div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {r.badge && <span className="px-2 py-0.5 rounded bg-zinc-900 text-[10px] text-zinc-300">{r.badge}</span>}
                      {r.value !== undefined && <span className="px-2 py-0.5 rounded bg-[#FFC500]/15 text-[#FFC500] font-black">{r.value}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : rows.length === 0 ? (
              <div className="py-6 text-center text-zinc-500 bg-black rounded-xl border border-[#2F3336]">
                لا توجد سجلات مطابقة ضمن هذه الفترة والفلاتر بعد.
              </div>
            ) : (
              <div className="space-y-1.5">
                {rows.map((r, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-black border border-[#2F3336] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{r.label}</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {r.section_slug ? `القسم: ${r.section_slug}` : ''}
                        {r.channel ? ` • القناة: ${r.channel}` : ''}
                        {r.source ? ` • المصدر: ${r.source}` : ''}
                        {r.last_at ? ` • آخر نشاط: ${new Date(r.last_at).toLocaleDateString('ar-YE')}` : ''}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#FFC500]/15 text-[#FFC500] font-black shrink-0">
                      {r.total_count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {config.actionLabel && config.onAction && (
          <div className="px-4 py-3 border-t border-[#2F3336] bg-black">
            <button
              type="button"
              onClick={() => { config.onAction?.(); onClose(); }}
              className="w-full py-2.5 rounded-xl bg-[#FFC500] text-black font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{config.actionLabel}</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
