import { NotificationsPage } from './pages/NotificationsPage';
import { MessagesPage } from './pages/MessagesPage';
import { CommunityFeedPage } from './pages/CommunityFeedPage';
import PostEngagementsPage from './pages/PostEngagementsPage';
import { SearchPage } from './pages/SearchPage';
import React, { Suspense, useEffect, useRef, useState } from 'react';

const lazyNamed = <T extends Record<string, any>>(loader: () => Promise<T>, name: keyof T) =>
  React.lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<any> })));
const CommunityManager = lazyNamed(() => import('./pages/admin/community/CommunityManager'), 'CommunityManager');
const CommercialHomePage = lazyNamed(() => import('./pages/CommercialHomePage'), 'CommercialHomePage');
const SpecializedMarketShell = lazyNamed(() => import('./pages/SpecializedMarketShell'), 'SpecializedMarketShell');
const MarketPage = lazyNamed(() => import('./pages/MarketPages'), 'MarketPage');
const CartPage = lazyNamed(() => import('./pages/CartPage'), 'CartPage');
const ClipsPage = lazyNamed(() => import('./pages/ClipsPage'), 'ClipsPage');
const CarsMarketPage = lazyNamed(() => import('./pages/CarsMarketPage'), 'CarsMarketPage');
const CategoriesExplorerPage = lazyNamed(() => import('./pages/CategoriesExplorerPage'), 'CategoriesExplorerPage');
const OfficialStoresPage = lazyNamed(() => import('./pages/OfficialStoresPage'), 'OfficialStoresPage');
const MoreMenuPage = lazyNamed(() => import('./pages/MoreMenuPage'), 'MoreMenuPage');
const ClassifiedsAndSellPage = lazyNamed(() => import('./pages/ClassifiedsAndSellPage'), 'ClassifiedsAndSellPage');
const OffersPage = lazyNamed(() => import('./pages/MarketPages'), 'OffersPage');
const MarketProductDetailPage = lazyNamed(() => import('./pages/MarketPages'), 'MarketProductDetailPage');
const MarketListingDetailPage = lazyNamed(() => import('./pages/MarketPages'), 'MarketListingDetailPage');
const CommunityBusinessesDirectory = lazyNamed(() => import('./components/community/CommunityBusinessesDirectory'), 'CommunityBusinessesDirectory');
const WeddingGuideView = lazyNamed(() => import('./components/community/WeddingGuideView'), 'WeddingGuideView');
const SpecializedDirectoryView = lazyNamed(() => import('./components/community/SpecializedDirectoryView'), 'SpecializedDirectoryView');
const MarketplaceManager = lazyNamed(() => import('./pages/admin/markets/MarketplaceManager'), 'MarketplaceManager');
const CommerceOperationsHubPage = lazyNamed(() => import('./pages/admin/commerce/CommerceOperationsHubPage'), 'CommerceOperationsHubPage');
const BulkImportCenterPage = lazyNamed(() => import('./pages/admin/import/BulkImportCenterPage'), 'BulkImportCenterPage');
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// الهيكل الموحد App Shell
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ModalProvider } from './context/ModalContext';
import { ToastProvider } from './components/ui/Toast';
import { NetworkStatusBanner } from './components/common/NetworkStatusBanner';
import { SideDrawer } from './components/navigation/SideDrawer';
import { AuthModal } from './components/auth/AuthModal';



// لوحة تحكم مالك المنشأة المعتمد
import { OwnerDashboardPage } from './pages/owner/OwnerDashboardPage';
import { PremiumPage } from './pages/premium/PremiumPage';
import { PremiumCheckout } from './pages/premium/PremiumCheckout';
const SubscriptionsManager = lazyNamed(() => import('./pages/admin/subscriptions/SubscriptionsManager'), 'SubscriptionsManager');
const OperationsHub = lazyNamed(() => import('./pages/admin/operations/OperationsHub'), 'OperationsHub');
const PaymentsManager = lazyNamed(() => import('./pages/admin/payments/PaymentsManager'), 'PaymentsManager');
import { AccountPage } from "./pages/AccountPage";
import { BusinessPage } from "./pages/BusinessPage";
import { MyPaymentsPage } from './pages/user/MyPaymentsPage';

