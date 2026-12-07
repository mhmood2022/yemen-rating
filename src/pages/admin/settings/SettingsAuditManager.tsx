import React, { useEffect, useMemo, useState } from 'react';
import {
  Settings, History, RefreshCw, Download, Search,
  Save, ShieldCheck, CheckCircle2, AlertTriangle
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';

interface UnifiedAuditRow {
  id: string;
  actor: string;
  action: string;
  source: string;
  target: string;
  details: string;
  createdAt: string;
}

interface PlatformGeneralConfig {
  site_name: string;
  support_phone: string;
  support_email: string;
  maintenance_mode: boolean;
  allow_new_registrations: boolean;
  require_business_approval: boolean;
  require_ad_approval: boolean;
}

const DEFAULT_CONFIG: PlatformGeneralConfig = {
  site_name: 'يمن ريتنج - Yemen Rating',
  support_phone: '',
  support_email: '',
  maintenance_mode: false,
  allow_new_registrations: true,
  require_business_approval: true,
  require_ad_approval: true,
};

const CONFIG_KEY = 'platform_general_config';

export const SettingsAuditManager: React.FC = () => {
  const [tab, setTab] = useState<'logs' | 'settings'>('logs');
  const [logs, setLogs] = useState<UnifiedAuditRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [search, setSearch] = useState('');

  const [config, setConfig] = useState<PlatformGeneralConfig>(DEFAULT_CONFIG);
  const [loadingCfg, setLoadingCfg] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadLogs = async () => {
    setLoadingLogs(true);
    try {
      const [modRes, adRes, tabRes] = await Promise.allSettled([
        supabase.from('admin_moderation_logs').select('id, actor_name, action_type, target_type, target_name, reason, created_at').order('created_at', { ascending: false }).limit(150),
        supabase.from('ad_pricing_audit_logs').select('id, admin_name, target_table, target_id, action, created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('community_tabs_audit_logs').select('id, actor_name, action, target_name, created_at').order('created_at', { ascending: false }).limit(100),
      ]);

      const mod = modRes.status === 'fulfilled' && !modRes.value.error ? (modRes.value.data || []) : [];
      const ad = adRes.status === 'fulfilled' && !adRes.value.error ? (adRes.value.data || []) : [];
      const tb = tabRes.status === 'fulfilled' && !tabRes.value.error ? (tabRes.value.data || []) : [];

      const merged: UnifiedAuditRow[] = [
        ...mod.map((x: any) => ({
          id: `mod-${x.id}`,
          actor: x.actor_name || 'مشرف',
          action: x.action_type || 'إجراء',
          source: 'الرقابة والحسابات',
          target: x.target_name || x.target_type || '—',
          details: x.reason || '—',
          createdAt: x.created_at,
        })),
        ...ad.map((x: any) => ({
          id: `ad-${x.id}`,
          actor: x.admin_name || 'مشرف',
          action: x.action || 'تعديل تسعير',
          source: 'تسعير الإعلانات',
          target: `${x.target_table || ''} (${x.target_id || ''})`,
          details: 'تعديل في باقات/أسعار الإعلانات',
          createdAt: x.created_at,
        })),
        ...tb.map((x: any) => ({
          id: `tab-${x.id}`,
          actor: x.actor_name || 'مشرف',
          action: x.action || 'إجراء',
          source: 'تبويبات المجتمع',
          target: x.target_name || '—',
          details: 'تحديث صلاحيات/تبويبات المجتمع',
          createdAt: x.created_at,
        })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      setLogs(merged);
    } finally {
      setLoadingLogs(false);
    }
  };

  const loadConfig = async () => {
    setLoadingCfg(true);
    try {
      const { data } = await supabase.from('platform_settings').select('value').eq('key', CONFIG_KEY).maybeSingle();
      if (data?.value && typeof data.value === 'object') {
        setConfig({ ...DEFAULT_CONFIG, ...(data.value as Partial<PlatformGeneralConfig>) });
      }
    } finally {
      setLoadingCfg(false);
    }
  };

  useEffect(() => {
    loadLogs();
    loadConfig();
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const { error } = await supabase
        .from('platform_settings')
        .upsert({ key: CONFIG_KEY, value: config, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw error;
      setMsg({ type: 'ok', text: 'تم حفظ إعدادات المنصة في قاعدة البيانات بنجاح.' });
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'تعذر حفظ الإعدادات' });
    } finally {
      setSaving(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => `${l.actor} ${l.action} ${l.source} ${l.target} ${l.details}`.toLowerCase().includes(q));
  }, [logs, search]);

  const exportCsv = () => {
    const header = ['المشرف', 'القسم', 'الإجراء', 'الهدف', 'التفاصيل', 'التاريخ'];
    const lines = filteredLogs.map((l) => [l.actor, l.source, l.action, l.target, l.details, new Date(l.createdAt).toLocaleString('ar-YE')].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yemen-rating-audit-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div dir="rtl" className="space-y-5 font-['Cairo',sans-serif] max-w-full overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2F3336]">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFC500]/10 border border-[#FFC500]/30 flex items-center justify-center text-[#FFC500] shrink-0">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-white">السجل الرقابي وإعدادات المنصة</h1>
            <p className="text-xs text-[#9CA3AF]">سجلات فعلية من Supabase وإعدادات محفوظة في جدول platform_settings</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setTab('logs')} className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${tab === 'logs' ? 'bg-[#FFC500] text-black' : 'bg-[#0B0F17] border border-[#2F3336] text-gray-300'}`}>
            <History size={14} /> السجل ({logs.length})
          </button>
          <button onClick={() => setTab('settings')} className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${tab === 'settings' ? 'bg-[#FFC500] text-black' : 'bg-[#0B0F17] border border-[#2F3336] text-gray-300'}`}>
            <Settings size={14} /> الإعدادات
          </button>
        </div>
      </div>

      {tab === 'logs' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search size={15} className="absolute right-3 top-3 text-[#9CA3AF]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث في السجل الرقابي..." className="w-full bg-[#0B0F17] border border-[#2F3336] rounded-xl pr-9 pl-3 py-2 text-xs text-white focus:border-[#FFC500]" />
            </div>
            <div className="flex gap-2">
              <button onClick={loadLogs} className="px-3 py-2 rounded-xl bg-[#0B0F17] border border-[#2F3336] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer">
                <RefreshCw size={14} className={loadingLogs ? 'animate-spin' : ''} /> تحديث
              </button>
              <button onClick={exportCsv} disabled={filteredLogs.length === 0} className="px-3 py-2 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
                <Download size={14} /> CSV
              </button>
            </div>
          </div>

          {loadingLogs ? (
            <div className="py-12 text-center text-xs text-[#9CA3AF]">جارٍ تحميل السجل من القاعدة...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#9CA3AF] bg-[#0B0F17] rounded-2xl border border-[#2F3336]">لا توجد سجلات مطابقة.</div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {filteredLogs.map((l) => (
                  <div key={l.id} className="p-3.5 rounded-2xl bg-[#0B0F17] border border-[#2F3336] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#FFC500]">{l.action}</span>
                      <span className="text-[10px] text-[#9CA3AF]">{new Date(l.createdAt).toLocaleString('ar-YE')}</span>
                    </div>
                    <div className="text-white font-semibold">{l.target}</div>
                    <div className="text-[11px] text-[#9CA3AF]">{l.details}</div>
                    <div className="text-[10px] text-gray-500">المشرف: {l.actor} • {l.source}</div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block bg-[#0B0F17] border border-[#2F3336] rounded-2xl overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-black text-[#9CA3AF] border-b border-[#2F3336]">
                    <tr>
                      <th className="py-3 px-4">المشرف</th>
                      <th className="py-3 px-4">القسم</th>
                      <th className="py-3 px-4">الإجراء</th>
                      <th className="py-3 px-4">الهدف</th>
                      <th className="py-3 px-4">التفاصيل</th>
                      <th className="py-3 px-4">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2F3336] text-white">
                    {filteredLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-black/50">
                        <td className="py-3 px-4 font-bold">{l.actor}</td>
                        <td className="py-3 px-4 text-[#9CA3AF]">{l.source}</td>
                        <td className="py-3 px-4 text-[#FFC500] font-bold">{l.action}</td>
                        <td className="py-3 px-4">{l.target}</td>
                        <td className="py-3 px-4 text-[#9CA3AF]">{l.details}</td>
                        <td className="py-3 px-4 text-[11px] text-[#9CA3AF]">{new Date(l.createdAt).toLocaleString('ar-YE')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        <form onSubmit={saveConfig} className="bg-[#0B0F17] border border-[#2F3336] rounded-2xl p-4 sm:p-6 space-y-4 max-w-2xl">
          {msg && (
            <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}>
              {msg.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <span>{msg.text}</span>
            </div>
          )}
          {loadingCfg ? (
            <div className="text-xs text-[#9CA3AF]">جارٍ تحميل الإعدادات...</div>
          ) : (
            <>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">اسم المنصة</label>
                <input value={config.site_name} onChange={(e) => setConfig({ ...config, site_name: e.target.value })} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white focus:border-[#FFC500]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">بريد الدعم</label>
                  <input dir="ltr" value={config.support_email} onChange={(e) => setConfig({ ...config, support_email: e.target.value })} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white focus:border-[#FFC500]" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">هاتف الدعم</label>
                  <input dir="ltr" value={config.support_phone} onChange={(e) => setConfig({ ...config, support_phone: e.target.value })} className="w-full bg-black border border-[#2F3336] rounded-xl px-3 py-2 text-xs text-white focus:border-[#FFC500]" />
                </div>
              </div>
              <div className="space-y-2.5 pt-2">
                {([
                  ['allow_new_registrations', 'السماح بتسجيل حسابات جديدة'],
                  ['require_business_approval', 'مراجعة طلبات المنشآت قبل الاعتماد'],
                  ['require_ad_approval', 'مراجعة الإعلانات قبل النشر'],
                  ['maintenance_mode', 'تفعيل وضع الصيانة'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-black border border-[#2F3336] text-xs text-white cursor-pointer">
                    <span>{label}</span>
                    <input type="checkbox" checked={config[key]} onChange={(e) => setConfig({ ...config, [key]: e.target.checked })} className="accent-[#FFC500] w-4 h-4" />
                  </label>
                ))}
              </div>
              <button type="submit" disabled={saving} className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#FFC500] text-black text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer">
                <Save size={15} /> {saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات في قاعدة البيانات'}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
};

export default SettingsAuditManager;
