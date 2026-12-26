-- ============================================================================
-- Yemen Rating: Comprehensive Commercial Marketplace & Unified Offers Schema
-- Safe & Idempotent (Zero breaking changes to X, Businesses, or Ad Packages)
-- ============================================================================

-- 0) دالة التحقق من ملكية/إدارة المنشأة أو صلاحية الإدارة
CREATE OR REPLACE FUNCTION public._is_business_manager(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.businesses b
        WHERE b.id = p_business_id
          AND b.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.page_admins pa
        WHERE pa.business_id = p_business_id
          AND pa.user_id = auth.uid()
          AND pa.is_active = TRUE
      )
    );
$$;

-- 1) أقسام السوق التجاري (قابلة للإضافة والتفعيل والتعديل من الإدارة)
CREATE TABLE IF NOT EXISTS public.market_departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'Store',
  listing_mode TEXT NOT NULL DEFAULT 'service_booking'
    CHECK (listing_mode IN ('physical_product', 'service_booking', 'hybrid')),
  linked_category_slugs TEXT[] NOT NULL DEFAULT '{}'::text[],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2) نظام المواصفات والحقول الديناميكية (لأنواع المنتجات والأقسام الخدمية)
CREATE TABLE IF NOT EXISTS public.market_attribute_schemas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.market_departments(id) ON DELETE CASCADE,
  product_type_key TEXT,
  product_type_label TEXT,
  field_key TEXT NOT NULL,
  label_ar TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text'
    CHECK (field_type IN ('text', 'number', 'select', 'multi_select', 'boolean', 'date')),
  unit_ar TEXT,
  placeholder TEXT,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_filterable BOOLEAN NOT NULL DEFAULT TRUE,
  show_on_card BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_market_attr_schema_key
  ON public.market_attribute_schemas (department_id, COALESCE(product_type_key, ''), field_key);
CREATE INDEX IF NOT EXISTS idx_market_attr_dept_type
  ON public.market_attribute_schemas (department_id, product_type_key, is_active, sort_order);

-- 3) العلامات التجارية
CREATE TABLE IF NOT EXISTS public.market_brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4) كتالوج المنتجات الأساسي (منفصل عن بيانات البائعين مثل Amazon)
CREATE TABLE IF NOT EXISTS public.market_catalog_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_internal TEXT NOT NULL UNIQUE,
  gtin TEXT,
  department_id UUID NOT NULL REFERENCES public.market_departments(id) ON DELETE RESTRICT,
  product_type_key TEXT,
  title TEXT NOT NULL,
  brand_id UUID REFERENCES public.market_brands(id) ON DELETE SET NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  model_number TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  product_status TEXT NOT NULL DEFAULT 'active'
    CHECK (product_status IN ('active', 'discontinued')),
  publish_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publish_status IN ('draft', 'pending_review', 'published', 'suspended')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_market_catalog_brand_model
  ON public.market_catalog_products (LOWER(TRIM(brand_name)), LOWER(TRIM(model_number)))
  WHERE TRIM(brand_name) <> '' AND TRIM(model_number) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS uq_market_catalog_gtin
  ON public.market_catalog_products (TRIM(gtin))
  WHERE gtin IS NOT NULL AND TRIM(gtin) <> '';

CREATE INDEX IF NOT EXISTS idx_market_catalog_dept_status
  ON public.market_catalog_products (department_id, product_type_key, publish_status, created_at DESC);

