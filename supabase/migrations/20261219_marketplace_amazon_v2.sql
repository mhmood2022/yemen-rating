-- ============================================================================
-- Yemen Rating: Amazon.sa-Level Marketplace Upgrade, Store Visibility,
-- Variants, Tiered Pricing, Quotes, Manual Taxonomy Queue & Performance Indexes
-- ============================================================================

-- 1) تحكّم الإدارة في إظهار/إخفاء متجر أي منشأة داخل السوق دون حذف البيانات
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS market_store_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS market_store_hidden_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_businesses_market_visible
  ON public.businesses (id, is_active, is_hidden, market_store_hidden, status);

-- دالة التحقق من أن المنشأة مسموح بظهور متجرها في السوق العام
CREATE OR REPLACE FUNCTION public._is_business_market_visible(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_business_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = p_business_id
        AND COALESCE(b.is_active, TRUE) = TRUE
        AND COALESCE(b.is_hidden, FALSE) = FALSE
        AND COALESCE(b.market_store_hidden, FALSE) = FALSE
        AND LOWER(COALESCE(b.status, 'active')) NOT IN ('hidden', 'suspended', 'banned', 'rejected')
    );
$$;

-- RPC للإدارة العامة لإخفاء أو إظهار متجر منشأة في السوق
CREATE OR REPLACE FUNCTION public.admin_toggle_business_market_store(
  p_business_id UUID,
  p_hidden BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'صلاحية الإدارة مطلوبة لتعديل ظهور متجر المنشأة في السوق';
  END IF;

  UPDATE public.businesses
  SET
    market_store_hidden = p_hidden,
    market_store_hidden_reason = CASE WHEN p_hidden THEN NULLIF(TRIM(COALESCE(p_reason, '')), '') ELSE NULL END,
    updated_at = NOW()
  WHERE id = p_business_id;
END;
$$;

-- 2) تطوير العروض: إنهاء تلقائي للعروض المنتهية + دعم تمييز العروض الممولة
ALTER TABLE public.market_offers
  ADD COLUMN IF NOT EXISTS is_sponsored BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.market_expire_ended_offers()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  UPDATE public.market_offers
  SET status = 'expired', updated_at = NOW()
  WHERE status = 'active' AND ends_at <= NOW();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- تحديث سياسات قراءة الإدراجات والعروض لإخفاء منتجات المنشآت الموقوفة/المخفية تلقائياً
DROP POLICY IF EXISTS "mkt_listings_read" ON public.market_listings;
CREATE POLICY "mkt_listings_read" ON public.market_listings
  FOR SELECT USING (
    (
      publish_status = 'published'
      AND is_banned = FALSE
      AND public._is_business_market_visible(business_id)
    )
    OR public._can_manage_market_listing(business_id, owner_user_id)
  );

DROP POLICY IF EXISTS "mkt_offers_read" ON public.market_offers;
CREATE POLICY "mkt_offers_read" ON public.market_offers
  FOR SELECT USING (
    (
      status = 'active'
      AND starts_at <= NOW()
      AND ends_at > NOW()
      AND public._is_business_market_visible(business_id)
    )
    OR public._is_business_manager(business_id)
  );

-- 3) تعدد الخيارات، أسعار الكميات، التوصيل والاستلام، وطلب عرض السعر
ALTER TABLE public.market_listings
  ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS price_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allow_quote_request BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pickup_available BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS custom_specs JSONB NOT NULL DEFAULT '{}'::jsonb;

-- توسيع أنواع الطلبات لتشمل طلب عرض سعر وطلب كميات جملة من المصانع والموردين
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN (
    SELECT c.conname FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public' AND t.relname = 'market_requests'
      AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%request_type%'
  ) LOOP
    EXECUTE format('ALTER TABLE public.market_requests DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE public.market_requests
    ADD CONSTRAINT market_requests_request_type_check
    CHECK (request_type IN ('product_order', 'service_inquiry', 'booking_request', 'quote_request', 'bulk_order'));
END $$;

ALTER TABLE public.market_requests
  ADD COLUMN IF NOT EXISTS variant_label TEXT,
  ADD COLUMN IF NOT EXISTS fulfillment_method TEXT NOT NULL DEFAULT 'delivery'
    CHECK (fulfillment_method IN ('delivery', 'pickup'));

-- 4) طابور مراجعة الإضافات اليدوية من التجار (تصنيف / نوع / علامة تجارية / وحدة / خاصية)
CREATE TABLE IF NOT EXISTS public.market_taxonomy_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_kind TEXT NOT NULL CHECK (request_kind IN ('department', 'product_type', 'brand', 'unit', 'attribute')),
  department_id UUID REFERENCES public.market_departments(id) ON DELETE SET NULL,
  product_type_key TEXT,
  label_ar TEXT NOT NULL,
  label_en TEXT,
  field_type TEXT DEFAULT 'text',
  unit_ar TEXT,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mkt_tax_req_status
  ON public.market_taxonomy_requests (status, created_at DESC);

