import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  Mail,
  BadgeCheck,
  Settings,
  HelpCircle,
  Headphones,
  Building2,
  User as UserIcon,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  ActiveIdentityProfile,
  loadActiveIdentityProfile,
  setSavedIdentityScope,
} from '../../services/identityService';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { fetchUnreadDmCount } from '../../services/dmService';

interface SideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onRequireAuth?: () => void;
  openDragPx?: number | null;
}

export const SideDrawer: React.FC<SideDrawerProps> = ({ isOpen, onClose, onRequireAuth, openDragPx = null }) => {
  const navigate = useNavigate();
  const [identity, setIdentity] = useState<ActiveIdentityProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [unreadDmCount, setUnreadDmCount] = useState(0);

  useEffect(() => {
    if (!identity?.userId) { setUnreadDmCount(0); return; }
    let active = true;
    const refreshDmBadge = async () => {
      const cnt = await fetchUnreadDmCount({
        scope: identity.scope,
        userId: identity.userId,
        businessId: identity.businessId,
      });
      if (active) setUnreadDmCount(cnt);
    };
    void refreshDmBadge();
    const ch = supabase
      .channel(`drawer-dm-${identity.userId}-${identity.scope}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'direct_messages' }, () => {
        void refreshDmBadge();
      })
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(ch);
    };
  }, [identity?.userId, identity?.scope, identity?.businessId, isOpen]);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const loadIdentity = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setIdentity(null);
        return;
      }
      const data = await loadActiveIdentityProfile(session.user.id);
      setIdentity(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setDragOffsetX(0);
      setIsDragging(false);
      loadIdentity();
    }
  }, [isOpen, loadIdentity]);

  useEffect(() => {
    const onIdentityChange = () => loadIdentity();
    window.addEventListener('yr-identity-change', onIdentityChange);
    return () => window.removeEventListener('yr-identity-change', onIdentityChange);
  }, [loadIdentity]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isOpen || e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    setIsDragging(false);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isOpen || !touchStartRef.current) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = Math.abs(e.touches[0].clientY - touchStartRef.current.y);
    if (!isDragging && dy > 25 && dy > Math.abs(dx)) {
      touchStartRef.current = null;
      return;
    }
    if (dx > 8 && dx > dy) {
      setIsDragging(true);
      setDragOffsetX(Math.min(340, dx));
    }
  };

  const handleTouchEnd = () => {
    if (!touchStartRef.current) {
      setIsDragging(false);
      setDragOffsetX(0);
      return;
    }
    const shouldClose = dragOffsetX > 65;
    touchStartRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
    if (shouldClose) onClose();
  };

  const openActiveProfile = () => {
    onClose();
    if (!identity) {
      if (onRequireAuth) onRequireAuth();
      else navigate('/account');
      return;
    }
    if (identity.scope === 'business' && identity.businessId && identity.businessPage) {
      navigate(`/business-page/${identity.businessId}`, {
        state: { ...identity.businessPage, isOwner: true },
      });
    } else {
      navigate('/account');
    }
  };

  const go = (path: string, requiresUser = false) => {
    onClose();
    if (requiresUser && !identity) {
      if (onRequireAuth) onRequireAuth();
      else navigate('/account');
      return;
    }
    navigate(path);
  };

  const toggleIdentity = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!identity?.hasBusinessPage) return;
    setSavedIdentityScope(identity.scope === 'business' ? 'personal' : 'business');
  };

  const menuItems = [
    { id: 'subscriptions', label: 'العضوية والاشتراكات', icon: BadgeCheck, path: '/subscriptions', requiresUser: true },
    { id: 'messages', label: 'الرسائل الخاصة', icon: Mail, path: '/messages', requiresUser: true },
    { id: 'bookmarks', label: 'السجل', icon: Bookmark, path: '/bookmarks', requiresUser: true },
    { id: 'settings', label: 'الإعدادات والخصوصية', icon: Settings, path: '/settings', requiresUser: true },
    { id: 'help', label: 'مركز المساعدة', icon: HelpCircle, path: '/help', requiresUser: false },
    { id: 'support', label: 'التواصل والدعم', icon: Headphones, path: '/support', requiresUser: true },
  ];

  const isOpeningDrag = !isOpen && openDragPx !== null && openDragPx > 0;
  const visibleState = isOpen || isOpeningDrag;
  const backdropOpacity = isOpen
    ? Math.max(0.1, 1 - dragOffsetX / 320)
    : isOpeningDrag
      ? Math.min(1, (openDragPx || 0) / 260)
      : 0;

  return (
    <div
      data-global-drawer="true"
      aria-hidden={!visibleState}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`fixed inset-0 z-[120] ${visibleState ? 'pointer-events-auto visible' : 'pointer-events-none invisible'}`}
      dir="rtl"
    >
      <div
        style={{ opacity: backdropOpacity }}
        className={`fixed inset-0 bg-black/70 backdrop-blur-[2px] ${(isDragging || isOpeningDrag) ? '' : 'transition-opacity duration-300'} ${visibleState ? 'pointer-events-auto visible' : 'pointer-events-none invisible'}`}
        onClick={onClose}
      />

      <aside
        role={isOpen ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label="القائمة الجانبية"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: isOpen
            ? (dragOffsetX > 0 ? `translateX(${dragOffsetX}px)` : 'translateX(0)')
            : isOpeningDrag
              ? `translateX(calc(100% - ${openDragPx}px))`
              : 'translateX(100%)',
        }}
        className={`fixed top-0 bottom-0 right-0 w-[80vw] max-w-[300px] bg-black border-l border-[#2F3336]/75 shadow-2xl flex flex-col overflow-hidden will-change-transform ${(isDragging || isOpeningDrag) ? '' : 'transition-transform duration-300 ease-out'}`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={openActiveProfile}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openActiveProfile(); }}
          className="px-5 pt-5 pb-4 cursor-pointer shrink-0 select-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-14 h-14 rounded-full bg-[#111] border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0">
              {identity?.avatarUrl ? (
                <img
                  src={identity.avatarUrl}
                  alt={identity.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-lg font-black text-white">
                  {identity?.name ? identity.name[0] : 'ي'}
                </span>
              )}
            </div>

            {identity?.hasBusinessPage && (
              <button
                type="button"
                onClick={toggleIdentity}
                title={identity.scope === 'business' ? 'التبديل إلى الحساب الشخصي' : 'التبديل إلى النشاط التجاري'}
                aria-label="تبديل الهوية"
                className="w-8 h-8 rounded-full border border-[#2F3336] bg-[#0B0B0B] hover:border-white/50 overflow-hidden flex items-center justify-center text-[#E7E9EA] transition shrink-0"
              >
                {identity.scope === 'business' ? (
                  <UserIcon size={15} />
                ) : identity.businessPage?.avatarUrl ? (
                  <img src={identity.businessPage.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Building2 size={15} className="text-[#FFC500]" />
                )}
              </button>
            )}
          </div>

          {loading ? (
            <div className="mt-3 space-y-2">
              <div className="h-4 w-28 bg-zinc-900 rounded animate-pulse" />
              <div className="h-3 w-20 bg-zinc-900 rounded animate-pulse" />
            </div>
          ) : identity ? (
            <>
              <div className="mt-2.5 flex items-center gap-1.5 min-w-0">
                <span className="font-black text-[15px] leading-snug text-[#E7E9EA] truncate">
                  {identity.name}
                </span>
                {identity.verificationType && identity.verificationType !== 'none' && (
                  <VerifiedBadge type={identity.verificationType as any} size={15} />
                )}
              </div>
              <div className="text-[12.5px] text-[#71767B] truncate mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>
                @{identity.username}
              </div>

              <div className="mt-3 flex items-center gap-4 text-[12.5px]">
                {identity.scope === 'personal' && (
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-[#E7E9EA] tabular-nums">{identity.followingCount}</span>
                    <span className="text-[#71767B]">متابَعة</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#E7E9EA] tabular-nums">{identity.followersCount}</span>
                  <span className="text-[#71767B]">متابِعاً</span>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-3">
              <p className="text-[15px] font-black text-[#E7E9EA]">زائر يمن ريتنج</p>
              <p className="text-[12px] text-[#FFC500] mt-1 font-bold">اضغط لتسجيل الدخول أو إنشاء حساب</p>
            </div>
          )}
        </div>

        <div className="mx-5 border-b border-[#2F3336]/70" />

        <nav className="flex-1 overflow-y-auto py-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.path, item.requiresUser)}
                className="w-full px-5 py-3 flex items-center gap-4 text-right hover:bg-white/[0.04] active:bg-white/[0.08] transition"
              >
                <div className="relative shrink-0">
                  <Icon size={19} strokeWidth={1.8} className="text-[#E7E9EA]" />
                  {item.id === 'messages' && unreadDmCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] rounded-full bg-[#DC2626] text-white text-[9px] font-semibold flex items-center justify-center px-1 animate-pulse">
                      {unreadDmCount > 99 ? '99+' : unreadDmCount}
                    </span>
                  )}
                </div>
                <span className="text-[14.5px] font-bold text-[#E7E9EA] truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
};
