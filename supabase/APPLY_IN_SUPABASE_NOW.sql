-- ============================================================================
-- Yemen Rating - Phase 2: Data Architecture (Additive, Non-Destructive)
-- ============================================================================

-- 1) توسيع العروض الترويجية لدعم العروض العامة، عروض الخدمات، وعروض عدة منتجات
ALTER TABLE public.market_offers
  ALTER COLUMN listing_id DROP NOT NULL;

ALTER TABLE public.market_offers
  ADD COLUMN IF NOT EXISTS offer_scope TEXT NOT NULL DEFAULT 'listing'
    CHECK (offer_scope IN ('listing', 'multi_listing', 'service', 'business_wide')),
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.business_services(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.market_offers'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.market_offers DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.market_offers
    ADD CONSTRAINT market_offers_status_check
    CHECK (status IN ('draft', 'pending_review', 'scheduled', 'active', 'paused', 'expired', 'rejected'));
END $$;

CREATE TABLE IF NOT EXISTS public.market_offer_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.market_offers(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('listing', 'service')),
  target_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (offer_id, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_targets_offer ON public.market_offer_targets (offer_id);
CREATE INDEX IF NOT EXISTS idx_offer_targets_entity ON public.market_offer_targets (target_type, target_id);

ALTER TABLE public.market_offer_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_offer_targets_read" ON public.market_offer_targets;
CREATE POLICY "mkt_offer_targets_read" ON public.market_offer_targets
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.market_offers o
      WHERE o.id = offer_id
        AND (o.status IN ('active', 'scheduled') OR public.is_admin() OR public._is_business_manager(o.business_id))
    )
  );

DROP POLICY IF EXISTS "mkt_offer_targets_write" ON public.market_offer_targets;
CREATE POLICY "mkt_offer_targets_write" ON public.market_offer_targets
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.market_offers o
      WHERE o.id = offer_id AND (public.is_admin() OR public._is_business_manager(o.business_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.market_offers o
      WHERE o.id = offer_id AND (public.is_admin() OR public._is_business_manager(o.business_id))
    )
  );

-- دالة مزامنة دورة حياة العروض (تفعيل المجدول وإيقاف المنتهي تلقائياً)
CREATE OR REPLACE FUNCTION public.market_sync_offer_lifecycle()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER := 0;
  v_tmp INTEGER := 0;
BEGIN
  UPDATE public.market_offers
  SET status = 'active'
  WHERE status = 'scheduled' AND starts_at <= NOW() AND ends_at > NOW();
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_updated := v_updated + v_tmp;

  UPDATE public.market_offers
  SET status = 'expired'
  WHERE status IN ('active', 'scheduled') AND ends_at <= NOW();
  GET DIAGNOSTICS v_tmp = ROW_COUNT;
  v_updated := v_updated + v_tmp;

  RETURN v_updated;
END;
$$;

-- 2) سياسات التصنيفات (التحكم بالمنتجات والخدمات والعروض والقوالب والأدوات لكل تصنيف)
CREATE TABLE IF NOT EXISTS public.category_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL UNIQUE REFERENCES public.categories(id) ON DELETE CASCADE,
  supports_products BOOLEAN NOT NULL DEFAULT FALSE,
  supports_services BOOLEAN NOT NULL DEFAULT TRUE,
  supports_offers BOOLEAN NOT NULL DEFAULT TRUE,
  supports_bookings BOOLEAN NOT NULL DEFAULT FALSE,
  supports_routes BOOLEAN NOT NULL DEFAULT FALSE,
  supports_industrial_specs BOOLEAN NOT NULL DEFAULT FALSE,
  priority_mode TEXT NOT NULL DEFAULT 'services' CHECK (priority_mode IN ('products', 'services', 'hybrid')),
  visible_tabs JSONB NOT NULL DEFAULT '["overview","services","offers","branches","reviews","contact"]'::jsonb,
  owner_tools JSONB NOT NULL DEFAULT '["overview","services","offers","ads","reviews"]'::jsonb,
  default_market_dept_slug TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.category_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cat_policies_read" ON public.category_policies;
