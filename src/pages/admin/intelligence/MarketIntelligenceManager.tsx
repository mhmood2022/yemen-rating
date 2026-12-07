import React, { useEffect, useState } from 'react';
import { TrendingUp, RefreshCw, Calendar, AlertTriangle, Database } from 'lucide-react';
import { YEMEN_GOVS_21 } from '../../../components/common/XMarketUI';
import { YRSelect } from '../../../components/common/YRSelect';
import {
  marketIntelligenceService, type LiveMarketSector, type MiDashboardData
} from '../../../services/marketIntelligenceService';
import { MiOverviewAndCharts } from './components/MiOverviewAndCharts';
import { MiSearchAndProducts } from './components/MiSearchAndProducts';
import { MiPricesAndGeo } from './components/MiPricesAndGeo';
import { MiSectorsAndOpportunities } from './components/MiSectorsAndOpportunities';
import { MiExternalAndReports } from './components/MiExternalAndReports';
import { CommercialReportBuilder, type BuilderSeedReport } from './components/CommercialReportBuilder';

type MiTab = 'overview' | 'search' | 'products' | 'prices' | 'geo' | 'sectors' | 'opportunities' | 'builder' | 'reports';

const TABS: Array<{ id: MiTab; label: string }> = [
  { id: 'overview', label: 'النظرة العامة' },
  { id: 'search', label: 'البحث والطلب' },
  { id: 'products', label: 'المنتجات والسلع' },
  { id: 'prices', label: 'مراقبة الأسعار' },
  { id: 'geo', label: 'المحافظات' },
  { id: 'sectors', label: 'القطاعات' },
  { id: 'opportunities', label: 'الفرص التجارية' },
  { id: 'builder', label: 'منشئ التقارير التجارية' },
  { id: 'reports', label: 'سجل التقارير والمصادر' },
];

const PERIOD_OPTIONS = [
  { value: '1', label: 'آخر 24 ساعة' },
  { value: '7', label: 'آخر 7 أيام' },
  { value: '30', label: 'آخر 30 يوماً' },
  { value: '90', label: 'آخر 3 أشهر' },
  { value: '365', label: 'سنة كاملة' },
];

const EMPTY_DATA = (days: number): MiDashboardData => ({
  data_collection_started_at: null,
  period_days: days,
  kpis: {
    total_searches: 0, prev_searches: 0, unique_products_searched: 0, zero_result_searches: 0,
    total_views: 0, prev_views: 0, total_contacts: 0, prev_contacts: 0,
    whatsapp_contacts: 0, phone_contacts: 0, dm_contacts: 0,
    total_bookmarks: 0, search_clicks_count: 0, published_ads_count: 0, unique_sessions: 0,
    active_ads_count: 0, active_merchants_count: 0,
  },
  timeline: [], top_searches: [], zero_result_queries: [], top_products: [], price_stats: [], governorates: [],
});

