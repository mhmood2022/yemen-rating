import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, LayoutGrid, ShoppingCart, PlaySquare, Menu } from 'lucide-react';
import { fetchMyCartItems } from '../../services/marketplaceService';

export const MobileBottomNav: React.FC<{ onNavigate?: (path: string) => void; variant?: 'dark' | 'light' }> = ({
  onNavigate,
  variant = 'light',
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [cartCount, setCartCount] = useState(0);
  const [isNetworkBannerVisible, setIsNetworkBannerVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.body.classList.contains('network-banner-visible')
  );
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;

  useEffect(() => {
    setIsVisible(true);
    document.body.classList.remove('hide-bottom-nav');
  }, [currentPath]);

  useEffect(() => {
    let alive = true;
    const refreshCart = () => {
      fetchMyCartItems()
        .then((items) => { if (alive) setCartCount(items?.length || 0); })
        .catch(() => {});
    };
    refreshCart();
    window.addEventListener('yr-cart-updated', refreshCart);
    return () => {
      alive = false;
      window.removeEventListener('yr-cart-updated', refreshCart);
    };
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

  const go = (path: string) => {
    if (onNavigate) onNavigate(path);
    else navigate(path);
  };

  // المطابقة الحرفية لأزرار Mercado Libre الـ 5 (الرئيسية - الأقسام - السلة - فيديو - المزيد)
  const items = [
    { path: '/', label: 'الرئيسية', icon: Home },
    { path: '/categories', label: 'الأقسام', icon: LayoutGrid },
    { path: '/cart', label: 'السلة', icon: ShoppingCart },
    { path: '/clips', label: 'فيديو', icon: PlaySquare },
    { path: '/more', label: 'المزيد', icon: Menu },
  ];

  const isDark = variant === 'dark';

  return (
    <nav
      id="mobile-bottom-nav"
      style={{
        transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
        bottom: isNetworkBannerVisible ? 'calc(36px + env(safe-area-inset-bottom, 0px))' : '0px',
        paddingBottom: isNetworkBannerVisible ? '0px' : 'env(safe-area-inset-bottom, 0px)',
        transition: 'transform 0.28s ease-out, bottom 0.25s ease-out',
      }}
      className={`fixed left-0 right-0 z-50 border-t ${
        isDark
          ? 'bg-[#0B0B0B] border-zinc-800 text-zinc-300'
          : 'bg-white border-[#E6E6E6] shadow-[0_-1px_8px_rgba(0,0,0,0.06)]'
      }`}
      dir="rtl"
    >
      <div className="grid grid-cols-5 h-14 max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            currentPath === item.path ||
            (item.path !== '/' && currentPath.startsWith(item.path));

          return (
            <button
              key={item.path}
              onClick={() => go(item.path)}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                isActive
                  ? isDark
                    ? 'text-white'
                    : 'text-[#3483FA]'
                  : isDark
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-[#666666] hover:text-[#333333]'
              }`}
            >
              <div className="relative">
                <Icon size={20} strokeWidth={isActive ? 2.1 : 1.6} />
                {item.path === '/cart' && cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] rounded-full bg-[#3483FA] text-white text-[9px] font-bold flex items-center justify-center px-1">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </div>
              <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