CREATE POLICY "cat_policies_read" ON public.category_policies
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "cat_policies_admin" ON public.category_policies;
CREATE POLICY "cat_policies_admin" ON public.category_policies
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- تعبئة السياسات الذكية للتصنيفات الحالية الموجودة في categories
INSERT INTO public.category_policies (
  category_id, supports_products, supports_services, supports_offers, supports_bookings,
  supports_routes, supports_industrial_specs, priority_mode, visible_tabs, owner_tools, default_market_dept_slug
)
SELECT
  c.id,
  CASE
    WHEN c.slug IN ('shops','supermarkets','shopping-centers','malls','car-dealerships','motorcycle-dealerships','clothing-shoes','jewelry-gold','optics-hearing','electronics','solar-energy','pharmacies')
      OR c.slug LIKE 'factories%' OR c.slug IN ('restaurants','cafes','buffets')
    THEN TRUE ELSE FALSE
  END AS supports_products,
  TRUE AS supports_services,
  TRUE AS supports_offers,
  CASE
    WHEN c.slug IN ('hotels','chalets','wedding-halls','hospitals','clinics','laboratories')
    THEN TRUE ELSE FALSE
  END AS supports_bookings,
  CASE WHEN c.slug = 'transport' THEN TRUE ELSE FALSE END AS supports_routes,
  CASE WHEN c.slug LIKE 'factories%' THEN TRUE ELSE FALSE END AS supports_industrial_specs,
  CASE
    WHEN c.slug IN ('shops','supermarkets','shopping-centers','malls','car-dealerships','motorcycle-dealerships','clothing-shoes','jewelry-gold','optics-hearing')
      THEN 'products'
    WHEN c.slug IN ('electronics','solar-energy','restaurants','cafes','buffets','pharmacies')
      OR c.slug LIKE 'factories%'
      THEN 'hybrid'
    ELSE 'services'
  END AS priority_mode,
  CASE
    WHEN c.slug IN ('banks','exchanges','wallets')
      THEN '["overview","services","offers","branches","reviews","contact"]'::jsonb
    WHEN c.slug = 'transport'
      THEN '["overview","routes","services","offers","branches","reviews","contact"]'::jsonb
    WHEN c.slug LIKE 'factories%'
      THEN '["overview","products","services","offers","branches","reviews","contact"]'::jsonb
    ELSE '["overview","products","services","offers","photos","branches","reviews","contact"]'::jsonb
  END AS visible_tabs,
  CASE
    WHEN c.slug IN ('banks','exchanges','wallets')
      THEN '["overview","services","offers","ads","reviews","stats"]'::jsonb
    WHEN c.slug = 'transport'
      THEN '["overview","routes","services","offers","ads","reviews","stats"]'::jsonb
    WHEN c.slug LIKE 'factories%'
      THEN '["overview","products","services","offers","competitors","ads","reviews","stats"]'::jsonb
    WHEN c.slug IN ('shops','supermarkets','shopping-centers','malls','car-dealerships','motorcycle-dealerships','clothing-shoes','jewelry-gold','electronics','solar-energy')
      THEN '["overview","products","services","offers","ads","reviews","stats"]'::jsonb
    ELSE '["overview","services","products","offers","ads","reviews","stats"]'::jsonb
  END AS owner_tools,
  CASE
    WHEN c.slug IN ('electronics') THEN 'electronics_phones_pc'
    WHEN c.slug IN ('solar-energy') THEN 'solar_electricity'
    WHEN c.slug IN ('car-dealerships','motorcycle-dealerships') THEN 'auto_spare_parts'
    WHEN c.slug IN ('restaurants','cafes','buffets') THEN 'restaurants_food'
    WHEN c.slug IN ('hotels','chalets') THEN 'hotels_stays'
    WHEN c.slug IN ('hospitals','clinics','laboratories','pharmacies') THEN 'health_medical'
    WHEN c.slug IN ('universities','schools') THEN 'education_training'
    WHEN c.slug = 'transport' THEN 'transport_travel'
    WHEN c.slug IN ('banks','exchanges','wallets') THEN 'banks_exchange'
    ELSE 'products_stores'
  END AS default_market_dept_slug
FROM public.categories c
ON CONFLICT (category_id) DO NOTHING;

-- 3) مسارات وخدمات شركات النقل (دون الخلط مع سوق السيارات)
CREATE TABLE IF NOT EXISTS public.business_transport_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  transport_type TEXT NOT NULL CHECK (transport_type IN ('passengers', 'cargo', 'furniture', 'commercial_logistics', 'parcel_delivery')),
  origin_city TEXT NOT NULL,
  destination_city TEXT NOT NULL,
  schedule_text TEXT NOT NULL DEFAULT '',
  estimated_price NUMERIC CHECK (estimated_price IS NULL OR estimated_price >= 0),
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transport_routes_biz ON public.business_transport_routes (business_id, is_active);
CREATE INDEX IF NOT EXISTS idx_transport_routes_cities ON public.business_transport_routes (origin_city, destination_city, transport_type);

ALTER TABLE public.business_transport_routes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "transport_routes_read" ON public.business_transport_routes;
CREATE POLICY "transport_routes_read" ON public.business_transport_routes
  FOR SELECT USING (is_active = TRUE OR public.is_admin() OR public._is_business_manager(business_id));

DROP POLICY IF EXISTS "transport_routes_write" ON public.business_transport_routes;
CREATE POLICY "transport_routes_write" ON public.business_transport_routes
  FOR ALL USING (public.is_admin() OR public._is_business_manager(business_id))
  WITH CHECK (public.is_admin() OR public._is_business_manager(business_id));

