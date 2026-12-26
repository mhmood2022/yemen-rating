import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Eye,
  Factory,
  History,
  Lightbulb,
  MessageCircle,
  Minus,
  Package,
  Phone,
  RefreshCw,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Trophy,
  Truck,
  Users,
  Utensils,
  Wrench, GraduationCap, School, Hospital, Landmark, Stethoscope, Cog } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { VerifiedBadge } from '../common/VerifiedBadge';

interface SnapshotRow {
  snapshot_date?: string;
  rank_quality?: number | null;
  rank_growth?: number | null;
  rank_views?: number | null;
  avg_rating?: number;
  reviews_count?: number;
  qualified_views_window?: number;
  engagements_window?: number;
  growth_score?: number;
  total_in_category?: number;
  is_qualified?: boolean;
}

interface CompetitorItem {
  id: string;
  name: string;
  logo_url?: string | null;
  city?: string | null;
  is_verified?: boolean;
  badge_type?: string | null;
  rank_quality?: number | null;
  avg_rating?: number;
  reviews_count?: number;
  qualified_views_window?: number;
}

interface InsightsPayload {
  ok: boolean;
  reason?: string;
  directory_mode?: 'factories' | 'workshops' | 'transport' | 'restaurants' | 'universities' | 'schools' | 'hospitals' | 'banks' | 'education' | 'auto-services';
  category?: { id?: string; name?: string; slug?: string };
  settings?: {
    min_reviews_for_rank: number;
    views_window_days: number;
    growth_window_days: number;
  };
  profile_completeness?: {
    has_logo: boolean;
    has_cover: boolean;
    has_description: boolean;
    has_phone: boolean;
    products_count: number;
    offers_count: number;
    services_count: number;
    unreplied_reviews: number;
  };
  current?: SnapshotRow | null;
  previous?: SnapshotRow | null;
  last_week?: SnapshotRow | null;
  last_month?: SnapshotRow | null;
  history_series?: SnapshotRow[];
  rating_timeline?: { period: string; avg_rating: number; count: number }[];
  product_views_window?: number;
  contact_clicks?: {
    whatsapp?: number;
    phone?: number;
    dm?: number;
    website?: number;
    total?: number;
  };
  competitors_ahead?: CompetitorItem[];
  competitors_nearby?: CompetitorItem[];
}

interface Props {
  businessData: any;
  onNavigateTab: (tab: string) => void;
  onEditBusinessPage?: () => void;
}

const formatDelta = (curr?: number | null, prev?: number | null) => {
  if (curr === null || curr === undefined || prev === null || prev === undefined) {
    return null;
  }
  const delta = prev - curr; // موجب = تقدم للأمام
  if (delta > 0) {
    const label = delta === 1 ? 'تقدم مركزاً' : delta === 2 ? 'تقدم مركزين' : `تقدم ${delta} مراكز`;
    return { delta, label, dir: 'up' as const };
  }
  if (delta < 0) {
    const abs = Math.abs(delta);
    const label = abs === 1 ? 'تراجع مركزاً' : abs === 2 ? 'تراجع مركزين' : `تراجع ${abs} مراكز`;
    return { delta, label, dir: 'down' as const };
  }
  return { delta: 0, label: 'حافظ على مركزه', dir: 'same' as const };
};

