import { CommunityManager } from './pages/admin/community/CommunityManager';
import { NotificationsPage } from './pages/NotificationsPage';
import { CommunityFeedPage } from './pages/CommunityFeedPage';
import PostEngagementsPage from './pages/PostEngagementsPage';
import { SearchPage } from './pages/SearchPage';
import React, { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// الهيكل الموحد App Shell
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ModalProvider } from './context/ModalContext';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { NetworkStatusBanner } from './components/common/NetworkStatusBanner';
import { SideDrawer } from './components/navigation/SideDrawer';
import { AuthModal } from './components/auth/AuthModal';

// الصفحات الرئيسية والأدلة
import { BanksPage } from './pages/public/banks/BanksPage';
import { BusinessesPage } from './pages/public/businesses/BusinessesPage';
import { PhoneMarketPage } from './pages/PhoneMarketPage';
import { AuctionsPage } from './components/pages/AuctionsPage';
import { RealEstatePage } from './components/pages/RealEstatePage';
import { JobsPage } from './components/pages/JobsPage';
import { ExchangeRatesPage } from './components/pages/ExchangeRatesPage';

// القوالب الديناميكية الموحدة Master Templates
import { BankProfilePage } from './pages/templates/BankProfilePage';
import { BusinessProfilePage } from './pages/templates/BusinessProfilePage';
import { JobDetailsPage } from './pages/templates/JobDetailsPage';
import { PropertyDetailsPage } from './pages/templates/PropertyDetailsPage';
import { AuctionDetailsPage } from './pages/templates/AuctionDetailsPage';

// لوحة تحكم مالك المنشأة المعتمد
import { OwnerDashboardPage } from './pages/owner/OwnerDashboardPage';
import { UserProfilePage } from './pages/user/UserProfilePage';
import { PremiumPage } from './pages/premium/PremiumPage';
import { PremiumCheckout } from './pages/premium/PremiumCheckout';
import { SubscriptionsManager } from './pages/admin/subscriptions/SubscriptionsManager';
import { OperationsHub } from './pages/admin/operations/OperationsHub';
import { PaymentsManager } from './pages/admin/payments/PaymentsManager';
import { AccountPage } from "./pages/AccountPage";
import { BusinessPage } from "./pages/BusinessPage";
import { MyPaymentsPage } from './pages/user/MyPaymentsPage';

// لوحة التحكم الإدارية
import { AdminMaster } from './pages/admin/AdminMaster';
import { AdminDashboardOverview } from './pages/admin/AdminDashboardOverview';
import { CompaniesManager } from './pages/admin/companies/CompaniesManager';
import { RatingsManager } from './pages/admin/ratings/RatingsManager';
import { BanksManager } from './pages/admin/banks/BanksManager';
import { AuctionsManager } from './pages/admin/auctions/AuctionsManager';
import { AuctionLiveMonitor } from './pages/admin/auctions/AuctionLiveMonitor';
import { AdsManager } from './pages/admin/ads/AdsManager';
import { SponsorManager } from './pages/admin/ads/SponsorManager';
import { AdGeneratorStudio } from './pages/admin/ads/AdGeneratorStudio';
import { RealEstateManager } from './pages/admin/real-estate/RealEstateManager';
import { CategoriesManager } from './pages/admin/categories/CategoriesManager';
import { UsersRolesManager } from './pages/admin/users/UsersRolesManager';
import { AccountsManager } from './pages/admin/accounts/AccountsManager';
import { PagesManager } from './pages/admin/pages/PagesManager';
import { GoldCurrencyManager } from './pages/admin/gold-currency/GoldCurrencyManager';
import { JobsManager } from './pages/admin/jobs/JobsManager';
import { MatchingAIManager } from './pages/admin/matching/MatchingAIManager';
import { SettingsAuditManager } from './pages/admin/settings/SettingsAuditManager';
import { MarketsManager } from './pages/admin/markets/MarketsManager';
import { PhonesManager } from './pages/admin/phones/PhonesManager';
import { CleaningManager } from './pages/admin/cleaning/CleaningManager';
import { AnalyticsFinanceManager } from './pages/admin/analytics/AnalyticsFinanceManager';
import { SectionsManager } from './pages/admin/sections/SectionsManager';
import FollowersPage from './pages/social/FollowersPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { HelpCenterPage } from './pages/HelpCenterPage';
import { SupportPage } from './pages/SupportPage';
import { HelpCenterManager } from './pages/admin/help/HelpCenterManager';