-- حقل القدرات التجارية/الصناعية ومناطق التوزيع على المنشأة (JSONB خفيف آمن)
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS commercial_profile JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 4) قاموس الخدمات التأسيسي في category_service_templates حسب التصنيفات الفعلية
WITH tpl(cat_slug, service_key, name_ar, description, sort_order) AS (
  VALUES
    ('banks', 'open_account', 'فتح الحسابات المصرفية', 'فتح حسابات جارية وتوفير للأفراد والشركات', 1),
    ('banks', 'money_transfers', 'التحويلات والحوالات', 'إرسال واستقبال الحوالات الداخلية والخارجية', 2),
    ('banks', 'cards_services', 'البطاقات المصرفية', 'إصدار وإدارة بطاقات الصراف والائتمان', 3),
    ('banks', 'digital_banking', 'الخدمات الإلكترونية والمحافظ', 'تطبيقات الجوال والخدمات البنكية الرقمية', 4),
    ('exchanges', 'currency_exchange', 'صرف العملات', 'بيع وشراء العملات الأجنبية وفق الأسعار المعتمدة', 1),
    ('exchanges', 'remittances', 'الحوالات السريعة', 'إرسال واستلام الحوالات المحلية والدولية', 2),
    ('transport', 'passenger_transport', 'نقل الركاب بين المدن', 'رحلات منتظمة بين المحافظات اليمنية', 1),
    ('transport', 'cargo_shipping', 'نقل البضائع والشحن التجاري', 'شحن البضائع والطرود التجارية بين المدن', 2),
    ('transport', 'furniture_moving', 'نقل الأثاث والعفش', 'خدمات نقل وتغليف الأثاث بأمان', 3),
    ('transport', 'parcel_delivery', 'توصيل الطرود', 'استلام وتسليم الطرود السريعة', 4),
    ('factories', 'oem_manufacturing', 'التصنيع للغير', 'تصنيع وتعبئة المنتجات حسب المواصفات المطلوبة', 1),
    ('factories', 'custom_production', 'التصنيع حسب الطلب', 'خطوط إنتاج مخصصة لطلبات الجملة والشركات', 2),
    ('factories', 'wholesale_supply', 'التوريد والتوزيع التجاري', 'توريد وتوزيع منتجات المصنع للتجار والمحافظات', 3),
    ('factories-food', 'oem_food', 'التصنيع والتعبئة الغذائية للغير', 'إنتاج وتعبئة المواد الغذائية حسب الطلب', 1),
    ('factories-food', 'wholesale_distribution', 'التوريد والتوزيع الغذائي', 'توزيع كميات الجملة على المحافظات', 2),
    ('solar-energy', 'solar_installation', 'تركيب منظومات الطاقة الشمسية', 'تركيب وتوصيل الألواح والبطاريات والمحولات', 1),
    ('solar-energy', 'solar_maintenance', 'الصيانة والفحص الفني', 'صيانة الأنظمة الشمسية والعواكس والبطاريات', 2),
    ('solar-energy', 'solar_engineering', 'التصميم والاستشارات الفنية', 'حساب الأحمال وتصميم المنظومات', 3),
    ('electronics', 'device_maintenance', 'صيانة وإصلاح الأجهزة', 'فحص وإصلاح الهواتف والحواسيب', 1),
    ('electronics', 'screen_replacement', 'تبديل الشاشات وقطع الغيار', 'استبدال الشاشات والبطاريات بضمان', 2),
    ('electronics', 'tech_support', 'البرمجة والدعم الفني', 'تحديث الأنظمة وحلول الدعم الفني', 3),
    ('wedding-halls', 'hall_booking', 'حجز القاعة وتجهيز المناسبات', 'تنظيم واستضافة حفلات الزفاف والمناسبات', 1),
    ('wedding-halls', 'wedding_hospitality', 'خدمات الضيافة والبوفيه', 'تجهيز الضيافة وخدمات الاستقبال', 2),
    ('wedding-halls', 'wedding_decor_photo', 'الديكور والتصوير وتنظيم الحفلات', 'تنسيق القاعات والكوش والتصوير الفوتوغرافي', 3),
    ('restaurants', 'delivery_service', 'التوصيل السريع', 'توصيل الطلبات للمنازل والشركات', 1),
    ('restaurants', 'table_booking', 'حجز الطاولات والعائلات', 'تخصيص أقسام عائلية وطاولات مسبقة الحجز', 2),
    ('restaurants', 'catering_events', 'تجهيز الولائم والمناسبات', 'توريد وتجهيز بوفيهات المناسبات', 3),
    ('hotels', 'room_booking', 'الإقامة والغرف والأجنحة', 'حجز الغرف والأجنحة الفندقية والشاليهات', 1),
    ('hotels', 'hotel_hospitality', 'الضيافة والفعاليات والقاعات', 'خدمات الضيافة واستضافة المؤتمرات والمناسبات', 2)
)
INSERT INTO public.category_service_templates (category_id, service_key, name_ar, description, sort_order, is_active)
SELECT c.id, t.service_key, t.name_ar, t.description, t.sort_order, TRUE
FROM tpl t
JOIN public.categories c ON c.slug = t.cat_slug
ON CONFLICT (category_id, service_key) DO NOTHING;

