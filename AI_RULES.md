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