ALTER TABLE public.market_taxonomy_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_tax_req_read" ON public.market_taxonomy_requests;
CREATE POLICY "mkt_tax_req_read" ON public.market_taxonomy_requests
  FOR SELECT USING (
    requested_by = auth.uid()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "mkt_tax_req_insert" ON public.market_taxonomy_requests;
CREATE POLICY "mkt_tax_req_insert" ON public.market_taxonomy_requests
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND requested_by = auth.uid()
    AND (business_id IS NULL OR public._is_business_manager(business_id))
  );

DROP POLICY IF EXISTS "mkt_tax_req_admin" ON public.market_taxonomy_requests;
CREATE POLICY "mkt_tax_req_admin" ON public.market_taxonomy_requests
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5) فهارس الأداء العالي والبحث السريع على الاتصالات الضعيفة
CREATE INDEX IF NOT EXISTS idx_mkt_listings_pub_active
  ON public.market_listings (publish_status, is_banned, department_id, created_at DESC)
  WHERE publish_status = 'published' AND is_banned = FALSE;

CREATE INDEX IF NOT EXISTS idx_mkt_listings_price_sort
  ON public.market_listings (currency, price, created_at DESC)
  WHERE publish_status = 'published' AND is_banned = FALSE;

CREATE INDEX IF NOT EXISTS idx_mkt_listings_popular
  ON public.market_listings (inquiries_count DESC, views_count DESC, created_at DESC)
  WHERE publish_status = 'published' AND is_banned = FALSE;

CREATE INDEX IF NOT EXISTS idx_mkt_offers_sponsored_discount
  ON public.market_offers (status, is_sponsored DESC, discount_percent DESC, ends_at DESC)
  WHERE status = 'active';

-- 6) استكمال الأقسام الشاملة للكتالوج والمنشآت اليمنية
INSERT INTO public.market_departments (slug, name_ar, description, icon_name, listing_mode, sort_order)
VALUES
  ('real_estate_market', 'العقارات والأراضي والمباني', 'الأراضي، المنازل، الشقق، الفلل، المحلات والمباني للإيجار والبيع', 'Building', 'hybrid', 26),
  ('telecom_internet', 'الاتصالات والإنترنت', 'باقات الاتصالات، شرائح الاتصال، باقات الإنترنت، المودمات والخدمات', 'Smartphone', 'hybrid', 27),
  ('hospitality_supplies', 'مستلزمات المطاعم والفنادق', 'تجهيزات المطابخ التجارية، أفران المطاعم، مستلزمات الضيافة والفنادق', 'Utensils', 'physical_product', 28),
  ('corporate_factory_supplies', 'مستلزمات الشركات والمصانع', 'مواد التشغيل، التغليف، التوريد الصناعي والمكتبي بالجملة', 'Package', 'physical_product', 29)
ON CONFLICT (slug) DO NOTHING;

-- 7) قوالب خصائص ديناميكية ذكية لجميع المنتجات والأنشطة المطلوبة
WITH d AS (SELECT id, slug FROM public.market_departments)
INSERT INTO public.market_attribute_schemas
  (department_id, product_type_key, product_type_label, field_key, label_ar, field_type, unit_ar, options, is_required, is_filterable, is_comparable, show_on_card, sort_order)
