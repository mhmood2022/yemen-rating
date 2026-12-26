import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Flag,
  Ban,
  CheckCircle2,
  Clock,
  Building2,
  User as UserIcon,
  ShieldAlert,
  Unlock,
  Trash2,
  CheckSquare,
  Square,
  Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { loadActiveIdentityProfile } from '../services/identityService';
import { toggleBlockBusiness, toggleBlockUser } from '../services/socialService';
import { yrToast } from '../components/ui/Toast';
import { timeAgo } from './admin/community/shared/types';

interface ReportsIdentityState {
  scope: 'account' | 'business';
  userId: string;
  businessId: string | null;
  name: string;
  avatarUrl: string;
}

interface ReportDisplayItem {
  id: string;
  targetName: string;
  targetAvatar: string;
  itemType: string;
  targetKind: 'business' | 'account';
  reporterScope: 'account' | 'business';
  reason: string;
  status: string;
  createdAt: string;
  source: 'reports' | 'owner_report';
}

interface BlockedDisplayItem {
  key: string;
  targetId: string;
  targetType: 'account' | 'business';
  blockerScope: 'account' | 'business';
  blockerBusinessId: string | null;
  name: string;
  subtitle: string;
  avatarUrl: string;
  createdAt?: string;
}

function readCachedReportsIdentity(
  navContext: Partial<ReportsIdentityState> | undefined,
  urlScope: string | null,
  urlBusinessId: string | null,
  urlBusinessName: string | null
): ReportsIdentityState | null {
  if (navContext?.name || navContext?.avatarUrl || navContext?.businessId) {
    return {
      scope: navContext.scope === 'business' || Boolean(navContext.businessId) ? 'business' : 'account',
      userId: navContext.userId || '',
      businessId: navContext.businessId || null,
      name: navContext.name || (navContext.scope === 'business' ? 'صفحة المنشأة' : 'الحساب الشخصي'),
      avatarUrl: navContext.avatarUrl || '',
    };
  }
  try {
    const raw = localStorage.getItem('yr_active_identity_cache');
    if (raw) {
      const c = JSON.parse(raw);
      if (urlScope === 'business' || urlBusinessId) {
        return {
          scope: 'business',
          userId: c.userId || '',
          businessId: urlBusinessId || c.businessId || null,
          name: urlBusinessName || c.businessPage?.name || c.name || 'صفحة المنشأة',
          avatarUrl: c.businessPage?.avatarUrl || (c.scope === 'business' ? c.avatarUrl : '') || '',
        };
      }
      return {
        scope: 'account',
        userId: c.userId || '',
        businessId: null,
        name: c.personalName || c.name || 'الحساب الشخصي',
        avatarUrl: c.personalAvatarUrl || (c.scope === 'personal' ? c.avatarUrl : '') || '',
      };
    }
  } catch {}
  return null;
}

const ITEM_TYPE_AR: Record<string, string> = {
  user: 'حساب',
  account: 'حساب',
  business: 'منشأة',
  post: 'منشور',
  review: 'تقييم',
  comment: 'تعليق',
  owner_report: 'بلاغ منشأة',
};

