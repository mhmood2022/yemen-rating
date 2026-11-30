import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Bookmark,
  Crown,
  Settings,
  HelpCircle,
  Headphones,
  ChevronLeft,
  Building2,
  User as UserIcon,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  ActiveIdentityProfile,
  loadActiveIdentityProfile,
} from '../../services/identityService';
import { VerifiedBadge } from '../common/VerifiedBadge';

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

  const menuItems = [
    { id: 'bookmarks', label: 'السجل', icon: Bookmark, path: '/bookmarks', requiresUser: true },
    { id: 'subscriptions', label: 'العضوية والاشتراكات', icon: Crown, path: '/subscriptions', requiresUser: true },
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
        className={`fixed inset-0 bg-black/75 backdrop-blur-sm ${(isDragging || isOpeningDrag) ? '' : 'transition-opacity duration-300'} ${visibleState ? 'pointer-events-auto visible' : 'pointer-events-none invisible'}`}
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
        className={`fixed top-0 bottom-0 right-0 w-[82vw] max-w-[320px] bg-black border-l border-[#2F3336] shadow-2xl flex flex-col overflow-hidden will-change-transform ${(isDragging || isOpeningDrag) ? '' : 'transition-transform duration-300 ease-out'}`}
      >
        {/* زر إغلاق + شارة الهوية */}
        <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111] border border-[#2F3336] text-[11px] font-bold text-[#71767B]">
            {identity?.scope === 'business' ? (
              <>
                <Building2 size={12} className="text-[#FFC500]" />
                <span className="text-white">النشاط التجاري</span>
              </>
            ) : (
              <>
                <UserIcon size={12} className="text-[#FFC500]" />
                <span className="text-white">الحساب الشخصي</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="w-8 h-8 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* 1. رأس القائمة وبيانات الحساب حسب الهوية النشطة */}
        <div
          role="button"
          tabIndex={0}
          onClick={openActiveProfile}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openActiveProfile(); }}
          className="px-5 py-4 border-b border-[#2F3336]/70 cursor-pointer hover:bg-white/[0.03] transition shrink-0"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="w-12 h-12 rounded-full bg-[#111] border border-[#2F3336] overflow-hidden flex items-center justify-center shrink-0">
              {identity?.avatarUrl ? (
                <img
                  src={identity.avatarUrl}
                  alt={identity.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-base font-black text-white">
                  {identity?.name ? identity.name[0] : 'ي'}
                </span>
              )}
            </div>
            <ChevronLeft size={16} className="text-[#71767B] shrink-0" />
          </div>

          {loading ? (
            <div className="mt-3 space-y-2">
              <div className="h-4 w-28 bg-zinc-900 rounded animate-pulse" />
              <div className="h-3 w-20 bg-zinc-900 rounded animate-pulse" />
            </div>
          ) : identity ? (
            <>
              <div className="mt-3 flex items-center gap-1.5 min-w-0">
                <span className="font-black text-[15px] text-white truncate">
                  {identity.name}
                </span>
                {identity.verificationType && identity.verificationType !== 'none' && (
                  <VerifiedBadge type={identity.verificationType as any} size={15} />
                )}
              </div>
              <div className="text-xs text-[#71767B] truncate mt-0.5" dir="ltr" style={{ textAlign: 'right' }}>
                @{identity.username}
              </div>

              <div className="mt-3 flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1">
                  <span className="font-black text-white tabular-nums">{identity.followersCount}</span>
                  <span className="text-[#71767B]">متابِعاً</span>
                </div>
                {identity.scope === 'personal' && (
                  <div className="flex items-center gap-1">
                    <span className="font-black text-white tabular-nums">{identity.followingCount}</span>
                    <span className="text-[#71767B]">متابَعاً</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="mt-3">
              <p className="text-sm font-black text-white">زائر يمن ريتنج</p>
              <p className="text-xs text-[#FFC500] mt-0.5 font-bold">اضغط لتسجيل الدخول أو إنشاء حساب</p>
            </div>
          )}
        </div>

        {/* عناصر القائمة الستة المعتمدة فقط */}
        <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.path, item.requiresUser)}
                className="w-full px-3.5 py-3.5 rounded-xl flex items-center justify-between text-right hover:bg-white/[0.06] active:bg-white/[0.1] transition group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Icon size={20} strokeWidth={1.8} className="text-white group-hover:text-[#FFC500] transition shrink-0" />
                  <span className="text-[15px] font-bold text-white truncate">{item.label}</span>
                </div>
                <ChevronLeft size={16} className="text-[#71767B] shrink-0" />
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-3 border-t border-[#2F3336]/60 text-[11px] text-[#71767B] shrink-0">
          يمن ريتنج — الدليل الوطني والخدمات
        </div>
      </aside>
    </div>
  );
};
