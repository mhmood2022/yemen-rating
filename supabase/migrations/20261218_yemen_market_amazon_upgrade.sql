-- ============================================================================
-- Yemen Market (Amazon-style) Upgrade Migration
-- Safe & Additive (Zero deletion of existing data/sections/businesses/ads)
-- ============================================================================

-- 1) تطوير الأقسام لتدعم الأقسام الرئيسية والفرعية والحذف المنطقي
ALTER TABLE public.market_departments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.market_departments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_market_departments_parent
  ON public.market_departments (parent_id, is_deleted, is_active, sort_order);

-- 2) تطوير محرك الخصائص الديناميكية (متعدد القيم، المقارنة، حقل صورة، شروط الإظهار)
ALTER TABLE public.market_attribute_schemas
  ADD COLUMN IF NOT EXISTS allow_multiple BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_comparable BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS visibility_condition JSONB;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN (
    SELECT c.conname FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public' AND t.relname = 'market_attribute_schemas'
      AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%field_type%'
  ) LOOP
    EXECUTE format('ALTER TABLE public.market_attribute_schemas DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
  ALTER TABLE public.market_attribute_schemas
    ADD CONSTRAINT market_attribute_schemas_field_type_check
    CHECK (field_type IN ('text', 'number', 'select', 'multi_select', 'boolean', 'date', 'image'));
END $$;

-- 3) تطوير كتالوج المنتجات الموحد (دعم بدون ماركة، المراجعة، الدمج/الفصل، الحظر)
ALTER TABLE public.market_catalog_products
  ADD COLUMN IF NOT EXISTS has_brand_or_model BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS merged_into_id UUID REFERENCES public.market_catalog_products(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT;

-- 4) تطوير عروض التجار/المنشآت (جملة/تجزئة، حد أدنى للطلب، فيديو، مدينة، بائع فرد أو منشأة، حظر)
ALTER TABLE public.market_listings
  ALTER COLUMN business_id DROP NOT NULL;

ALTER TABLE public.market_listings
  ADD COLUMN IF NOT EXISTS seller_type TEXT NOT NULL DEFAULT 'business' CHECK (seller_type IN ('business', 'individual')),
  ADD COLUMN IF NOT EXISTS sale_type TEXT NOT NULL DEFAULT 'retail' CHECK (sale_type IN ('retail', 'wholesale', 'both')),
  ADD COLUMN IF NOT EXISTS min_order_qty INTEGER NOT NULL DEFAULT 1 CHECK (min_order_qty > 0),
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS seller_sku TEXT,
  ADD COLUMN IF NOT EXISTS seller_barcode TEXT,
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT;

-- تحديث دالة التحقق من الصلاحية لتدعم المنشأة + البائع الفرد المسجل عند عدم وجود business_id
CREATE OR REPLACE FUNCTION public._can_manage_market_listing(p_business_id UUID, p_owner_user_id UUID)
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
      OR (p_business_id IS NOT NULL AND public._is_business_manager(p_business_id))
      OR (p_business_id IS NULL AND p_owner_user_id = auth.uid())
    );
$$;

DROP POLICY IF EXISTS "mkt_listings_read" ON public.market_listings;
CREATE POLICY "mkt_listings_read" ON public.market_listings
  FOR SELECT USING (
    (publish_status = 'published' AND is_banned = FALSE)
    OR public._can_manage_market_listing(business_id, owner_user_id)
  );

DROP POLICY IF EXISTS "mkt_listings_insert" ON public.market_listings;
CREATE POLICY "mkt_listings_insert" ON public.market_listings
  FOR INSERT WITH CHECK (public._can_manage_market_listing(business_id, owner_user_id));

DROP POLICY IF EXISTS "mkt_listings_update" ON public.market_listings;
CREATE POLICY "mkt_listings_update" ON public.market_listings
  FOR UPDATE
  USING (public._can_manage_market_listing(business_id, owner_user_id))
  WITH CHECK (public._can_manage_market_listing(business_id, owner_user_id));

DROP POLICY IF EXISTS "mkt_listings_delete" ON public.market_listings;
CREATE POLICY "mkt_listings_delete" ON public.market_listings
  FOR DELETE USING (public._can_manage_market_listing(business_id, owner_user_id));

