import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Globe, Bell, User, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export const MobileBottomNav: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const [isVisible, setIsVisible] = useState(true);
  const [isNetworkBannerVisible, setIsNetworkBannerVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.body.classList.contains('network-banner-visible')
  );
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;
  const [unreadCount, setUnreadCount] = useState<number>(0);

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

  // 🔔 جلب عداد الإشعارات + Realtime
  useEffect(() => {
    const load = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { setUnreadCount(0); return; }

        const [{ data: unreadRows }, { data: unreadSupport }] = await Promise.all([
          supabase.from('notifications').select('id, title, message').eq('user_id', user.id).eq('read', false).limit(100),
          supabase.from('user_support_messages').select('id, scope, metadata, message').eq('user_id', user.id).eq('unread_for_user', true).limit(50),
        ]);
        const accUnread = (unreadRows || []).filter((n: any) => !String(n.title || '').startsWith('[BIZ') && !String(n.message || '').includes('لصفحة المنشأة')).length;
        const supUnread = (unreadSupport || []).filter((m: any) => m?.scope !== 'business' && m?.metadata?.scope !== 'business' && !String(m?.message || '').includes('لوحة المالك')).length;
        setUnreadCount(accUnread + supUnread);
      } catch (e) {
        console.warn('Nav notif count error:', e);
      }
    };
    load();

    const channel = supabase
      .channel('bottom-nav-notif')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'notifications'
      }, load)
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else navigate(path);
  };

  const items = [
    { path: '/', label: 'الرئيسية', icon: Home },
    { path: '/feed', label: 'المنشورات', icon: Globe },
    { path: '/search', label: 'البحث', icon: Search },
    { path: '/notifications', label: 'التنبيهات', icon: Bell },
    { path: '/account', label: 'الملف الشخصي', icon: User },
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
      className="fixed left-0 right-0 z-50 bg-black border-t border-[#2F3336]/40"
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
                isActive ? 'text-[#FFC500]' : 'text-[#71767B] hover:text-white'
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
