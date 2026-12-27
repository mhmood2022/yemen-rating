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
