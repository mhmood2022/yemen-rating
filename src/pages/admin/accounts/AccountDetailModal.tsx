import React, { useEffect, useState, useCallback } from 'react';
import { AccountDetailBundle, AccountSummaryRow } from '../../../types/adminAccountsPages';
import { fetchAccountDetailBundle } from '../../../services/accountsAdminService';
import { AccountKindPill, AccountStatusPill, BadgePill } from '../../../components/admin/accounts-pages/SharedAdminUI';
import { toArabicErrorMessage, useBackClose } from '../../../components/admin/accounts-pages/AndroidAdminKit';
import { AccountTabsPrimary } from './AccountTabsPrimary';
import { AccountTabsModeration } from './AccountTabsModeration';
import { X, RefreshCw, User, Activity, ShieldCheck, CreditCard, Megaphone, Flag, Headphones, History, KeyRound, Copy, Check } from 'lucide-react';
import { adminFetchUserRecoveryCode } from '../../../services/authRecoveryService';

interface Props {
  account: AccountSummaryRow;
  canEdit: boolean;
  canViewPrivate: boolean;
  onClose: () => void;
  onGlobalRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const TABS = [
  { id: 'info', label: 'أ. المعلومات الأساسية', icon: User },
  { id: 'activity', label: 'ب. النشاط والمجتمع', icon: Activity },
  { id: 'verification', label: 'ج. التوثيق والشارات', icon: ShieldCheck },
  { id: 'subscriptions', label: 'د. الاشتراكات والمدفوعات', icon: CreditCard },
  { id: 'ads', label: 'هـ. الإعلانات', icon: Megaphone },
  { id: 'reports', label: 'و. البلاغات', icon: Flag },
  { id: 'support', label: 'ز. الدعم والشكاوى', icon: Headphones },
  { id: 'logs', label: 'ح. المخالفات والإجراءات', icon: History },
] as const;

export const AccountDetailModal: React.FC<Props> = ({
  account, canEdit, canViewPrivate, onClose, onGlobalRefresh, onToast,
}) => {
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>('info');
  const [bundle, setBundle] = useState<AccountDetailBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [recOpen, setRecOpen] = useState(false);
  const [recReason, setRecReason] = useState('');
  const [recCode, setRecCode] = useState<string | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recCopied, setRecCopied] = useState(false);
  useBackClose(true, onClose);