-- 5) مخزون المساحات الإعلانية (Advertising Inventory) وتوسيع الطلبات والحملات
CREATE TABLE IF NOT EXISTS public.ad_inventory_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  page_scope TEXT NOT NULL DEFAULT 'home'
    CHECK (page_scope IN ('home', 'market', 'offers', 'phones', 'cars', 'energy', 'factories', 'transport', 'wedding_guide', 'directory', 'all')),
  position_key TEXT NOT NULL,
  allowed_content_types TEXT[] NOT NULL DEFAULT ARRAY['banner']::text[],
  dimensions_label TEXT NOT NULL DEFAULT 'متجاوب 16:5',
  aspect_ratio TEXT NOT NULL DEFAULT '16/5',
  max_concurrent_ads INTEGER NOT NULL DEFAULT 3 CHECK (max_concurrent_ads > 0),
  default_duration_days INTEGER NOT NULL DEFAULT 30 CHECK (default_duration_days > 0),
  base_price_yer NUMERIC NOT NULL DEFAULT 0 CHECK (base_price_yer >= 0),
  base_price_usd NUMERIC NOT NULL DEFAULT 0 CHECK (base_price_usd >= 0),
  is_exclusive BOOLEAN NOT NULL DEFAULT FALSE,
  allow_rotation BOOLEAN NOT NULL DEFAULT TRUE,
  supports_city_targeting BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ad_inventory_slots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ad_slots_read" ON public.ad_inventory_slots;
CREATE POLICY "ad_slots_read" ON public.ad_inventory_slots
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "ad_slots_admin" ON public.ad_inventory_slots;
CREATE POLICY "ad_slots_admin" ON public.ad_inventory_slots
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.ad_package_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES public.ad_packages(id) ON DELETE CASCADE,
  inventory_slot_id UUID NOT NULL REFERENCES public.ad_inventory_slots(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (package_id, inventory_slot_id)
);

ALTER TABLE public.ad_package_slots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ad_pkg_slots_read" ON public.ad_package_slots;
CREATE POLICY "ad_pkg_slots_read" ON public.ad_package_slots FOR SELECT USING (true);

DROP POLICY IF EXISTS "ad_pkg_slots_admin" ON public.ad_package_slots;
CREATE POLICY "ad_pkg_slots_admin" ON public.ad_package_slots
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

ALTER TABLE public.ad_subscription_orders
  ADD COLUMN IF NOT EXISTS inventory_slot_id UUID REFERENCES public.ad_inventory_slots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_entity_type TEXT CHECK (target_entity_type IN ('banner', 'business', 'listing', 'offer', 'multi')),
  ADD COLUMN IF NOT EXISTS target_entity_id UUID,
  ADD COLUMN IF NOT EXISTS target_city TEXT,
  ADD COLUMN IF NOT EXISTS campaign_title TEXT,
  ADD COLUMN IF NOT EXISTS campaign_payload JSONB NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO public.ad_inventory_slots (
  code, name_ar, description, page_scope, position_key, allowed_content_types,
  dimensions_label, aspect_ratio, max_concurrent_ads, default_duration_days,
  base_price_yer, base_price_usd, is_exclusive, allow_rotation, sort_order
)
VALUES
  ('home_hero_main', 'المساحة الإعلانية الرئيسية الكبيرة (الرئيسية)', 'بانر استثماري عالي القيمة في واجهة الصفحة الرئيسية', 'home', 'hero_main', ARRAY['banner','campaign_bundle'], '1200×420 (عريض)', '20/7', 3, 30, 150000, 280, FALSE, TRUE, 1),
  ('home_promoted_products', 'مساحة ترويج المنتجات (الرئيسية)', 'بطاقات منتجات ممولة مرتبطة بالسوق المركزي', 'home', 'promoted_products', ARRAY['product'], 'بطاقة منتج 1:1', '1/1', 8, 14, 45000, 85, FALSE, TRUE, 2),
  ('home_promoted_offers', 'مساحة ترويج العروض (الرئيسية)', 'بطاقات عروض وخصومات ممولة في الرئيسية', 'home', 'promoted_offers', ARRAY['offer'], 'بطاقة عرض 4:3', '4/3', 6, 14, 40000, 75, FALSE, TRUE, 3),
  ('home_promoted_businesses', 'مساحة ترويج المنشآت والعلامات التجارية', 'ظهور مدفوع للمنشآت والعلامات في الرئيسية', 'home', 'promoted_businesses', ARRAY['business','sponsor'], 'بطاقة منشأة', '16/9', 6, 30, 90000, 170, FALSE, TRUE, 4),
  ('home_market_sponsors', 'مساحات رعاية الأسواق والأدلة (الرئيسية)', 'شريط راعي مخصص للأسواق المتخصصة والأدلة', 'home', 'market_sponsors', ARRAY['sponsor','banner'], 'شريط رعاية 1200×240', '5/1', 4, 30, 110000, 200, TRUE, FALSE, 5),
  ('market_top_sponsor', 'راعي السوق المركزي', 'مساحة حصرية أو متناوبة أعلى السوق المركزي', 'market', 'header_sponsor', ARRAY['sponsor','banner'], '1200×260', '23/5', 2, 30, 120000, 220, TRUE, FALSE, 6),
  ('phones_top_banner', 'مساحة سوق الهواتف الرئيسية', 'إعلانات وترويج في أعلى سوق الهواتف', 'phones', 'slot_1', ARRAY['banner','product','offer'], '1200×300', '4/1', 4, 14, 65000, 120, FALSE, TRUE, 7),
  ('energy_top_banner', 'مساحة سوق الطاقة الشمسية الرئيسية', 'إعلانات شركات ومنظومات الطاقة في أعلى سوق الطاقة', 'energy', 'slot_1', ARRAY['banner','product','offer'], '1200×300', '4/1', 4, 14, 65000, 120, FALSE, TRUE, 8),
  ('cars_top_banner', 'مساحة سوق السيارات الرئيسية', 'إعلانات معارض وقطع غيار السيارات', 'cars', 'slot_1', ARRAY['banner','product','offer'], '1200×300', '4/1', 4, 14, 65000, 120, FALSE, TRUE, 9),
  ('factories_header_sponsor', 'راعي دليل المصانع والمقارنة', 'رعاية رسمية أعلى دليل المصانع', 'factories', 'header_sponsor', ARRAY['sponsor','business'], '1200×260', '23/5', 2, 30, 100000, 185, TRUE, FALSE, 10),
  ('transport_header_sponsor', 'راعي دليل النقل', 'رعاية رسمية أعلى دليل شركات النقل والشحن', 'transport', 'header_sponsor', ARRAY['sponsor','business'], '1200×260', '23/5', 2, 30, 80000, 150, TRUE, FALSE, 11),
  ('wedding_header_sponsor', 'راعي دليل الأعراس', 'رعاية رسمية أعلى دليل الأعراس والمنشآت', 'wedding_guide', 'header_sponsor', ARRAY['sponsor','business','offer'], '1200×260', '23/5', 2, 30, 85000, 160, TRUE, FALSE, 12)