-- 5) المفضلة، سلة المشتريات متعددة المنتجات، وتطوير الطلبات
CREATE TABLE IF NOT EXISTS public.market_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_product_id UUID REFERENCES public.market_catalog_products(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES public.market_listings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (catalog_product_id IS NOT NULL OR listing_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_mkt_fav_prod
  ON public.market_favorites (user_id, catalog_product_id) WHERE catalog_product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_mkt_fav_listing
  ON public.market_favorites (user_id, listing_id) WHERE listing_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.market_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.market_listings(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, listing_id)
);

ALTER TABLE public.market_requests
  ALTER COLUMN business_id DROP NOT NULL;

ALTER TABLE public.market_requests
  ADD COLUMN IF NOT EXISTS order_group_id UUID,
  ADD COLUMN IF NOT EXISTS unit_price NUMERIC,
  ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'YER',
  ADD COLUMN IF NOT EXISTS governorate TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT;

ALTER TABLE public.market_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_fav_own" ON public.market_favorites;
CREATE POLICY "mkt_fav_own" ON public.market_favorites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "mkt_cart_own" ON public.market_cart_items;
CREATE POLICY "mkt_cart_own" ON public.market_cart_items
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 6) وحدات القياس والعملات القابلة للإدارة من الإدارة
CREATE TABLE IF NOT EXISTS public.market_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label_ar TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.market_currencies (
  code TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  symbol TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.market_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_currencies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_units_read" ON public.market_units;
CREATE POLICY "mkt_units_read" ON public.market_units FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "mkt_units_admin" ON public.market_units;
CREATE POLICY "mkt_units_admin" ON public.market_units FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "mkt_currencies_read" ON public.market_currencies;
CREATE POLICY "mkt_currencies_read" ON public.market_currencies FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "mkt_currencies_admin" ON public.market_currencies;
CREATE POLICY "mkt_currencies_admin" ON public.market_currencies FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.market_currencies (code, name_ar, symbol, sort_order)
VALUES
  ('YER', 'ريال يمني', 'ر.ي', 1),
  ('USD', 'دولار أمريكي', '$', 2),
  ('SAR', 'ريال سعودي', 'ر.س', 3)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.market_units (code, label_ar, sort_order)
VALUES
  ('gb', 'جيجابايت (GB)', 1),
  ('mah', 'مللي أمبير (mAh)', 2),
  ('watt', 'واط (W)', 3),
  ('liter', 'لتر', 4),
  ('inch', 'بوصة', 5),
  ('cm', 'سنتيمتر (سم)', 6),
  ('kg', 'كيلوجرام', 7),
  ('piece', 'قطعة', 8),
  ('year', 'سنة', 9),
  ('percent', 'نسبة مئوية (%)', 10)
ON CONFLICT (code) DO NOTHING;

-- 7) إضافة الأقسام الرئيسية المقترحة للكتالوج (مع الحفاظ التام على الأقسام الـ 8 الحالية)
INSERT INTO public.market_departments (slug, name_ar, description, icon_name, listing_mode, sort_order)
VALUES
  ('electronics_phones_pc', 'الإلكترونيات والهواتف والحواسيب', 'الهواتف الذكية، اللابتوبات، الشاشات، الملحقات والشبكات', 'Smartphone', 'physical_product', 10),
  ('home_appliances', 'الأجهزة المنزلية', 'الثلاجات، الغسالات، المكيفات، الأفران وأجهزة المطبخ', 'Package', 'physical_product', 11),
  ('furniture_decor', 'الأثاث والمفروشات', 'غرف النوم، المجالس، المكاتب، السجاد والديكور', 'Building', 'physical_product', 12),
  ('fashion_clothing', 'الملابس والأزياء والأحذية', 'ملابس رجالية ونسائية وأطفال وأحذية وإكسسوارات', 'ShoppingBag', 'physical_product', 13),
  ('food_consumables', 'الأغذية والمواد الاستهلاكية', 'المواد الغذائية، المشروبات، التوابل والسلع التموينية', 'ShoppingBag', 'physical_product', 14),
  ('solar_electricity', 'الطاقة الشمسية والكهرباء', 'الألواح الشمسية، البطاريات، الإنفرترات والمولدات', 'Sparkles', 'physical_product', 15),
  ('auto_spare_parts', 'السيارات وقطع الغيار', 'قطع الغيار، الإطارات، البطاريات وإكسسوارات المركبات', 'Car', 'physical_product', 16),
  ('construction_materials', 'البناء ومواد الإنشاء', 'الحديد، الإسمنت، السباكة، الدهانات ومواد التشطيب', 'Wrench', 'physical_product', 17),
  ('industrial_equipment', 'المعدات الصناعية', 'المكائن، الرافعات، خطوط الإنتاج ومعدات الورش', 'Wrench', 'physical_product', 18),
  ('health_medical_supplies', 'الصحة والمستلزمات الطبية', 'الأجهزة الطبية المنزلية، الكراسي المتحركة والمستلزمات', 'Hospital', 'physical_product', 19),
  ('books_stationery', 'الكتب والتعليم والقرطاسية', 'الكتب، الأدوات المدرسية، المستلزمات المكتبية والقرطاسية', 'Layers', 'physical_product', 20),
  ('agriculture_equipment', 'الزراعة والمعدات الزراعية', 'مضخات المياه، البذور، الأسمدة وأنظمة الري', 'Compass', 'physical_product', 21),
  ('kids_toys', 'الأطفال والألعاب', 'مستلزمات الأطفال، العربات والألعاب التعليمية', 'Sparkles', 'physical_product', 22),
  ('sports_fitness', 'الرياضة واللياقة', 'الأجهزة الرياضية، الملابس الرياضية ومستلزمات التمارين', 'Award', 'physical_product', 23),
  ('beauty_personal_care', 'التجميل والعناية الشخصية', 'العطور، العناية بالبشرة والشعر ومستلزمات التجميل', 'Sparkles', 'physical_product', 24),
  ('professional_tools', 'الأدوات والمستلزمات المهنية', 'الدريلات، العدد اليدوية، معدات الصيانة والقياس', 'Wrench', 'physical_product', 25)
ON CONFLICT (slug) DO NOTHING;

-- تحديث ذاكرة PostgREST فوراً لمنع خطأ schema cache
NOTIFY pgrst, 'reload schema';