// لوحة التحكم الإدارية
const AdminMaster = lazyNamed(() => import('./pages/admin/AdminMaster'), 'AdminMaster');
import { ProtectedAdminRoute } from './components/admin/ProtectedAdminRoute';
const AdminDashboardOverview = lazyNamed(() => import('./pages/admin/AdminDashboardOverview'), 'AdminDashboardOverview');
const CompaniesManager = lazyNamed(() => import('./pages/admin/companies/CompaniesManager'), 'CompaniesManager');
const RatingsManager = lazyNamed(() => import('./pages/admin/ratings/RatingsManager'), 'RatingsManager');
const AuctionsManager = lazyNamed(() => import('./pages/admin/auctions/AuctionsManager'), 'AuctionsManager');
const AuctionLiveMonitor = lazyNamed(() => import('./pages/admin/auctions/AuctionLiveMonitor'), 'AuctionLiveMonitor');
const AdsManager = lazyNamed(() => import('./pages/admin/ads/AdsManager'), 'AdsManager');
const AdvertisingInventoryManager = lazyNamed(() => import('./pages/admin/ads/AdvertisingInventoryManager'), 'AdvertisingInventoryManager');
const SponsorManager = lazyNamed(() => import('./pages/admin/ads/SponsorManager'), 'SponsorManager');
const AdGeneratorStudio = lazyNamed(() => import('./pages/admin/ads/AdGeneratorStudio'), 'AdGeneratorStudio');
const CategoriesManager = lazyNamed(() => import('./pages/admin/categories/CategoriesManager'), 'CategoriesManager');
const UsersRolesManager = lazyNamed(() => import('./pages/admin/users/UsersRolesManager'), 'UsersRolesManager');
const AccountsManager = lazyNamed(() => import('./pages/admin/accounts/AccountsManager'), 'AccountsManager');
const PagesManager = lazyNamed(() => import('./pages/admin/pages/PagesManager'), 'PagesManager');
const JobsManager = lazyNamed(() => import('./pages/admin/jobs/JobsManager'), 'JobsManager');
const SettingsAuditManager = lazyNamed(() => import('./pages/admin/settings/SettingsAuditManager'), 'SettingsAuditManager');
const AnalyticsFinanceManager = lazyNamed(() => import('./pages/admin/analytics/AnalyticsFinanceManager'), 'AnalyticsFinanceManager');
const MarketIntelligenceManager = lazyNamed(() => import('./pages/admin/intelligence/MarketIntelligenceManager'), 'MarketIntelligenceManager');
const SectionsManager = lazyNamed(() => import('./pages/admin/sections/SectionsManager'), 'SectionsManager');
import FollowersPage from './pages/social/FollowersPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { HelpCenterPage } from './pages/HelpCenterPage';
import { SupportPage } from './pages/SupportPage';
import { ReportsBlocksPage } from './pages/ReportsBlocksPage';
const HelpCenterManager = lazyNamed(() => import('./pages/admin/help/HelpCenterManager'), 'HelpCenterManager');


