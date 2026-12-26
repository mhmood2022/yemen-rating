-- ============================================================================
-- Yemen Rating: Atomic Inventory, Inventory Audit Logs, Order Tracking,
-- Order Complaints, Package Market Limits & Central Market Settings
-- ============================================================================

-- 1) تطوير المخزون وكشف تكرار الصور في الإدراجات
ALTER TABLE public.market_listings
  ADD COLUMN IF NOT EXISTS always_in_stock BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  ADD COLUMN IF NOT EXISTS allow_order_when_out_of_stock BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS image_hashes JSONB NOT NULL DEFAULT '[]'::jsonb;

-- جدول سجل تغييرات المخزون
CREATE TABLE IF NOT EXISTS public.market_inventory_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.market_listings(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  variant_id TEXT,
  old_qty INTEGER,
  new_qty INTEGER,
  change_delta INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL CHECK (reason IN ('manual_update', 'order_confirmed', 'order_cancelled', 'bulk_edit', 'import')),
  reference_request_id UUID REFERENCES public.market_requests(id) ON DELETE SET NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mkt_inv_logs_listing
  ON public.market_inventory_logs (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mkt_inv_logs_business
  ON public.market_inventory_logs (business_id, created_at DESC);

ALTER TABLE public.market_inventory_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_inv_logs_read" ON public.market_inventory_logs;
CREATE POLICY "mkt_inv_logs_read" ON public.market_inventory_logs
  FOR SELECT USING (
    public.is_admin()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
  );

DROP POLICY IF EXISTS "mkt_inv_logs_insert" ON public.market_inventory_logs;
CREATE POLICY "mkt_inv_logs_insert" ON public.market_inventory_logs
  FOR INSERT WITH CHECK (
    public.is_admin()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
  );

-- 2) تطوير تتبع الطلبات داخل المنصة مقابل الطلب المباشر
ALTER TABLE public.market_requests
  ADD COLUMN IF NOT EXISTS order_channel TEXT NOT NULL DEFAULT 'platform'
    CHECK (order_channel IN ('platform', 'direct')),
  ADD COLUMN IF NOT EXISTS fulfillment_stage TEXT NOT NULL DEFAULT 'pending'
    CHECK (fulfillment_stage IN ('pending', 'confirmed', 'preparing', 'ready_for_pickup', 'shipped', 'delivered', 'cancelled')),
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  ADD COLUMN IF NOT EXISTS total_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_mkt_requests_user
  ON public.market_requests (user_id, created_at DESC);

-- منع الطلب لكمية أكبر من المخزون المتوفر (للطلبات الشرائية عند تفعيل قيد النفاد)
CREATE OR REPLACE FUNCTION public.fn_validate_market_request_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.market_listings%ROWTYPE;
BEGIN
  IF NEW.request_type NOT IN ('product_order', 'bulk_order') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_listing FROM public.market_listings WHERE id = NEW.listing_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'المنتج غير موجود';
  END IF;

  IF COALESCE(v_listing.always_in_stock, FALSE) = FALSE
     AND COALESCE(v_listing.allow_order_when_out_of_stock, FALSE) = FALSE
     AND v_listing.stock_qty IS NOT NULL THEN
    IF v_listing.stock_qty <= 0 OR v_listing.availability_status = 'out_of_stock' THEN
      RAISE EXCEPTION 'عذراً، هذا المنتج نفذت كميته حالياً';
    END IF;
    IF NEW.quantity > v_listing.stock_qty THEN
      RAISE EXCEPTION 'الكمية المطلوبة (%) تتجاوز الكمية المتوفرة حالياً (%)', NEW.quantity, v_listing.stock_qty;
    END IF;
  END IF;

  IF NEW.status_history IS NULL OR jsonb_array_length(NEW.status_history) = 0 THEN
    NEW.status_history := jsonb_build_array(
      jsonb_build_object('stage', COALESCE(NEW.fulfillment_stage, 'pending'), 'at', NOW(), 'note', 'تم إنشاء الطلب')
    );
  END IF;

  IF NEW.total_amount IS NULL AND NEW.unit_price IS NOT NULL THEN
    NEW.total_amount := (NEW.unit_price * NEW.quantity) + COALESCE(NEW.delivery_fee, 0);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_market_request_stock ON public.market_requests;
CREATE TRIGGER trg_validate_market_request_stock
  BEFORE INSERT ON public.market_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_validate_market_request_stock();

-- RPC آمن وذري لتأكيد الطلب وخصم المخزون ومنع التجاوز المتزامن
CREATE OR REPLACE FUNCTION public.market_update_order_stage(
  p_request_id UUID,
  p_status TEXT,
  p_fulfillment_stage TEXT DEFAULT NULL,
  p_business_notes TEXT DEFAULT NULL
)
RETURNS public.market_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.market_requests%ROWTYPE;
  v_listing public.market_listings%ROWTYPE;
  v_stage TEXT;
  v_new_qty INTEGER;
  v_avail TEXT;
  v_variants JSONB;
  v_v JSONB;
  v_found_var BOOLEAN := FALSE;
  v_idx INTEGER := 0;
  v_updated public.market_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_req FROM public.market_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'الطلب غير موجود';
  END IF;

  IF NOT (public.is_admin() OR (v_req.business_id IS NOT NULL AND public._is_business_manager(v_req.business_id))) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تحديث هذا الطلب';
  END IF;

  v_stage := COALESCE(NULLIF(TRIM(COALESCE(p_fulfillment_stage, '')), ''), CASE
    WHEN p_status = 'confirmed' THEN 'confirmed'
    WHEN p_status = 'cancelled' THEN 'cancelled'
    ELSE v_req.fulfillment_stage
  END);

  -- خصم المخزون ذرياً عند أول تأكيد لطلب منتج
  IF p_status = 'confirmed' AND v_req.status <> 'confirmed' AND v_req.request_type IN ('product_order', 'bulk_order') THEN
    SELECT * INTO v_listing FROM public.market_listings WHERE id = v_req.listing_id FOR UPDATE;
    IF FOUND AND COALESCE(v_listing.always_in_stock, FALSE) = FALSE AND v_listing.stock_qty IS NOT NULL THEN
      IF v_req.variant_label IS NOT NULL AND jsonb_array_length(COALESCE(v_listing.variants, '[]'::jsonb)) > 0 THEN
        v_variants := COALESCE(v_listing.variants, '[]'::jsonb);
        FOR v_idx IN 0 .. jsonb_array_length(v_variants) - 1 LOOP
          v_v := v_variants->v_idx;
          IF LOWER(TRIM(COALESCE(v_v->>'label', ''))) = LOWER(TRIM(v_req.variant_label)) THEN
            v_found_var := TRUE;
            IF COALESCE(v_listing.allow_order_when_out_of_stock, FALSE) = FALSE AND COALESCE((v_v->>'stock_qty')::INTEGER, 0) < v_req.quantity THEN
              RAISE EXCEPTION 'المخزون المتاح للخيار (%) غير كافٍ لتأكيد الطلب', v_req.variant_label;
            END IF;
            v_new_qty := GREATEST(0, COALESCE((v_v->>'stock_qty')::INTEGER, 0) - v_req.quantity);
            v_variants := jsonb_set(v_variants, ARRAY[v_idx::text, 'stock_qty'], to_jsonb(v_new_qty));
            INSERT INTO public.market_inventory_logs (listing_id, business_id, variant_id, old_qty, new_qty, change_delta, reason, reference_request_id, changed_by)
            VALUES (v_listing.id, v_listing.business_id, v_v->>'id', COALESCE((v_v->>'stock_qty')::INTEGER, 0), v_new_qty, -v_req.quantity, 'order_confirmed', v_req.id, auth.uid());
          END IF;
        END LOOP;
      END IF;

      IF NOT v_found_var THEN
        IF COALESCE(v_listing.allow_order_when_out_of_stock, FALSE) = FALSE AND v_listing.stock_qty < v_req.quantity THEN
          RAISE EXCEPTION 'الكمية المتوفرة بالمخزون (%) أقل من كمية الطلب (%)', v_listing.stock_qty, v_req.quantity;
        END IF;
        v_new_qty := GREATEST(0, v_listing.stock_qty - v_req.quantity);
        v_avail := CASE
          WHEN v_new_qty <= 0 THEN 'out_of_stock'
          WHEN v_new_qty <= COALESCE(v_listing.low_stock_threshold, 3) THEN 'low_stock'
          ELSE 'in_stock'
        END;

        UPDATE public.market_listings
        SET stock_qty = v_new_qty, availability_status = v_avail, updated_at = NOW()
        WHERE id = v_listing.id;

        INSERT INTO public.market_inventory_logs (listing_id, business_id, old_qty, new_qty, change_delta, reason, reference_request_id, changed_by)
        VALUES (v_listing.id, v_listing.business_id, v_listing.stock_qty, v_new_qty, -v_req.quantity, 'order_confirmed', v_req.id, auth.uid());
      ELSE
        UPDATE public.market_listings
        SET variants = v_variants, updated_at = NOW()
        WHERE id = v_listing.id;
      END IF;
    END IF;
  END IF;

  UPDATE public.market_requests
  SET
    status = p_status,
    fulfillment_stage = v_stage,
    business_notes = COALESCE(NULLIF(TRIM(COALESCE(p_business_notes, '')), ''), business_notes),
    status_history = COALESCE(status_history, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object('stage', v_stage, 'status', p_status, 'at', NOW(), 'note', COALESCE(p_business_notes, ''))
    ),
    updated_at = NOW()
  WHERE id = p_request_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- 3) جدول شكاوى الطلبات والإرجاع