-- 5) إدراجات المنشآت (للمنتجات المادية المرتبطة بالكتالوج + الخدمات والحجوزات)
CREATE TABLE IF NOT EXISTS public.market_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_kind TEXT NOT NULL CHECK (listing_kind IN ('product', 'service')),
  department_id UUID NOT NULL REFERENCES public.market_departments(id) ON DELETE RESTRICT,
  catalog_product_id UUID REFERENCES public.market_catalog_products(id) ON DELETE RESTRICT,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  service_attrs JSONB NOT NULL DEFAULT '{}'::jsonb,
  price NUMERIC CHECK (price IS NULL OR price >= 0),
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  stock_qty INTEGER CHECK (stock_qty IS NULL OR stock_qty >= 0),
  availability_status TEXT NOT NULL DEFAULT 'in_stock'
    CHECK (availability_status IN ('in_stock', 'low_stock', 'out_of_stock', 'available', 'limited', 'unavailable')),
  condition TEXT NOT NULL DEFAULT 'new'
    CHECK (condition IN ('new', 'used', 'refurbished', 'service')),
  warranty_text TEXT,
  delivery_available BOOLEAN NOT NULL DEFAULT FALSE,
  installation_available BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_notes TEXT,
  governorate TEXT NOT NULL DEFAULT '',
  contact_phone TEXT,
  contact_whatsapp TEXT,
  publish_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publish_status IN ('draft', 'pending_review', 'published', 'suspended', 'rejected')),
  rejection_reason TEXT,
  ad_tier TEXT NOT NULL DEFAULT 'free'
    CHECK (ad_tier IN ('free', 'basic', 'pro', 'vip')),
  ad_order_id UUID REFERENCES public.ad_subscription_orders(id) ON DELETE SET NULL,
  ad_expires_at TIMESTAMPTZ,
  views_count INTEGER NOT NULL DEFAULT 0,
  clicks_count INTEGER NOT NULL DEFAULT 0,
  inquiries_count INTEGER NOT NULL DEFAULT 0,
  quality_score NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_market_listing_kind_catalog CHECK (
    (listing_kind = 'product' AND catalog_product_id IS NOT NULL)
    OR (listing_kind = 'service' AND catalog_product_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_market_listing_product_business
  ON public.market_listings (catalog_product_id, business_id)
  WHERE catalog_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_market_listings_feed
  ON public.market_listings (publish_status, department_id, listing_kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_listings_business
  ON public.market_listings (business_id, publish_status);
CREATE INDEX IF NOT EXISTS idx_market_listings_catalog
  ON public.market_listings (catalog_product_id, publish_status, price);
CREATE INDEX IF NOT EXISTS idx_market_listings_gov
  ON public.market_listings (governorate, currency, price);

-- 6) سجل الأسعار الموثق (لمنع التلاعب في العروض ولتغذية ذكاء السوق)
CREATE TABLE IF NOT EXISTS public.market_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.market_listings(id) ON DELETE CASCADE,
  old_price NUMERIC,
  new_price NUMERIC,
  currency TEXT NOT NULL DEFAULT 'YER',
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_price_history_listing
  ON public.market_price_history (listing_id, changed_at DESC);

CREATE OR REPLACE FUNCTION public.fn_log_market_price_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.price IS NOT NULL THEN
      INSERT INTO public.market_price_history (listing_id, old_price, new_price, currency, changed_by)
      VALUES (NEW.id, NULL, NEW.price, NEW.currency, auth.uid());
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.price IS DISTINCT FROM OLD.price OR NEW.currency IS DISTINCT FROM OLD.currency THEN
      INSERT INTO public.market_price_history (listing_id, old_price, new_price, currency, changed_by)
      VALUES (NEW.id, OLD.price, NEW.price, NEW.currency, auth.uid());
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_market_listing_price_history ON public.market_listings;
CREATE TRIGGER trg_market_listing_price_history
  AFTER INSERT OR UPDATE OF price, currency ON public.market_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_log_market_price_history();

-- حساب جودة الإدراج تلقائياً (جودة البيانات + الصور + المواصفات)
CREATE OR REPLACE FUNCTION public.fn_calc_market_listing_quality()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_img_count INTEGER := 0;
  v_spec_count INTEGER := 0;
  v_cat_specs JSONB := '{}'::jsonb;
  v_cat_imgs JSONB := '[]'::jsonb;
  v_score NUMERIC := 0;
BEGIN
  IF NEW.catalog_product_id IS NOT NULL THEN
    SELECT specs, images INTO v_cat_specs, v_cat_imgs
    FROM public.market_catalog_products
    WHERE id = NEW.catalog_product_id;
  END IF;

  v_img_count := GREATEST(
    COALESCE(jsonb_array_length(NEW.images), 0),
    COALESCE(jsonb_array_length(v_cat_imgs), 0)
  );
  IF NEW.listing_kind = 'product' THEN
    SELECT COUNT(*) INTO v_spec_count FROM jsonb_object_keys(COALESCE(v_cat_specs, '{}'::jsonb));
  ELSE
    SELECT COUNT(*) INTO v_spec_count FROM jsonb_object_keys(COALESCE(NEW.service_attrs, '{}'::jsonb));
  END IF;

  v_score := 0;
  IF LENGTH(TRIM(COALESCE(NEW.title, ''))) >= 4 THEN v_score := v_score + 20; END IF;
  IF LENGTH(TRIM(COALESCE(NEW.description, ''))) >= 20 THEN v_score := v_score + 20; END IF;
  IF NEW.price IS NOT NULL AND NEW.price > 0 THEN v_score := v_score + 20; END IF;
  IF v_img_count >= 1 THEN v_score := v_score + LEAST(20, v_img_count * 7); END IF;
  IF v_spec_count >= 1 THEN v_score := v_score + LEAST(20, v_spec_count * 4); END IF;

  NEW.quality_score := LEAST(100, v_score);
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_market_listing_quality ON public.market_listings;
CREATE TRIGGER trg_market_listing_quality
  BEFORE INSERT OR UPDATE ON public.market_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_calc_market_listing_quality();

-- 7) نظام العروض الموحد
CREATE TABLE IF NOT EXISTS public.market_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.market_listings(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  offer_type TEXT NOT NULL DEFAULT 'price_discount'
    CHECK (offer_type IN ('price_discount', 'bundle', 'special_benefit')),
  title TEXT NOT NULL,
  previous_price NUMERIC,
  offer_price NUMERIC,
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  discount_percent NUMERIC NOT NULL DEFAULT 0,
  quantity_limit INTEGER CHECK (quantity_limit IS NULL OR quantity_limit > 0),
  terms TEXT,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL,
  price_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending_review', 'active', 'paused', 'expired', 'rejected')),
  moderation_reason TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_market_offers_active
  ON public.market_offers (status, starts_at, ends_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_offers_listing
  ON public.market_offers (listing_id, status);

-- 8) بلاغات العروض المضللة
CREATE TABLE IF NOT EXISTS public.market_offer_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.market_offers(id) ON DELETE CASCADE,
  reporter_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed_valid', 'dismissed')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9) طلبات العملاء والحجوزات والاستفسارات (مسجلة فعلياً بدون ادعاء دفع إلكتروني)
CREATE TABLE IF NOT EXISTS public.market_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.market_listings(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL DEFAULT 'product_order'
    CHECK (request_type IN ('product_order', 'service_inquiry', 'booking_request')),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  preferred_date TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'contacted', 'confirmed', 'cancelled')),
  business_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_requests_business
  ON public.market_requests (business_id, status, created_at DESC);

-- 10) طلبات المنشآت لإضافة منتج غير موجود بالكتالوج
CREATE TABLE IF NOT EXISTS public.market_product_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.market_departments(id) ON DELETE RESTRICT,
  product_type_key TEXT,
  title TEXT NOT NULL,
  brand_name TEXT NOT NULL DEFAULT '',
  model_number TEXT NOT NULL DEFAULT '',
  gtin TEXT,
  description TEXT NOT NULL DEFAULT '',
  specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_price NUMERIC,
  currency TEXT NOT NULL DEFAULT 'YER' CHECK (currency IN ('YER', 'USD', 'SAR')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  approved_catalog_product_id UUID REFERENCES public.market_catalog_products(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11) توسيع قيد ad_type بأمان دون المساس بأي بيانات حالية
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'ad_packages'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%ad_type%'
  ) LOOP
    EXECUTE format('ALTER TABLE public.ad_packages DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.ad_packages
    ADD CONSTRAINT ad_packages_ad_type_check
    CHECK (ad_type IN ('phone_feed', 'market_feed', 'sponsor', 'banner'));

  FOR r IN (
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'ad_subscription_orders'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%ad_type%'
  ) LOOP
    EXECUTE format('ALTER TABLE public.ad_subscription_orders DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.ad_subscription_orders
    ADD CONSTRAINT ad_subscription_orders_ad_type_check
    CHECK (ad_type IN ('phone_feed', 'market_feed', 'sponsor', 'banner'));
END $$;

-- ============================================================================
-- RLS Policies (أمان صارم: المنشأة لا تعدّل إلا إدراجاتها، والإدارة للكتالوج)
-- ============================================================================
ALTER TABLE public.market_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_attribute_schemas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_offer_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_product_requests ENABLE ROW LEVEL SECURITY;

-- الأقسام والسمات والعلامات: قراءة عامة، وإدارة للأدمن
DROP POLICY IF EXISTS "mkt_depts_read" ON public.market_departments;
CREATE POLICY "mkt_depts_read" ON public.market_departments
  FOR SELECT USING (is_active = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "mkt_depts_admin" ON public.market_departments;
CREATE POLICY "mkt_depts_admin" ON public.market_departments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "mkt_schemas_read" ON public.market_attribute_schemas;
CREATE POLICY "mkt_schemas_read" ON public.market_attribute_schemas
  FOR SELECT USING (is_active = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "mkt_schemas_admin" ON public.market_attribute_schemas;
CREATE POLICY "mkt_schemas_admin" ON public.market_attribute_schemas
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "mkt_brands_read" ON public.market_brands;
CREATE POLICY "mkt_brands_read" ON public.market_brands
  FOR SELECT USING (is_active = TRUE OR public.is_admin());
DROP POLICY IF EXISTS "mkt_brands_admin" ON public.market_brands;
CREATE POLICY "mkt_brands_admin" ON public.market_brands
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- الكتالوج الأساسي: قراءة المنشور للعامة، والإدارة فقط تعدل الكتالوج العام
DROP POLICY IF EXISTS "mkt_catalog_read" ON public.market_catalog_products;
CREATE POLICY "mkt_catalog_read" ON public.market_catalog_products
  FOR SELECT USING (publish_status = 'published' OR public.is_admin());
DROP POLICY IF EXISTS "mkt_catalog_admin" ON public.market_catalog_products;
CREATE POLICY "mkt_catalog_admin" ON public.market_catalog_products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- إدراجات المنشآت: قراءة المنشور للعامة، وإدارة للمنشأة المالكة فقط أو الأدمن
DROP POLICY IF EXISTS "mkt_listings_read" ON public.market_listings;
CREATE POLICY "mkt_listings_read" ON public.market_listings
  FOR SELECT USING (
    publish_status = 'published'
    OR public._is_business_manager(business_id)
  );
DROP POLICY IF EXISTS "mkt_listings_insert" ON public.market_listings;
CREATE POLICY "mkt_listings_insert" ON public.market_listings
  FOR INSERT WITH CHECK (public._is_business_manager(business_id));
DROP POLICY IF EXISTS "mkt_listings_update" ON public.market_listings;
CREATE POLICY "mkt_listings_update" ON public.market_listings
  FOR UPDATE
  USING (public._is_business_manager(business_id))
  WITH CHECK (public._is_business_manager(business_id));
DROP POLICY IF EXISTS "mkt_listings_delete" ON public.market_listings;
CREATE POLICY "mkt_listings_delete" ON public.market_listings
  FOR DELETE USING (public._is_business_manager(business_id));

-- سجل الأسعار: قراءة عامة للمقارنة والتحقق، ولا يُعدّل من العميل مباشرة
DROP POLICY IF EXISTS "mkt_price_hist_read" ON public.market_price_history;
CREATE POLICY "mkt_price_hist_read" ON public.market_price_history
  FOR SELECT USING (TRUE);

-- العروض: قراءة النشطة أو للمدير/المنشأة المالكة
DROP POLICY IF EXISTS "mkt_offers_read" ON public.market_offers;
CREATE POLICY "mkt_offers_read" ON public.market_offers
  FOR SELECT USING (
    (status = 'active' AND ends_at > NOW())
    OR public._is_business_manager(business_id)
  );
DROP POLICY IF EXISTS "mkt_offers_manage" ON public.market_offers;
CREATE POLICY "mkt_offers_manage" ON public.market_offers
  FOR ALL
  USING (public._is_business_manager(business_id))
  WITH CHECK (public._is_business_manager(business_id));

-- بلاغات العروض
DROP POLICY IF EXISTS "mkt_offer_reports_insert" ON public.market_offer_reports;
CREATE POLICY "mkt_offer_reports_insert" ON public.market_offer_reports
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "mkt_offer_reports_read" ON public.market_offer_reports;
CREATE POLICY "mkt_offer_reports_read" ON public.market_offer_reports
  FOR SELECT USING (reporter_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "mkt_offer_reports_admin" ON public.market_offer_reports;
CREATE POLICY "mkt_offer_reports_admin" ON public.market_offer_reports
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- طلبات العملاء
DROP POLICY IF EXISTS "mkt_requests_insert" ON public.market_requests;
CREATE POLICY "mkt_requests_insert" ON public.market_requests
  FOR INSERT WITH CHECK (TRUE);
DROP POLICY IF EXISTS "mkt_requests_read" ON public.market_requests;
CREATE POLICY "mkt_requests_read" ON public.market_requests
  FOR SELECT USING (
    user_id = auth.uid()
    OR public._is_business_manager(business_id)
  );
DROP POLICY IF EXISTS "mkt_requests_update" ON public.market_requests;
CREATE POLICY "mkt_requests_update" ON public.market_requests
  FOR UPDATE
  USING (public._is_business_manager(business_id))
  WITH CHECK (public._is_business_manager(business_id));

-- طلبات إضافة منتج للكتالوج
DROP POLICY IF EXISTS "mkt_prod_req_read" ON public.market_product_requests;
CREATE POLICY "mkt_prod_req_read" ON public.market_product_requests
  FOR SELECT USING (public._is_business_manager(business_id));
DROP POLICY IF EXISTS "mkt_prod_req_insert" ON public.market_product_requests;
CREATE POLICY "mkt_prod_req_insert" ON public.market_product_requests
  FOR INSERT WITH CHECK (public._is_business_manager(business_id) AND requested_by = auth.uid());
DROP POLICY IF EXISTS "mkt_prod_req_admin" ON public.market_product_requests;
CREATE POLICY "mkt_prod_req_admin" ON public.market_product_requests
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- RPCs الآمنة في الخادم (التحقق من الأسعار، ترويج الباقات، عدادات التفاعل)
-- ============================================================================

-- 1) إنشاء عرض مع التحقق من صحة السعر السابق ومنع التلاعب برفع السعر قبل العرض
CREATE OR REPLACE FUNCTION public.market_create_offer(
  p_listing_id UUID,
  p_offer_type TEXT DEFAULT 'price_discount',
  p_title TEXT DEFAULT '',
  p_previous_price NUMERIC DEFAULT NULL,
  p_offer_price NUMERIC DEFAULT NULL,
  p_starts_at TIMESTAMPTZ DEFAULT NOW(),
  p_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
  p_quantity_limit INTEGER DEFAULT NULL,
  p_terms TEXT DEFAULT NULL
)
RETURNS public.market_offers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.market_listings%ROWTYPE;
  v_recent_min NUMERIC;
  v_hist_count INTEGER := 0;
  v_verified BOOLEAN := FALSE;
  v_discount NUMERIC := 0;
  v_offer public.market_offers%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_listing FROM public.market_listings WHERE id = p_listing_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الإدراج غير موجود';
  END IF;

  IF NOT public._is_business_manager(v_listing.business_id) THEN
    RAISE EXCEPTION 'لا تملك صلاحية إدارة عروض هذه المنشأة';
  END IF;

  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'تاريخ نهاية العرض يجب أن يكون بعد تاريخ البداية';
  END IF;

  IF p_offer_type = 'price_discount' THEN
    IF p_offer_price IS NULL OR p_offer_price <= 0 THEN
      RAISE EXCEPTION 'يرجى تحديد سعر العرض الجديد';
    END IF;
    IF p_previous_price IS NULL OR p_previous_price <= p_offer_price THEN
      RAISE EXCEPTION 'سعر العرض الجديد يجب أن يكون أقل من السعر السابق';
    END IF;
    IF v_listing.price IS NOT NULL AND p_offer_price >= v_listing.price THEN
      RAISE EXCEPTION 'سعر العرض يجب أن يكون أقل من السعر المعلن حالياً للإدراج';
    END IF;

    -- التحقق من سجل الأسعار خلال آخر 14 يوماً: كشف رفع السعر الوهمي قبل العرض
    SELECT COUNT(*), MIN(new_price)
    INTO v_hist_count, v_recent_min
    FROM public.market_price_history
    WHERE listing_id = p_listing_id
      AND changed_at >= NOW() - INTERVAL '14 days'
      AND new_price IS NOT NULL;

    IF v_hist_count >= 2 AND v_recent_min IS NOT NULL AND p_previous_price > v_recent_min * 1.05 THEN
      -- تحقق إن كان الرفع حدث خلال آخر 48 ساعة
      IF EXISTS (
        SELECT 1 FROM public.market_price_history
        WHERE listing_id = p_listing_id
          AND changed_at >= NOW() - INTERVAL '48 hours'
          AND new_price >= p_previous_price
          AND old_price IS NOT NULL
          AND old_price < p_previous_price
      ) THEN
        RAISE EXCEPTION 'تم رصد رفع للسعر خلال آخر 48 ساعة؛ لا يمكن اعتماد السعر المرتفع كسعر سابق للعرض';
      END IF;
    END IF;

    v_verified := (v_listing.price IS NOT NULL AND p_previous_price <= v_listing.price);
    v_discount := ROUND(((p_previous_price - p_offer_price) / p_previous_price) * 100, 1);
  ELSE
    v_verified := TRUE;
    IF p_previous_price IS NOT NULL AND p_offer_price IS NOT NULL AND p_previous_price > p_offer_price AND p_previous_price > 0 THEN
      v_discount := ROUND(((p_previous_price - p_offer_price) / p_previous_price) * 100, 1);
    END IF;
  END IF;

  INSERT INTO public.market_offers (
    listing_id, business_id, offer_type, title,
    previous_price, offer_price, currency, discount_percent,
    quantity_limit, terms, starts_at, ends_at, price_verified,
    status, created_by
  )
  VALUES (
    v_listing.id, v_listing.business_id, p_offer_type,
    COALESCE(NULLIF(TRIM(p_title), ''), v_listing.title),
    p_previous_price, p_offer_price, v_listing.currency, v_discount,
    p_quantity_limit, NULLIF(TRIM(COALESCE(p_terms, '')), ''),
    p_starts_at, p_ends_at, v_verified,
    'active', auth.uid()
  )
  RETURNING * INTO v_offer;

  RETURN v_offer;
END;
$$;

-- 2) ترويج إدراج في السوق باستخدام رصيد باقة اشتراك قائمة (VIP / مميز / ممول)
CREATE OR REPLACE FUNCTION public.market_promote_listing(
  p_listing_id UUID,
  p_order_id UUID
)
RETURNS public.market_listings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_listing public.market_listings%ROWTYPE;
  v_order public.ad_subscription_orders%ROWTYPE;
  v_pkg public.ad_packages%ROWTYPE;
  v_tier TEXT := 'basic';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_listing FROM public.market_listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الإدراج غير موجود';
  END IF;

  IF NOT public._is_business_manager(v_listing.business_id) THEN
    RAISE EXCEPTION 'لا تملك صلاحية ترويج هذا الإدراج';
  END IF;

  SELECT * INTO v_order
  FROM public.ad_subscription_orders
  WHERE id = p_order_id
    AND ad_type IN ('phone_feed', 'market_feed')
    AND (user_id = v_uid OR business_id = v_listing.business_id OR public.is_admin())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'طلب الاشتراك الإعلاني غير موجود';
  END IF;

  IF v_order.status <> 'active' OR (v_order.ends_at IS NOT NULL AND v_order.ends_at < NOW()) THEN
    RAISE EXCEPTION 'الاشتراك غير نشط أو انتهت صلاحيته';
  END IF;

  IF v_order.remaining_posts <= 0 THEN
    RAISE EXCEPTION 'انتهى رصيد الإدراجات الترويجية المتاح في باقتك';
  END IF;

  SELECT * INTO v_pkg FROM public.ad_packages WHERE id = v_order.package_id;
  v_tier := CASE
    WHEN v_pkg.visual_tier IN ('vip', 'exclusive') OR v_pkg.tier_key = 'vip' THEN 'vip'
    WHEN v_pkg.visual_tier IN ('pro', 'featured') OR v_pkg.tier_key = 'pro' THEN 'pro'
    ELSE 'basic'
  END;

  UPDATE public.ad_subscription_orders
  SET remaining_posts = remaining_posts - 1, updated_at = NOW()
  WHERE id = v_order.id;

  UPDATE public.market_listings
  SET
    ad_tier = v_tier,
    ad_order_id = v_order.id,
    ad_expires_at = COALESCE(v_order.ends_at, NOW() + make_interval(days => v_order.duration_days)),
    updated_at = NOW()
  WHERE id = v_listing.id
  RETURNING * INTO v_listing;

  RETURN v_listing;
END;
$$;

-- 3) تسجيل مشاهدات / نقرات / استفسارات الإدراج بأمان
CREATE OR REPLACE FUNCTION public.market_record_listing_interaction(
  p_listing_id UUID,
  p_kind TEXT DEFAULT 'view'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_kind = 'click' THEN
    UPDATE public.market_listings SET clicks_count = clicks_count + 1 WHERE id = p_listing_id;
  ELSIF p_kind = 'inquiry' THEN
    UPDATE public.market_listings SET inquiries_count = inquiries_count + 1 WHERE id = p_listing_id;
  ELSE
    UPDATE public.market_listings SET views_count = views_count + 1 WHERE id = p_listing_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.market_create_offer(UUID, TEXT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.market_promote_listing(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.market_record_listing_interaction(UUID, TEXT) TO anon, authenticated;

-- ============================================================================
-- حاوية تخزين صور السوق التجاري (market-media)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('market-media', 'market-media', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public_read_market_media" ON storage.objects;
CREATE POLICY "public_read_market_media" ON storage.objects
  FOR SELECT USING (bucket_id = 'market-media');

DROP POLICY IF EXISTS "auth_upload_market_media" ON storage.objects;
CREATE POLICY "auth_upload_market_media" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'market-media' AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "auth_delete_own_market_media" ON storage.objects;
CREATE POLICY "auth_delete_own_market_media" ON storage.objects
  FOR DELETE USING (bucket_id = 'market-media' AND (owner = auth.uid() OR public.is_admin()));

-- ============================================================================
-- بيانات تأسيسية قابلة للإدارة (الأقسام الـ 8 + قوالب المواصفات + إعدادات التوزيع)
-- ============================================================================
INSERT INTO public.market_departments (slug, name_ar, description, icon_name, listing_mode, linked_category_slugs, sort_order)
VALUES
  ('products_stores', 'المنتجات والمتاجر', 'كتالوج المنتجات المادية: الهواتف، الإلكترونيات، الأجهزة، الطاقة الشمسية، الأدوات، الملابس، الأثاث والسيارات', 'ShoppingBag', 'physical_product', ARRAY['shops','supermarkets','shopping-centers','malls','car-dealerships','motorcycle-dealerships','clothing-shoes','jewelry-gold','optics-hearing'], 1),
  ('restaurants_food', 'المطاعم والأغذية', 'الوجبات والمشروبات وقوائم الطعام والأحجام والإضافات وطلبات التوصيل', 'Utensils', 'service_booking', ARRAY['restaurants','cafes','buffets'], 2),
  ('hotels_stays', 'الفنادق والإقامة', 'الغرف والأجنحة والشاليهات والأسعار والخدمات وحجوزات الإقامة', 'Hotel', 'service_booking', ARRAY['hotels','chalets'], 3),
  ('education_training', 'التعليم والتدريب', 'المدارس والجامعات والمعاهد والدورات والبرامج والرسوم والتسجيل', 'GraduationCap', 'service_booking', ARRAY['schools','universities'], 4),
  ('health_medical', 'الصحة والخدمات الطبية', 'المستشفيات والعيادات والمختبرات والصيدليات والفحوصات والمواعيد', 'Hospital', 'service_booking', ARRAY['hospitals','clinics','laboratories','pharmacies'], 5),
  ('transport_travel', 'النقل والسفر', 'شركات النقل والرحلات وخطوط السفر والتذاكر والمواعيد ونقل البضائع', 'Bus', 'service_booking', ARRAY['transport'], 6),
  ('banks_exchange', 'البنوك والصرافات', 'خدمات التحويل والصرف والحوالات والخدمات المصرفية وأسعار الصرف المعلنة', 'Landmark', 'service_booking', ARRAY['banks'], 7),
  ('other_services', 'الخدمات الأخرى', 'خدمات الصيانة، التنظيف، الحلاقة، التجميل، القاعات وكافة الأنشطة الخدمية', 'Wrench', 'service_booking', ARRAY['cleaning-companies','barbershops','beauty-salons','saunas','wedding-halls','parks'], 8)
ON CONFLICT (slug) DO NOTHING;

-- مواصفات ديناميكية ابتدائية للمنتجات المادية والأنشطة الخدمية
WITH d AS (
  SELECT id, slug FROM public.market_departments
)
INSERT INTO public.market_attribute_schemas (department_id, product_type_key, product_type_label, field_key, label_ar, field_type, unit_ar, options, is_required, is_filterable, show_on_card, sort_order)
SELECT d.id, v.ptype, v.plabel, v.fkey, v.flabel, v.ftype, v.unit, v.opts::jsonb, v.req, v.filt, v.card, v.ord
FROM d
JOIN (VALUES
  -- منتجات: الهواتف
  ('products_stores','smartphones','الهواتف الذكية','ram','الذاكرة العشوائية','select','GB','[{"value":"4GB","label":"4 GB"},{"value":"6GB","label":"6 GB"},{"value":"8GB","label":"8 GB"},{"value":"12GB","label":"12 GB"},{"value":"16GB","label":"16 GB"}]',true,true,true,1),
  ('products_stores','smartphones','الهواتف الذكية','storage','سعة التخزين','select','GB','[{"value":"64GB","label":"64 GB"},{"value":"128GB","label":"128 GB"},{"value":"256GB","label":"256 GB"},{"value":"512GB","label":"512 GB"},{"value":"1TB","label":"1 TB"}]',true,true,true,2),
  ('products_stores','smartphones','الهواتف الذكية','processor','المعالج','text',NULL,'[]',false,false,true,3),
  ('products_stores','smartphones','الهواتف الذكية','screen','الشاشة','text','بوصة','[]',false,false,false,4),
  ('products_stores','smartphones','الهواتف الذكية','battery','البطارية','number','mAh','[]',false,true,true,5),

  -- منتجات: الثلاجات
  ('products_stores','refrigerators','الثلاجات والأجهزة المنزلية','capacity','السعة','number','لتر','[]',true,true,true,1),
  ('products_stores','refrigerators','الثلاجات والأجهزة المنزلية','doors','عدد الأبواب','select',NULL,'[{"value":"1","label":"باب واحد"},{"value":"2","label":"بابان"},{"value":"side_by_side","label":"دبل دور"}]',true,true,true,2),
  ('products_stores','refrigerators','الثلاجات والأجهزة المنزلية','cooling_system','نظام التبريد','select',NULL,'[{"value":"no_frost","label":"بخار (No Frost)"},{"value":"defrost","label":"عادي (Defrost)"},{"value":"inverter","label":"إنفرتر"}]',false,true,true,3),
  ('products_stores','refrigerators','الثلاجات والأجهزة المنزلية','power_consumption','استهلاك الكهرباء','text','واط / فولت','[]',false,false,false,4),

  -- منتجات: الألواح الشمسية
  ('products_stores','solar_panels','الألواح والطاقة الشمسية','power_watts','القدرة','number','واط','[]',true,true,true,1),
  ('products_stores','solar_panels','الألواح والطاقة الشمسية','efficiency','الكفاءة','number','%','[]',false,true,true,2),
  ('products_stores','solar_panels','الألواح والطاقة الشمسية','dimensions','الأبعاد','text','سم','[]',false,false,false,3),
  ('products_stores','solar_panels','الألواح والطاقة الشمسية','panel_warranty','ضمان المصنع','text','سنوات','[]',false,false,true,4),

  -- منتجات: الدريل والمعدات
  ('products_stores','power_tools','الدريل والمعدات الكهربائية','power_watts','القدرة','number','واط','[]',true,true,true,1),
  ('products_stores','power_tools','الدريل والمعدات الكهربائية','torque','قوة الدوران','text','نيوتن.متر','[]',false,false,true,2),
  ('products_stores','power_tools','الدريل والمعدات الكهربائية','power_source','نوع التشغيل / البطارية','select',NULL,'[{"value":"cordless_li","label":"بطارية ليثيوم"},{"value":"electric_220v","label":"كهرباء 220V"},{"value":"both","label":"هجين"}]',true,true,true,3),

  -- منتجات: الملابس
  ('products_stores','clothing','الملابس والأحذية','size','المقاس','select',NULL,'[{"value":"S","label":"S"},{"value":"M","label":"M"},{"value":"L","label":"L"},{"value":"XL","label":"XL"},{"value":"XXL","label":"XXL"},{"value":"custom","label":"مقاسات رقمية"}]',true,true,true,1),
  ('products_stores','clothing','الملابس والأحذية','color','اللون','text',NULL,'[]',true,true,true,2),
  ('products_stores','clothing','الملابس والأحذية','material','الخامة','text',NULL,'[]',false,true,false,3),

  -- منتجات: الأثاث
  ('products_stores','furniture','الأثاث والمفروشات','dimensions','الأبعاد','text','سم','[]',true,false,true,1),
  ('products_stores','furniture','الأثاث والمفروشات','material','المواد','text',NULL,'[]',true,true,true,2),
  ('products_stores','furniture','الأثاث والمفروشات','color','اللون','text',NULL,'[]',false,true,true,3),

  -- خدمات: المطاعم
  ('restaurants_food',NULL,'خدمات المطاعم','meal_sizes','الأحجام المتوفرة','text',NULL,'[]',false,false,true,1),
  ('restaurants_food',NULL,'خدمات المطاعم','addons','الإضافات المتاحة','text',NULL,'[]',false,false,false,2),
  ('restaurants_food',NULL,'خدمات المطاعم','prep_minutes','مدة التجهيز','number','دقيقة','[]',false,true,true,3),
  ('restaurants_food',NULL,'خدمات المطاعم','fulfillment','الاستلام والتوصيل','select',NULL,'[{"value":"delivery_pickup","label":"توصيل واستلام"},{"value":"delivery_only","label":"توصيل فقط"},{"value":"pickup_only","label":"استلام من المطعم"}]',true,true,true,4),

  -- خدمات: الفنادق
  ('hotels_stays',NULL,'خدمات الفنادق والإقامة','room_type','نوع الغرفة / الجناح','select',NULL,'[{"value":"single","label":"غرفة فردية"},{"value":"double","label":"غرفة مزدوجة"},{"value":"suite","label":"جناح فندقي"},{"value":"chalet","label":"شاليه / فيلا"}]',true,true,true,1),
  ('hotels_stays',NULL,'خدمات الفنادق والإقامة','guests_capacity','عدد الأشخاص','number','أشخاص','[]',true,true,true,2),
  ('hotels_stays',NULL,'خدمات الفنادق والإقامة','amenities','المرافق والخدمات','text',NULL,'[]',false,false,true,3),
  ('hotels_stays',NULL,'خدمات الفنادق والإقامة','booking_terms','شروط الحجز','text',NULL,'[]',false,false,false,4),

  -- خدمات: التعليم والتدريب
  ('education_training',NULL,'التعليم والتدريب','program_level','البرنامج أو المرحلة','text',NULL,'[]',true,true,true,1),
  ('education_training',NULL,'التعليم والتدريب','study_duration','مدة الدراسة / الدورة','text',NULL,'[]',true,false,true,2),
  ('education_training',NULL,'التعليم والتدريب','available_seats','المقاعد المتاحة','number','مقعد','[]',false,true,true,3),
  ('education_training',NULL,'التعليم والتدريب','admission_terms','شروط القبول والتسجيل','text',NULL,'[]',false,false,false,4),
  ('education_training',NULL,'التعليم والتدريب','registration_dates','مواعيد التسجيل','text',NULL,'[]',false,false,true,5),

  -- خدمات: الصحة والخدمات الطبية
  ('health_medical',NULL,'الخدمات الطبية','service_category','نوع الخدمة / الفحص','select',NULL,'[{"value":"consultation","label":"استشارة طبية"},{"value":"lab_test","label":"فحص مخبري"},{"value":"radiology","label":"أشعة وتشخيص"},{"value":"procedure","label":"خدمة علاجية / عيادة"}]',true,true,true,1),
  ('health_medical',NULL,'الخدمات الطبية','specialty','القسم أو التخصص','text',NULL,'[]',true,true,true,2),
  ('health_medical',NULL,'الخدمات الطبية','working_schedule','مواعيد العمل أو الحجز','text',NULL,'[]',false,false,true,3),
  ('health_medical',NULL,'الخدمات الطبية','service_conditions','شروط تقديم الخدمة','text',NULL,'[]',false,false,false,4),

  -- خدمات: النقل والسفر
  ('transport_travel',NULL,'النقل والسفر','origin_city','مدينة الانطلاق','text',NULL,'[]',true,true,true,1),
  ('transport_travel',NULL,'النقل والسفر','destination_city','مدينة الوصول','text',NULL,'[]',true,true,true,2),
  ('transport_travel',NULL,'النقل والسفر','departure_time','موعد الرحلة','text',NULL,'[]',true,false,true,3),
  ('transport_travel',NULL,'النقل والسفر','available_seats','المقاعد المتاحة','number','مقعد','[]',false,true,true,4),
  ('transport_travel',NULL,'النقل والسفر','vehicle_type','نوع وسيلة النقل','select',NULL,'[{"value":"vip_bus","label":"باص VIP"},{"value":"bus","label":"حافلة سياحية"},{"value":"car","label":"سيارة خاصة"},{"value":"cargo","label":"نقل بضائع"}]',true,true,true,5),

  -- خدمات: البنوك والصرافات
  ('banks_exchange',NULL,'البنوك والصرافات','bank_service_type','نوع الخدمة','select',NULL,'[{"value":"remittance","label":"حوالات مالية"},{"value":"fx_rates","label":"صرف عملات"},{"value":"account_finance","label":"خدمات مصرفية وتمويل"},{"value":"wallet","label":"محفظة إلكترونية"}]',true,true,true,1),
  ('banks_exchange',NULL,'البنوك والصرافات','service_fee','الرسوم المعلنة إن وجدت','text',NULL,'[]',false,false,true,2),
  ('banks_exchange',NULL,'البنوك والصرافات','declared_rates','أسعار الصرف المعلنة','text',NULL,'[]',false,false,true,3),
  ('banks_exchange',NULL,'البنوك والصرافات','rate_updated_at','وقت آخر تحديث للسعر','text',NULL,'[]',false,false,true,4),
  ('banks_exchange',NULL,'البنوك والصرافات','covered_branches','الفروع والمحافظات المتوفرة','text',NULL,'[]',false,true,false,5)
) AS v(dslug, ptype, plabel, fkey, flabel, ftype, unit, opts, req, filt, card, ord)
ON d.slug = v.dslug
ON CONFLICT DO NOTHING;

-- إعدادات توزيع الظهور والترتيب القابلة للتعديل من الإدارة (بدون أرقام ثابتة في الكود)
INSERT INTO public.platform_settings (key, value, description, updated_at)
VALUES (
  'market_ranking_config',
  '{"maxConsecutiveSameBusiness":1,"maxPerBusinessPerPage":4,"sponsoredInsertEvery":6,"vipBoost":25,"proBoost":15,"basicBoost":7,"relevanceWeight":35,"qualityWeight":20,"priceWeight":15,"trustWeight":12,"freshnessWeight":10,"engagementWeight":8}'::text,
  'إعدادات خوارزمية الترتيب وتوزيع ظهور المنشآت وحصص الإعلانات في السوق التجاري',
  NOW()
)
ON CONFLICT (key) DO NOTHING;