export const MarketIntelligenceManager: React.FC = () => {
  const [tab, setTab] = useState<MiTab>('overview');
  const [days, setDays] = useState<number>(30);
  const [section, setSection] = useState<string>('all');
  const [governorate, setGovernorate] = useState<string>('all');
  const [data, setData] = useState<MiDashboardData | null>(null);
  const [sectors, setSectors] = useState<LiveMarketSector[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);
  const [refreshInfo, setRefreshInfo] = useState<string | null>(null);
  const [seedReport, setSeedReport] = useState<BuilderSeedReport | null>(null);
  const [registryRefresh, setRegistryRefresh] = useState(0);

  const loadAll = async (refreshAgg = false) => {
    setLoading(true);
    setDashError(null);
    setRefreshInfo(null);
    try {
      if (refreshAgg) {
        const agg = await marketIntelligenceService.refreshDailyAggregations(days);
        if (agg.error) setDashError(agg.error);
        else setRefreshInfo(`تم تحديث ${agg.updatedRows} سجل تجميع يومي بنجاح.`);
      }
      const [dashRes, secRes] = await Promise.all([
        marketIntelligenceService.fetchDashboard(days, section, governorate),
        marketIntelligenceService.fetchLiveSectors(),
      ]);
      setTableMissing(dashRes.tableMissing);
      if (dashRes.error) setDashError(dashRes.error);
      setData(dashRes.data);
      setSectors(secRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadAll(false); }, [days, section, governorate]);

  const activeData = data || EMPTY_DATA(days);
  const sectionOptions = [
    { value: 'all', label: 'جميع الأسواق والقطاعات' },
    ...sectors.map((s) => ({ value: s.slug, label: s.label })),
  ];
  const govOptions = [
    { value: 'all', label: 'جميع المحافظات' },
    ...YEMEN_GOVS_21.map((g) => ({ value: g, label: g })),
  ];

  return (
    <div dir="rtl" className="space-y-4 font-['Tahoma',sans-serif] max-w-full overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2F3336]">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
            <TrendingUp className="text-[#FFC500]" size={22} />
            <span>نظام ذكاء السوق اليمني (Yemen Rating)</span>
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            تحليلات حقيقية للبحث والعرض والطلب والأسعار في السوق اليمني — محمية بالصلاحيات ومعزولة عن البيانات الشخصية.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll(true)}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-[#FFC500] text-black font-black text-xs flex items-center gap-2 self-start cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>تحديث وتجميع المؤشرات</span>
        </button>
      </div>

      {/* فلاتر موحدة بتصميم YRSelect الداكن */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <YRSelect compact value={String(days)} onChange={(v) => setDays(Number(v))} options={PERIOD_OPTIONS} />
          <YRSelect compact searchable value={section} onChange={setSection} options={sectionOptions} />
          <YRSelect compact searchable value={governorate} onChange={setGovernorate} options={govOptions} />
        </div>
        <div className="text-[11px] text-[#9CA3AF] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Calendar size={12} className="text-[#FFC500]" />
            <span>
              بداية جمع البيانات الفعلية:{' '}
              <strong className="text-white">
                {activeData.data_collection_started_at ? new Date(activeData.data_collection_started_at).toLocaleString('ar-YE') : 'بانتظار أول حدث مسجل'}
              </strong>
            </span>
          </div>
          {refreshInfo && <span className="text-emerald-400 font-bold">{refreshInfo}</span>}
        </div>
      </div>

      {/* تبويبات النظام */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
              tab === t.id ? 'bg-[#FFC500] text-black font-black' : 'bg-[#0B0F17] text-[#9CA3AF] border border-[#2F3336] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(tableMissing || dashError) && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1.5">
          <div className="font-black flex items-center gap-2">
            {tableMissing ? <Database size={16} /> : <AlertTriangle size={16} />}
            <span>{tableMissing ? 'يلزم ترحيل جداول ذكاء السوق إلى قاعدة Supabase السحابية' : 'تعذر جلب مؤشرات ذكاء السوق من Supabase'}</span>
          </div>
          <p className="text-[11px] text-amber-100/90 leading-relaxed">
            تحقق من تنفيذ ملفات الهجرة في Supabase SQL Editor وصلاحية حسابك (`intelligence.view`) ثم اضغط «تحديث وتجميع المؤشرات».
          </p>
          {dashError && <div className="text-[10px] font-mono bg-black/50 p-2 rounded-lg text-amber-300 break-all" dir="ltr">{dashError}</div>}
        </div>
      )}

      {loading && !data ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF]">جارٍ تحميل تحليلات ذكاء السوق اليمني...</div>
      ) : (
        <>
          {tab === 'overview' && (
            <MiOverviewAndCharts
              data={activeData}
              sectors={sectors}
              section={section}
              governorate={governorate}
              onNavigateTab={(t) => setTab(t)}
            />
          )}
          {tab === 'search' && <MiSearchAndProducts data={activeData} mode="search" section={section} governorate={governorate} />}
          {tab === 'products' && <MiSearchAndProducts data={activeData} mode="products" section={section} governorate={governorate} />}
          {tab === 'prices' && <MiPricesAndGeo data={activeData} mode="prices" section={section} governorate={governorate} />}
          {tab === 'geo' && (
            <MiPricesAndGeo
              data={activeData}
              mode="geo"
              section={section}
              governorate={governorate}
              onSelectGovernorate={(gov) => { setGovernorate(gov); setTab('overview'); }}
            />
          )}
          {tab === 'sectors' && (
            <MiSectorsAndOpportunities
              data={activeData}
              sectors={sectors}
              mode="sectors"
              section={section}
              governorate={governorate}
              onSelectSector={(slug) => { setSection(slug); setTab('overview'); }}
            />
          )}
          {tab === 'opportunities' && (
            <MiSectorsAndOpportunities
              data={activeData}
              sectors={sectors}
              mode="opportunities"
              section={section}
              governorate={governorate}
              onSelectSector={(slug) => { setSection(slug); setTab('overview'); }}
            />
          )}
          {tab === 'builder' && (
            <CommercialReportBuilder
              sectors={sectors}
              seedReport={seedReport}
              onClearSeed={() => setSeedReport(null)}
              onReportSaved={() => setRegistryRefresh((n) => n + 1)}
            />
          )}
          {tab === 'reports' && (
            <MiExternalAndReports
              data={activeData}
              sectors={sectors}
              section={section}
              governorate={governorate}
              refreshSignal={registryRefresh}
              onEditAsNewVersion={(r) => { setSeedReport(r); setTab('builder'); }}
            />
          )}
        </>
      )}
    </div>
  );
};
