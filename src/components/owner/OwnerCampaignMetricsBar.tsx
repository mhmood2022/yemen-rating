import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { CampaignRealMetrics, fetchCampaignRealMetrics } from '../../services/advertisingInventoryService';

interface Props {
  orders: Array<{ id: string; package_name_snapshot?: string; section_id?: string; slot_key?: string; status?: string; campaign_title?: string }>;
}

export const OwnerCampaignMetricsBar: React.FC<Props> = ({ orders }) => {
  const [metricsByOrder, setMetricsByOrder] = useState<Record<string, CampaignRealMetrics>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  if (!orders || orders.length === 0) return null;

  const loadMetrics = async (orderId: string) => {
    setLoadingId(orderId);
    try {
      const m = await fetchCampaignRealMetrics(orderId);
      setMetricsByOrder((prev) => ({ ...prev, [orderId]: m }));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 text-right" dir="rtl">
      <div className="flex items-center gap-2 text-sm font-black text-slate-900">
        <BarChart3 className="w-4 h-4 text-red-600" />
        <span>تقارير أداء الحملات الإعلانية (إحصائيات حقيقية)</span>
      </div>
      <div className="divide-y divide-slate-100">
        {orders.slice(0, 6).map((ord) => {
          const m = metricsByOrder[ord.id];
          return (
            <div key={ord.id} className="py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 truncate">
                  {ord.campaign_title || ord.package_name_snapshot || 'حملة إعلانية'} ({ord.section_id || 'عام'})
                </span>
                <button
                  type="button"
                  disabled={loadingId === ord.id}
                  onClick={() => void loadMetrics(ord.id)}
                  className="px-3 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-600 font-bold shrink-0"
                >
                  {loadingId === ord.id ? 'جارٍ الجلب...' : m ? 'تحديث الأرقام' : 'عرض الأداء الحقيقي'}
                </button>
              </div>
              {m && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-slate-50 p-2 rounded-xl text-[11px] font-bold text-slate-700">
                  <span>الظهور: {m.impressions}</span>
                  <span>النقرات: {m.clicks}</span>
                  <span>فتح المنشأة: {m.business_opens}</span>
                  <span>فتح المنتج: {m.product_opens}</span>
                  <span>نقرات التواصل: {m.contact_clicks}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