ON CONFLICT (code) DO NOTHING;

-- دالة معرفة التوفر والحجز الفعلي لمساحة إعلانية
CREATE OR REPLACE FUNCTION public.get_ad_inventory_availability(
  p_slot_id UUID,
  p_city TEXT DEFAULT NULL
)
RETURNS TABLE(
  slot_id UUID,
  code TEXT,
  max_concurrent_ads INTEGER,
  active_bookings INTEGER,
  available_spots INTEGER,
  is_available BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id AS slot_id,
    s.code,
    s.max_concurrent_ads,
    COUNT(o.id)::int AS active_bookings,
    GREATEST(0, s.max_concurrent_ads - COUNT(o.id)::int) AS available_spots,
    (s.is_active AND COUNT(o.id)::int < s.max_concurrent_ads) AS is_available
  FROM public.ad_inventory_slots s
  LEFT JOIN public.ad_subscription_orders o
    ON (o.inventory_slot_id = s.id OR (o.inventory_slot_id IS NULL AND o.slot_key = s.position_key AND o.section_id = s.page_scope))
    AND o.status IN ('active', 'approved')
    AND (o.ends_at IS NULL OR o.ends_at > NOW())
    AND (p_city IS NULL OR o.target_city IS NULL OR o.target_city = '' OR o.target_city = p_city)
  WHERE s.id = p_slot_id
  GROUP BY s.id, s.code, s.max_concurrent_ads, s.is_active;
$$;

-- دالة قياس الأداء الفعلي للحملة من mi_events (بدون أرقام افتراضية)
CREATE OR REPLACE FUNCTION public.get_ad_campaign_metrics(
  p_order_id UUID
)
RETURNS TABLE(
  impressions BIGINT,
  clicks BIGINT,
  business_opens BIGINT,
  product_opens BIGINT,
  contact_clicks BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
BEGIN
  SELECT * INTO v_order FROM public.ad_subscription_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 0::bigint, 0::bigint, 0::bigint, 0::bigint, 0::bigint;
    RETURN;
  END IF;

  IF NOT (public.is_admin() OR v_order.user_id = auth.uid() OR (v_order.business_id IS NOT NULL AND public._is_business_manager(v_order.business_id))) THEN
    RAISE EXCEPTION 'غير مصرح بعرض إحصائيات هذه الحملة';
  END IF;

  RETURN QUERY
  SELECT
    COUNT(*) FILTER (WHERE e.event_type IN ('ad_impression', 'sponsor_impression'))::bigint AS impressions,
    COUNT(*) FILTER (WHERE e.event_type IN ('ad_click', 'sponsor_click'))::bigint AS clicks,
    COUNT(*) FILTER (WHERE e.event_type = 'business_view' AND v_order.business_id IS NOT NULL AND e.entity_id = v_order.business_id::text)::bigint AS business_opens,
    COUNT(*) FILTER (WHERE e.event_type = 'listing_view' AND v_order.target_entity_id IS NOT NULL AND e.entity_id = v_order.target_entity_id::text)::bigint AS product_opens,
    COUNT(*) FILTER (WHERE e.event_type = 'contact_click' AND ((v_order.business_id IS NOT NULL AND e.entity_id = v_order.business_id::text) OR (v_order.target_entity_id IS NOT NULL AND e.entity_id = v_order.target_entity_id::text)))::bigint AS contact_clicks
  FROM public.mi_events e
  WHERE (
    e.entity_id = p_order_id::text
    OR (v_order.business_id IS NOT NULL AND e.entity_id = v_order.business_id::text)
    OR (v_order.target_entity_id IS NOT NULL AND e.entity_id = v_order.target_entity_id::text)
  )
  AND (v_order.starts_at IS NULL OR e.created_at >= v_order.starts_at)
  AND (v_order.ends_at IS NULL OR e.created_at <= v_order.ends_at);
END;
$$;

-- 6) تخطيط الصفحة الرئيسية الاستثمارية القابل للتحكم الكامل من الإدارة
CREATE TABLE IF NOT EXISTS public.home_layout_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key TEXT NOT NULL UNIQUE,
  title_ar TEXT NOT NULL,
  subtitle_ar TEXT NOT NULL DEFAULT '',
  section_type TEXT NOT NULL CHECK (section_type IN (
    'hero_search', 'ad_slot', 'market_gateways', 'promoted_products',
    'promoted_offers', 'promoted_businesses', 'market_sponsors',
    'directory_factories', 'directory_transport', 'directory_wedding',
    'top_rated', 'most_visited', 'advertiser_cta', 'footer'
  )),
  inventory_slot_id UUID REFERENCES public.ad_inventory_slots(id) ON DELETE SET NULL,
  max_items INTEGER NOT NULL DEFAULT 6 CHECK (max_items >= 1 AND max_items <= 24),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  hide_when_empty BOOLEAN NOT NULL DEFAULT TRUE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.home_layout_sections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "home_layout_read" ON public.home_layout_sections;
CREATE POLICY "home_layout_read" ON public.home_layout_sections FOR SELECT USING (true);

DROP POLICY IF EXISTS "home_layout_admin" ON public.home_layout_sections;
CREATE POLICY "home_layout_admin" ON public.home_layout_sections
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.home_layout_sections (
  section_key, title_ar, subtitle_ar, section_type, inventory_slot_id, max_items, sort_order, is_enabled, hide_when_empty
)
VALUES
  ('hero_search', 'مقدمة المنصة والبحث الشامل', 'ابحث عن المنشآت والمنتجات والخدمات والعروض', 'hero_search', NULL, 1, 1, TRUE, FALSE),
  ('hero_ad_main', 'المساحة الإعلانية الرئيسية', 'حملات العلامات والشركات الكبرى', 'ad_slot', (SELECT id FROM public.ad_inventory_slots WHERE code = 'home_hero_main' LIMIT 1), 3, 2, TRUE, TRUE),
  ('market_gateways', 'بوابات الأسواق والأدلة', 'الوصول السريع للأسواق المتخصصة والأدلة', 'market_gateways', NULL, 9, 3, TRUE, FALSE),
  ('promoted_products', 'منتجات مروج لها', 'منتجات ممولة ومميزة من التجار والمصانع', 'promoted_products', (SELECT id FROM public.ad_inventory_slots WHERE code = 'home_promoted_products' LIMIT 1), 8, 4, TRUE, TRUE),
  ('promoted_offers', 'عروض وحملات ترويجية', 'عروض نشطة وممولة من السوق المركزي', 'promoted_offers', (SELECT id FROM public.ad_inventory_slots WHERE code = 'home_promoted_offers' LIMIT 1), 6, 5, TRUE, TRUE),
  ('promoted_businesses', 'منشآت وعلامات تجارية مروج لها', 'مساحات ظهور مدفوعة للمنشآت الرائدة', 'promoted_businesses', (SELECT id FROM public.ad_inventory_slots WHERE code = 'home_promoted_businesses' LIMIT 1), 6, 6, TRUE, TRUE),
  ('market_sponsors', 'رعاة الأسواق المتخصصة', 'شركاء ورعاة القطاعات والأسواق', 'market_sponsors', (SELECT id FROM public.ad_inventory_slots WHERE code = 'home_market_sponsors' LIMIT 1), 4, 7, TRUE, TRUE),
  ('directory_factories', 'دليل المصانع والمقارنة', 'المصانع الوطنية والقدرات والترتيب الطبيعي', 'directory_factories', NULL, 6, 8, TRUE, TRUE),
  ('directory_transport', 'دليل النقل والشحن', 'شركات النقل بين المدن والشحن التجاري', 'directory_transport', NULL, 6, 9, TRUE, TRUE),
  ('directory_wedding', 'دليل الأعراس', 'القاعات والمنظمون وخدمات المناسبات', 'directory_wedding', NULL, 6, 10, TRUE, TRUE),
  ('top_rated', 'الأعلى تقييماً', 'ترتيب طبيعي مبني على تقييمات المستخدمين الحقيقية', 'top_rated', NULL, 6, 11, TRUE, TRUE),
  ('most_visited', 'الأكثر زيارة', 'المنشآت الأعلى تفاعلاً وزيارة في المنصة', 'most_visited', NULL, 6, 12, TRUE, TRUE),
  ('advertiser_cta', 'أعلن معنا وضاعف وصولك', 'بوابة أصحاب المنشآت لحجز مساحات الظهور', 'advertiser_cta', NULL, 1, 13, TRUE, FALSE),
  ('footer', 'تذييل المنصة', 'روابط المنصة والمعلومات', 'footer', NULL, 1, 14, TRUE, FALSE)
ON CONFLICT (section_key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
-- ============================================================================
-- Yemen Rating - Mercado Libre Full Parity Foundation (Additive & Idempotent)
-- ============================================================================

-- 1) دعم البائع الفردي، الإعلانات المبوبة، وسوق السيارات الكامل في market_listings
ALTER TABLE public.market_listings
  ALTER COLUMN business_id DROP NOT NULL;

ALTER TABLE public.market_listings
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS seller_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS seller_scope TEXT NOT NULL DEFAULT 'business'
    CHECK (seller_scope IN ('business', 'individual')),
  ADD COLUMN IF NOT EXISTS listing_format TEXT NOT NULL DEFAULT 'catalog_product'
    CHECK (listing_format IN ('classified', 'vehicle', 'catalog_product', 'service')),
  ADD COLUMN IF NOT EXISTS condition TEXT NOT NULL DEFAULT 'new'
    CHECK (condition IN ('new', 'used', 'refurbished', 'service')),
  ADD COLUMN IF NOT EXISTS governorate TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS contact_whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS ad_tier TEXT NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS free_shipping BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS installments_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS previous_price NUMERIC;

CREATE INDEX IF NOT EXISTS idx_mkt_listings_seller_user ON public.market_listings (seller_user_id, publish_status);
CREATE INDEX IF NOT EXISTS idx_mkt_listings_format_gov ON public.market_listings (listing_format, publish_status, governorate);

-- تحديث سياسات market_listings لدعم البائعين الأفراد بأمان
DROP POLICY IF EXISTS "mkt_listings_individual_insert" ON public.market_listings;
CREATE POLICY "mkt_listings_individual_insert" ON public.market_listings
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      seller_user_id = auth.uid()
      OR owner_user_id = auth.uid()
      OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "mkt_listings_individual_update" ON public.market_listings;
CREATE POLICY "mkt_listings_individual_update" ON public.market_listings
  FOR UPDATE USING (
    seller_user_id = auth.uid()
    OR owner_user_id = auth.uid()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "mkt_listings_individual_read" ON public.market_listings;
CREATE POLICY "mkt_listings_individual_read" ON public.market_listings
  FOR SELECT USING (
    publish_status = 'published'
    OR seller_user_id = auth.uid()
    OR owner_user_id = auth.uid()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
    OR public.is_admin()
  );

-- 2) جدول أسئلة وأجوبة المنتجات (Mercado Libre Q&A)
CREATE TABLE IF NOT EXISTS public.market_product_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID REFERENCES public.market_listings(id) ON DELETE CASCADE,
  catalog_product_id UUID REFERENCES public.market_catalog_products(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  seller_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  asker_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  answer_text TEXT,
  answered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'answered', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_q_listing ON public.market_product_questions (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_q_catalog ON public.market_product_questions (catalog_product_id, created_at DESC);

ALTER TABLE public.market_product_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "prod_q_read" ON public.market_product_questions;
CREATE POLICY "prod_q_read" ON public.market_product_questions
  FOR SELECT USING (status <> 'hidden' OR asker_user_id = auth.uid() OR seller_user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "prod_q_ask" ON public.market_product_questions;
CREATE POLICY "prod_q_ask" ON public.market_product_questions
  FOR INSERT WITH CHECK (auth.uid() = asker_user_id);

DROP POLICY IF EXISTS "prod_q_answer" ON public.market_product_questions;
CREATE POLICY "prod_q_answer" ON public.market_product_questions
  FOR UPDATE USING (
    seller_user_id = auth.uid()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
    OR public.is_admin()
  );

-- 3) توسيع جدول posts لدعم الفيديوهات التجارية القصيرة (Mercado Libre Clips)
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS is_commercial_clip BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS clip_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (clip_status IN ('pending', 'approved', 'rejected', 'hidden')),
  ADD COLUMN IF NOT EXISTS linked_listing_id UUID REFERENCES public.market_listings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS linked_offer_id UUID REFERENCES public.market_offers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS linked_business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_sponsored BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_posts_commercial_clips ON public.posts (is_commercial_clip, clip_status, is_sponsored DESC, created_at DESC);

-- 4) تصنيف حسابات البائعين الثمانية في profiles (إن وجد)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS seller_type TEXT NOT NULL DEFAULT 'individual'
        CHECK (seller_type IN ('individual', 'merchant', 'store', 'factory', 'showroom', 'real_estate_office', 'restaurant', 'service_provider'));
  END IF;
END $$;

-- 5) العروض الخاطفة وكوبونات الخصم (Flash Deals & Coupons)
ALTER TABLE public.market_offers
  ADD COLUMN IF NOT EXISTS is_flash_deal BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS claimed_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code TEXT;

CREATE TABLE IF NOT EXISTS public.market_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value NUMERIC NOT NULL CHECK (discount_value > 0),
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_discount_amount NUMERIC,
  max_uses INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.market_coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coupons_read" ON public.market_coupons;
CREATE POLICY "coupons_read" ON public.market_coupons
  FOR SELECT USING (is_active = TRUE OR public.is_admin() OR (business_id IS NOT NULL AND public._is_business_manager(business_id)));

DROP POLICY IF EXISTS "coupons_write" ON public.market_coupons;
CREATE POLICY "coupons_write" ON public.market_coupons
  FOR ALL USING (public.is_admin() OR (business_id IS NOT NULL AND public._is_business_manager(business_id)))
  WITH CHECK (public.is_admin() OR (business_id IS NOT NULL AND public._is_business_manager(business_id)));

-- 6) طلبات عروض الأسعار B2B للمصانع والشركات (RFQ)
CREATE TABLE IF NOT EXISTS public.factory_rfq_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  requester_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  requester_name TEXT NOT NULL,
  requester_phone TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity_text TEXT NOT NULL,
  destination_city TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'quoted', 'closed')),
  seller_reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.factory_rfq_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rfq_insert" ON public.factory_rfq_requests;
