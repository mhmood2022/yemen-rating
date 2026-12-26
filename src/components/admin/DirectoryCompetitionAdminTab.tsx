import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Factory,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Trophy,
  Truck,
  Utensils,
  Wrench, GraduationCap, School, Hospital, Landmark, Stethoscope, Cog } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface RankingSetting {
  mode: 'factories' | 'workshops' | 'transport' | 'restaurants' | 'universities' | 'schools' | 'hospitals' | 'banks' | 'education' | 'auto-services';
  min_reviews_for_rank: number;
  views_window_days: number;
  growth_window_days: number;
  show_unqualified_in_list: boolean;
  updated_at?: string;
}

const ROLE_OPTIONS = [
  { value: '', label: 'تلقائي (حسب التصنيف)' },
  { value: 'factory', label: 'مصنع (دليل المصانع)' },
  { value: 'workshop', label: 'ورشة (دليل الورش)' },
  { value: 'transport', label: 'نقل وشحن (دليل النقل)' },
  { value: 'restaurant', label: 'مطعم / كافيه (دليل المطاعم)' },
  { value: 'university', label: 'جامعة / كلية (دليل الجامعات)' },
  { value: 'school', label: 'مدرسة (دليل المدارس)' },
  { value: 'hospital', label: 'طبي / صيدلية / مختبر (الدليل الطبي)' },
  { value: 'bank', label: 'بنك / صرافة / محفظة (دليل البنوك)' },
  { value: 'education', label: 'تعليم / معهد / جامعة (دليل التعليم)' },
  { value: 'auto', label: 'معرض / قطع غيار / بنشر / ورشة سيارات' },
  { value: 'service', label: 'خدمات فنية (دليل الورش)' },
  { value: 'distributor', label: 'موزع / وكيل (مستبعد من المصانع)' },
  { value: 'retail', label: 'تجارة / تجزئة (مستبعد من المصانع)' },
  { value: 'general', label: 'منشأة عامة' },
];