const GlobalSideDrawerHost: React.FC = () => {
  const { pathname } = useLocation();
  const isCommunityPage = pathname === '/' || pathname === '/feed' || pathname === '/community' || pathname === '/tweets';
  const isCommunityRef = useRef(isCommunityPage);
  isCommunityRef.current = isCommunityPage;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openDragPx, setOpenDragPx] = useState<number | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const drawerOpenRef = useRef(false);
  drawerOpenRef.current = drawerOpen;

  useEffect(() => {
    if (!isCommunityPage) {
      setDrawerOpen(false);
      setOpenDragPx(null);
    }
  }, [isCommunityPage]);

  useEffect(() => {
    const openHandler = () => {
      if (!isCommunityRef.current) return;
      setOpenDragPx(null);
      setDrawerOpen(true);
    };
    window.addEventListener('yr-open-side-drawer', openHandler);

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let tracking = false;
    let engaged = false;

    const hasBlockingModal = () => {
      const els = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"], .fixed.inset-0, [data-no-drawer-swipe="true"]'));
      return els.some((el) => {
        if (el.closest('[data-global-drawer="true"]')) return false;
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none' || st.opacity === '0') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 120;
      });
    };

    const isHorizontalTarget = (target: HTMLElement | null) => {
      let cur: HTMLElement | null = target;
      while (cur && cur !== document.body) {
        if (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA' || cur.tagName === 'SELECT') return true;
        const st = window.getComputedStyle(cur);
        if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 4) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (!isCommunityRef.current || drawerOpenRef.current || e.touches.length !== 1) {
        tracking = false;
        engaged = false;
        return;
      }
      if (hasBlockingModal() || isHorizontalTarget(e.target as HTMLElement | null)) {
        tracking = false;
        engaged = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      tracking = true;
      engaged = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking) return;
      const dx = startX - e.touches[0].clientX; // موجب = سحب من اليمين إلى اليسار
      const dy = Math.abs(e.touches[0].clientY - startY);

      if (!engaged) {
        if (dy > 18 && dy >= Math.abs(dx)) {
          tracking = false;
          return;
        }
        if (dx < -14 && Math.abs(dx) > dy) {
          // سحب من اليسار إلى اليمين (مخصص لتبويبات المجتمع)
          tracking = false;
          return;
        }
        if (dx > 16 && dx > dy * 1.2) {
          const tabIdx = Number(document.body.dataset.yrTabIdx || '0');
          if (tabIdx > 0 && startX < window.innerWidth - 70) {
            tracking = false;
            return;
          }
          engaged = true;
        }
      }

      if (engaged) {
        setOpenDragPx(Math.min(320, Math.max(0, dx)));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) return;
      const dx = startX - e.changedTouches[0].clientX;
      const dy = Math.abs(e.changedTouches[0].clientY - startY);
      const dt = Math.max(1, Date.now() - startTime);
      const velocity = dx / dt;
      const wasEngaged = engaged;

      tracking = false;
      engaged = false;
      setOpenDragPx(null);

      if (wasEngaged && dx > dy && (dx > 60 || (dx > 28 && velocity > 0.35))) {
        setDrawerOpen(true);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', () => {
      tracking = false;
      engaged = false;
      setOpenDragPx(null);
    }, { passive: true });

    return () => {
      window.removeEventListener('yr-open-side-drawer', openHandler);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  if (!isCommunityPage) return null;

  return (
    <>
      <SideDrawer
        isOpen={drawerOpen}
        openDragPx={openDragPx}
        onClose={() => {
          setOpenDragPx(null);
          setDrawerOpen(false);
        }}
        onRequireAuth={() => setAuthOpen(true)}
      />
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        defaultMode="login"
      />
    </>
  );
};

export function App() {
  useEffect(() => {
    let locked = false;
    let savedY = 0;
    const syncLock = () => {
      const overlays = Array.from(document.querySelectorAll('.fixed.inset-0')).filter((el) => {
        const cls = typeof el.className === 'string' ? el.className : '';
        if (cls.includes('pointer-events-none') || cls.includes('hidden')) return false;
        const st = window.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 120;
      });
      const shouldLock = overlays.length > 0;
      if (shouldLock && !locked) {
        locked = true;
        savedY = window.scrollY || window.pageYOffset || 0;
        document.documentElement.classList.add('yr-modal-scroll-lock');
        document.body.classList.add('yr-modal-scroll-lock');
        document.body.style.position = 'fixed';
        document.body.style.top = `-${savedY}px`;
        document.body.style.left = '0';
        document.body.style.right = '0';
        document.body.style.width = '100%';
      } else if (!shouldLock && locked) {
        locked = false;
        document.documentElement.classList.remove('yr-modal-scroll-lock');
        document.body.classList.remove('yr-modal-scroll-lock');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, savedY);
      }
    };
    const obs = new MutationObserver(syncLock);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    syncLock();
    return () => {
      obs.disconnect();
      if (locked) {
        document.documentElement.classList.remove('yr-modal-scroll-lock');
        document.body.classList.remove('yr-modal-scroll-lock');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, savedY);
      }
    };
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <ModalProvider>
          <BrowserRouter>
      <Routes>
        
        {/* المسارات العامة الموحدة داخل الـ App Shell */}
        <Route path="/" element={<CommunityFeedPage />} />
        <Route path="/prices" element={<AppShell><ExchangeRatesPage onBack={() => window.history.back()} /></AppShell>} />
        
        {/* مسارات البنوك (دليل + قالب ديناميكي) */}
        <Route path="/banks" element={<AppShell><BanksPage /></AppShell>} />
        <Route path="/banks/:slug" element={<AppShell><BankProfilePage /></AppShell>} />

        {/* مسارات المنشآت والشركات (دليل + قالب ديناميكي موحد) */}
        <Route path="/businesses" element={<AppShell><BusinessesPage /></AppShell>} />
        <Route path="/directory" element={<AppShell><BusinessesPage /></AppShell>} />
        <Route path="/businesses/:slug" element={<AppShell><BusinessProfilePage /></AppShell>} />

        {/* مسارات الوظائف (دليل + قالب ديناميكي) */}
        <Route path="/jobs" element={<AppShell><JobsPage onBack={() => { window.location.href = '/'; }} /></AppShell>} />
        <Route path="/jobs/:slug" element={<AppShell><JobDetailsPage /></AppShell>} />

        {/* مسارات العقارات (دليل + قالب ديناميكي) */}
        <Route path="/properties" element={<AppShell><RealEstatePage onBack={() => window.history.back()} /></AppShell>} />
        <Route path="/properties/:slug" element={<AppShell><PropertyDetailsPage /></AppShell>} />

        {/* مسارات المزادات (دليل + قالب ديناميكي) */}
        <Route path="/auctions" element={<AppShell><AuctionsPage onBack={() => window.history.back()} /></AppShell>} />
        <Route path="/auctions/:slug" element={<AppShell><AuctionDetailsPage /></AppShell>} />

        {/* مسارات سوق الهواتف وأسعار الصرف */}
        <Route path="/phones" element={<AppShell><PhoneMarketPage onNavigate={() => window.history.back()} /></AppShell>} />
        <Route path="/exchange-rates" element={<AppShell><ExchangeRatesPage onBack={() => window.history.back()} /></AppShell>} />

        {/* لوحة تحكم مالك المنشأة */}
        <Route path="/owner" element={<OwnerDashboardPage />} />
        <Route path="/profile" element={<Navigate to="/account" replace />} />

                                                                    {/* لوحة التحكم الإدارية الموحدة /admin */}
        <Route path="/admin" element={<AdminMaster />}>
          <Route index element={<AdminDashboardOverview />} />
          <Route path="companies" element={<CompaniesManager />} />
          <Route path="reports" element={<Navigate to="/admin/operations" replace />} />
          <Route path="community" element={<CommunityManager />} />
          <Route path="ratings" element={<RatingsManager />} />
          <Route path="banks" element={<Navigate to="/admin/companies?category=banks" replace />} />
          <Route path="categories" element={<CategoriesManager />} />
          <Route path="claims" element={<Navigate to="/admin/operations" replace />} />
          <Route path="subscriptions" element={<SubscriptionsManager />} />
          <Route path="payments" element={<PaymentsManager />} />
          <Route path="operations" element={<OperationsHub />} />
          <Route path="markets" element={<MarketsManager />} />
          <Route path="auctions" element={<AuctionsManager />} />
          <Route path="auctions/:id" element={<AuctionLiveMonitor />} />
          <Route path="ads" element={<AdsManager />} />
            <Route path="sponsor" element={<SponsorManager />} />
          <Route path="ads/generator" element={<AdGeneratorStudio />} />
          <Route path="jobs" element={<JobsManager />} />
          <Route path="real-estate" element={<RealEstateManager />} />
          <Route path="phones" element={<PhonesManager />} />
          <Route path="cleaning" element={<CleaningManager />} />
          <Route path="accounts" element={<AccountsManager />} />
          <Route path="pages" element={<PagesManager />} />
          <Route path="users" element={<UsersRolesManager />} />
          <Route path="analytics" element={<AnalyticsFinanceManager />} />
          <Route path="gold-currency" element={<GoldCurrencyManager />} />
          <Route path="matching" element={<MatchingAIManager />} />
          <Route path="sections" element={<SectionsManager />} />
          <Route path="help" element={<HelpCenterManager />} />
          <Route path="settings" element={<SettingsAuditManager />} />
        </Route>

        <Route path="*" element={<CommunityFeedPage />} />

        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/feed" element={<CommunityFeedPage />} />
        <Route path="/post/:id/engagements" element={<PostEngagementsPage />} />
        <Route path="/community" element={<CommunityFeedPage />} />
        <Route path="/tweets" element={<CommunityFeedPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/business-page" element={<BusinessPage />} />
        <Route path="/business-page/:id" element={<BusinessPage />} />
        <Route path="/u/:username/followers" element={<FollowersPage />} />
        <Route path="/u/:username/following" element={<FollowersPage />} />
        <Route path="/u/:username" element={<FollowersPage />} />
        <Route path="/premium" element={<PremiumPage />} />
        <Route path="/premium/checkout/:planId" element={<PremiumCheckout />} />
        <Route path="/my-payments" element={<MyPaymentsPage />} />
        <Route path="/bookmarks" element={<BookmarksPage />} />
        <Route path="/favorites" element={<BookmarksPage />} />
        <Route path="/subscriptions" element={<SubscriptionsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/help" element={<HelpCenterPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/login" element={<AppShell><AccountPage /></AppShell>} />
      </Routes>
      <GlobalSideDrawerHost />
      <NetworkStatusBanner />
    </BrowserRouter>
          <ToastProvider />
        </ModalProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