export const OwnerCompetitorsTab: React.FC<Props> = ({
  businessData,
  onNavigateTab,
  onEditBusinessPage,
}) => {
  const navigate = useNavigate();
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInsights = useCallback(async () => {
    if (!businessData?.id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data: res, error } = await supabase.rpc('get_owner_competitor_insights', {
        p_business_id: businessData.id,
      });
      if (error) throw error;
      setData((res as InsightsPayload) || null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذر تحميل مؤشرات المنافسة');
    } finally {
      setLoading(false);
    }
  }, [businessData?.id]);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  const diagnosisAndRecommendations = useMemo(() => {
    if (!data?.ok) return { causes: [] as string[], recs: [] as { title: string; detail: string; actionLabel?: string; onAction?: () => void }[] };
    const curr = data.current || {};
    const prev = data.previous || null;
    const pc = data.profile_completeness;
    const minRev = data.settings?.min_reviews_for_rank ?? 1;
    const mode = data.directory_mode;

    const causes: string[] = [];
    const rankChange = formatDelta(curr.rank_quality, prev?.rank_quality);

    if (rankChange && rankChange.dir === 'down') {
      if (prev && Number(curr.avg_rating || 0) < Number(prev.avg_rating || 0)) {
        causes.push(`انخفض متوسط التقييم من ${Number(prev.avg_rating).toFixed(1)} إلى ${Number(curr.avg_rating).toFixed(1)}.`);
      }
      if (prev && Number(curr.qualified_views_window || 0) < Number(prev.qualified_views_window || 0)) {
        causes.push(`تراجعت المشاهدات المؤهلة من ${prev.qualified_views_window} إلى ${curr.qualified_views_window} خلال نافذة الرصد.`);
      }
      if (prev && Number(curr.engagements_window || 0) < Number(prev.engagements_window || 0)) {
        causes.push(`انخفضت تفاعلات التواصل المباشر من ${prev.engagements_window} إلى ${curr.engagements_window}.`);
      }
      if (causes.length === 0) {
        causes.push('حافظت مؤشراتك المسجلة على مستواها، بينما ارتفع نشاط أو تقييمات منافسين آخرين في التخصص نفسه.');
      }
    }

    const recs: { title: string; detail: string; actionLabel?: string; onAction?: () => void }[] = [];

    if (pc && (!pc.has_logo || !pc.has_cover || !pc.has_description)) {
      recs.push({
        title: 'استكمال معلومات وصور المنشأة',
        detail: [
          !pc.has_logo ? 'الشعار' : '',
          !pc.has_cover ? 'صورة الغلاف' : '',
          !pc.has_description ? 'وصف واضح للنشاط' : '',
        ]
          .filter(Boolean)
          .join(' • ') + ' غير مكتمل حالياً.',
        actionLabel: onEditBusinessPage ? 'تعديل صفحة المنشأة' : undefined,
        onAction: onEditBusinessPage,
      });
    }

    if (Number(curr.reviews_count || 0) < minRev) {
      recs.push({
        title: 'الوصول إلى الحد الأدنى للتقييمات',
        detail: `لديك حالياً ${curr.reviews_count || 0} تقييم(ات)، والمطلوب ${minRev} تقييم على الأقل لاعتماد المركز في الترتيب.`,
      });
    }

    if (pc && pc.unreplied_reviews > 0) {
      recs.push({
        title: 'متابعة التقييمات والرد عليها',
        detail: `يوجد ${pc.unreplied_reviews} تقييم(ات) بدون رد؛ الرد الاحترافي يعزز ثقة العملاء الجدد.`,
        actionLabel: 'فتح التقييمات',
        onAction: () => onNavigateTab('reviews'),
      });
    }

    if (mode === 'factories' && pc && pc.products_count === 0) {
      recs.push({
        title: 'تحديث ونشر المنتجات',
        detail: 'لا توجد منتجات منشورة مرتبطة بالمصنع حالياً؛ نشرها يظهرك في السوق المركزي ويزيد زيارات صفحتك.',
        actionLabel: 'إدارة المنتجات',
        onAction: () => onNavigateTab('products'),
      });
    }

    if (mode === 'workshops' && pc && pc.services_count === 0) {
      recs.push({
        title: 'إضافة الخدمات المعروضة',
        detail: 'لم تُضف خدمات تفصيلية للورشة بعد؛ عرض الخدمات يساعد العملاء في مقارنة الورشة واختيارها.',
        actionLabel: onEditBusinessPage ? 'تحديث الخدمات' : undefined,
        onAction: onEditBusinessPage,
      });
    }

    if (pc && pc.offers_count === 0) {
      recs.push({
        title: 'نشر عروض مناسبة',
        detail: 'لا توجد عروض نشطة حالياً للمنشأة؛ إضافة عرض موسمي أو باقة صيانة يجذب اهتمام الجمهور.',
        actionLabel: 'إدارة المنتجات والعروض',
        onAction: () => onNavigateTab('products'),
      });
    }

    if (Number(curr.qualified_views_window || 0) < 15) {
      recs.push({
        title: 'تحسين الحضور الإعلاني والوصول',
        detail: `عدد المشاهدات المؤهلة خلال آخر ${data.settings?.views_window_days ?? 30} يوماً هو ${curr.qualified_views_window || 0}؛ يمكنك تعزيز الظهور عبر المساحات الإعلانية المستقلة.`,
        actionLabel: 'باقات الإعلانات',
        onAction: () => onNavigateTab('ads'),
      });
    }

    return { causes, recs };
  }, [data, onEditBusinessPage, onNavigateTab]);

  if (loading) {
    return (
      <div className="py-10 space-y-4">
        <div className="h-24 rounded-2xl bg-[#16181C] animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-[#16181C] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="py-10 text-center bg-[#16181C] border border-[#2F3336] rounded-2xl p-6 space-y-3">
        <AlertCircle size={28} className="mx-auto text-rose-400" />
        <p className="text-sm font-black text-white">تعذر تحميل لوحة المنافسين</p>
        <p className="text-xs text-[#71767B]">{errorMsg}</p>
        <button
          type="button"
          onClick={() => void loadInsights()}
          className="px-4 py-1.5 rounded-full bg-[#E5B800] text-black text-xs font-black"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }

  if (!data?.ok) {
    return (
      <div className="py-8 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#2F3336]/60">
          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white flex items-center justify-center shrink-0"
          >
            <ArrowRight size={17} />
          </button>
          <div>
            <h2 className="text-base font-black text-white">أدائي والمنافسون</h2>
            <p className="text-[11px] text-[#71767B]">تحليل الترتيب والمنافسة في الأدلة التخصصية</p>
          </div>
        </div>
        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-6 text-center space-y-2">
          <Trophy size={28} className="mx-auto text-[#E5B800]" />
          <p className="text-sm font-black text-white">هذه المنشأة غير مصنفة ضمن دليل المصانع أو الورش حالياً</p>
          <p className="text-xs text-[#71767B]">
            لتفعيل مؤشرات المنافسة، تأكد من ربط المنشأة بتصنيف مصانع أو ورش من إعدادات التصنيف أو التواصل مع الإدارة.
          </p>
        </div>
      </div>
    );
  }

  const mode = data.directory_mode || 'factories';
  const curr = data.current || {};
  const prev = data.previous || null;
  const week = data.last_week || null;
  const month = data.last_month || null;
  const viewsDays = data.settings?.views_window_days ?? 30;
  const growthDays = data.settings?.growth_window_days ?? 7;

  const deltaPrev = formatDelta(curr.rank_quality, prev?.rank_quality);
  const deltaWeek = formatDelta(curr.rank_quality, week?.rank_quality);
  const deltaMonth = formatDelta(curr.rank_quality, month?.rank_quality);

  const ModeIcon = mode === 'banks' ? Landmark : mode === 'education' ? GraduationCap : mode === 'auto-services' ? Cog : mode === 'factories' ? Factory : mode === 'transport' ? Truck : mode === 'restaurants' ? Utensils : mode === 'universities' ? GraduationCap : mode === 'schools' ? School : mode === 'hospitals' ? Hospital : Wrench;
  const dirRoute = mode === 'banks' ? '/banks' : mode === 'education' ? '/education' : mode === 'auto-services' ? '/auto-services' : mode === 'factories' ? '/factories' : mode === 'transport' ? '/transport' : mode === 'restaurants' ? '/restaurants' : mode === 'universities' ? '/universities' : mode === 'schools' ? '/schools' : mode === 'hospitals' ? '/hospitals' : '/workshops';
  const modeLabel = mode === 'banks' ? 'دليل البنوك' : mode === 'education' ? 'دليل التعليم' : mode === 'auto-services' ? 'دليل السيارات وخدماتها' : mode === 'factories' ? 'دليل المصانع' : mode === 'transport' ? 'دليل النقل' : mode === 'restaurants' ? 'دليل المطاعم' : mode === 'universities' ? 'دليل الجامعات' : mode === 'schools' ? 'دليل المدارس' : mode === 'hospitals' ? 'دليل المستشفيات' : 'دليل الورش';

  return (
    <div className="py-4 space-y-5">
      {/* الترويسة */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#2F3336]/60 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white flex items-center justify-center shrink-0 transition"
          >
            <ArrowRight size={17} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] sm:text-base font-black text-white truncate">أدائي والمنافسون</h2>
              <span className="px-2 py-0.5 rounded-full bg-[#E5B800]/15 text-[#E5B800] text-[10px] font-black inline-flex items-center gap-1">
                <ModeIcon size={11} />
                {modeLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#71767B] truncate">
              التخصص: <span className="text-[#E7E9EA] font-bold">{data.category?.name || 'غير محدد'}</span> • إجمالي المنافسين بالتخصص:{' '}
              <span className="text-white font-bold">{curr.total_in_category ?? 0}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadInsights()}
            className="px-3 py-1.5 rounded-full bg-[#16181C] border border-[#2F3336] text-xs font-bold text-[#E7E9EA] hover:bg-[#1F2429] inline-flex items-center gap-1"
          >
            <RefreshCw size={12} /> تحديث
          </button>
          <button
            type="button"
            onClick={() => navigate(dirRoute)}
            className="px-3 py-1.5 rounded-full bg-[#E5B800] text-black text-xs font-black inline-flex items-center gap-1"
          >
            <ExternalLink size={12} />
            عرض الدليل
          </button>
        </div>
      </div>

      {/* مؤشرات المراكز والأداء الحقيقية */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#71767B]">
            <span>المركز في الجودة</span>
            <Trophy size={14} className="text-[#E5B800]" />
          </div>
          <p className="text-xl font-black text-white tabular-nums">
            {curr.rank_quality ? `#${curr.rank_quality}` : 'غير مصنّف بعد'}
          </p>
          <p className="text-[10.5px] text-[#71767B]">
            {deltaPrev ? (
              <span className={deltaPrev.dir === 'up' ? 'text-emerald-400 font-bold' : deltaPrev.dir === 'down' ? 'text-rose-400 font-bold' : 'text-zinc-300'}>
                {deltaPrev.label} (عن اللقطة السابقة)
              </span>
            ) : (
              'لا توجد لقطة سابقة للمقارنة بعد'
            )}
          </p>
        </div>

        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#71767B]">
            <span>متوسط التقييم</span>
            <Star size={14} className="text-[#E5B800]" />
          </div>
          <p className="text-xl font-black text-white tabular-nums">
            {(curr.reviews_count || 0) > 0 ? Number(curr.avg_rating || 0).toFixed(1) : 'بدون تقييم'}
          </p>
          <p className="text-[10.5px] text-[#71767B] tabular-nums">
            {curr.reviews_count || 0} تقييم حقيقي • المركز بالنمو: {curr.rank_growth ? `#${curr.rank_growth}` : 'غير متاح'} ({growthDays}ي)
          </p>
        </div>

        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#71767B]">
            <span>مشاهدات الصفحة ({viewsDays}ي)</span>
            <Eye size={14} className="text-sky-400" />
          </div>
          <p className="text-xl font-black text-white tabular-nums">
            {(curr.qualified_views_window || 0).toLocaleString('en-US')}
          </p>
          <p className="text-[10.5px] text-[#71767B] tabular-nums">
            المركز بالمشاهدة: {curr.rank_views ? `#${curr.rank_views}` : 'لا مشاهدات كافية'} • المنتجات: {data.product_views_window ?? 0}
          </p>
        </div>

        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#71767B]">
            <span>تفاعل التواصل ({viewsDays}ي)</span>
            <MessageCircle size={14} className="text-emerald-400" />
          </div>
          <p className="text-xl font-black text-white tabular-nums">
            {(data.contact_clicks?.total ?? curr.engagements_window ?? 0).toLocaleString('en-US')}
          </p>
          <p className="text-[10.5px] text-[#71767B] truncate">
            واتساب {data.contact_clicks?.whatsapp ?? 0} • اتصال {data.contact_clicks?.phone ?? 0} • رسائل {data.contact_clicks?.dm ?? 0}
          </p>
        </div>
      </div>

      {/* مقارنة السجل التاريخي الحقيقي (اليوم / الأسبوع الماضي / الشهر الماضي) */}
      <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History size={16} className="text-[#E5B800]" />
            <h3 className="text-sm font-black text-white">السجل التاريخي للمنافسة</h3>
          </div>
          <span className="text-[10px] text-[#71767B]">بيانات لقطات محفوظة فعلياً فقط</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-black/50 border border-[#2F3336] p-3 space-y-1">
            <p className="text-[11px] text-[#71767B]">ترتيب اليوم ({curr.snapshot_date || 'اليوم'})</p>
            <p className="text-base font-black text-white">
              {curr.rank_quality ? `المركز #${curr.rank_quality}` : 'غير مصنّف'}
            </p>
            <p className="text-[10.5px] text-[#71767B]">
              تقييم {Number(curr.avg_rating || 0).toFixed(1)} ({curr.reviews_count || 0}) • {curr.qualified_views_window || 0} مشاهدة
            </p>
          </div>

          <div className="rounded-xl bg-black/50 border border-[#2F3336] p-3 space-y-1">
            <p className="text-[11px] text-[#71767B]">الأسبوع الماضي</p>
            {week ? (
              <>
                <p className="text-base font-black text-white">
                  {week.rank_quality ? `المركز #${week.rank_quality}` : 'غير مصنّف'}
                </p>
                <p className="text-[10.5px] text-[#71767B]">
                  {deltaWeek ? deltaWeek.label : 'بدون مقارنة'} • ({week.snapshot_date})
                </p>
              </>
            ) : (
              <p className="text-xs text-[#71767B] pt-1">السجل التاريخي غير متاح للأسبوع الماضي بعد</p>
            )}
          </div>

          <div className="rounded-xl bg-black/50 border border-[#2F3336] p-3 space-y-1">
            <p className="text-[11px] text-[#71767B]">الشهر الماضي</p>
            {month ? (
              <>
                <p className="text-base font-black text-white">
                  {month.rank_quality ? `المركز #${month.rank_quality}` : 'غير مصنّف'}
                </p>
                <p className="text-[10.5px] text-[#71767B]">
                  {deltaMonth ? deltaMonth.label : 'بدون مقارنة'} • ({month.snapshot_date})
                </p>
              </>
            ) : (
              <p className="text-xs text-[#71767B] pt-1">السجل التاريخي غير متاح للشهر الماضي بعد</p>
            )}
          </div>
        </div>

        {/* تطور التقييم عبر الزمن */}
        {data.rating_timeline && data.rating_timeline.length > 0 && (
          <div className="pt-2 border-t border-[#2F3336]/70 space-y-2">
            <p className="text-xs font-bold text-[#E7E9EA] flex items-center gap-1.5">
              <BarChart3 size={13} className="text-[#E5B800]" />
              تطور متوسط التقييم عبر الأشهر (من التقييمات الحقيقية)
            </p>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {data.rating_timeline.map((pt) => (
                <div key={pt.period} className="px-3 py-2 rounded-xl bg-black/60 border border-[#2F3336] shrink-0 text-center">
                  <p className="text-[10px] text-[#71767B]">{pt.period}</p>
                  <p className="text-sm font-black text-[#E5B800]">{Number(pt.avg_rating).toFixed(1)} ★</p>
                  <p className="text-[10px] text-zinc-400">({pt.count} تقييم)</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* المنافسون في نفس التخصص (بيانات عامة فقط + روابط الصفحات) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <TrendingUp size={15} className="text-[#E5B800]" />
              منشآت متقدمة عليك في التخصص
            </h3>
            <span className="text-[10px] text-[#71767B]">بيانات عامة فقط</span>
          </div>

          {!data.competitors_ahead || data.competitors_ahead.length === 0 ? (
            <p className="text-xs text-[#71767B] py-4 text-center">
              {curr.rank_quality === 1
                ? 'أنت حالياً في المركز الأول ضمن تخصصك!'
                : 'لا توجد منشآت متقدمة مسجلة في هذا التخصص حالياً.'}
            </p>
          ) : (
            <div className="space-y-2">
              {data.competitors_ahead.map((comp) => (
                <div
                  key={comp.id}
                  onClick={() => navigate(`/business-page/${comp.id}`)}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-black/50 border border-[#2F3336] hover:border-[#E5B800]/60 cursor-pointer transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#E5B800] text-black text-xs font-black flex items-center justify-center shrink-0">
                      #{comp.rank_quality}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-xs font-black text-white truncate">{comp.name}</p>
                        {comp.is_verified && <VerifiedBadge type={(comp.badge_type as any) || 'blue'} size={11} />}
                      </div>
                      <p className="text-[10.5px] text-[#71767B] truncate">
                        {comp.city || 'اليمن'} • ★ {Number(comp.avg_rating || 0).toFixed(1)} ({comp.reviews_count || 0}) • {comp.qualified_views_window || 0} مشاهدة
                      </p>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-[#E5B800] shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Users size={15} className="text-sky-400" />
              منشآت قريبة من مركزك
            </h3>
            <span className="text-[10px] text-[#71767B]">في التخصص نفسه</span>
          </div>

          {!data.competitors_nearby || data.competitors_nearby.length === 0 ? (
            <p className="text-xs text-[#71767B] py-4 text-center">لا توجد منشآت مصنفة تلي مركزك حالياً.</p>
          ) : (
            <div className="space-y-2">
              {data.competitors_nearby.map((comp) => (
                <div
                  key={comp.id}
                  onClick={() => navigate(`/business-page/${comp.id}`)}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-black/50 border border-[#2F3336] hover:border-sky-400/60 cursor-pointer transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-zinc-800 text-white text-xs font-black flex items-center justify-center shrink-0">
                      #{comp.rank_quality}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-xs font-black text-white truncate">{comp.name}</p>
                        {comp.is_verified && <VerifiedBadge type={(comp.badge_type as any) || 'blue'} size={11} />}
                      </div>
                      <p className="text-[10.5px] text-[#71767B] truncate">
                        {comp.city || 'اليمن'} • ★ {Number(comp.avg_rating || 0).toFixed(1)} ({comp.reviews_count || 0}) • {comp.qualified_views_window || 0} مشاهدة
                      </p>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-sky-400 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ذكاء المنافسة والتوصيات العملية */}
      <div className="bg-[#16181C] border border-[#2F3336] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Lightbulb size={16} className="text-[#E5B800]" />
            تحليل الأداء والتوصيات العملية
          </h3>
          <span className="text-[10px] text-[#71767B]">مبنية على بياناتك المثبتة فقط</span>
        </div>

        {diagnosisAndRecommendations.causes.length > 0 && (
          <div className="rounded-xl bg-rose-950/30 border border-rose-500/30 p-3 space-y-1">
            <p className="text-xs font-black text-rose-300 flex items-center gap-1.5">
              <TrendingDown size={13} />
              مؤشرات تغيرت بالتزامن مع تراجع الترتيب:
            </p>
            {diagnosisAndRecommendations.causes.map((c, idx) => (
              <p key={idx} className="text-[11px] text-rose-100/90">• {c}</p>
            ))}
          </div>
        )}

        {diagnosisAndRecommendations.recs.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-400 py-2">
            <CheckCircle2 size={16} />
            <span>ملف المنشأة مكتمل ومؤشراتك الأساسية نشطة. استمر في متابعة تقييمات العملاء وتحديث عروضك.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {diagnosisAndRecommendations.recs.map((rec, idx) => (
              <div key={idx} className="rounded-xl bg-black/50 border border-[#2F3336] p-3 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <p className="text-xs font-black text-[#E5B800] flex items-center gap-1">
                    <Sparkles size={12} />
                    {rec.title}
                  </p>
                  <p className="text-[11px] text-[#E7E9EA]/85 leading-relaxed">{rec.detail}</p>
                </div>
                {rec.actionLabel && rec.onAction && (
                  <button
                    type="button"
                    onClick={rec.onAction}
                    className="self-start px-3 py-1 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-white text-[11px] font-bold transition"
                  >
                    {rec.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