export const DirectoryCompetitionAdminTab: React.FC = () => {
  const [settings, setSettings] = useState<RankingSetting[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [snapshotStats, setSnapshotStats] = useState<{ mode: string; count: number; qualified: number; date: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMode, setSavingMode] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'factories' | 'workshops' | 'transport' | 'restaurants' | 'universities' | 'schools' | 'hospitals' | 'banks' | 'education' | 'auto-services' | 'incomplete'>('all');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, bizRes, catRes, snapRes] = await Promise.all([
        supabase.from('directory_ranking_settings').select('*').order('mode'),
        supabase
          .from('businesses')
          .select('id, name, category_id, directory_role, city, logo_url, cover_url, rating, review_count, is_verified, is_active, is_hidden, status')
          .order('created_at', { ascending: false })
          .limit(300),
        supabase.from('categories').select('id, name, slug').order('name'),
        supabase
          .from('directory_rank_snapshots')
          .select('directory_mode, is_qualified, snapshot_date')
          .order('snapshot_date', { ascending: false })
          .limit(500),
      ]);

      setSettings((setRes.data as RankingSetting[]) || []);
      setBusinesses(bizRes.data || []);
      setCategories(catRes.data || []);

      const snaps = snapRes.data || [];
      const latestDate = snaps[0]?.snapshot_date || '';
      const grouped = ['factories', 'workshops', 'transport', 'restaurants', 'banks', 'education', 'hospitals', 'auto-services'].map((m) => {
        const rows = snaps.filter((s: any) => s.directory_mode === m && s.snapshot_date === latestDate);
        return {
          mode: m,
          count: rows.length,
          qualified: rows.filter((r: any) => r.is_qualified).length,
          date: latestDate,
        };
      });
      setSnapshotStats(grouped);
    } catch (err: any) {
      showMsg('err', err?.message || 'تعذر تحميل إعدادات المنافسة');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const handleSaveSetting = async (row: RankingSetting) => {
    setSavingMode(row.mode);
    try {
      const { error } = await supabase
        .from('directory_ranking_settings')
        .update({
          min_reviews_for_rank: Math.max(1, Number(row.min_reviews_for_rank) || 1),
          views_window_days: Math.max(1, Number(row.views_window_days) || 30),
          growth_window_days: Math.max(1, Number(row.growth_window_days) || 7),
          show_unqualified_in_list: Boolean(row.show_unqualified_in_list),
          updated_at: new Date().toISOString(),
        })
        .eq('mode', row.mode);
      if (error) throw error;

      await supabase.rpc('capture_directory_rank_snapshots', { p_date: null, p_force: true });
      const modeAr = row.mode === 'factories' ? 'دليل المصانع' : row.mode === 'transport' ? 'دليل النقل' : row.mode === 'restaurants' ? 'دليل المطاعم' : row.mode === 'universities' ? 'دليل الجامعات' : row.mode === 'schools' ? 'دليل المدارس' : row.mode === 'hospitals' ? 'دليل المستشفيات' : 'دليل الورش';
      showMsg('ok', `تم حفظ معايير ${modeAr} وتحديث اللقطات.`);
      await loadAll();
    } catch (err: any) {
      showMsg('err', err?.message || 'تعذر حفظ المعايير');
    } finally {
      setSavingMode(null);
    }
  };

  const handleCaptureNow = async () => {
    setCapturing(true);
    try {
      const { data, error } = await supabase.rpc('capture_directory_rank_snapshots', { p_date: null, p_force: true });
      if (error) throw error;
      showMsg('ok', `تم تحديث لقطة المنافسة لليوم (${data ?? 0} سجل).`);
      await loadAll();
    } catch (err: any) {
      showMsg('err', err?.message || 'تعذر تحديث اللقطة');
    } finally {
      setCapturing(false);
    }
  };

  const handleRoleChange = async (bizId: string, role: string) => {
    try {
      const { error } = await supabase
        .from('businesses')
        .update({ directory_role: role || null, updated_at: new Date().toISOString() })
        .eq('id', bizId);
      if (error) throw error;
      setBusinesses((prev) => prev.map((b) => (b.id === bizId ? { ...b, directory_role: role || null } : b)));
      showMsg('ok', 'تم تحديث ربط المنشأة بالدليل');
    } catch (err: any) {
      showMsg('err', err?.message || 'تعذر التحديث');
    }
  };

  const handleToggleVisibility = async (biz: any) => {
    const nextHidden = !biz.is_hidden;
    try {
      const { error } = await supabase
        .from('businesses')
        .update({
          is_hidden: nextHidden,
          status: nextHidden ? 'hidden' : 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', biz.id);
      if (error) throw error;
      setBusinesses((prev) =>
        prev.map((b) => (b.id === biz.id ? { ...b, is_hidden: nextHidden, status: nextHidden ? 'hidden' : 'active' } : b))
      );
      showMsg('ok', nextHidden ? 'تم إخفاء المنشأة من الأدلة' : 'تم إظهار المنشأة في الأدلة');
    } catch (err: any) {
      showMsg('err', err?.message || 'تعذر تغيير الظهور');
    }
  };

  const filteredBusinesses = useMemo(() => {
    return businesses.filter((b) => {
      const cat = catMap.get(b.category_id);
      const slug = String(cat?.slug || '').toLowerCase();
      const role = String(b.directory_role || '').toLowerCase();

      if (filterMode === 'factories' && role !== 'factory' && !slug.startsWith('factories')) return false;
      if (filterMode === 'workshops' && !['workshop', 'service'].includes(role) && !slug.startsWith('workshops')) return false;
      if (filterMode === 'transport' && role !== 'transport' && !slug.startsWith('transport')) return false;
      if (filterMode === 'restaurants' && role !== 'restaurant' && !slug.startsWith('restaurants')) return false;
      if (filterMode === 'universities' && role !== 'university' && !slug.startsWith('universities')) return false;
      if (filterMode === 'schools' && role !== 'school' && !slug.startsWith('schools')) return false;
      if (filterMode === 'hospitals' && role !== 'hospital' && !slug.startsWith('hospitals') && !['clinics', 'pharmacies', 'laboratories'].includes(slug)) return false;
      if (filterMode === 'banks' && role !== 'bank' && !['banks', 'exchanges', 'wallets', 'insurance-offices'].includes(slug)) return false;
      if (filterMode === 'education' && !['education', 'university', 'school'].includes(role) && !['universities', 'schools', 'language-institutes', 'vocational-training', 'technical-training'].includes(slug)) return false;
      if (filterMode === 'auto-services' && role !== 'auto' && !['car-dealerships', 'car-parts', 'car-rental', 'oil-change', 'cat-my0uwnfm', 'car-mechanics', 'car-electrical'].includes(slug)) return false;
      if (filterMode === 'incomplete') {
        const incomplete = !b.logo_url || !b.city || !b.category_id || Number(b.review_count || 0) === 0;
        if (!incomplete) return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${b.name || ''} ${b.city || ''} ${cat?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [businesses, catMap, filterMode, search]);

  if (loading) {
    return <div className="py-12 text-center text-xs text-slate-400">جاري تحميل معايير المنافسة واللقطات...</div>;
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
          }`}
        >
          {toast.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* ملخص اللقطات اليومية */}
      <div className="bg-[#0B101D] border border-[#1B253A] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-black text-[#E5B800]">
            <Trophy size={16} />
            <span>سجل المنافسة التاريخي:</span>
          </div>
          {snapshotStats.map((st) => (
            <span key={st.mode} className="px-3 py-1 rounded-xl bg-[#070B13] border border-[#1E293B] text-xs text-slate-200">
              {st.mode === 'factories' ? 'المصانع' : st.mode === 'transport' ? 'النقل' : st.mode === 'restaurants' ? 'المطاعم' : st.mode === 'universities' ? 'الجامعات' : st.mode === 'schools' ? 'المدارس' : st.mode === 'hospitals' ? 'المستشفيات' : 'الورش'}: <strong className="text-white">{st.count}</strong> (مؤهل: {st.qualified})
              {st.date ? <span className="text-slate-400 text-[10px]"> • {st.date}</span> : null}
            </span>
          ))}
        </div>

        <button
          type="button"
          disabled={capturing}
          onClick={handleCaptureNow}
          className="px-4 py-2 rounded-xl bg-[#E5B800] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
        >
          {capturing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          <span>تحديث لقطة اليوم الآن</span>
        </button>
      </div>

      {/* إعدادات المعايير لكل دليل */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {settings.map((st) => {
          const IconComp = st.mode === 'factories' ? Factory : st.mode === 'transport' ? Truck : st.mode === 'restaurants' ? Utensils : st.mode === 'universities' ? GraduationCap : st.mode === 'schools' ? School : st.mode === 'hospitals' ? Stethoscope : st.mode === 'banks' ? Landmark : st.mode === 'education' ? GraduationCap : st.mode === 'auto-services' ? Cog : Wrench;
          const modeTitle = st.mode === 'factories' ? 'معايير دليل المصانع' : st.mode === 'transport' ? 'معايير دليل النقل' : st.mode === 'restaurants' ? 'معايير دليل المطاعم' : st.mode === 'universities' ? 'معايير دليل الجامعات' : st.mode === 'schools' ? 'معايير دليل المدارس' : st.mode === 'hospitals' ? 'معايير الدليل الطبي' : st.mode === 'banks' ? 'معايير دليل البنوك والصرافة' : st.mode === 'education' ? 'معايير دليل التعليم' : st.mode === 'auto-services' ? 'معايير دليل السيارات وخدماتها' : 'معايير دليل الورش والخدمات';
          return (
            <div key={st.mode} className="bg-[#0B101D] border border-[#1B253A] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#1B253A] pb-2.5">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <IconComp size={16} className="text-[#E5B800]" />
                  <span>{modeTitle}</span>
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">الحد الأدنى للتقييمات</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={st.min_reviews_for_rank}
                    onChange={(e) =>
                      setSettings((prev) =>
                        prev.map((x) => (x.mode === st.mode ? { ...x, min_reviews_for_rank: Number(e.target.value) } : x))
                      )
                    }
                    className="w-full h-10 bg-[#050811] border border-[#1E293B] rounded-xl px-3 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">فترة المشاهدة (أيام)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={st.views_window_days}
                    onChange={(e) =>
                      setSettings((prev) =>
                        prev.map((x) => (x.mode === st.mode ? { ...x, views_window_days: Number(e.target.value) } : x))
                      )
                    }
                    className="w-full h-10 bg-[#050811] border border-[#1E293B] rounded-xl px-3 text-white text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">فترة النمو (أيام)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={st.growth_window_days}
                    onChange={(e) =>
                      setSettings((prev) =>
                        prev.map((x) => (x.mode === st.mode ? { ...x, growth_window_days: Number(e.target.value) } : x))
                      )
                    }
                    className="w-full h-10 bg-[#050811] border border-[#1E293B] rounded-xl px-3 text-white text-center font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={st.show_unqualified_in_list}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev.map((x) => (x.mode === st.mode ? { ...x, show_unqualified_in_list: e.target.checked } : x))
                    )
                  }
                  className="accent-[#E5B800]"
                />
                <span>إظهار المنشآت التي لم تستوفِ الحد الأدنى في ذيل الدليل بوسم توضيحي</span>
              </label>

              <button
                type="button"
                disabled={savingMode === st.mode}
                onClick={() => handleSaveSetting(st)}
                className="w-full h-10 rounded-xl bg-[#E5B800] text-black font-black text-xs flex items-center justify-center gap-1.5"
              >
                {savingMode === st.mode ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>حفظ المعايير وتحديث الترتيب</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* ربط المنشآت بالدليل ومتابعة البيانات الناقصة */}
      <div className="bg-[#0B101D] border border-[#1B253A] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Building2 size={16} className="text-[#E5B800]" />
            <span>ربط المنشآت بالدليل ومتابعة نقص البيانات ({filteredBusinesses.length})</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'factories', label: 'المصانع' },
              { id: 'workshops', label: 'الورش' },
              { id: 'transport', label: 'النقل' },
              { id: 'restaurants', label: 'المطاعم' },
              { id: 'universities', label: 'الجامعات' },
              { id: 'schools', label: 'المدارس' },
              { id: 'hospitals', label: 'الطبي' },
              { id: 'banks', label: 'البنوك' },
              { id: 'education', label: 'التعليم' },
              { id: 'auto-services', label: 'السيارات' },
              { id: 'incomplete', label: 'بيانات ناقصة' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as any)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold ${
                  filterMode === f.id ? 'bg-[#E5B800] text-black' : 'bg-[#070B13] border border-[#1E293B] text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المنشأة، المدينة، أو التصنيف..."
            className="w-full h-10 bg-[#050811] border border-[#1E293B] rounded-xl pr-9 pl-3 text-xs text-white outline-none"
          />
        </div>

        <div className="space-y-2 max-h-[460px] overflow-y-auto">
          {filteredBusinesses.map((biz) => {
            const cat = catMap.get(biz.category_id);
            const missing: string[] = [];
            if (!biz.logo_url) missing.push('شعار');
            if (!biz.city) missing.push('مدينة');
            if (!biz.category_id) missing.push('تصنيف');
            if (Number(biz.review_count || 0) === 0) missing.push('تقييمات');

            return (
              <div
                key={biz.id}
                className="p-3 rounded-xl bg-[#070B13] border border-[#1E293B] flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-white truncate">{biz.name}</span>
                    {biz.is_hidden && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">مخفية</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {cat?.name || 'بدون تصنيف'} • {biz.city || 'بدون مدينة'} • ★ {Number(biz.rating || 0).toFixed(1)} ({biz.review_count || 0})
                  </p>
                  {missing.length > 0 && (
                    <p className="text-[10px] text-amber-400 mt-0.5">نقص بيانات: {missing.join('، ')}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={biz.directory_role || ''}
                    onChange={(e) => handleRoleChange(biz.id, e.target.value)}
                    className="h-9 bg-[#050811] border border-[#1E293B] rounded-lg px-2 text-[11px] text-white outline-none"
                  >
                    {ROLE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleToggleVisibility(biz)}
                    title={biz.is_hidden ? 'إظهار في الدليل' : 'إخفاء من الدليل'}
                    className="w-9 h-9 rounded-lg bg-[#050811] border border-[#1E293B] text-slate-300 hover:text-white flex items-center justify-center"
                  >
                    {biz.is_hidden ? <EyeOff size={14} className="text-rose-400" /> : <Eye size={14} className="text-emerald-400" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
