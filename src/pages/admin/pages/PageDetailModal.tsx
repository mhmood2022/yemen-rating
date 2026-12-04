import React, { useCallback, useEffect, useState } from 'react';
import { PageDetailBundle, PageSummaryRow } from '../../../types/adminAccountsPages';
import { fetchPageDetailBundle } from '../../../services/pagesAdminService';
import { BadgePill, PageKindPill, PageStatusPill } from '../../../components/admin/accounts-pages/SharedAdminUI';
import { toArabicErrorMessage, useAdminFeedback, useBackClose } from '../../../components/admin/accounts-pages/AndroidAdminKit';
import { PageTabsInfoAndTeam } from './PageTabsInfoAndTeam';
import { PageTabsBusinessOps } from './PageTabsBusinessOps';
import {
  X, RefreshCw, Info, Users, FileText, Heart, Star,
  ShieldCheck, CreditCard, Megaphone, Flag, History, ExternalLink, Eye, BarChart2,
} from 'lucide-react';

interface Props {
  page: PageSummaryRow;
  canEdit: boolean;
  canViewPrivate: boolean;
  initialTab?: (typeof TABS)[number]['id'];
  onClose: () => void;
  onGlobalRefresh: () => Promise<void>;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

const TABS = [
  { id: 'info', label: 'المعلومات', icon: Info },
  { id: 'ownership', label: 'الملكية والربط', icon: Users },
  { id: 'content', label: 'المنشورات', icon: FileText },
  { id: 'followers', label: 'المتابعون', icon: Heart },
  { id: 'reviews', label: 'التقييمات', icon: Star },
  { id: 'verification', label: 'التوثيق', icon: ShieldCheck },
  { id: 'subscriptions', label: 'الاشتراكات', icon: CreditCard },
  { id: 'ads', label: 'الإعلانات', icon: Megaphone },
  { id: 'reports_support', label: 'البلاغات والدعم', icon: Flag },
  { id: 'logs', label: 'السجل', icon: History },
] as const;

export const PageDetailModal: React.FC<Props> = ({
  page,
  canEdit,
  canViewPrivate,
  initialTab = 'info',
  onClose,
  onGlobalRefresh,
  onToast,
}) => {
  const feedback = useAdminFeedback();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]['id']>(initialTab);
  const [bundle, setBundle] = useState<PageDetailBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewMenuOpen, setPreviewMenuOpen] = useState(false);

  useBackClose(true, onClose);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' = 'success') => {
      if (type === 'error') feedback.showError(msg);
      else feedback.showSuccess(msg);
      onToast?.(msg, type);
    },
    [feedback, onToast]
  );

  const loadBundle = useCallback(async () => {
    setLoading(true);
    try {
      setBundle(await fetchPageDetailBundle(page));
    } catch (e) {
      notify(toArabicErrorMessage(e, 'تعذر تحميل تفاصيل الصفحة'), 'error');
    } finally {
      setLoading(false);
    }
  }, [page, notify]);

  useEffect(() => {
    loadBundle();
  }, [loadBundle]);

  const handleRefreshAll = async () => {
    await loadBundle();
    await onGlobalRefresh();
  };

  return (
    <div
      className="fixed inset-0 z-[170] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-5xl h-[94dvh] sm:h-auto sm:max-h-[92dvh] bg-black border-t sm:border border-[#2F3336] rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden text-white shadow-2xl"
      >
        <div className="w-10 h-1 bg-[#2F3336] rounded-full mx-auto mt-2 mb-1 sm:hidden shrink-0" />

        {/* منطقة الغلاف وأزرار التحكم المرتبة */}
        <div className="relative h-24 sm:h-28 bg-[#0B0B0B] border-b border-[#2F3336] shrink-0 overflow-hidden">
          {page.cover_url ? (
            <img src={page.cover_url} alt="" className="w-full h-full object-cover opacity-55" />
          ) : (
            <div className="w-full h-full bg-gradient-to-l from-[#0B0B0B] via-[#121212] to-black" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40" />

          <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 z-10">
            <button
              type="button"
              onClick={() => setPreviewMenuOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-3 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-black transition cursor-pointer shadow-sm"
              title="معاينة الصفحة"
            >
              <ExternalLink size={14} />
              <span>معاينة</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRefreshAll}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/80 border border-white/25 text-white hover:bg-white hover:text-black flex items-center justify-center transition cursor-pointer"
                title="تحديث"
                aria-label="تحديث"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/80 border border-white/25 text-white hover:bg-white hover:text-black flex items-center justify-center transition cursor-pointer"
                title="إغلاق"
                aria-label="إغلاق"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* الهوية: الأفاتار والاسم والمعرف والشارات بشكل متناسق للهاتف */}
        <div className="px-3 sm:px-5 pt-2.5 pb-3 bg-black border-b border-[#2F3336] shrink-0">
          <div className="flex items-start gap-3">
            <div className="-mt-9 relative z-10 w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full border-[3px] border-black bg-[#0B0B0B] ring-1 ring-[#2F3336] overflow-hidden flex items-center justify-center font-black text-white text-xl shrink-0">
              {page.logo_url ? (
                <img src={page.logo_url} alt="" className="w-full h-full object-cover" />
              ) : (
                page.name?.[0] || 'ص'
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-white truncate">
                    {page.name}
                  </h3>
                  <p className="text-[11.5px] text-[#71767B] truncate" dir="ltr">
                    @{page.slug || page.id.slice(0, 8)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-2">
                <BadgePill badge={page.badge_type} />
                <PageKindPill kind={page.page_kind} />
                <PageStatusPill status={page.status} />
              </div>
            </div>
          </div>
        </div>

        {/* شريط التبويبات */}
        <div className="px-2 sm:px-4 border-b border-[#2F3336] bg-black flex gap-1 overflow-x-auto no-scrollbar shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`relative flex items-center gap-1.5 px-3 py-3 text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  active ? 'text-white font-black' : 'text-[#71767B] hover:text-white'
                }`}
              >
                <Icon size={13} />
                <span>{t.label}</span>
                {active && (
                  <span className="absolute bottom-0 right-2 left-2 h-[2.5px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>

        {/* محتوى التبويب */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-black">
          {loading || !bundle ? (
            <div className="py-16 text-center text-xs text-[#71767B]">جارٍ تحميل تفاصيل الصفحة...</div>
          ) : (
            <>
              {['info', 'ownership', 'content', 'followers'].includes(activeTab) ? (
                <PageTabsInfoAndTeam
                  tab={activeTab as any}
                  bundle={bundle}
                  canEdit={canEdit}
                  canViewPrivate={canViewPrivate}
                  onRefresh={handleRefreshAll}
                  onToast={notify}
                />
              ) : (
                <PageTabsBusinessOps
                  tab={activeTab as any}
                  bundle={bundle}
                  canEdit={canEdit}
                  onRefresh={handleRefreshAll}
                  onToast={notify}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* نافذة اختيار وضع المعاينة */}
      {previewMenuOpen && (
        <div
          className="fixed inset-0 z-[195] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          dir="rtl"
          onClick={() => setPreviewMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-black border-t sm:border border-[#2F3336] rounded-t-2xl sm:rounded-2xl p-4 space-y-3 shadow-2xl text-white"
          >
            <div className="w-10 h-1 bg-[#2F3336] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">اختر وضع المعاينة</h3>
              <button
                type="button"
                onClick={() => setPreviewMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-[#0B0B0B] border border-[#2F3336] text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <p className="text-[11px] text-[#71767B] leading-relaxed">
              معاينة المالك تتيح للإدارة تعديل الأفاتار والغلاف والمعرف وإدارة الصفحة بصلاحية إشرافية دون تغيير مالك الصفحة.
            </p>
            <div className="space-y-2">
              <a
                href={`/business-page/${page.id}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setPreviewMenuOpen(false)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white text-xs font-bold transition"
              >
                <span className="flex items-center gap-2">
                  <Eye size={15} className="text-zinc-300" />
                  <span>معاينة كزائر (الصفحة العامة)</span>
                </span>
                <ExternalLink size={13} className="text-zinc-400" />
              </a>
              <a
                href={`/business-page/${page.id}?preview=owner`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setPreviewMenuOpen(false)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-black transition"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck size={15} />
                  <span>معاينة كمالك (إدارة وتعديل الصفحة)</span>
                </span>
                <ExternalLink size={13} />
              </a>
              <a
                href={`/owner?id=${page.id}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setPreviewMenuOpen(false)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0B0B0B] border border-[#2F3336] hover:border-white text-white text-xs font-bold transition"
              >
                <span className="flex items-center gap-2">
                  <BarChart2 size={15} />
                  <span>فتح لوحة تحكم المالك مباشرة</span>
                </span>
                <ExternalLink size={13} className="text-zinc-400" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