SELECT d.id, v.ptype, v.plabel, v.fkey, v.flabel, v.ftype, v.unit, v.opts::jsonb, v.req, v.filt, v.comp, v.card, v.ord
FROM d
JOIN (VALUES
  -- الهواتف والحواسيب
  ('electronics_phones_pc','smartphones','الهواتف الذكية','brand','الشركة المصنعة','text',NULL,'[]',true,true,true,true,1),
  ('electronics_phones_pc','smartphones','الهواتف الذكية','model','الموديل','text',NULL,'[]',true,false,true,true,2),
  ('electronics_phones_pc','smartphones','الهواتف الذكية','ram','الذاكرة (RAM)','select','GB','[{"value":"4GB","label":"4 GB"},{"value":"6GB","label":"6 GB"},{"value":"8GB","label":"8 GB"},{"value":"12GB","label":"12 GB"},{"value":"16GB","label":"16 GB"}]',true,true,true,true,3),
  ('electronics_phones_pc','smartphones','الهواتف الذكية','storage','التخزين','select','GB','[{"value":"64GB","label":"64 GB"},{"value":"128GB","label":"128 GB"},{"value":"256GB","label":"256 GB"},{"value":"512GB","label":"512 GB"},{"value":"1TB","label":"1 TB"}]',true,true,true,true,4),
  ('electronics_phones_pc','smartphones','الهواتف الذكية','color','اللون','text',NULL,'[]',false,true,true,true,5),
  ('electronics_phones_pc','laptops','الحواسيب واللابتوبات','cpu','المعالج','text',NULL,'[]',true,true,true,true,1),
  ('electronics_phones_pc','laptops','الحواسيب واللابتوبات','ram','الذاكرة (RAM)','select','GB','[{"value":"8GB","label":"8 GB"},{"value":"16GB","label":"16 GB"},{"value":"32GB","label":"32 GB"},{"value":"64GB","label":"64 GB"}]',true,true,true,true,2),
  ('electronics_phones_pc','laptops','الحواسيب واللابتوبات','storage','التخزين SSD/HDD','text',NULL,'[]',true,true,true,true,3),
  ('electronics_phones_pc','laptops','الحواسيب واللابتوبات','screen_size','حجم الشاشة','number','بوصة','[]',false,true,true,false,4),

  -- الطاقة الشمسية والكهرباء (ألواح + بطاريات + إنفرترات)
  ('solar_electricity','solar_panels','الألواح الشمسية','power_watts','القدرة بالواط','number','واط','[]',true,true,true,true,1),
  ('solar_electricity','solar_panels','الألواح الشمسية','efficiency','الكفاءة','number','%','[]',false,true,true,true,2),
  ('solar_electricity','solar_panels','الألواح الشمسية','warranty_years','الضمان','text','سنوات','[]',false,false,true,true,3),
  ('solar_electricity','batteries','البطاريات','capacity_ah','السعة','number','أمبير/ساعة (Ah)','[]',true,true,true,true,1),
  ('solar_electricity','batteries','البطاريات','battery_type','النوع','select',NULL,'[{"value":"lithium","label":"ليثيوم (LiFePO4)"},{"value":"gel","label":"جل (Gel)"},{"value":"tubular","label":"أنبوبي (Tubular)"},{"value":"agm","label":"AGM"}]',true,true,true,true,2),
  ('solar_electricity','batteries','البطاريات','voltage','الفولت','select','فولت','[{"value":"12V","label":"12 V"},{"value":"24V","label":"24 V"},{"value":"48V","label":"48 V"}]',true,true,true,true,3),
  ('solar_electricity','inverters','الإنفرترات والمحولات','power_kw','القدرة','number','كيلوواط (kW)','[]',true,true,true,true,1),
  ('solar_electricity','inverters','الإنفرترات والمحولات','mppt','دعم MPPT','boolean',NULL,'[]',false,true,true,true,2),

  -- الأجهزة المنزلية
  ('home_appliances','refrigerators','الثلاجات','capacity_liters','السعة','number','لتر','[]',true,true,true,true,1),
  ('home_appliances','refrigerators','الثلاجات','dimensions','الأبعاد','text','سم','[]',false,false,true,false,2),
  ('home_appliances','refrigerators','الثلاجات','energy_consumption','استهلاك الطاقة','text','واط / فئة','[]',false,true,true,true,3),
  ('home_appliances','washing_machines','الغسالات','capacity_kg','سعة الغسيل','number','كيلوجرام','[]',true,true,true,true,1),

  -- الملابس والأحذية والعطور
  ('fashion_clothing','apparel','الملابس','size','المقاس','select',NULL,'[{"value":"S","label":"S"},{"value":"M","label":"M"},{"value":"L","label":"L"},{"value":"XL","label":"XL"},{"value":"XXL","label":"XXL"}]',true,true,true,true,1),
  ('fashion_clothing','apparel','الملابس','color','اللون','text',NULL,'[]',true,true,true,true,2),
  ('fashion_clothing','apparel','الملابس','material','الخامة','text',NULL,'[]',false,true,true,false,3),
  ('beauty_personal_care','perfumes','العطور ومستحضرات التجميل','volume_ml','الحجم','number','مل','[]',true,true,true,true,1),
  ('beauty_personal_care','perfumes','العطور ومستحضرات التجميل','scent_type','التركيز / النوع','select',NULL,'[{"value":"parfum","label":"عطر مركز (Parfum)"},{"value":"edp","label":"أو دو بارفان (EDP)"},{"value":"oud","label":"عود ودهن"}]',false,true,true,true,2),

  -- الأغذية والمواد التموينية
  ('food_consumables','packaged_food','المواد الغذائية والتموينية','weight','الوزن / الحجم','text',NULL,'[]',true,true,true,true,1),
  ('food_consumables','packaged_food','المواد الغذائية والتموينية','production_date','تاريخ الإنتاج','date',NULL,'[]',false,false,true,false,2),
  ('food_consumables','packaged_food','المواد الغذائية والتموينية','expiry_date','تاريخ الصلاحية','date',NULL,'[]',true,false,true,true,3),
  ('food_consumables','packaged_food','المواد الغذائية والتموينية','origin_country','بلد المنشأ','text',NULL,'[]',false,true,true,true,4),

  -- الصيدليات والأدوات الطبية
  ('health_medical_supplies','medical_devices','الأجهزة والمستلزمات الطبية','device_usage','الاستخدام الطبي','text',NULL,'[]',true,true,true,true,1),
  ('health_medical_supplies','medical_devices','الأجهزة والمستلزمات الطبية','warranty','الضمان','text',NULL,'[]',false,false,true,true,2),
  ('health_medical_supplies','pharmacy_items','منتجات الصيدليات والعناية','active_ingredient','المادة الفعالة / التصنيف','text',NULL,'[]',false,true,true,true,1),
  ('health_medical_supplies','pharmacy_items','منتجات الصيدليات والعناية','expiry_date','تاريخ الصلاحية','date',NULL,'[]',false,false,true,true,2),
  ('health_medical_supplies','pharmacy_items','منتجات الصيدليات والعناية','requires_prescription','يتطلب وصفة طبية','boolean',NULL,'[]',false,true,true,true,3),

  -- المستشفيات والمراكز الطبية
  ('health_medical',NULL,'الخدمات الطبية','doctor_name','اسم الطبيب / الاستشاري','text',NULL,'[]',false,true,true,true,5),
  ('health_medical',NULL,'الخدمات الطبية','clinic_name','العيادة / القسم','text',NULL,'[]',false,true,true,true,6),

  -- العقارات
  ('real_estate_market',NULL,'العقارات','deal_type','نوع العرض','select',NULL,'[{"value":"sale","label":"بيع"},{"value":"rent","label":"إيجار"}]',true,true,true,true,1),
  ('real_estate_market',NULL,'العقارات','property_type','نوع العقار','select',NULL,'[{"value":"land","label":"أرض"},{"value":"house","label":"منزل / فيلا"},{"value":"apartment","label":"شقة"},{"value":"building","label":"عمارة / مبنى"},{"value":"shop","label":"محل / مكتب"}]',true,true,true,true,2),
  ('real_estate_market',NULL,'العقارات','area_sqm','المساحة','number','متر مربع','[]',true,true,true,true,3),
  ('real_estate_market',NULL,'العقارات','rooms','عدد الغرف','number','غرفة','[]',false,true,true,true,4),

  -- الاتصالات والإنترنت
  ('telecom_internet',NULL,'الاتصالات والإنترنت','telecom_type','النوع','select',NULL,'[{"value":"sim","label":"شريحة اتصال"},{"value":"package","label":"باقة مكالمات وإنترنت"},{"value":"fiber_dsl","label":"إنترنت منزلي / فايبر"},{"value":"router","label":"جهاز راوتر / مودم"}]',true,true,true,true,1),
  ('telecom_internet',NULL,'الاتصالات والإنترنت','data_quota','حجم البيانات','text','GB','[]',false,true,true,true,2),
  ('telecom_internet',NULL,'الاتصالات والإنترنت','validity_days','مدة الصلاحية','number','يوم','[]',false,true,true,true,3),

  -- المصانع والمقاولات والتوريد
  ('construction_materials',NULL,'مواد البناء والمقاولات','unit_spec','وحدة البيع','text',NULL,'[]',true,true,true,true,1),
  ('construction_materials',NULL,'مواد البناء والمقاولات','wholesale_supply','توريد مشاريع وجملة','boolean',NULL,'[]',false,true,true,true,2),
  ('industrial_equipment',NULL,'المعدات الصناعية','power_spec','القدرة / المواصفة الفنية','text',NULL,'[]',true,false,true,true,1),
  ('corporate_factory_supplies',NULL,'مستلزمات الشركات والمصانع','supply_capacity','القدرة التوريدية','text',NULL,'[]',false,false,true,true,1)
) AS v(dslug, ptype, plabel, fkey, flabel, ftype, unit, opts, req, filt, comp, card, ord)
ON d.slug = v.dslug
ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';