const GlobalSideDrawerHost: React.FC = () => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');
  const isCommunityPage = pathname === '/' || pathname === '/feed' || pathname === '/community' || pathname === '/tweets';
  const isCommunityRef = useRef(isCommunityPage);
  isCommunityRef.current = isCommunityPage;
  const isAdminRef = useRef(isAdminRoute);
  isAdminRef.current = isAdminRoute;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openDragPx, setOpenDragPx] = useState<number | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const drawerOpenRef = useRef(false);
  drawerOpenRef.current = drawerOpen;

  useEffect(() => {
    setDrawerOpen(false);
    setOpenDragPx(null);
  }, [pathname]);

  useEffect(() => {
    const isForYouActive = () =>
      isCommunityRef.current && document.body.dataset.yrForYouTab === '1';

    const tabAttrObserver = new MutationObserver(() => {
      if (document.body.dataset.yrDetailOpen === '1') {
        setDrawerOpen(false);
        setOpenDragPx(null);
      }
    });
    tabAttrObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-yr-detail-open'],
    });

    const openHandler = () => {
      if (isAdminRef.current || hasBlockingModal()) return;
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
      if (document.body.dataset.yrDetailOpen === '1') {
        return true;
      }
      const els = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="dialog"], .fixed.inset-0, [data-no-drawer-swipe="true"]'));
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
      if (!isCommunityRef.current || !isForYouActive() || drawerOpenRef.current || e.touches.length !== 1) {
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
      if (!tracking || !isForYouActive() || hasBlockingModal()) {
        tracking = false;
        engaged = false;
        setOpenDragPx(null);
        return;
      }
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
          if (!isForYouActive()) {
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

      if (isForYouActive() && !hasBlockingModal() && wasEngaged && dx > dy && (dx > 60 || (dx > 28 && velocity > 0.35))) {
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
      tabAttrObserver.disconnect();
      window.removeEventListener('yr-open-side-drawer', openHandler);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  if (isAdminRoute) return null;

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
      <Suspense fallback={<div className="min-h-screen bg-black flex items-center justify-center text-white font-['Cairo']">جارٍ التحميل...</div>}>
      <Routes>
        
        {/* المسارات العامة الموحدة داخل الـ App Shell */}
        <Route path="/" element={<CommercialHomePage />} />
        






        {/* لوحة تحكم مالك المنشأة */}
        <Route path="/owner" element={<OwnerDashboardPage />} />
        <Route path="/profile" element={<Navigate to="/account" replace />} />

                                                                    {/* لوحة التحكم الإدارية الموحدة /admin */}
        <Route element={<ProtectedAdminRoute />}>
        <Route path="/admin" element={<AdminMaster />}>
          <Route index element={<AdminDashboardOverview />} />

          {/* صلاحية المنشآت والعمليات */}
          <Route element={<ProtectedAdminRoute requiredPermission="facilities.view" />}>
            <Route path="companies" element={<CompaniesManager />} />
            <Route path="markets" element={<MarketplaceManager />} />
            <Route path="commerce" element={<CommerceOperationsHubPage />} />
            <Route path="banks" element={<Navigate to="/admin/companies?category=banks" replace />} />
          </Route>
          <Route element={<ProtectedAdminRoute requiredPermission="facilities.edit" />}>
            <Route path="reports" element={<Navigate to="/admin/operations" replace />} />
            <Route path="claims" element={<Navigate to="/admin/operations" replace />} />
            <Route path="operations" element={<OperationsHub />} />
            <Route path="import" element={<BulkImportCenterPage />} />
            <Route path="pages" element={<PagesManager />} />
            <Route path="community" element={<Navigate to="/admin" replace />} />
            <Route path="ratings" element={<RatingsManager />} />
            <Route path="jobs" element={<JobsManager />} />
          </Route>

          {/* صلاحية الإعلانات */}
          <Route element={<ProtectedAdminRoute requiredPermission="ads.view" />}>
            <Route path="ads" element={<AdsManager />} />
            <Route path="inventory" element={<AdvertisingInventoryManager />} />
            <Route path="sponsor" element={<SponsorManager />} />
          </Route>
          <Route element={<ProtectedAdminRoute requiredPermission="ads.edit" />}>
            <Route path="ads/generator" element={<AdGeneratorStudio />} />
          </Route>

          {/* صلاحية المدفوعات والمالية (محجوبة عن staff) */}
          <Route element={<ProtectedAdminRoute requiredPermission="payments.view" />}>
            <Route path="subscriptions" element={<SubscriptionsManager />} />
            <Route path="payments" element={<PaymentsManager />} />
            <Route path="auctions" element={<Navigate to="/admin" replace />} />
            <Route path="auctions/:id" element={<Navigate to="/admin" replace />} />
            <Route path="analytics" element={<AnalyticsFinanceManager />} />
          </Route>
          <Route element={<ProtectedAdminRoute requiredPermission="intelligence.view" />}>
            <Route path="intelligence" element={<MarketIntelligenceManager />} />
          </Route>

          {/* صلاحية إدارة المستخدمين والحسابات */}
          <Route element={<ProtectedAdminRoute requiredPermission="users.edit" />}>
            <Route path="accounts" element={<AccountsManager />} />
            <Route path="users" element={<UsersRolesManager />} />
          </Route>

          {/* صلاحية إعدادات المنصة */}
          <Route element={<ProtectedAdminRoute requiredPermission="settings.view" />}>
            <Route path="categories" element={<CategoriesManager />} />
            <Route path="sections" element={<SectionsManager />} />
            <Route path="help" element={<HelpCenterManager />} />
          </Route>
          <Route element={<ProtectedAdminRoute requiredPermission="settings.edit" />}>
            <Route path="settings" element={<SettingsAuditManager />} />
          </Route>
        </Route>
        </Route>


        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/messages/:userId" element={<MessagesPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/market" element={<MarketPage />} />
        <Route path="/offers" element={<OffersPage />} />
          <Route path="/coupons" element={<Navigate to="/offers?tab=coupons" replace />} />
        <Route path="/classifieds" element={<ClassifiedsAndSellPage />} />
        <Route path="/sell" element={<ClassifiedsAndSellPage />} />
        <Route path="/more" element={<MoreMenuPage />} />
        <Route path="/clips" element={<ClipsPage />} />
          <Route path="/stores" element={<OfficialStoresPage />} />
          <Route path="/categories" element={<CategoriesExplorerPage />} />
        <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<Navigate to="/cart?tab=orders" replace />} />
        <Route path="/businesses" element={<CommunityBusinessesDirectory />} />
        <Route path="/factories" element={<SpecializedDirectoryView mode="factories" />} />
        <Route path="/workshops" element={<SpecializedDirectoryView mode="workshops" />} />
        <Route path="/transport" element={<SpecializedDirectoryView mode="transport" />} />
        <Route path="/banks" element={<SpecializedDirectoryView mode="banks" />} />
        <Route path="/restaurants" element={<SpecializedDirectoryView mode="restaurants" />} />
        <Route path="/education" element={<SpecializedDirectoryView mode="education" />} />
        <Route path="/universities" element={<SpecializedDirectoryView mode="education" initialCategorySlug="universities" />} />
        <Route path="/schools" element={<SpecializedDirectoryView mode="education" initialCategorySlug="schools" />} />
        <Route path="/institutes" element={<SpecializedDirectoryView mode="education" initialCategorySlug="language-institutes" />} />
        <Route path="/hospitals" element={<SpecializedDirectoryView mode="hospitals" />} />
        <Route path="/medical" element={<SpecializedDirectoryView mode="hospitals" />} />
        <Route path="/auto-services" element={<SpecializedDirectoryView mode="auto-services" />} />
        <Route path="/wedding-guide" element={<WeddingGuideView />} />
        <Route path="/market/product/:productId" element={<MarketProductDetailPage />} />
        <Route path="/market/listing/:listingId" element={<MarketListingDetailPage />} />
        <Route path="/market/section/:sectionId" element={<SpecializedMarketShell />} />
        <Route path="/phones" element={<MarketPage initialDeptSlug="phones" customTitle="سوق الهواتف والإلكترونيات" sectionId="phones" />} />
        <Route path="/cars" element={<CarsMarketPage />} />
        <Route path="/energy" element={<MarketPage initialDeptSlug="energy" customTitle="سوق الطاقة الشمسية والكهرباء" sectionId="energy" />} />
        <Route path="/jobs" element={<SpecializedMarketShell marketId="jobs" />} />
        <Route path="/properties" element={<SpecializedMarketShell marketId="properties" />} />
        <Route path="/auctions" element={<Navigate to="/market" replace />} />
        <Route path="/feed" element={<Navigate to="/" replace />} />
        <Route path="/post/:id/engagements" element={<Navigate to="/" replace />} />
        <Route path="/community" element={<Navigate to="/" replace />} />
        <Route path="/tweets" element={<Navigate to="/" replace />} />
        <Route path="/tweet/:id" element={<Navigate to="/" replace />} />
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
          <Route path="/reports" element={<ReportsBlocksPage />} />
        <Route path="/login" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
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