  const loadBundle = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAccountDetailBundle(account);
      setBundle(data);
    } catch (e: any) {
      onToast(toArabicErrorMessage(e, 'تعذر تحميل تفاصيل الحساب'), 'error');
    } finally {
      setLoading(false);
    }
  }, [account, onToast]);

  useEffect(() => { loadBundle(); }, [loadBundle]);
  const handleRefreshAll = async () => { await loadBundle(); await onGlobalRefresh(); };

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-2 sm:p-4" dir="rtl" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-5xl max-h-[92vh] bg-black border border-[#2F3336] rounded flex flex-col overflow-hidden shadow-2xl">
        <div className="relative h-24 bg-gradient-to-l from-[#111] via-[#0B0B0B] to-black border-b border-[#2F3336] shrink-0">
          {account.cover_url && <img src={account.cover_url} alt="" className="w-full h-full object-cover opacity-50" />}
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <button type="button" onClick={handleRefreshAll} className="p-2 rounded bg-black/80 border border-[#2F3336] text-zinc-300 hover:text-white cursor-pointer" title="تحديث"><RefreshCw size={15} /></button>
            <button type="button" onClick={onClose} className="p-2 rounded bg-black/80 border border-[#2F3336] text-zinc-300 hover:text-white cursor-pointer" title="إغلاق"><X size={16} /></button>
          </div>
          <div className="absolute -bottom-6 right-5 flex items-end gap-3">
            <div className="w-16 h-16 rounded border-2 border-black bg-[#111] overflow-hidden flex items-center justify-center font-black text-[#FFC500] text-xl">
              {account.avatar_url ? <img src={account.avatar_url} alt="" className="w-full h-full object-cover" /> : account.full_name[0]}
            </div>
            <div className="pb-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-white">{account.full_name}</h3>
                <BadgePill badge={account.badge_type} />
                <AccountKindPill kind={account.profile_kind} />
                <AccountStatusPill status={account.moderation_status} />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-[#71767B]" dir="ltr">@{account.username}</p>
                {canEdit && canViewPrivate && (
                  <button
                    type="button"
                    onClick={() => { setRecOpen(true); setRecReason(''); setRecCode(null); }}
                    className="px-2 py-0.5 rounded bg-[#16181C] border border-[#FFC500]/40 hover:border-[#FFC500] text-[#FFC500] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound size={11} />
                    <span>كود الاسترداد</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="pt-8 px-4 pb-2 border-b border-[#2F3336] flex gap-1.5 overflow-x-auto shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} type="button" onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold whitespace-nowrap cursor-pointer ${active ? 'bg-[#FFC500] text-black' : 'bg-[#111] text-zinc-400 hover:text-white'}`}>
                <Icon size={13} /><span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading || !bundle ? <div className="py-16 text-center text-xs text-[#71767B]">جاري تحميل الملف الإداري الكامل للحساب...</div> : (
            <>
              {(activeTab === 'info' || activeTab === 'activity' || activeTab === 'verification' || activeTab === 'subscriptions') && (
                <AccountTabsPrimary tab={activeTab} bundle={bundle} canEdit={canEdit} canViewPrivate={canViewPrivate} onRefresh={handleRefreshAll} onToast={onToast} />
              )}
              {(activeTab === 'ads' || activeTab === 'reports' || activeTab === 'support' || activeTab === 'logs') && (
                <AccountTabsModeration tab={activeTab} bundle={bundle} canEdit={canEdit} onRefresh={handleRefreshAll} onToast={onToast} />
              )}
            </>
          )}
        </div>
      </div>

      {recOpen && (
        <div className="fixed inset-0 z-[150] bg-black/80 flex items-center justify-center p-4" onClick={() => setRecOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-black border border-[#2F3336] rounded-xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[#2F3336] pb-2">
              <span className="font-black text-[#FFC500]">كود الاسترداد للحساب: @{account.username}</span>
              <button type="button" onClick={() => setRecOpen(false)} className="text-zinc-400 hover:text-white"><X size={15} /></button>
            </div>
            {!recCode ? (
              <div className="space-y-2.5">
                <p className="text-[#71767B]">يُسجّل كل وصول في سجل التدقيق الإداري. أدخل سبب الاطلاع (رقم التذكرة أو طلب الدعم):</p>
                <input
                  value={recReason}
                  onChange={(e) => setRecReason(e.target.value)}
                  placeholder="مثال: مساعدة المستخدم عبر تذكرة دعم #..."
                  className="w-full px-3 py-2 rounded bg-[#0B0B0B] border border-[#2F3336] focus:border-white text-white outline-none"
                />
                <button
                  type="button"
                  disabled={recLoading || recReason.trim().length < 4}
                  onClick={async () => {
                    setRecLoading(true);
                    try {
                      const res = await adminFetchUserRecoveryCode(account.id, recReason.trim());
                      setRecCode(res.recoveryCode);
                    } catch (err: any) {
                      onToast(err?.message || 'تعذر جلب كود الاسترداد', 'error');
                    } finally {
                      setRecLoading(false);
                    }
                  }}
                  className="w-full py-2 rounded bg-[#FFC500] text-black font-black disabled:opacity-50"
                >
                  {recLoading ? 'جاري التحقق وفك التشفير...' : 'فك التشفير وعرض الكود'}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="p-3 rounded bg-[#0B0B0B] border border-[#2F3336] text-center font-black text-base text-[#FFC500] tracking-widest select-all" dir="ltr">
                  {recCode}
                </div>
                <button
                  type="button"
                  onClick={() => { navigator.clipboard?.writeText(recCode); setRecCopied(true); setTimeout(() => setRecCopied(false), 1500); }}
                  className="w-full py-2 rounded bg-white text-black font-black inline-flex items-center justify-center gap-1.5"
                >
                  {recCopied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  <span>{recCopied ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
