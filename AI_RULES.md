# AI_RULES — Yemen Rating

## 1. البيئة والتقنيات
- Vite 6 + React 18 + React Router v7 + TypeScript + Tailwind CSS 3 + Supabase + PWA.
- الوضع الداكن فقط (#000000) + دعم RTL والعربية بالكامل.
- داخل Termux: شغّل npm run build من بيئة لينكس (proot-distro).

## 2. قواعد الأمن والصلاحيات
- ممنوع كتابة مفاتيح Supabase أو service_role أو أي إيميل إداري داخل src/.
- قراءة VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY حصراً من .env.local.
- مصدر الصلاحيات الوحيد: src/constants/permissions.ts (hasRolePermission).
- src/lib/access.ts و src/context/AuthContext.tsx يقرآن من profiles ويرتبطان بـ permissions.ts.
- كل مسارات /admin محمية بـ ProtectedAdminRoute في App.tsx ومطابقة لـ AdminSidebar.tsx.
- الحماية النهائية في Supabase عبر RLS و RPC (_assert_admin_actor, is_admin, has_permission).

## 3. البيانات والأداء
- ممنوع استخدام بيانات وهمية (demo*.ts / mockData) أو state محلي بدل Supabase.
- شاشات الإدارة محملة كسولياً (lazyNamed) مع تقسيم الحزم (manualChunks) في vite.config.ts.
- الإشعارات تعتمد على Realtime، وتحديث last_seen كل 5 دقائق عند نشاط التبويب.

## 4. قاعدة البيانات (Migrations)
- ممنوع تعديل أي migration قديمة؛ أنشئ ملفاً جديداً بتوقيت أحدث دائماً.
- التزم بالكتابة الآمنة (IF NOT EXISTS / CREATE OR REPLACE FUNCTION).
- أعمدة audit_logs القياسية: entity_type, old_data, new_data.

## 5. التحقق بعد أي تعديل
- شغّل: npx tsc --noEmit && npm run build
- ملاحظة: tsconfig.json بـ strict: false (متبقٍ 24 خطأ strictNullChecks للترقية لاحقاً).

## 6. نظام ذكاء السوق اليمني (Yemen Market Intelligence)
- **الجداول:** mi_events, mi_search_logs, mi_keyword_aliases, mi_daily_metrics, mi_external_sources, mi_external_trends, mi_reports, mi_commercial_plans, mi_commercial_subscriptions.
- **الصلاحيات:** intelligence.view, intelligence.export, intelligence.manage (محمية في Supabase عبر has_permission والواجهة عبر ProtectedAdminRoute).
- **التتبع والخصوصية:** يتم عبر src/services/marketIntelligenceTracker.ts وRPCs mi_track_event / mi_track_search مع منع التكرار ومكافحة السبام وإخفاء الهوية وحجب عينات المحافظات < 3 جلسات.
- **البيانات:** لا أرقام وهمية، لا خلط للعملات (YER/USD/SAR)، وفصل تام للمصادر الخارجية عن بيانات المنصة.

### نظام التقارير التجارية الذكية (Commercial Market Reports)
- **الخدمة والمحرك:** `src/services/commercialReportsService.ts` + `src/services/commercialPdfGenerator.ts` (توليد PDF عربي A4 حقيقي عبر `jspdf` و`html2canvas` بتحميل كسول).
- **الواجهات:** `CommercialReportBuilder.tsx` و`CommercialReportsRegistry.tsx` داخل `src/pages/admin/intelligence/components/`.
- **القاعدة والخصوصية:** جداول `mi_reports`، `mi_report_versions` (إصدارات غير قابلة للحذف)، `mi_commercial_clients`، وحاوية التخزين الخاصة `mi-commercial-reports`، ودوال `mi_get_filter_catalog` و`mi_calc_report_supply_and_prices` و`mi_build_commercial_report` و`mi_save_commercial_report_version`.
- **ضوابط الجودة:** فحص الجاهزية الإلزامي قبل البيع، فصل العملات والمواصفات، حجب عينات المحافظات < 3 جلسات، والفصل الصارم بين بيانات المنصة والمصادر الخارجية (Google Trends).

## 7. نظام السوق التجاري الشامل والعروض الموحدة (Comprehensive Marketplace)
- **التبويبات والمسارات:** تمت إضافة تبويبي `market` (السوق) و`offers` (العروض) ضمن `DEFAULT_COMMUNITY_SECTIONS` في `src/services/sectionsService.ts` وتظهر في `CommunityFeedPage.tsx` مع تحكم كامل للإدارة العامة بالإظهار والإخفاء والترتيب عبر `/admin/sections` (`SectionsManager.tsx`) دون تعديل أو حذف تبويبات X الاجتماعية. كما تتوفر المسارات المستقلة `/market`، `/offers`، `/market/product/:productId`، `/market/listing/:listingId`، وإدارة السوق `/admin/markets`.
- **قاعدة البيانات (`supabase/migrations/20261217_comprehensive_marketplace.sql`):**
  - الجداول: `market_departments`، `market_attribute_schemas`، `market_brands`، `market_catalog_products`، `market_listings`، `market_price_history` (مع Trigger تلقائي لتوثيق تغير الأسعار)، `market_offers`، `market_offer_reports`، `market_requests`، `market_product_requests`.
  - الأمان وRPCs: دالة `_is_business_manager`، وسياسات RLS صارمة تفصل الكتالوج العام (للإدارة) عن إدراجات المنشأة (لمالك المنشأة/مديريها)، وRPCs `market_create_offer` (التحقق من السعر التاريخي ومنع رفع السعر قبل التخفيض)، `market_promote_listing` (الخصم الذري من `ad_subscription_orders` للباقات القائمة VIP/مميز/ممول)، `market_record_listing_interaction`.
  - التخزين: حاوية `market-media` مع ضغط WebP عبر `compressImage`.
- **الخدمات والواجهات:**
  - `src/types/marketplace.ts` و`src/services/marketplaceService.ts` (البحث العربي، الفلاتر الديناميكية، خوارزمية الترتيب وتوزيع الظهور العادل بإعدادات `market_ranking_config`، والربط مع `marketIntelligenceTracker.ts`).
  - `src/components/market/MarketListingCard.tsx`، `ComprehensiveMarketView.tsx`، `UnifiedOffersView.tsx`، `src/pages/MarketPages.tsx`، `src/pages/admin/markets/MarketplaceManager.tsx`، `src/components/owner/OwnerMarketProductsTab.tsx` (مدمجة في `OwnerDashboardPage.tsx` و`BusinessPage.tsx`).

### التحديث الشامل للسوق (Amazon-Style Marketplace Upgrade)
- **ترحيلات إضافية:**
  - `supabase/migrations/20261218_yemen_market_amazon_upgrade.sql` (الأقسام الفرعية، المفضلة، السلة، وحدات القياس، العملات، نوع البيع، البائع الفرد والمنشأة).
  - `supabase/migrations/20261219_marketplace_amazon_v2.sql` (`businesses.market_store_hidden` + `_is_business_market_visible` + `admin_toggle_business_market_store`، تمييز العروض الممولة `is_sponsored`، إنهاء العروض المنتهية `market_expire_ended_offers`، تعدد الخيارات `variants`، أسعار الكميات `price_tiers`، طلب عرض السعر `quote_request`، الإضافات اليدوية `market_taxonomy_requests`، وفهارس الأداء).
  - `supabase/migrations/20261220_marketplace_inventory_orders_packages.sql` (المخزون المتزامن `always_in_stock`، سجل المخزون `market_inventory_logs`، RPC الذري `market_update_order_stage`، شكاوى الطلبات `market_order_complaints`، وحدود الباقات في `ad_packages.market_limits`، وإعدادات السوق العامة `market_general_settings`).
- **ضوابط الواجهة والأداء:**
  - شارة العرض الصفراء فوق الصورة + السعر الجديد باللون الأحمر + القديم مشطوب.
  - كاش الذاكرة/الجلسة، حفظ موضع التصفح والفلاتر عند الرجوع، سجل المشاهدات، مقارنة المنتجات، السحب الأفقي باللمس في `/market` دون تعارض مع `CommunityFeedPage.tsx`، وربط صفحة المنشأة `BusinessPage.tsx` تلقائياً بمنتجاتها مع احترام إخفاء المتجر.
  - أدوات التاجر في `OwnerMarketProductsTab.tsx` (الاستيراد الجماعي CSV/Excel، التعديل الجماعي، رفع الصور الجماعي وكشف التكرار بالبصمة، سجل المخزون) دون إنشاء لوحة تاجر موازية.

### قسم «دليل العرسان» (Wedding Guide) وإدارة صوره
- **الموضع والتنقل:** يحل تبويب `wedding_guide` (دليل العرسان) محل `market` في `DEFAULT_COMMUNITY_SECTIONS` (`src/services/sectionsService.ts`) و`CommunityFeedPage.tsx` مع الحفاظ التام على `MobileBottomNav.tsx` وبقية الأسواق والأقسام.
- **قاعدة البيانات (`supabase/migrations/20261221_wedding_guide_system.sql`):** `wedding_guide_categories` (صور تصنيفات مرفوعة من الإدارة)، `wedding_guide_banners` (بانرات متعددة بصور الحاسوب والهاتف)، `wedding_guide_business_links` (ربط متعدد لمتعدد بالمنشآت الحقيقية + تمييز + طلبات انضمام)، وإعداد ترتيب الواجهة `wedding_guide_config` في `platform_settings`.
- **الخدمات والواجهات:** `src/services/weddingGuideService.ts`، `src/components/community/WeddingGuideView.tsx` (بـ `XSearchFilterBar` و`XFilterModal` وبدون حدود صفراء أو أيقونات)، و`src/components/admin/WeddingGuideAdminTab.tsx` المدمجة في `MarketplaceManager.tsx`، وطلب الانضمام للمالك في `OwnerMarketProductsTab.tsx`.