CREATE POLICY "rfq_insert" ON public.factory_rfq_requests
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "rfq_read_write" ON public.factory_rfq_requests;
CREATE POLICY "rfq_read_write" ON public.factory_rfq_requests
  FOR ALL USING (
    requester_user_id = auth.uid()
    OR public._is_business_manager(business_id)
    OR public.is_admin()
  );

-- 7) شركاء التوصيل وتتبع الشحنات (Mercado Envios اليمن)
CREATE TABLE IF NOT EXISTS public.delivery_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  partner_type TEXT NOT NULL DEFAULT 'courier' CHECK (partner_type IN ('courier', 'shipping_company', 'merchant_fleet')),
  phone TEXT NOT NULL,
  covered_cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  base_fee_yer NUMERIC NOT NULL DEFAULT 0,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.order_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.market_requests(id) ON DELETE CASCADE,
  partner_id UUID REFERENCES public.delivery_partners(id) ON DELETE SET NULL,
  tracking_code TEXT NOT NULL,
  shipment_status TEXT NOT NULL DEFAULT 'assigned'
    CHECK (shipment_status IN ('assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned')),
  cod_amount NUMERIC NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  delivery_proof_url TEXT,
  recipient_note TEXT DEFAULT '',
  delivered_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_shipments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "delivery_partners_read" ON public.delivery_partners;