export const ReportsBlocksPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const navState = (location.state as any) || {};
  const navContext = navState.reportsContext as Partial<ReportsIdentityState> | undefined;
  const urlScope = searchParams.get('scope');
  const urlBusinessId = searchParams.get('businessId');
  const urlBusinessName = searchParams.get('businessName');
  const initialTab = searchParams.get('tab') === 'blocks' ? 'blocks' : 'reports';

  const [identity, setIdentity] = useState<ReportsIdentityState | null>(() =>
    readCachedReportsIdentity(navContext, urlScope, urlBusinessId, urlBusinessName)
  );
  const [tab, setTab] = useState<'reports' | 'blocks'>(initialTab);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'business' | 'account'>('all');
  const [reportsList, setReportsList] = useState<ReportDisplayItem[]>([]);
  const [blockedList, setBlockedList] = useState<BlockedDisplayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unblockingKey, setUnblockingKey] = useState<string | null>(null);

  // التحديد المتعدد وحذف البلاغات
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deletingReports, setDeletingReports] = useState(false);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    ids: string[];
    title: string;
    desc: string;
  } | null>(null);

  const swipeRef = useRef<{ startX: number; startY: number }>({ startX: 0, startY: 0 });

  const loadAll = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setLoading(false);
      navigate('/account');
      return;
    }

    const uid = session.user.id;
    const isBizScope = navContext?.scope === 'business' || urlScope === 'business' || Boolean(urlBusinessId);
    const bizId = navContext?.businessId || urlBusinessId || null;

    const [active, reportsRes, userBlocksRes, bizBlocksRes, ownerSupportReportsRes] = await Promise.all([
      loadActiveIdentityProfile(uid),
      supabase
        .from('reports')
        .select('*')
        .eq('reporter_id', uid)
        .order('created_at', { ascending: false })
        .limit(120),
      supabase
        .from('user_blocks')
        .select('*')
        .eq('blocker_id', uid),
      supabase
        .from('business_blocks')
        .select('*')
        .eq('blocker_id', uid),
      supabase
        .from('user_support_messages')
        .select('id, message, status, metadata, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(80),
    ]);

    const resolvedBizId = bizId || active?.businessPage?.id || null;

    if (isBizScope) {
      const bizMatch = active?.businessPage?.id === resolvedBizId ? active.businessPage : null;
      setIdentity({
        scope: 'business',
        userId: uid,
        businessId: resolvedBizId,
        name: navContext?.name || urlBusinessName || bizMatch?.name || active?.name || 'صفحة المنشأة',
        avatarUrl: navContext?.avatarUrl || bizMatch?.avatarUrl || '',
      });
    } else {
      setIdentity({
        scope: 'account',
        userId: uid,
        businessId: null,
        name:
          navContext?.name ||
          (active?.scope === 'personal' ? active.name : '') ||
          session.user.user_metadata?.full_name ||
          'الحساب الشخصي',
        avatarUrl:
          navContext?.avatarUrl ||
          (active?.scope === 'personal' ? active.avatarUrl : '') ||
          session.user.user_metadata?.avatar_url ||
          '',
      });
    }

    const rawReports = (reportsRes.data || []) as any[];
    const rawUserBlocks = (userBlocksRes.data || []) as any[];
    const rawBizBlocks = (bizBlocksRes.data || []) as any[];

    const userIdsToFetch = Array.from(
      new Set([
        ...rawReports
          .filter((r) => (r.reported_item_type || r.entity_type) !== 'business')
          .map((r) => r.reported_user_id)
          .filter(Boolean),
        ...rawUserBlocks.map((b) => b.blocked_id).filter(Boolean),
      ])
    ) as string[];

    const postIdsToFetch = Array.from(
      new Set(
        rawReports
          .filter((r) => (r.reported_item_type || r.entity_type) === 'post')
          .map((r) => r.reported_item_id || r.entity_id)
          .filter(Boolean)
      )
    ) as string[];

    const postsRes = postIdsToFetch.length > 0
      ? await supabase.from('posts').select('id, business_id, user_id').in('id', postIdsToFetch)
      : { data: [] as any[] };
    const postMap = new Map((postsRes.data || []).map((pt: any) => [pt.id, pt]));

    const bizIdsToFetch = Array.from(
      new Set([
        ...rawReports
          .filter((r) => (r.reported_item_type || r.entity_type) === 'business')
          .map((r) => r.reported_item_id || r.entity_id)
          .filter(Boolean),
        ...(postsRes.data || []).map((pt: any) => pt.business_id).filter(Boolean),
        ...rawBizBlocks.map((b) => b.business_id).filter(Boolean),
      ])
    ) as string[];

    const [profRes, bizRes] = await Promise.all([
      userIdsToFetch.length > 0
        ? supabase.from('profiles').select('id, full_name, username, avatar_url').in('id', userIdsToFetch)
        : Promise.resolve({ data: [] as any[] }),
      bizIdsToFetch.length > 0
        ? supabase.from('businesses').select('id, name, slug, logo_url').in('id', bizIdsToFetch)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const profMap = new Map((profRes.data || []).map((p: any) => [p.id, p]));
    const bizMap = new Map((bizRes.data || []).map((b: any) => [b.id, b]));

    const mappedReports: ReportDisplayItem[] = rawReports.map((r) => {
      const rawItemType = String(r.reported_item_type || r.entity_type || 'user').toLowerCase();
      const itemId = r.reported_item_id || r.entity_id || '';
      const postObj = rawItemType === 'post' ? postMap.get(itemId) : null;
      const targetBiz =
        rawItemType === 'business'
          ? bizMap.get(itemId)
          : postObj?.business_id
            ? bizMap.get(postObj.business_id)
            : null;
      const targetProf = !targetBiz && r.reported_user_id ? profMap.get(r.reported_user_id) : null;
      const isBizPost = Boolean(postObj?.business_id);
      const rScope: 'account' | 'business' = r.reporter_scope === 'business' ? 'business' : 'account';

      return {
        id: r.id,
        targetName: targetBiz?.name || targetProf?.full_name || (targetProf?.username ? `@${targetProf.username}` : '') || 'محتوى مُبلّغ عنه',
        targetAvatar: targetBiz?.logo_url || targetProf?.avatar_url || '',
        itemType: rawItemType === 'post' && isBizPost ? 'business' : rawItemType,
        targetKind: rawItemType === 'business' || isBizPost ? 'business' : 'account',
        reporterScope: rScope,
        reason: r.reason || r.details || r.description || 'بلاغ',
        status: String(r.status || 'PENDING').toUpperCase(),
        createdAt: r.created_at,
        source: 'reports',
      };
    });

    const ownerSupportMsgs = (ownerSupportReportsRes.data || []).filter(
      (m: any) => m?.metadata?.kind === 'report' || String(m?.message || '').includes('[بلاغ')
    );
    ownerSupportMsgs.forEach((m: any) => {
      const lines = String(m.message || '').split('\n');
      const reasonLine = lines.find((l) => l.startsWith('السبب:'))?.replace('السبب:', '').trim();
      const targetLine = lines.find((l) => l.startsWith('المُبلّغ عنه:'))?.replace('المُبلّغ عنه:', '').trim();
      mappedReports.push({
        id: `sup-${m.id}`,
        targetName: targetLine || m?.metadata?.business_name || 'بلاغ من لوحة المنشأة',
        targetAvatar: '',
        itemType: 'owner_report',
        targetKind: 'business',
        reporterScope: 'business',
        reason: reasonLine || m.message,
        status: String(m.status || 'PENDING').toUpperCase(),
        createdAt: m.created_at,
        source: 'owner_report',
      });
    });

    mappedReports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    setReportsList(mappedReports);

    const mappedUserBlocks: BlockedDisplayItem[] = rawUserBlocks.map((b) => {
      const p = profMap.get(b.blocked_id);
      return {
        key: `account:${b.id || b.blocked_id}`,
        targetId: b.blocked_id,
        targetType: 'account',
        blockerScope: b.blocker_scope === 'business' ? 'business' : 'account',
        blockerBusinessId: b.blocker_business_id || null,
        name: p?.full_name || 'حساب محظور',
        subtitle: p?.username ? `@${p.username}` : `@${String(b.blocked_id).slice(0, 8)}`,
        avatarUrl: p?.avatar_url || '',
        createdAt: b.created_at,
      };
    });

    const mappedBizBlocks: BlockedDisplayItem[] = rawBizBlocks.map((b) => {
      const bz = bizMap.get(b.business_id);
      return {
        key: `business:${b.id || b.business_id}`,
        targetId: b.business_id,
        targetType: 'business',
        blockerScope: b.blocker_scope === 'business' ? 'business' : 'account',
        blockerBusinessId: b.blocker_business_id || null,
        name: bz?.name || 'منشأة محظورة',
        subtitle: bz?.slug ? `@${bz.slug}` : 'صفحة منشأة',
        avatarUrl: bz?.logo_url || '',
        createdAt: b.created_at,
      };
    });

    const combinedBlocks = [...mappedBizBlocks, ...mappedUserBlocks].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    setBlockedList(combinedBlocks);
    setLoading(false);
  }, [navigate, navContext?.avatarUrl, navContext?.businessId, navContext?.name, navContext?.scope, urlBusinessId, urlBusinessName, urlScope]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUnblock = async (item: BlockedDisplayItem) => {
    if (!identity?.userId) return;
    setUnblockingKey(item.key);
    const scopeOpts = {
      scope: item.targetType === 'business' ? ('account' as const) : item.blockerScope,
      businessId: item.blockerBusinessId,
    };
    const nowBlocked =
      item.targetType === 'business'
        ? await toggleBlockBusiness(identity.userId, item.targetId, scopeOpts)
        : await toggleBlockUser(identity.userId, item.targetId, scopeOpts);

    setUnblockingKey(null);
    if (!nowBlocked) {
      setBlockedList((prev) => prev.filter((x) => x.key !== item.key));
      yrToast.success(item.targetType === 'business' ? 'تم إلغاء حظر المنشأة' : 'تم إلغاء حظر الحساب');
    } else {
      yrToast.error('تعذر إلغاء الحظر');
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (selectionMode) return;
    swipeRef.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (selectionMode) return;
    const dx = e.changedTouches[0].clientX - swipeRef.current.startX;
    const dy = e.changedTouches[0].clientY - swipeRef.current.startY;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    if (tab === 'reports' && dx > 55) setTab('blocks');
    else if (tab === 'blocks' && dx < -55) setTab('reports');
  };

  const isBiz = identity?.scope === 'business' || urlScope === 'business' || Boolean(urlBusinessId);
  const displayName = identity?.name || urlBusinessName || (isBiz ? 'صفحة المنشأة' : 'الحساب الشخصي');
  const displayAvatar = identity?.avatarUrl || '';

  const activeScope: 'account' | 'business' = isBiz ? 'business' : 'account';

  const visibleReports = reportsList.filter((r) => {
    if (r.reporterScope !== activeScope) return false;
    if (scopeFilter === 'all') return true;
    return r.targetKind === scopeFilter;
  });

  const visibleBlocks = blockedList.filter((b) => {
    if (b.blockerScope !== activeScope) return false;
    if (scopeFilter === 'all') return true;
    return b.targetType === scopeFilter;
  });

  const toggleSelectReport = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected =
    visibleReports.length > 0 && visibleReports.every((r) => selectedIds.has(r.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleReports.map((r) => r.id)));
    }
  };

  const deleteReportIds = async (idsToDelete: string[]) => {
    if (!identity?.userId || idsToDelete.length === 0) return;
    setDeletingReports(true);
    try {
      const reportTableIds = idsToDelete.filter((id) => !id.startsWith('sup-'));
      const supportIds = idsToDelete
        .filter((id) => id.startsWith('sup-'))
        .map((id) => id.replace(/^sup-/, ''));

      if (reportTableIds.length > 0) {
        const { error } = await supabase
          .from('reports')
          .delete()
          .in('id', reportTableIds)
          .eq('reporter_id', identity.userId);
        if (error) {
          yrToast.error('تعذر حذف بعض البلاغات');
          setDeletingReports(false);
          return;
        }
      }

      if (supportIds.length > 0) {
        await supabase
          .from('user_support_messages')
          .delete()
          .in('id', supportIds)
          .eq('user_id', identity.userId);
      }

      const delSet = new Set(idsToDelete);
      setReportsList((prev) => prev.filter((r) => !delSet.has(r.id)));
      setSelectedIds(new Set());
      setSelectionMode(false);
      yrToast.success(idsToDelete.length === 1 ? 'تم حذف البلاغ' : `تم حذف ${idsToDelete.length} بلاغات`);
    } catch {
      yrToast.error('تعذر حذف البلاغات');
    } finally {
      setDeletingReports(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171717]" dir="rtl">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center shrink-0 transition cursor-pointer"
          aria-label="رجوع"
        >
          <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
        <h1 className="font-black text-base text-[#171717] truncate">البلاغات والحظر</h1>
      </div>

      {/* أيقونة مجوّفة بدون دائرة خلفها */}
      <div className="text-center pt-2 pb-4 px-4">
        <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto mb-2.5" strokeWidth={1.6} />
        <h2 className="text-lg font-black mb-1.5">البلاغات والحظر</h2>

        <div className="inline-flex items-center gap-2 px-3 py-1 mb-1.5 rounded-full bg-[#1F2429] text-[11px] font-bold text-[#171717] max-w-[90%]">
          <span className="w-5 h-5 rounded-full bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
            {displayAvatar ? (
              <img src={displayAvatar} alt={displayName} className="w-full h-full object-cover" />
            ) : isBiz ? (
              <Building2 size={11} className="text-[#171717]" />
            ) : (
              <UserIcon size={11} className="text-[#171717]" />
            )}
          </span>
          <span className="truncate">{displayName}</span>
          <span className="text-[#4B5563] shrink-0">{isBiz ? '· منشأة' : '· حساب'}</span>
        </div>

        <p className="text-[#4B5563] text-[11.5px] max-w-xs mx-auto leading-relaxed">
          حظر وبلاغات المنشآت منفصلة تماماً عن الحسابات الشخصية لأصحابها.
        </p>
      </div>

      <div className="max-w-md mx-auto px-3.5">
        <div className="relative grid grid-cols-2">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'reports' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <Flag size={13} />
            <span>{visibleReports.length > 0 ? `بلاغاتي (${visibleReports.length})` : 'بلاغاتي'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('blocks');
              setSelectionMode(false);
              setSelectedIds(new Set());
            }}
            className={`py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              tab === 'blocks' ? 'text-[#171717]' : 'text-[#6B7280]'
            }`}
          >
            <Ban size={13} />
            <span>{visibleBlocks.length > 0 ? `قائمة الحظر (${visibleBlocks.length})` : 'قائمة الحظر'}</span>
          </button>

          <div
            className={`pointer-events-none absolute bottom-0 right-0 w-1/2 flex justify-center transition-transform duration-300 ease-out ${
              tab === 'blocks' ? '-translate-x-full' : 'translate-x-0'
            }`}
          >
            <span className="h-[2px] w-[82%] bg-white rounded-full" />
          </div>
        </div>

        {/* تصفية الكل / المنشآت / الحسابات + شريط التحديد والحذف للبلاغات */}
        <div className="flex items-center justify-between gap-2 pt-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'business', label: 'المنشآت' },
                { id: 'account', label: 'الحسابات' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setScopeFilter(f.id);
                  setSelectedIds(new Set());
                }}
                className={`h-7 px-3 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  scopeFilter === f.id
                    ? 'bg-[#C8102E] text-white'
                    : 'bg-[#1F2429] text-[#374151] hover:bg-[#2A3036]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {tab === 'reports' && visibleReports.length > 0 && (
            <div className="flex items-center gap-1.5 mr-auto">
              {selectionMode ? (
                <>
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="h-7 px-2.5 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {allVisibleSelected ? <CheckSquare size={11} /> : <Square size={11} />}
                    <span>{allVisibleSelected ? 'إلغاء الكل' : 'الكل'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode(false);
                      setSelectedIds(new Set());
                    }}
                    className="h-7 px-2.5 rounded-full bg-[#1F2429] text-[#4B5563] hover:text-[#171717] text-[11px] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || deletingReports}
                    onClick={() =>
                      setConfirmDeleteModal({
                        ids: Array.from(selectedIds),
                        title: selectedIds.size === 1 ? 'حذف البلاغ' : `حذف ${selectedIds.size} بلاغات`,
                        desc: 'هل تريد حذف البلاغات المحددة نهائياً؟',
                      })
                    }
                    title="حذف المحدد"
                    aria-label="حذف المحدد"
                    className="w-7 h-7 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center disabled:opacity-35 transition cursor-pointer"
                  >
                    <Trash2 size={14} className="text-[#171717]" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectionMode(true)}
                    className="h-7 px-2.5 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#374151] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckSquare size={11} />
                    <span>تحديد</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingReports}
                    onClick={() =>
                      setConfirmDeleteModal({
                        ids: visibleReports.map((r) => r.id),
                        title: 'حذف جميع البلاغات',
                        desc: `هل تريد حذف جميع البلاغات الظاهرة (${visibleReports.length}) نهائياً؟`,
                      })
                    }
                    title="حذف الكل"
                    aria-label="حذف الكل"
                    className="w-7 h-7 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] flex items-center justify-center disabled:opacity-35 transition cursor-pointer"
                  >
                    <Trash2 size={14} className="text-[#171717]" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div
        className="px-3.5 pt-3.5 pb-16 max-w-md mx-auto min-h-[50vh]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {loading ? (
          <div className="py-12 text-center text-xs text-[#4B5563]">جاري التحميل...</div>
        ) : tab === 'reports' ? (
          visibleReports.length === 0 ? (
            <div className="rounded-2xl p-8 bg-[#1F2429] border border-white/[0.06] text-center space-y-1.5">
              <Flag className="w-7 h-7 text-[#6B7280] mx-auto mb-1" />
              <p className="text-xs font-bold text-[#171717]">لا توجد بلاغات في هذا التصنيف</p>
              <p className="text-[11px] text-[#4B5563]">ستظهر هنا جميع البلاغات وحالتها فور إرسالها</p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleReports.map((rep) => {
                const isResolved = ['RESOLVED', 'REVIEWED', 'ACTIONED', 'APPROVED'].includes(rep.status);
                const isRejected = ['REJECTED', 'DISMISSED'].includes(rep.status);
                const isSelected = selectedIds.has(rep.id);

                return (
                  <div
                    key={rep.id}
                    onClick={() => {
                      if (selectionMode) toggleSelectReport(rep.id);
                    }}
                    className={`rounded-2xl p-3.5 bg-[#1F2429] border transition space-y-2 text-xs ${
                      selectionMode ? 'cursor-pointer' : ''
                    } ${
                      isSelected
                        ? 'border-white/50 bg-[#252B31]'
                        : 'border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {selectionMode && (
                          <span
                            className={`w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0 transition ${
                              isSelected
                                ? 'bg-[#C8102E] text-white'
                                : 'border border-zinc-500 bg-black/30'
                            }`}
                          >
                            {isSelected && <Check size={10} strokeWidth={3} />}
                          </span>
                        )}
                        <div className="w-8 h-8 rounded-full bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
                          {rep.targetAvatar ? (
                            <img src={rep.targetAvatar} alt={rep.targetName} className="w-full h-full object-cover" />
                          ) : rep.itemType === 'business' ? (
                            <Building2 size={13} className="text-rose-400" />
                          ) : (
                            <Flag size={13} className="text-rose-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-black text-[#171717] truncate">{rep.targetName}</span>
                            <span className="px-1.5 py-0.5 rounded bg-black/45 text-[9.5px] text-zinc-300 font-bold shrink-0">
                              {ITEM_TYPE_AR[rep.itemType] || 'بلاغ'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[#4B5563]">
                            {timeAgo(rep.createdAt)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                            isResolved
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : isRejected
                                ? 'bg-zinc-700/40 text-[#4B5563]'
                                : 'bg-amber-500/15 text-[#C8102E]'
                          }`}
                        >
                          {isResolved ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                          <span>{isResolved ? 'تمت المعالجة' : isRejected ? 'مغلق' : 'قيد المراجعة'}</span>
                        </span>

                        {!selectionMode && (
                          <button
                            type="button"
                            disabled={deletingReports}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteModal({
                                ids: [rep.id],
                                title: 'حذف البلاغ',
                                desc: 'هل تريد حذف هذا البلاغ نهائياً؟',
                              });
                            }}
                            title="حذف البلاغ"
                            aria-label="حذف البلاغ"
                            className="w-7 h-7 rounded-full hover:bg-[#F3F4F6] text-[#171717] flex items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 size={13} className="text-[#171717]" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[#374151] leading-relaxed whitespace-pre-wrap">{rep.reason}</p>
                  </div>
                );
              })}
            </div>
          )
        ) : visibleBlocks.length === 0 ? (
          <div className="rounded-2xl p-8 bg-[#1F2429] border border-white/[0.06] text-center space-y-1.5">
            <Ban className="w-7 h-7 text-[#6B7280] mx-auto mb-1" />
            <p className="text-xs font-bold text-[#171717]">قائمة الحظر فارغة</p>
            <p className="text-[11px] text-[#4B5563]">أي حساب أو منشأة تقوم بحظرها ستظهر هنا مع إمكانية فك الحظر</p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleBlocks.map((b) => (
              <div
                key={b.key}
                className="rounded-2xl p-3.5 bg-[#1F2429] border border-white/[0.06] flex items-center justify-between gap-3"
              >
                <div
                  className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                  onClick={() =>
                    navigate(b.targetType === 'business' ? `/business-page/${b.targetId}` : `/account?id=${b.targetId}`)
                  }
                >
                  <div className="w-10 h-10 rounded-full bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
                    {b.avatarUrl ? (
                      <img src={b.avatarUrl} alt={b.name} className="w-full h-full object-cover" />
                    ) : b.targetType === 'business' ? (
                      <Building2 size={16} className="text-[#4B5563]" />
                    ) : (
                      <UserIcon size={16} className="text-[#4B5563]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-black text-[#171717] truncate">{b.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-black/45 text-[9.5px] text-zinc-300 font-bold shrink-0">
                        {b.targetType === 'business' ? 'منشأة' : 'حساب'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] truncate" dir="ltr" style={{ textAlign: 'right' }}>
                      {b.subtitle}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={unblockingKey === b.key}
                  onClick={() => handleUnblock(b)}
                  className="h-8 px-4 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-[11px] inline-flex items-center gap-1.5 transition active:scale-[0.98] disabled:opacity-45 cursor-pointer shrink-0"
                >
                  <Unlock size={12} />
                  <span>{unblockingKey === b.key ? 'جاري...' : 'إلغاء الحظر'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmDeleteModal && (
        <div
          className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !deletingReports && setConfirmDeleteModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-[#FFFFFF] border border-[#E5E7EB] rounded-3xl p-5 space-y-4 text-center shadow-2xl"
          >
            <h4 className="text-sm font-black text-[#171717]">{confirmDeleteModal.title}</h4>
            <p className="text-xs text-[#6B7280] leading-relaxed">{confirmDeleteModal.desc}</p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deletingReports}
                onClick={() => setConfirmDeleteModal(null)}
                className="flex-1 h-9 rounded-full bg-[#1F2429] hover:bg-[#2A3036] text-[#171717] font-bold text-xs transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingReports}
                onClick={async () => {
                  const ids = confirmDeleteModal.ids;
                  await deleteReportIds(ids);
                  setConfirmDeleteModal(null);
                }}
                className="flex-1 h-9 rounded-full bg-[#C8102E] hover:bg-[#A30B24] text-white font-black text-xs transition cursor-pointer disabled:opacity-50"
              >
                {deletingReports ? 'جاري...' : 'حذف'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
