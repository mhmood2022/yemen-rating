import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Globe, Bell, User, ShoppingBag, Tag } from 'lucide-react';
import { getCachedCommunitySections, isCommunityVisible, SECTIONS_UPDATED_EVENT } from '../../services/sectionsService';
import { supabase } from '../../lib/supabase';
import { getSavedIdentityScope } from '../../services/identityService';
import { getMyBusinessPage } from '../../services/businessPageService';

export const MobileBottomNav: React.FC<{ onNavigate?: (path: string) => void; variant?: 'dark' | 'light' }> = ({ onNavigate, variant = 'light' }) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isNetworkBannerVisible, setIsNetworkBannerVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.body.classList.contains('network-banner-visible')
  );
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [communityOn, setCommunityOn] = useState<boolean>(() => isCommunityVisible(getCachedCommunitySections()));
  useEffect(() => {
    const onSec = () => setCommunityOn(isCommunityVisible(getCachedCommunitySections()));
    window.addEventListener(SECTIONS_UPDATED_EVENT, onSec);
    return () => window.removeEventListener(SECTIONS_UPDATED_EVENT, onSec);
  }, []);

  useEffect(() => {
    setIsVisible(true);
    document.body.classList.remove('hide-bottom-nav');
  }, [currentPath]);

  useEffect(() => {
    const onBannerChange = (e: Event) => {
      const custom = e as CustomEvent<{ visible?: boolean }>;
      setIsNetworkBannerVisible(Boolean(custom.detail?.visible));
    };
    window.addEventListener('yr-network-banner-change', onBannerChange);
    return () => window.removeEventListener('yr-network-banner-change', onBannerChange);
  }, []);

  useEffect(() => {
    let lastY = window.scrollY || document.documentElement.scrollTop || 0;

    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      const delta = currentY - lastY;

      if (currentY <= 20) {
        setIsVisible(true);
        document.body.classList.remove('hide-bottom-nav');
        lastY = currentY;
        return;
      }

      if (delta > 6 && currentY > 40) {
        setIsVisible(false);
        document.body.classList.add('hide-bottom-nav');
        lastY = currentY;
      } else if (delta < -6) {
        setIsVisible(true);
        document.body.classList.remove('hide-bottom-nav');
        lastY = currentY;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.body.classList.remove('hide-bottom-nav');
    };
  }, []);

  // 🔔 جلب عداد الإشعارات حسب الهوية النشطة + Realtime
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { if (alive) setUnreadCount(0); return; }

        const preferredScope = getSavedIdentityScope();
        const [biz, notifRes, supRes] = await Promise.all([
          preferredScope === 'business' ? getMyBusinessPage(user.id) : Promise.resolve(null),
          supabase.from('notifications').select('id, title, message').eq('user_id', user.id).eq('read', false).limit(100),
          supabase.from('user_support_messages').select('id, scope, business_id, metadata, message').eq('user_id', user.id).eq('unread_for_user', true).limit(50),
        ]);

        const isBizActive = preferredScope === 'business' && Boolean(biz);
        const activeBizId = biz?.id || '';
        const unreadRows = notifRes.data || [];
        const unreadSupport = supRes.data || [];

        const scopedNotifs = unreadRows.filter((n: any) => {
          const title = String(n?.title || '');
          const msg = String(n?.message || '');
          const isBiz = title.startsWith('[BIZ') || msg.includes('لصفحة المنشأة');
          if (isBizActive) {
            if (!isBiz) return false;
            if (activeBizId && title.includes('[BIZ:')) return title.includes(`[BIZ:${activeBizId}]`);
            return true;
          }
          return !isBiz;
        }).length;

        const scopedSupport = unreadSupport.filter((m: any) => {
          const mScope = m?.scope || m?.metadata?.scope;
          const mBizId = m?.business_id || m?.metadata?.business_id;
          const isBizSup =
            mScope === 'business' ||
            Boolean(mBizId) ||
            String(m?.message || '').includes('لوحة المالك') ||
            String(m?.message || '').includes('[دعم المنشأة');
          if (isBizActive) {
            if (!isBizSup) return false;
            if (activeBizId && mBizId) return mBizId === activeBizId;
            return true;
          }
          return !isBizSup;
        }).length;

        if (alive) setUnreadCount(scopedNotifs + scopedSupport);
      } catch (e) {
        console.warn('Nav notif count error:', e);
      }
    };
    load();

    const onRefresh = () => { void load(); };
    window.addEventListener('yr-identity-change', onRefresh);
    window.addEventListener('yr-notifications-updated', onRefresh);

    const channel = supabase
      .channel('bottom-nav-notif')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_support_messages' }, load)
      .subscribe();

    return () => {
      alive = false;
      window.removeEventListener('yr-identity-change', onRefresh);
      window.removeEventListener('yr-notifications-updated', onRefresh);
      supabase.removeChannel(channel);
    };
  }, []);

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else navigate(path);
  };

  const items = [
    { path: '/', label: 'الرئيسية', icon: Home },
    { path: '/market', label: 'السوق', icon: ShoppingBag },
    communityOn
      ? { path: '/community', label: 'المجتمع', icon: Globe }
      : { path: '/offers', label: 'العروض', icon: Tag },
    { path: '/notifications', label: 'التنبيهات', icon: Bell },
    { path: '/account', label: 'حسابي', icon: User },
  ];

  return (
    <nav
      id="mobile-bottom-nav"
      style={{
        transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
        bottom: isNetworkBannerVisible ? 'calc(36px + env(safe-area-inset-bottom, 0px))' : '0px',
        paddingBottom: isNetworkBannerVisible ? '0px' : 'env(safe-area-inset-bottom, 0px)',
        transition: 'transform 0.28s ease-out, bottom 0.25s ease-out',
      }}
      className={`fixed left-0 right-0 z-50 ${variant === 'light' ? 'bg-white/95 backdrop-blur-md border-t border-[#E5E7EB]' : 'bg-black border-t border-[#2F3336]/40'}`}
      dir="rtl"
    >
      <div className="grid grid-cols-5 h-16 max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.path ||
            (item.path !== '/' && currentPath.startsWith(item.path));
          const isNotifications = item.path === '/notifications';

          return (
            <button
              key={item.path}
              onClick={() => go(item.path)}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                variant === 'light' ? (isActive ? 'text-[#C8102E]' : 'text-[#6B7280] hover:text-[#171717]') : (isActive ? 'text-[#E5B800]' : 'text-[#71767B] hover:text-white')
              }`}
            >
              <div className="relative">
                <Icon size={20} strokeWidth={isActive ? 1.8 : 1.5} fill="none" />
                {isNotifications && unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] rounded-full bg-[#DC2626] text-white text-[9px] font-semibold flex items-center justify-center px-1 animate-pulse">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
