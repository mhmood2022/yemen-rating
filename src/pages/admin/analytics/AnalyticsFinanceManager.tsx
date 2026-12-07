import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3, Wallet, RefreshCw, Download, Search,
  CheckCircle2, Clock, XCircle, Building2, Users, Megaphone
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';

type RangeKey = 'today' | 'week' | 'month' | 'all';
type StatusKey = 'all' | 'approved' | 'pending' | 'rejected';
type SourceKey = 'all' | 'payment_proofs' | 'ad_orders';

interface FinanceRow {
  id: string;
  source: 'payment_proofs' | 'ad_orders';
  sourceLabel: string;
  clientName: string;
  title: string;
  amount: number;
  currency: string;
  status: 'approved' | 'pending' | 'rejected';
  rawStatus: string;
  methodName: string;
  reference: string;
  createdAt: string;
}

const normalizeStatus = (raw: string): 'approved' | 'pending' | 'rejected' => {
  const s = String(raw || '').toLowerCase();
  if (['approved', 'active', 'settled', 'completed', 'paid'].includes(s)) return 'approved';
  if (['rejected', 'cancelled', 'failed', 'expired'].includes(s)) return 'rejected';
  return 'pending';
};

export const AnalyticsFinanceManager: React.FC = () => {
  const [rows, setRows] = useState<FinanceRow[]>([]);
  const [counts, setCounts] = useState({ users: 0, businesses: 0, verifiedBiz: 0, activeSubs: 0 });
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeKey>('month');
  const [statusFilter, setStatusFilter] = useState<StatusKey>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceKey>('all');
  const [search, setSearch] = useState('');

  const loadFinance = async () => {
    setLoading(true);
    try {
      const [proofsRes, ordersRes, usersRes, bizRes, vBizRes, subsRes] = await Promise.allSettled([
        supabase.from('payment_proofs').select('id, user_id, amount, currency, payment_method, reference_number, status, created_at').order('created_at', { ascending: false }).limit(500),
        supabase.from('ad_subscription_orders').select('id, user_id, ad_type, package_name_snapshot, currency, final_price, is_free_order, status, payment_method_name, payment_reference, created_at').order('created_at', { ascending: false }).limit(500),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('businesses').select('id', { count: 'exact', head: true }),
        supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('is_verified', true),
        supabase.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
      ]);

      const proofs = proofsRes.status === 'fulfilled' && !proofsRes.value.error ? (proofsRes.value.data || []) : [];
      const orders = ordersRes.status === 'fulfilled' && !ordersRes.value.error ? (ordersRes.value.data || []) : [];

      const userIds = Array.from(new Set([
        ...proofs.map((p: any) => p.user_id),
        ...orders.map((o: any) => o.user_id),
      ].filter(Boolean)));

      let profileMap = new Map<string, string>();
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name, username').in('id', userIds);
        (profs || []).forEach((p: any) => profileMap.set(p.id, p.full_name || p.username || 'مستخدم'));
      }

      const unified: FinanceRow[] = [
        ...proofs.map((p: any) => ({
          id: `proof-${p.id}`,
          source: 'payment_proofs' as const,
          sourceLabel: 'توثيق واشتراكات',
          clientName: profileMap.get(p.user_id) || 'مستخدم مسجل',
          title: 'إثبات دفع اشتراك / توثيق',
          amount: Number(p.amount || 0),
          currency: String(p.currency || 'YER').toUpperCase(),
          status: normalizeStatus(p.status),
          rawStatus: String(p.status || ''),
          methodName: p.payment_method || 'تحويل مالي',
          reference: p.reference_number || '—',
          createdAt: p.created_at,
        })),
        ...orders.map((o: any) => ({
          id: `ad-${o.id}`,
          source: 'ad_orders' as const,
          sourceLabel: 'إعلانات YR Ads',
          clientName: profileMap.get(o.user_id) || 'معلن',
          title: o.package_name_snapshot || o.ad_type || 'طلب إعلان',
          amount: o.is_free_order ? 0 : Number(o.final_price || 0),
          currency: String(o.currency || 'YER').toUpperCase(),
          status: normalizeStatus(o.status),
          rawStatus: String(o.status || ''),
          methodName: o.is_free_order ? 'مجاني' : (o.payment_method_name || 'دفع مباشر'),
          reference: o.payment_reference || '—',
          createdAt: o.created_at,
        })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      setRows(unified);
      setCounts({
        users: usersRes.status === 'fulfilled' ? Number(usersRes.value.count || 0) : 0,
        businesses: bizRes.status === 'fulfilled' ? Number(bizRes.value.count || 0) : 0,
        verifiedBiz: vBizRes.status === 'fulfilled' ? Number(vBizRes.value.count || 0) : 0,
        activeSubs: subsRes.status === 'fulfilled' ? Number(subsRes.value.count || 0) : 0,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadFinance(); }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    const minTs = range === 'today' ? now - 86400000 : range === 'week' ? now - 7 * 86400000 : range === 'month' ? now - 30 * 86400000 : 0;
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (minTs && new Date(r.createdAt).getTime() < minTs) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (q && !(`${r.clientName} ${r.title} ${r.reference} ${r.methodName}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [rows, range, statusFilter, sourceFilter, search]);

  const currencySummary = useMemo(() => {
    const map = new Map<string, { approved: number; pending: number; count: number }>();
    filtered.forEach((r) => {
      const cur = map.get(r.currency) || { approved: 0, pending: 0, count: 0 };
      cur.count += 1;
      if (r.status === 'approved') cur.approved += r.amount;
      if (r.status === 'pending') cur.pending += r.amount;
      map.set(r.currency, cur);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const exportCsv = () => {
    const header = ['المعرف', 'المصدر', 'العميل', 'الوصف', 'المبلغ', 'العملة', 'الحالة', 'الوسيلة', 'المرجع', 'التاريخ'];
    const lines = filtered.map((r) => [
      r.id, r.sourceLabel, r.clientName, r.title, r.amount, r.currency, r.rawStatus, r.methodName, r.reference,
      new Date(r.createdAt).toLocaleString('ar-YE')
    ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yemen-rating-finance-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div dir="rtl" className="space-y-5 font-['Cairo',sans-serif] max-w-full overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2F3336]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFC500]/10 border border-[#FFC500]/30 flex items-center justify-center text-[#FFC500] shrink-0">
            <BarChart3 size={22} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white">التقارير المالية الحقيقية</h1>
            <p className="text-xs text-[#9CA3AF]">بيانات فعلية من جداول المدفوعات والاشتراكات والإعلانات (بدون خلط العملات)</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={loadFinance} className="px-3 py-2 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> تحديث
          </button>
          <button onClick={exportCsv} disabled={filtered.length === 0} className="px-3.5 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
            <Download size={14} /> تصدير CSV
          </button>
        </div>
      </div>

      {/* مؤشرات المنصة الفعلية */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]"><span>المستخدمون</span><Users size={15} className="text-[#FFC500]" /></div>
          <div className="text-xl font-black text-white mt-1">{counts.users}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]"><span>المنشآت (موثقة)</span><Building2 size={15} className="text-[#FFC500]" /></div>
          <div className="text-xl font-black text-white mt-1">{counts.businesses} <span className="text-xs text-emerald-400">({counts.verifiedBiz})</span></div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]"><span>الاشتراكات النشطة</span><Wallet size={15} className="text-emerald-400" /></div>
          <div className="text-xl font-black text-white mt-1">{counts.activeSubs}</div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]"><span>العمليات المفلترة</span><Megaphone size={15} className="text-sky-400" /></div>
          <div className="text-xl font-black text-white mt-1">{filtered.length}</div>
        </div>
      </div>

      {/* الإيرادات مفصولة حسب العملة */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {currencySummary.length === 0 ? (
          <div className="sm:col-span-3 p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] text-xs text-[#9CA3AF]">
            لا توجد مبالغ مسجلة في هذه الفترة لعرض ملخص العملات.
          </div>
        ) : (
          currencySummary.map(([curr, val]) => (
            <div key={curr} className="p-4 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#FFC500]">عملة {curr}</span>
                <span className="text-[11px] text-[#9CA3AF]">{val.count} عملية</span>
              </div>
              <div className="text-lg font-black text-emerald-400">{val.approved.toLocaleString()} {curr} <span className="text-[10px] text-[#9CA3AF] font-normal">معتمد</span></div>
              <div className="text-xs text-amber-400">{val.pending.toLocaleString()} {curr} <span className="text-[10px] text-[#9CA3AF]">قيد المراجعة</span></div>
            </div>
          ))
        )}
      </div>

      {/* الفلاتر */}
      <div className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-3 space-y-3">
        <div className="relative">
          <Search size={15} className="absolute right-3 top-3 text-[#9CA3AF]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم العميل، المرجع، أو الوصف..."
            className="w-full bg-black border border-[#2F3336] rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:border-[#FFC500]"
          />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {([['today', 'اليوم'], ['week', 'أسبوع'], ['month', 'شهر'], ['all', 'الكل']] as const).map(([k, lbl]) => (
            <button key={k} onClick={() => setRange(k)} className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${range === k ? 'bg-[#FFC500] text-black' : 'bg-black border border-[#2F3336] text-gray-300'}`}>{lbl}</button>
          ))}
          <span className="w-px bg-[#2F3336] mx-1 hidden sm:block" />
          {([['all', 'كل المصادر'], ['payment_proofs', 'الاشتراكات'], ['ad_orders', 'الإعلانات']] as const).map(([k, lbl]) => (
            <button key={k} onClick={() => setSourceFilter(k)} className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${sourceFilter === k ? 'bg-white text-black' : 'bg-black border border-[#2F3336] text-gray-300'}`}>{lbl}</button>
          ))}
          <span className="w-px bg-[#2F3336] mx-1 hidden sm:block" />
          {([['all', 'كل الحالات'], ['approved', 'معتمد'], ['pending', 'معلق'], ['rejected', 'مرفوض']] as const).map(([k, lbl]) => (
            <button key={k} onClick={() => setStatusFilter(k)} className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${statusFilter === k ? 'bg-emerald-500 text-black' : 'bg-black border border-[#2F3336] text-gray-300'}`}>{lbl}</button>
          ))}
        </div>
      </div>

      {/* عرض النتائج: بطاقات للهاتف + جدول للشاشات الكبيرة */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF]">جارٍ جلب البيانات المالية من قاعدة البيانات...</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF] bg-[#0B0F17] rounded-2xl border border-[#2F3336]">لا توجد معاملات مالية مطابقة في قاعدة البيانات.</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {filtered.map((r) => (
              <div key={r.id} className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white truncate">{r.clientName}</span>
                  <span className="font-black text-[#FFC500] shrink-0">{r.amount.toLocaleString()} {r.currency}</span>
                </div>
                <div className="text-[11px] text-[#9CA3AF]">{r.sourceLabel} • {r.title}</div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-gray-400">{r.methodName} ({r.reference})</span>
                  <span className={r.status === 'approved' ? 'text-emerald-400 font-bold' : r.status === 'rejected' ? 'text-rose-400 font-bold' : 'text-amber-400 font-bold'}>{r.rawStatus}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block bg-[#0B0F17] border border-[#2F3336] rounded-2xl overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-black text-[#9CA3AF] border-b border-[#2F3336]">
                <tr>
                  <th className="py-3 px-4">العميل</th>
                  <th className="py-3 px-4">المصدر / الوصف</th>
                  <th className="py-3 px-4">الوسيلة والمرجع</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2F3336] text-white">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-black/50">
                    <td className="py-3 px-4 font-bold">{r.clientName}</td>
                    <td className="py-3 px-4"><div className="font-semibold">{r.title}</div><div className="text-[10px] text-[#9CA3AF]">{r.sourceLabel}</div></td>
                    <td className="py-3 px-4 text-[#9CA3AF]">{r.methodName} • <span className="font-mono">{r.reference}</span></td>
                    <td className="py-3 px-4 font-black text-[#FFC500]">{r.amount.toLocaleString()} {r.currency}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'approved' ? 'bg-emerald-500/15 text-emerald-400' : r.status === 'rejected' ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'}`}>
                        {r.status === 'approved' ? <CheckCircle2 size={11} /> : r.status === 'rejected' ? <XCircle size={11} /> : <Clock size={11} />}
                        {r.rawStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-[#9CA3AF]">{new Date(r.createdAt).toLocaleDateString('ar-YE')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default AnalyticsFinanceManager;
