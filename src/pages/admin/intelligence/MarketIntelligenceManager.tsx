import React, { useEffect, useState } from 'react';
import { TrendingUp, RefreshCw, Calendar, AlertTriangle } from 'lucide-react';
import { YEMEN_GOVS_21 } from '../../../components/common/XMarketUI';
import {
  marketIntelligenceService, type LiveMarketSector, type MiDashboardData
} from '../../../services/marketIntelligenceService';
import { MiOverviewAndCharts } from './components/MiOverviewAndCharts';
import { MiSearchAndProducts } from './components/MiSearchAndProducts';
import { MiPricesAndGeo } from './components/MiPricesAndGeo';
import { MiSectorsAndOpportunities } from './components/MiSectorsAndOpportunities';
import { MiExternalAndReports } from './components/MiExternalAndReports';

type MiTab = 'overview' | 'search' | 'products' | 'prices' | 'geo' | 'sectors' | 'opportunities' | 'reports';

const TABS: Array<{ id: MiTab; label: string }> = [
  { id: 'overview', label: 'النظرة العامة' },
  { id: 'search', label: 'البحث والطلب' },
  { id: 'products', label: 'المنتجات والسلع' },
  { id: 'prices', label: 'مراقبة الأسعار' },
  { id: 'geo', label: 'التحليل الجغرافي' },
  { id: 'sectors', label: 'القطاعات والمنافسة' },
  { id: 'opportunities', label: 'الفرص التجارية' },
  { id: 'reports', label: 'التقارير والمصادر' },
];

export const MarketIntelligenceManager: React.FC = () => {
  const [tab, setTab] = useState<MiTab>('overview');
  const [days, setDays] = useState<number>(30);
  const [section, setSection] = useState<string>('all');
  const [governorate, setGovernorate] = useState<string>('all');

  const [data, setData] = useState<MiDashboardData | null>(null);
  const [sectors, setSectors] = useState<LiveMarketSector[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);

  const loadAll = async (refreshAgg = false) => {
    setLoading(true);
    try {
      if (refreshAgg) await marketIntelligenceService.refreshDailyAggregations(days);
      const [dashRes, secRes] = await Promise.all([
        marketIntelligenceService.fetchDashboard(days, section, governorate),
        marketIntelligenceService.fetchLiveSectors(),
      ]);
      setTableMissing(dashRes.tableMissing);
      setData(dashRes.data);
      setSectors(secRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(false); }, [days, section, governorate]);

  return (
    <div dir="rtl" className="space-y-4 font-['Tahoma',sans-serif] max-w-full overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2F3336]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFC500]/10 border border-[#FFC500]/30 flex items-center justify-center text-[#FFC500] shrink-0">
            <TrendingUp size={22} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white">ذكاء السوق اليمني</h1>
            <p className="text-xs text-[#9CA3AF]">تحليل العرض والطلب والأسعار المعلنة والفرص من بيانات Yemen Rating الحقيقية</p>
          </div>
        </div>
        <button onClick={() => loadAll(true)} className="px-3.5 py-2 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> تحديث وتجميع المؤشرات
        </button>
      </div>

      {/* شريط الفلاتر الموحدة وبداية جمع البيانات */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white">
            <option value={1}>آخر 24 ساعة</option>
            <option value={7}>آخر 7 أيام</option>
            <option value={30}>آخر 30 يوماً</option>
            <option value={90}>آخر 3 أشهر</option>
            <option value={365}>سنة كاملة</option>
          </select>
          <select value={section} onChange={(e) => setSection(e.target.value)} className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white">
            <option value="all">جميع الأسواق والقطاعات</option>
            {sectors.map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}
          </select>
          <select value={governorate} onChange={(e) => setGovernorate(e.target.value)} className="bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white">
            <option value="all">جميع المحافظات</option>
            {YEMEN_GOVS_21.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="text-[11px] text-[#9CA3AF] flex items-center gap-1.5">
          <Calendar size={12} className="text-[#FFC500]" />
          <span>
            بداية جمع البيانات الفعلية:{' '}
            <strong className="text-white">
              {data?.data_collection_started_at ? new Date(data.data_collection_started_at).toLocaleString('ar-YE') : 'لم يبدأ تسجيل الأحداث في القاعدة بعد'}
            </strong>
          </span>
        </div>
      </div>

      {/* التبويبات القابلة للتمرير على الهاتف */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
              tab === t.id ? 'bg-[#FFC500] text-black font-black' : 'bg-[#0B0F17] border border-[#2F3336] text-gray-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tableMissing ? (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2">
          <div className="font-black flex items-center gap-2"><AlertTriangle size={16} /> جداول ذكاء السوق لم تُطبّق في Supabase بعد</div>
          <p>يرجى تنفيذ ملفات الهجرة الثلاثة الجديدة في Supabase SQL Editor (20261211 و20261212 و20261213) لتفعيل قراءة وحفظ مؤشرات ذكاء السوق اليمني.</p>
        </div>
      ) : loading && !data ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF]">جارٍ تحميل تحليلات ذكاء السوق اليمني...</div>
      ) : data ? (
        <>
          {tab === 'overview' && <MiOverviewAndCharts data={data} sectors={sectors} />}
          {tab === 'search' && <MiSearchAndProducts data={data} mode="search" />}
          {tab === 'products' && <MiSearchAndProducts data={data} mode="products" />}
          {tab === 'prices' && <MiPricesAndGeo data={data} mode="prices" />}
          {tab === 'geo' && <MiPricesAndGeo data={data} mode="geo" />}
          {tab === 'sectors' && <MiSectorsAndOpportunities data={data} sectors={sectors} mode="sectors" onSelectSector={(slug) => { setSection(slug); setTab('overview'); }} />}
          {tab === 'opportunities' && <MiSectorsAndOpportunities data={data} sectors={sectors} mode="opportunities" onSelectSector={(slug) => { setSection(slug); setTab('overview'); }} />}
          {tab === 'reports' && <MiExternalAndReports data={data} section={section} governorate={governorate} />}
        </>
      ) : null}
    </div>
  );
};

export default MarketIntelligenceManager;
