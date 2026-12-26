'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { VerifiedBadge } from '../components/common/VerifiedBadge';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import {
  ActiveIdentityProfile,
  dispatchNotificationsUpdated,
  loadActiveIdentityProfile,
  setSavedIdentityScope,
} from '../services/identityService';
import {
  Bell,
  Heart,
  MessageCircle,
  Repeat2,
  UserPlus,
  CheckCircle2,
  Trash2,
  ArrowRight,
  Check,
  Sparkles,
  ShieldAlert,
  BadgeCheck,
  Headphones,
} from 'lucide-react';

type NotifTabId = 'notifications' | 'mentions' | 'verified';

export interface AppNotification {
  id: string;
  targetUserId: string;
  actorId: string;
  actorName: string;
  actorAvatar: string;
  actorVerified?: boolean;
  type: 'like' | 'comment' | 'repost' | 'follow' | 'system' | 'support' | 'verification' | 'warning' | 'admin';
  category: 'general' | 'admin_signal';
  title: string;
  text: string;
  targetPostId?: string | null;
  createdAt: string;
  createdAtRaw: number;
  isRead: boolean;
  sourceTable: 'notifications' | 'support';
}

const TAB_ORDER: NotifTabId[] = ['notifications', 'mentions', 'verified'];

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const urlScope = sp.get('scope');
  const urlBizId = sp.get('businessId') || '';
  const urlBizName = sp.get('businessName') || '';
  const cameFromOwner = urlScope === 'business';
  const urlTabParam = sp.get('tab') as NotifTabId | null;

  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [identityVersion, setIdentityVersion] = useState(0);
  const [ignoreUrlOverride, setIgnoreUrlOverride] = useState(false);

  const isBizScope = !ignoreUrlOverride && urlScope === 'business'
    ? true
    : !ignoreUrlOverride && urlScope === 'account'
      ? false
      : identity?.scope === 'business' && Boolean(identity.businessId);
  const bizId = !ignoreUrlOverride && urlScope === 'business' && urlBizId
    ? urlBizId
    : isBizScope
      ? (identity?.businessId || '')
      : '';
  const bizName = !ignoreUrlOverride && urlScope === 'business' && urlBizName
    ? urlBizName
    : isBizScope
      ? (identity?.name || '')
      : '';

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [headerAvatar, setHeaderAvatar] = useState<string>('');
  const [headerInitial, setHeaderInitial] = useState<string>('؟');
  const [activeTab, setActiveTab] = useState<NotifTabId>(
    urlTabParam && TAB_ORDER.includes(urlTabParam) ? urlTabParam : 'notifications'
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // حالة السحب الأفقي الحي بين التبويبات
  const [tabSwipeDelta, setTabSwipeDelta] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipePx, setSwipePx] = useState(0);
  const [isPagerAnimating, setIsPagerAnimating] = useState(false);
  const [dragDirection, setDragDirection] = useState<'next' | 'prev' | null>(null);
  const [pagerTransition, setPagerTransition] = useState<{
    fromTab: NotifTabId;
    toTab: NotifTabId;
    dir: 'next' | 'prev';
    active: boolean;
  } | null>(null);

  const pagerViewportRef = useRef<HTMLDivElement | null>(null);
  const pagerSettleTimerRef = useRef<number | null>(null);
  const isTransitioningRef = useRef(false);
  isTransitioningRef.current = Boolean(pagerTransition || isPagerAnimating);
  const hasAutoSelectedTabRef = useRef(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const matchesScope = (n: any) => {
    const title = String(n?.title || '');
    const msg = String(n?.message || '');
    const isBiz = title.startsWith('[BIZ') || msg.includes('لصفحة المنشأة');
    if (isBizScope) {
      if (!isBiz) return false;
      if (bizId && title.includes('[BIZ:')) return title.includes(`[BIZ:${bizId}]`);
      if (bizName) return msg.includes(bizName) || String(n?.actor_name || '') === bizName;
      return true;
    }
    return !isBiz;
  };

  const classifyNotification = (n: any): {
    uiType: AppNotification['type'];
    category: AppNotification['category'];
    actorVerified: boolean;
  } => {
    const rawType = String(n?.type || '').toLowerCase();
    const title = String(n?.title || '');
    const msg = String(n?.message || '');
    const actor = String(n?.actor_name || '');
    const combined = `${title} ${msg} ${actor}`.toLowerCase();

    if (['like', 'comment', 'repost', 'follow'].includes(rawType)) {
      return {
        uiType: rawType as AppNotification['type'],
        category: 'general',
        actorVerified: Boolean(n?.actor_verified || n?.is_verified),
      };
    }

    const isWarning =
      rawType === 'warning' ||
      /تحذير|إنذار|مخالفة|إيقاف|حظر|حجب|تقييد|warning|suspend/.test(combined);
    if (isWarning) {
      return { uiType: 'warning', category: 'admin_signal', actorVerified: true };
    }

    const isSupport =
      rawType === 'support' ||
      /دعم|الدعم الفني|تذكرة|رد على رسالتك|support/.test(combined);
    if (isSupport) {
      return { uiType: 'support', category: 'admin_signal', actorVerified: true };
    }

    const isVerification =
      rawType === 'verification' ||
      /توثيق|شارة|الشارة|ملكية|موثق|verification|badge/.test(combined);
    if (isVerification) {
      return { uiType: 'verification', category: 'admin_signal', actorVerified: true };
    }

    const isGeneralAdmin =
      rawType === 'admin' ||
      /الإدارة العامة|إدارة يمن ريتنج|تنبيه إداري|رسالة إدارية|قرار إداري|قيد المراجعة|المراجعة الإدارية|تم قبول|تم رفض|تعذر قبول/.test(combined);
    if (isGeneralAdmin) {
      return { uiType: 'admin', category: 'admin_signal', actorVerified: true };
    }

    return {
      uiType: 'system',
      category: 'general',
      actorVerified: Boolean(n?.actor_verified || n?.is_verified || actor.includes('يمن ريتنج')),
    };
  };

  const formatTimeLabel = (iso?: string) => {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'الآن';
    if (mins < 60) return `${mins} د`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} س`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days} ي`;
    return new Date(iso).toLocaleDateString('ar-YE');
  };

  useEffect(() => {
    return () => {
      if (pagerSettleTimerRef.current) window.clearTimeout(pagerSettleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onIdChange = () => {
      setIgnoreUrlOverride(true);
      hasAutoSelectedTabRef.current = false;
      setIdentityVersion((v) => v + 1);
    };
    window.addEventListener('yr-identity-change', onIdChange);
    return () => window.removeEventListener('yr-identity-change', onIdChange);
  }, []);

  useEffect(() => {
    let alive = true;
    const loadFromDB = async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (!alive) return;
          setCurrentUserId('');
          setIdentity(null);
          setNotifications([]);
          setLoading(false);
          return;
        }
        if (!alive) return;
        setCurrentUserId(user.id);

        const activeProf = await loadActiveIdentityProfile(user.id);
        if (!alive) return;
        setIdentity(activeProf);

        const effectiveBizScope = !ignoreUrlOverride && urlScope === 'business'
          ? true
          : !ignoreUrlOverride && urlScope === 'account'
            ? false
            : activeProf?.scope === 'business' && Boolean(activeProf.businessId);
        const effectiveBizId = !ignoreUrlOverride && urlScope === 'business' && urlBizId
          ? urlBizId
          : effectiveBizScope
            ? (activeProf?.businessId || '')
            : '';
        const effectiveBizName = !ignoreUrlOverride && urlScope === 'business' && urlBizName
          ? urlBizName
          : effectiveBizScope
            ? (activeProf?.name || '')
            : '';

        const matchesActiveScope = (n: any) => {
          const title = String(n?.title || '');
          const msg = String(n?.message || '');
          const isBiz = title.startsWith('[BIZ') || msg.includes('لصفحة المنشأة');
          if (effectiveBizScope) {
            if (!isBiz) return false;
            if (effectiveBizId && title.includes('[BIZ:')) return title.includes(`[BIZ:${effectiveBizId}]`);
            if (effectiveBizName && !title.includes('[BIZ:')) {
              return msg.includes(effectiveBizName) || String(n?.actor_name || '') === effectiveBizName;
            }
            return true;
          }
          return !isBiz;
        };

        // جلب أفاتار المستخدم أو شعار المنشأة للرأس
        if (effectiveBizScope && effectiveBizId) {
          if (activeProf?.businessId === effectiveBizId && activeProf.avatarUrl) {
            setHeaderAvatar(activeProf.avatarUrl);
            setHeaderInitial((activeProf.name || effectiveBizName || 'م').charAt(0));
          } else {
            const { data: biz } = await supabase
              .from('businesses')
              .select('name, logo_url')
              .eq('id', effectiveBizId)
              .maybeSingle();
            if (alive && biz) {
              setHeaderAvatar(biz.logo_url || '');
              setHeaderInitial((biz.name || effectiveBizName || 'م').charAt(0));
            }
          }
        } else {
          const { data: prof } = await supabase
            .from('profiles')
            .select('full_name, avatar_url')
            .eq('id', user.id)
            .maybeSingle();
          if (alive) {
            setHeaderAvatar(prof?.avatar_url || user.user_metadata?.avatar_url || '');
            const nm = prof?.full_name || user.user_metadata?.full_name || 'م';
            setHeaderInitial(nm.charAt(0));
          }
        }

        const [notifRes, supportRes] = await Promise.allSettled([
          supabase
            .from('notifications')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(120),
          supabase
            .from('user_support_messages')
            .select('id, message, reply, status, scope, business_id, metadata, business_name, created_at, updated_at, unread_for_user')
            .eq('user_id', user.id)
            .not('reply', 'is', null)
            .order('updated_at', { ascending: false })
            .limit(40),
        ]);

        const notifRows =
          notifRes.status === 'fulfilled' && !notifRes.value.error ? notifRes.value.data || [] : [];

        const mappedNotifs: AppNotification[] = notifRows.filter(matchesActiveScope).map((n: any) => {
          const cls = classifyNotification(n);
          const cleanTitle = String(n.title || '').replace(/^\[BIZ(?::[^\]]+)?\]\s*/i, '');
          return {
            id: String(n.id),
            targetUserId: n.user_id,
            actorId: n.actor_id || 'system',
            actorName: n.actor_name || 'إدارة يمن ريتنج',
            actorAvatar: n.actor_avatar || ((cls.category === 'admin_signal' || !n.actor_id || n.actor_id === 'system' || String(n.actor_name || '').includes('يمن ريتنج')) ? '/yr-community-logo.jpg' : ''),
            actorVerified: cls.actorVerified,
            type: cls.uiType,
            category: cls.category,
            title: cleanTitle,
            text: n.message || cleanTitle || '',
            targetPostId: n.post_id || null,
            createdAt: formatTimeLabel(n.created_at),
            createdAtRaw: new Date(n.created_at || Date.now()).getTime(),
            isRead: Boolean(n.read),
            sourceTable: 'notifications',
          };
        });

        // دمج ردود الدعم الفني مباشرة في تبويب الإشارات إن لم تكن مكررة
        const supportRows =
          supportRes.status === 'fulfilled' && !supportRes.value.error ? supportRes.value.data || [] : [];

        const existingReplySnippets = new Set(
          mappedNotifs.map((m) => m.text.slice(0, 45))
        );

        const mappedSupport: AppNotification[] = supportRows
          .filter((s: any) => {
            const sScope = s?.scope || s?.metadata?.scope;
            const sBizId = s?.business_id || s?.metadata?.business_id;
            const isBizSupport =
              sScope === 'business' ||
              Boolean(sBizId) ||
              String(s?.message || '').includes('لوحة المالك') ||
              String(s?.message || '').includes('[دعم المنشأة');
            if (effectiveBizScope) {
              if (!isBizSupport) return false;
              if (effectiveBizId && sBizId) return sBizId === effectiveBizId;
              return true;
            }
            return !isBizSupport;
          })
          .filter((s: any) => s.reply && !existingReplySnippets.has(String(s.reply).slice(0, 45)))
          .map((s: any) => {
            const stamp = s.updated_at || s.created_at;
            return {
              id: `support_${s.id}`,
              targetUserId: user.id,
              actorId: 'admin_support',
              actorName: 'الدعم الفني · الإدارة العامة',
              actorAvatar: '/yr-community-logo.jpg',
              actorVerified: true,
              type: 'support' as const,
              category: 'admin_signal' as const,
              title: 'رد جديد من الدعم الفني',
              text: String(s.reply || ''),
              targetPostId: null,
              createdAt: formatTimeLabel(stamp),
              createdAtRaw: new Date(stamp || Date.now()).getTime(),
              isRead: !Boolean(s.unread_for_user),
              sourceTable: 'support',
            };
          });

        const combined = [...mappedNotifs, ...mappedSupport].sort(
          (a, b) => b.createdAtRaw - a.createdAtRaw
        );

        if (!alive) return;
        setNotifications(combined);

        // الفتح التلقائي على التبويب الذي فيه الإشعار غير المقروء
        if (!hasAutoSelectedTabRef.current && !urlTabParam) {
          hasAutoSelectedTabRef.current = true;
          const unreadItems = combined.filter((item) => !item.isRead);
          if (unreadItems.length > 0) {
            const newestUnread = unreadItems[0];
            if (newestUnread.category === 'admin_signal') {
              setActiveTab('mentions');
            } else if (
              unreadItems.some((i) => i.category === 'admin_signal') &&
              !unreadItems.some((i) => i.category === 'general')
            ) {
              setActiveTab('mentions');
            } else {
              setActiveTab('notifications');
            }
          }
        }
      } catch {
        if (alive) setNotifications([]);
      } finally {
        if (alive) setLoading(false);
      }
    };

    loadFromDB();

    const channel = supabase
      .channel(`notifications-changes-${identityVersion}-${urlScope || 'auto'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
        void loadFromDB();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_support_messages' }, () => {
        void loadFromDB();
      })
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [identityVersion, ignoreUrlOverride, urlScope, urlBizId, urlBizName, urlTabParam]);

  const getListForTab = (tabId: NotifTabId) => {
    if (tabId === 'notifications') {
      return notifications.filter((n) => n.category === 'general');
    }
    if (tabId === 'mentions') {
      return notifications.filter((n) => n.category === 'admin_signal');
    }
    return notifications.filter((n) => n.actorVerified || n.type === 'verification');
  };

  const unreadByTab: Record<NotifTabId, number> = {
    notifications: getListForTab('notifications').filter((n) => !n.isRead).length,
    mentions: getListForTab('mentions').filter((n) => !n.isRead).length,
    verified: getListForTab('verified').filter((n) => !n.isRead).length,
  };
  const totalUnreadCount = notifications.filter((n) => !n.isRead).length;

  const switchTabWithSlide = (targetTab: NotifTabId) => {
    if (targetTab === activeTab) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const curIdx = TAB_ORDER.indexOf(activeTab);
    const targetIdx = TAB_ORDER.indexOf(targetTab);
    if (curIdx === -1 || targetIdx === -1) {
      setActiveTab(targetTab);
      return;
    }
    if (pagerSettleTimerRef.current) {
      window.clearTimeout(pagerSettleTimerRef.current);
      pagerSettleTimerRef.current = null;
    }
    const dir: 'next' | 'prev' = targetIdx > curIdx ? 'next' : 'prev';
    setIsSwiping(false);
    setIsPagerAnimating(false);
    setSwipePx(0);
    setDragDirection(null);
    setPagerTransition({ fromTab: activeTab, toTab: targetTab, dir, active: false });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setPagerTransition((prev) => (prev && prev.toTab === targetTab ? { ...prev, active: true } : prev));
        setTabSwipeDelta(targetIdx - curIdx);
      });
    });
    pagerSettleTimerRef.current = window.setTimeout(() => {
      setActiveTab(targetTab);
      setPagerTransition(null);
      setTabSwipeDelta(0);
      pagerSettleTimerRef.current = null;
    }, 240);
  };

  // السحب الأفقي من اليسار لليمين والعكس بين تبويبات الإشعارات مثل X
  const currentTabIdx = TAB_ORDER.indexOf(activeTab);
  const prevTabId = currentTabIdx > 0 ? TAB_ORDER[currentTabIdx - 1] : null;
  const nextTabId = currentTabIdx < TAB_ORDER.length - 1 ? TAB_ORDER[currentTabIdx + 1] : null;

  useEffect(() => {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let swipeLock: 'none' | 'horizontal' | 'vertical' = 'none';

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || isTransitioningRef.current) {
        swipeLock = 'vertical';
        return;
      }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      swipeLock = 'none';
    };

    const onTouchMove = (e: TouchEvent) => {
      if (swipeLock === 'vertical' || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;

      if (swipeLock === 'none') {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          swipeLock = 'vertical';
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          swipeLock = 'horizontal';
          setIsSwiping(true);
        } else {
          return;
        }
      }

      if (swipeLock === 'horizontal') {
        if (e.cancelable) e.preventDefault();
        const width = pagerViewportRef.current?.clientWidth || window.innerWidth || 360;
        let clampedDx = 0;
        if (dx > 0) {
          if (nextTabId) {
            clampedDx = Math.min(width, dx);
            setDragDirection('next');
            setTabSwipeDelta(Math.min(1, clampedDx / width));
          } else {
            clampedDx = Math.min(40, dx * 0.18);
            setDragDirection(null);
            setTabSwipeDelta(0);
          }
        } else if (dx < 0) {
          if (prevTabId) {
            clampedDx = Math.max(-width, dx);
            setDragDirection('prev');
            setTabSwipeDelta(-Math.min(1, Math.abs(clampedDx) / width));
          } else {
            clampedDx = Math.max(-40, dx * 0.18);
            setDragDirection(null);
            setTabSwipeDelta(0);
          }
        }
        setSwipePx(clampedDx);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (swipeLock !== 'horizontal') {
        swipeLock = 'none';
        return;
      }
      swipeLock = 'none';
      setIsSwiping(false);

      const dx = e.changedTouches[0].clientX - touchStartX;
      const elapsed = Math.max(1, Date.now() - touchStartTime);
      const velocity = Math.abs(dx) / elapsed;
      const width = pagerViewportRef.current?.clientWidth || window.innerWidth || 360;
      const committed = Math.abs(dx) > width * 0.24 || (velocity > 0.35 && Math.abs(dx) > 38);

      if (pagerSettleTimerRef.current) {
        window.clearTimeout(pagerSettleTimerRef.current);
        pagerSettleTimerRef.current = null;
      }

      if (committed && dx > 0 && nextTabId) {
        setIsPagerAnimating(true);
        setDragDirection('next');
        setSwipePx(width);
        setTabSwipeDelta(1);
        pagerSettleTimerRef.current = window.setTimeout(() => {
          setActiveTab(nextTabId);
          setIsPagerAnimating(false);
          setSwipePx(0);
          setTabSwipeDelta(0);
          setDragDirection(null);
          pagerSettleTimerRef.current = null;
        }, 240);
      } else if (committed && dx < 0 && prevTabId) {
        setIsPagerAnimating(true);
        setDragDirection('prev');
        setSwipePx(-width);
        setTabSwipeDelta(-1);
        pagerSettleTimerRef.current = window.setTimeout(() => {
          setActiveTab(prevTabId);
          setIsPagerAnimating(false);
          setSwipePx(0);
          setTabSwipeDelta(0);
          setDragDirection(null);
          pagerSettleTimerRef.current = null;
        }, 240);
      } else {
        setIsPagerAnimating(true);
        setSwipePx(0);
        setTabSwipeDelta(0);
        pagerSettleTimerRef.current = window.setTimeout(() => {
          setIsPagerAnimating(false);
          setDragDirection(null);
          pagerSettleTimerRef.current = null;
        }, 240);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [activeTab, prevTabId, nextTabId]);

  const handleMarkAllAsRead = async () => {
    const unreadNotifIds = notifications
      .filter((n) => !n.isRead && n.sourceTable === 'notifications')
      .map((n) => n.id);
    const unreadSupportIds = notifications
      .filter((n) => !n.isRead && n.sourceTable === 'support')
      .map((n) => n.id.replace('support_', ''));

    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (currentUserId) {
      if (unreadNotifIds.length > 0) {
        try {
          await supabase.from('notifications').update({ read: true }).in('id', unreadNotifIds);
        } catch {}
      }
      if (unreadSupportIds.length > 0) {
        try {
          await supabase.from('user_support_messages').update({ unread_for_user: false }).in('id', unreadSupportIds);
        } catch {}
      }
    }
    dispatchNotificationsUpdated();
    showToast('تم تحديد جميع التنبيهات كمقروءة');
  };

  const handleDeleteNotif = async (n: AppNotification, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((item) => item.id !== n.id));
    if (n.sourceTable === 'notifications') {
      try {
        await supabase.from('notifications').delete().eq('id', n.id);
      } catch {}
    }
    dispatchNotificationsUpdated();
    showToast('تم حذف التنبيه');
  };

  const handleNotifClick = async (n: AppNotification) => {
    setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)));
    if (n.sourceTable === 'notifications') {
      try {
        await supabase.from('notifications').update({ read: true }).eq('id', n.id);
      } catch {}
    } else if (n.sourceTable === 'support') {
      try {
        await supabase
          .from('user_support_messages')
          .update({ unread_for_user: false })
          .eq('id', n.id.replace('support_', ''));
      } catch {}
    }
    dispatchNotificationsUpdated();

    if (n.type === 'support') {
      if (isBizScope) setSavedIdentityScope('business');
      navigate('/support');
      return;
    }

    if (n.targetPostId) {
      navigate(`/tweet/${n.targetPostId}`);
      return;
    }

    if (isBizScope) {
      if (n.type === 'verification') {
        navigate(`/premium?scope=business&businessId=${bizId}&businessName=${encodeURIComponent(bizName)}`);
      } else if (n.type === 'follow') {
        navigate(bizId ? `/business-page/${bizId}` : '/feed');
      } else if (n.text.includes('إعلان') || n.text.includes('بانر') || n.text.includes('راعي') || n.text.includes('باقة')) {
        navigate(bizId ? `/owner?id=${bizId}&tab=ads` : '/owner?tab=ads');
      } else if (n.text.includes('تقييم')) {
        navigate(bizId ? `/owner?id=${bizId}&tab=reviews` : '/owner?tab=reviews');
      } else {
        navigate(bizId ? `/owner?id=${bizId}` : '/owner');
      }
      return;
    }

    if (n.type === 'verification') {
      navigate('/premium');
    } else if (n.type === 'follow' && n.actorId !== 'system') {
      navigate(`/account?id=${n.actorId}`);
    } else {
      navigate('/feed');
    }
  };

  const renderTypeIcon = (n: AppNotification) => {
    if (n.type === 'like') return <Heart size={18} className="fill-rose-500 text-rose-500" />;
    if (n.type === 'comment') return <MessageCircle size={18} className="text-sky-400" />;
    if (n.type === 'repost') return <Repeat2 size={18} className="text-emerald-400" />;
    if (n.type === 'follow') return <UserPlus size={18} className="text-sky-400" />;
    if (n.type === 'warning') return <ShieldAlert size={18} className="text-rose-400" />;
    if (n.type === 'support') return <Headphones size={18} className="text-emerald-400" />;
    if (n.type === 'verification') return <BadgeCheck size={18} className="text-purple-400" />;
    return <Sparkles size={18} className="text-purple-400" />;
  };

  const renderTabPane = (tabId: NotifTabId) => {
    const items = getListForTab(tabId);
    if (loading) {
      return (
        <div className="py-20 text-center text-xs text-[#6B7280]">
          جاري تحميل التنبيهات...
        </div>
      );
    }

    if (items.length === 0) {
      const emptyTitle =
        tabId === 'mentions'
          ? 'لا توجد إشارات إدارية حالياً'
          : tabId === 'verified'
            ? 'لا توجد تنبيهات موثقة حالياً'
            : 'لا توجد إشعارات حالياً';
      const emptyDesc =
        tabId === 'mentions'
          ? 'ستظهر هنا رسائل الدعم الفني، إشعارات التوثيق، التحذيرات، ورسائل الإدارة العامة.'
          : isBizScope
            ? 'ستصل هنا تنبيهات التقييمات والإعلانات والتفاعلات الخاصة بمنشأتك.'
            : 'ستظهر هنا الإعجابات والردود والمتابعات وكل جديد.';
      return (
        <div className="text-center py-24 text-[#6B7280] text-xs px-6">
          <div className="w-12 h-12 rounded-full bg-[#16181C] flex items-center justify-center mx-auto mb-3 text-[#171717]">
            <Bell size={22} />
          </div>
          <h3 className="text-sm font-bold text-[#171717] mb-1">{emptyTitle}</h3>
          <p className="text-xs text-[#6B7280] leading-relaxed">{emptyDesc}</p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-[#E5E7EB]/50">
        {items.map((n) => (
          <div
            key={n.id}
            onClick={() => handleNotifClick(n)}
            className={`px-4 py-3.5 flex items-start gap-3 transition cursor-pointer hover:bg-white/[0.025] ${
              !n.isRead ? 'bg-white/[0.03]' : ''
            }`}
          >
            {/* أيقونة النوع على اليمين مثل X */}
            <div className="w-6 flex justify-center shrink-0 pt-1">
              {renderTypeIcon(n)}
            </div>

            {/* المحتوى */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {n.actorAvatar ? (
                    <img
                      src={n.actorAvatar}
                      alt=""
                      className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#E5E7EB]/50"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#16181C] flex items-center justify-center text-xs font-bold text-[#171717] shrink-0">
                      {n.actorName ? n.actorName[0] : 'ي'}
                    </div>
                  )}
                  <div className="flex items-center gap-1 min-w-0 flex-wrap">
                    <span className="font-bold text-[13.5px] text-[#171717] truncate max-w-[170px]">
                      {n.actorName}
                    </span>
                    {n.actorVerified && <VerifiedBadge type="gold" size={13} className="shrink-0" />}
                    <span className="text-[11.5px] text-[#6B7280] whitespace-nowrap">
                      · {n.createdAt}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />}
                  <button
                    onClick={(e) => handleDeleteNotif(n, e)}
                    className="text-[#6B7280] hover:text-rose-400 p-1 rounded-full transition cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {n.title && n.title !== n.text && (
                <p className="mt-1 text-xs font-bold text-[#171717]/90">{n.title}</p>
              )}
              <p className="mt-1 text-[13px] text-[#374151] leading-relaxed break-words">
                {n.text}
              </p>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const tabs: { id: NotifTabId; label: string; unread: number }[] = [
    { id: 'notifications', label: 'الإشعارات', unread: unreadByTab.notifications },
    { id: 'mentions', label: 'الإشارات', unread: unreadByTab.mentions },
    { id: 'verified', label: 'موثق', unread: unreadByTab.verified },
  ];

  const activeTabIdx = TAB_ORDER.indexOf(activeTab);
  const tabWidthPct = 100 / tabs.length;
  const indicatorPos = Math.max(0, Math.min(tabs.length - 1, activeTabIdx + tabSwipeDelta));
  const isPagerIdle = !isSwiping && !isPagerAnimating && !pagerTransition;

  type PaneItem = {
    tabId: NotifTabId;
    isPrimary: boolean;
    transform: string;
    animate: boolean;
    zIndex: number;
  };

  const panesToRender: PaneItem[] = [];
  if (pagerTransition) {
    const exitX = pagerTransition.dir === 'next' ? '100%' : '-100%';
    const enterX = pagerTransition.dir === 'next' ? '-100%' : '100%';
    panesToRender.push({
      tabId: pagerTransition.fromTab,
      isPrimary: true,
      transform: pagerTransition.active ? `translate3d(${exitX}, 0, 0)` : 'translate3d(0, 0, 0)',
      animate: pagerTransition.active,
      zIndex: 1,
    });
    if (pagerTransition.toTab !== pagerTransition.fromTab) {
      panesToRender.push({
        tabId: pagerTransition.toTab,
        isPrimary: false,
        transform: pagerTransition.active ? 'translate3d(0, 0, 0)' : `translate3d(${enterX}, 0, 0)`,
        animate: pagerTransition.active,
        zIndex: 2,
      });
    }
  } else if (isSwiping || isPagerAnimating) {
    const activeTransform = isSwiping
      ? `translate3d(${swipePx}px, 0, 0)`
      : swipePx > 0
        ? 'translate3d(100%, 0, 0)'
        : swipePx < 0
          ? 'translate3d(-100%, 0, 0)'
          : 'translate3d(0, 0, 0)';
    panesToRender.push({
      tabId: activeTab,
      isPrimary: true,
      transform: activeTransform,
      animate: isPagerAnimating,
      zIndex: 1,
    });
    const activeDir = swipePx > 0 ? 'next' : swipePx < 0 ? 'prev' : dragDirection;
    if (activeDir === 'next' && nextTabId) {
      panesToRender.push({
        tabId: nextTabId,
        isPrimary: false,
        transform: isSwiping
          ? `translate3d(calc(-100% + ${swipePx}px), 0, 0)`
          : swipePx > 0
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(-100%, 0, 0)',
        animate: isPagerAnimating,
        zIndex: 2,
      });
    } else if (activeDir === 'prev' && prevTabId) {
      panesToRender.push({
        tabId: prevTabId,
        isPrimary: false,
        transform: isSwiping
          ? `translate3d(calc(100% + ${swipePx}px), 0, 0)`
          : swipePx < 0
            ? 'translate3d(0, 0, 0)'
            : 'translate3d(100%, 0, 0)',
        animate: isPagerAnimating,
        zIndex: 2,
      });
    }
  } else {
    panesToRender.push({
      tabId: activeTab,
      isPrimary: true,
      transform: 'translate3d(0, 0, 0)',
      animate: false,
      zIndex: 1,
    });
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#374151] font-['Tahoma',sans-serif] pb-28" dir="rtl">
      {toastMsg && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#C8102E] text-white px-5 py-2 rounded-full text-xs font-black shadow-2xl flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* هيدر X المطابق تماماً */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md">
        <div className="px-4 py-2.5 flex items-center justify-between relative">
          {/* اليمين: أفاتار المستخدم أو المالك + رجوع للمنشأة */}
          <div className="flex items-center gap-2 shrink-0">
            {cameFromOwner && !ignoreUrlOverride && (
              <button
                onClick={() => navigate(bizId ? `/owner?id=${bizId}` : '/owner')}
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] text-[#171717] flex items-center justify-center transition cursor-pointer"
                title="العودة للوحة المنشأة"
              >
                <ArrowRight size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('yr-open-side-drawer'))}
              className="relative shrink-0 cursor-pointer"
              title="القائمة الجانبية وتبديل الهوية"
              aria-label="فتح القائمة الجانبية"
            >
              <div className="w-8 h-8 rounded-full bg-[#16181C] border border-[#E5E7EB]/60 overflow-hidden flex items-center justify-center text-xs font-bold text-[#171717]">
                {headerAvatar ? (
                  <img src={headerAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span>{headerInitial}</span>
                )}
              </div>
              {totalUnreadCount > 0 && (
                <span className="absolute -top-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-[#C8102E] border-2 border-black" />
              )}
            </button>
          </div>

          {/* الوسط: العنوان */}
          <div className="text-center min-w-0 px-2">
            <h1 className="text-[16px] font-black text-[#171717] leading-tight truncate">التنبيهات</h1>
            <p className="text-[10.5px] text-[#6B7280] truncate max-w-[170px] mx-auto">
              {isBizScope ? (bizName || 'المنشأة') : (identity?.name || 'الحساب الشخصي')}
            </p>
          </div>

          {/* اليسار: تحديد الكل كمقروء (أبيض) */}
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            className="px-2.5 py-1 rounded-full bg-[#C8102E] text-white text-[11px] font-black flex items-center gap-1 hover:bg-[#A30B24] transition shrink-0 cursor-pointer disabled:opacity-35"
            disabled={totalUnreadCount === 0}
            title="تحديد الكل كمقروء"
          >
            <Check size={13} />
            <span className={totalUnreadCount > 0 ? 'text-[#DC2626] font-black' : ''}>
              {totalUnreadCount > 0 ? totalUnreadCount : 'الكل'}
            </span>
          </button>
        </div>

        {/* شريط التبويبات الثلاثة + خط أبيض نحيف تحت التبويب النشط */}
        <div className="relative flex items-center border-b border-[#E5E7EB]/40 bg-[#FFFFFF]">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTabWithSlide(tab.id)}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className={`flex-1 py-3 flex items-center justify-center gap-1.5 text-[13px] transition cursor-pointer relative ${
                  isActive ? 'text-[#171717] font-black' : 'text-[#6B7280] font-bold hover:text-[#171717]'
                }`}
              >
                {isActive && tab.id === 'notifications' && (
                  <Bell size={14} className="text-[#171717] shrink-0" />
                )}
                <span>{tab.label}</span>
                {tab.unread > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0" />
                )}
              </button>
            );
          })}
          <div
            className="pointer-events-none absolute bottom-0 flex justify-center"
            style={{
              width: `${tabWidthPct}%`,
              right: `${indicatorPos * tabWidthPct}%`,
              transition:
                isPagerAnimating || pagerTransition?.active
                  ? 'right 240ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
            }}
          >
            <div className="w-[72%] h-[2px] bg-[#C8102E] rounded-full" />
          </div>
        </div>
      </header>

      {/* صفحات التبويبات المتمررة أفقياً */}
      <div ref={pagerViewportRef} className="relative w-full overflow-x-clip touch-pan-y">
        {panesToRender.map((pane) => {
          const useTransformLayer = !isPagerIdle;
          return (
            <div
              key={pane.tabId}
              className={
                pane.isPrimary
                  ? `relative w-full bg-[#FFFFFF] min-h-[75vh]${useTransformLayer ? ' will-change-transform' : ''}`
                  : 'absolute top-0 left-0 right-0 w-full bg-[#FFFFFF] min-h-[75vh] will-change-transform'
              }
              style={
                useTransformLayer
                  ? {
                      zIndex: pane.zIndex,
                      transform: pane.transform,
                      transition: pane.animate ? 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
                    }
                  : undefined
              }
            >
              {renderTabPane(pane.tabId)}
            </div>
          );
        })}
      </div>

      <MobileBottomNav onNavigate={(path) => navigate(path)} />
    </div>
  );
};