CREATE TABLE IF NOT EXISTS public.market_order_complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.market_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.market_order_complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mkt_complaints_read" ON public.market_order_complaints;
CREATE POLICY "mkt_complaints_read" ON public.market_order_complaints
  FOR SELECT USING (
    user_id = auth.uid()
    OR (business_id IS NOT NULL AND public._is_business_manager(business_id))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "mkt_complaints_insert" ON public.market_order_complaints;
CREATE POLICY "mkt_complaints_insert" ON public.market_order_complaints
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "mkt_complaints_admin" ON public.market_order_complaints;
CREATE POLICY "mkt_complaints_admin" ON public.market_order_complaints
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4) ربط حدود السوق بالباقات الحالية (ad_packages) والتحقق على مستوى الخادم
ALTER TABLE public.ad_packages
  ADD COLUMN IF NOT EXISTS market_limits JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.market_get_business_limits(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limits JSONB := '{}'::jsonb;
BEGIN
  IF p_business_id IS NULL THEN
    RETURN v_limits;
  END IF;

  SELECT p.market_limits INTO v_limits
  FROM public.ad_subscription_orders o
  JOIN public.ad_packages p ON p.id = o.package_id
  WHERE o.business_id = p_business_id
    AND o.status = 'active'
    AND (o.ends_at IS NULL OR o.ends_at > NOW())
    AND o.ad_type IN ('market_feed', 'phone_feed')
  ORDER BY p.sort_order DESC, o.created_at DESC
  LIMIT 1;

  RETURN COALESCE(v_limits, '{}'::jsonb);
END;
$$;

-- التحقق من حد الباقة في الخادم عند إضافة منتج جديد أو عرض جديد (إن وجد حد مضبوط في الباقة)
CREATE OR REPLACE FUNCTION public.fn_enforce_market_package_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limits JSONB;
  v_max_products INTEGER;
  v_max_images INTEGER;
  v_cur_count INTEGER;
BEGIN
  IF public.is_admin() OR NEW.business_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_limits := public.market_get_business_limits(NEW.business_id);
  v_max_products := NULLIF(COALESCE(v_limits->>'max_products', ''), '')::INTEGER;
  v_max_images := NULLIF(COALESCE(v_limits->>'max_images_per_product', ''), '')::INTEGER;

  IF TG_OP = 'INSERT' AND v_max_products IS NOT NULL AND v_max_products > 0 THEN
    SELECT COUNT(*) INTO v_cur_count
    FROM public.market_listings
    WHERE business_id = NEW.business_id AND publish_status <> 'rejected';
    IF v_cur_count >= v_max_products THEN
      RAISE EXCEPTION 'بلغت الحد الأقصى للمنتجات المسموح به في باقتك الحالية (%)؛ يرجى ترقية الباقة', v_max_products;
    END IF;
  END IF;

  IF v_max_images IS NOT NULL AND v_max_images > 0 AND jsonb_array_length(COALESCE(NEW.images, '[]'::jsonb)) > v_max_images THEN
    RAISE EXCEPTION 'الحد الأقصى للصور لكل منتج في باقتك الحالية هو (%) صور', v_max_images;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_market_package_limits ON public.market_listings;
CREATE TRIGGER trg_enforce_market_package_limits
  BEFORE INSERT OR UPDATE ON public.market_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_enforce_market_package_limits();

-- 5) إعدادات السوق العامة المركزية
INSERT INTO public.platform_settings (key, value, description, updated_at)
VALUES (
  'market_general_settings',
  '{"allow_platform_orders":true,"allow_direct_orders":true,"require_product_review":false,"default_delivery_note":"يتم تحديد رسوم وتفاصيل التوصيل مع التاجر حسب المنطقة"}'::text,
  'الإعدادات العامة للسوق وطرق البيع ومراجعة المنتجات',
  NOW()
)
ON CONFLICT (key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