CREATE POLICY "delivery_partners_read" ON public.delivery_partners
  FOR SELECT USING (is_active = TRUE OR user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "delivery_partners_admin" ON public.delivery_partners;
CREATE POLICY "delivery_partners_admin" ON public.delivery_partners
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "shipments_read" ON public.order_shipments;
CREATE POLICY "shipments_read" ON public.order_shipments
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.delivery_partners dp WHERE dp.id = partner_id AND dp.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.market_requests mr WHERE mr.id = request_id AND (mr.buyer_id = auth.uid() OR (mr.business_id IS NOT NULL AND public._is_business_manager(mr.business_id))))
  );

DROP POLICY IF EXISTS "shipments_manage" ON public.order_shipments;
CREATE POLICY "shipments_manage" ON public.order_shipments
  FOR ALL USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.delivery_partners dp WHERE dp.id = partner_id AND dp.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.market_requests mr WHERE mr.id = request_id AND mr.business_id IS NOT NULL AND public._is_business_manager(mr.business_id))
  );

-- 8) إضافة قسم الفيديوهات القصيرة والمبوبة والسيارات لتخطيط الرئيسية إذا لم تكن مضافة
INSERT INTO public.home_layout_sections (
  section_key, title_ar, subtitle_ar, section_type, max_items, sort_order, is_enabled, hide_when_empty
)
VALUES
  ('flash_deals', 'عروض اليوم والعروض الخاطفة', 'خصومات حصرية محدودة بالوقت والكمية', 'promoted_offers', 10, 4, TRUE, FALSE)
ON CONFLICT (section_key) DO NOTHING;

-- التأكد من وجود مخزن صور الإعلانات المبوبة
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public) VALUES ('market-media', 'market-media', TRUE)
  ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
