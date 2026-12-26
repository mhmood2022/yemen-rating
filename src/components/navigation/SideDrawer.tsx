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
  Factory,
  Wrench,
  Truck,
  Utensils,
  Smartphone,
  Car,
  Zap,
  User as UserIcon,
  Home,
  Globe,
  ShoppingBag,
  Tag, GraduationCap, School, Hospital, Landmark, Stethoscope, Cog, BadgePercent } from 'lucide-react';
import { fetchCommunitySections, getCachedCommunitySections, isCommunityVisible, isSectionVisible, SECTIONS_UPDATED_EVENT, type CommunitySection } from '../../services/sectionsService';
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

  // إغلاق القائمة بالسحب نحو اليمين (لأنها تفتح من اليمين إلى اليسار)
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

  const [sectionsList, setSectionsList] = useState<CommunitySection[]>(() => getCachedCommunitySections());
  useEffect(() => {
    fetchCommunitySections().then(setSectionsList).catch(() => {});
    const onSec = () => setSectionsList(getCachedCommunitySections());
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);
  const marketVisible = isSectionVisible('market', sectionsList);
  const offersVisible = isSectionVisible('offers', sectionsList);
  const communityVisible = isCommunityVisible(sectionsList);
  const weddingVisible = isSectionVisible('wedding_guide', sectionsList);
  const factoriesVisible = isSectionVisible('factories', sectionsList);
  const workshopsVisible = isSectionVisible('workshops', sectionsList);
  const transportVisible = isSectionVisible('transport', sectionsList);
  const restaurantsVisible = isSectionVisible('restaurants', sectionsList);
  const universitiesVisible = isSectionVisible('universities', sectionsList);
  const schoolsVisible = isSectionVisible('schools', sectionsList);
  const hospitalsVisible = isSectionVisible('hospitals', sectionsList);
  const banksVisible = isSectionVisible('banks', sectionsList);
  const educationVisible = isSectionVisible('education', sectionsList);
  const autoServicesVisible = isSectionVisible('auto-services', sectionsList);
  const phonesVisible = isSectionVisible('phones', sectionsList);
  const carsVisible = isSectionVisible('cars', sectionsList);
  const energyVisible = isSectionVisible('energy', sectionsList);

  const menuItems = [
    { id: 'home', label: 'الرئيسية التجارية', icon: Home, path: '/', requiresUser: false },
    ...(marketVisible ? [{ id: 'market', label: 'السوق المركزي', icon: ShoppingBag, path: '/market', requiresUser: false }] : []),
    ...(offersVisible ? [{ id: 'offers', label: 'العروض والتخفيضات', icon: Tag, path: '/offers', requiresUser: false }] : []),
    { id: 'businesses', label: 'دليل المنشآت', icon: Building2, path: '/businesses', requiresUser: false },
    ...(banksVisible ? [{ id: 'banks', label: 'دليل البنوك والصرافة', icon: Landmark, path: '/banks', requiresUser: false }] : []),
    ...(educationVisible ? [{ id: 'education', label: 'دليل التعليم (جامعات·مدارس·معاهد)', icon: GraduationCap, path: '/education', requiresUser: false }] : []),
    ...(hospitalsVisible ? [{ id: 'hospitals', label: 'الدليل الطبي والمستشفيات', icon: Stethoscope, path: '/hospitals', requiresUser: false }] : []),
    ...(restaurantsVisible ? [{ id: 'restaurants', label: 'دليل المطاعم والكافيهات', icon: Utensils, path: '/restaurants', requiresUser: false }] : []),
    ...(autoServicesVisible ? [{ id: 'auto-services', label: 'دليل السيارات وخدماتها', icon: Cog, path: '/auto-services', requiresUser: false }] : []),
    ...(transportVisible ? [{ id: 'transport', label: 'دليل النقل والشحن', icon: Truck, path: '/transport', requiresUser: false }] : []),
    ...(factoriesVisible ? [{ id: 'factories', label: 'دليل المصانع', icon: Factory, path: '/factories', requiresUser: false }] : []),
    ...(workshopsVisible ? [{ id: 'workshops', label: 'دليل الورش والخدمات', icon: Wrench, path: '/workshops', requiresUser: false }] : []),
    ...(phonesVisible ? [{ id: 'phones', label: 'سوق الهاتف', icon: Smartphone, path: '/phones', requiresUser: false }] : []),
    ...(carsVisible ? [{ id: 'cars', label: 'سوق السيارات', icon: Car, path: '/cars', requiresUser: false }] : []),
    ...(energyVisible ? [{ id: 'energy', label: 'سوق الطاقة', icon: Zap, path: '/energy', requiresUser: false }] : []),
    ...(weddingVisible ? [{ id: 'wedding_guide', label: 'دليل العرسان', icon: Globe, path: '/wedding-guide', requiresUser: false }] : []),
    ...(communityVisible ? [{ id: 'community', label: 'المجتمع والمنشورات', icon: Globe, path: '/community', requiresUser: false }] : []),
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
        className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] ${(isDragging || isOpeningDrag) ? '' : 'transition-opacity duration-300'} ${visibleState ? 'pointer-events-auto visible' : 'pointer-events-none invisible'}`}
        onClick={onClose}
      />

      {/* تفتح منزلقة من اليمين إلى اليسار بخلفية ثلجية #F2F3F5 */}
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
        className={`fixed top-0 bottom-0 right-0 w-[80vw] max-w-[300px] bg-[#F2F3F5] border-l border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden will-change-transform ${(isDragging || isOpeningDrag) ? '' : 'transition-transform duration-300 ease-out'}`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={openActiveProfile}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openActiveProfile(); }}
          className="m-2.5 px-4 py-4 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_8px_rgba(15,23,42,0.04)] cursor-pointer shrink-0 select-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div style={{ width: 48, height: 48 }} className="w-12 h-12 rounded-full bg-[#F2F3F5] border border-[#E5E7EB] overflow-hidden flex items-center justify-center shrink-0">
              {identity?.avatarUrl ? (
                <img
                  src={identity.avatarUrl}
                  alt={identity.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-lg font-black text-[#111827]">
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
                className="px-2.5 h-8 rounded-full border border-[#E5E7EB] bg-[#F2F3F5] hover:border-[#E01923] overflow-hidden flex items-center gap-1.5 text-[#111827] transition shrink-0"
              >
                {identity.scope === 'business' ? (
                  <>
                    <UserIcon size={14} className="text-[#E01923]" />
                    <span className="text-[11px] font-bold">للشخصي</span>
                  </>
                ) : (
                  <>
                    {identity.businessPage?.avatarUrl ? (
                      <img src={identity.businessPage.avatarUrl} alt="" className="w-4 h-4 rounded-full object-cover" />
                    ) : (
                      <Building2 size={14} className="text-[#E01923]" />
                    )}
                    <span className="text-[11px] font-bold">للمنشأة</span>
                  </>
                )}
              </button>
            )}
          </div>

          {loading ? (
            <div className="mt-3 space-y-2">
              <div className="h-4 w-28 bg-[#F2F3F5] rounded animate-pulse" />
              <div className="h-3 w-20 bg-[#F2F3F5] rounded animate-pulse" />
            </div>
          ) : identity ? (
            <>
              <div className="mt-2.5 flex items-center gap-1.5 min-w-0">
                <span className="font-black text-[15px] leading-snug text-[#111827] truncate">
                  {identity.name}
                </span>
                {identity.verificationType && identity.verificationType !== 'none' && (
                  <VerifiedBadge type={identity.verificationType as any} size={15} />
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[12px] text-[#6B7280] truncate" dir="ltr" style={{ textAlign: 'right' }}>
                  @{identity.username}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F2F3F5] text-[10px] font-bold text-[#E01923] shrink-0">
                  {identity.scope === 'business' ? 'هوية المنشأة' : 'الحساب الشخصي'}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-4 text-[12px]">
                {identity.scope === 'personal' && (
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-[#111827] tabular-nums">{identity.followingCount}</span>
                    <span className="text-[#6B7280]">متابَعة</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <span className="font-bold text-[#111827] tabular-nums">{identity.followersCount}</span>
                  <span className="text-[#6B7280]">متابِعاً</span>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-3">
              <p className="text-[15px] font-black text-[#111827]">زائر يمن ريتنج</p>
              <p className="text-[12px] text-[#E01923] mt-1 font-bold">اضغط لتسجيل الدخول أو إنشاء حساب</p>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto mx-2.5 mb-2.5 py-1.5 rounded-2xl bg-[#FFFFFF] shadow-[0_2px_8px_rgba(15,23,42,0.04)] divide-y divide-[#F2F3F5]">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.path, item.requiresUser)}
                className="w-full px-4 py-3 flex items-center gap-3.5 text-right hover:bg-[#F2F3F5] active:bg-[#E5E7EB]/60 transition"
              >
                <div className="relative shrink-0">
                  <Icon size={19} strokeWidth={2} className="text-[#E01923]" />
                  {item.id === 'messages' && unreadDmCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] rounded-full bg-[#E01923] text-white text-[9px] font-bold flex items-center justify-center px-1 animate-pulse">
                      {unreadDmCount > 99 ? '99+' : unreadDmCount}
                    </span>
                  )}
                </div>
                <span className="text-[13.5px] font-bold text-[#111827] truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
};
