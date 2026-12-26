-- ============================================================================
-- Yemen Rating - Unified Commercial Phase 2 (Safe & Backward-Compatible)
-- ============================================================================

-- 1. حقول القالب الموحد والنسخ المصغرة للصور في market_listings
ALTER TABLE public.market_listings
  ADD COLUMN IF NOT EXISTS common_name TEXT,
  ADD COLUMN IF NOT EXISTS shop_location TEXT,
  ADD COLUMN IF NOT EXISTS item_type_label TEXT,
  ADD COLUMN IF NOT EXISTS thumbnail_urls TEXT[] NOT NULL DEFAULT '{}'::text[];

-- 2. حقل الأصناف المجمعة في market_offers (لعرض حتى 4 أصناف بصرياً + المزيد)
ALTER TABLE public.market_offers
  ADD COLUMN IF NOT EXISTS bundle_items JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. جدول حجوزات وتواريخ صالات الأعراس والمناسبات
CREATE TABLE IF NOT EXISTS public.wedding_venue_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'blocked_by_owner')),
  customer_name TEXT,
  customer_phone TEXT,
  notes TEXT,
  owner_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- منع حجزين مقبولين أو محجوزين في نفس التاريخ لنفس المنشأة
CREATE UNIQUE INDEX IF NOT EXISTS idx_wedding_booking_active_date
  ON public.wedding_venue_bookings (business_id, event_date)
  WHERE status IN ('approved', 'blocked_by_owner');

CREATE INDEX IF NOT EXISTS idx_wedding_booking_biz_date
  ON public.wedding_venue_bookings (business_id, event_date);

ALTER TABLE public.wedding_venue_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wg_bookings_read" ON public.wedding_venue_bookings;
CREATE POLICY "wg_bookings_read" ON public.wedding_venue_bookings
  FOR SELECT USING (
    auth.uid() = user_id
    OR public._is_business_manager(business_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "wg_bookings_insert" ON public.wedding_venue_bookings;
CREATE POLICY "wg_bookings_insert" ON public.wedding_venue_bookings
  FOR INSERT WITH CHECK (
    (auth.uid() IS NOT NULL AND auth.uid() = user_id AND status = 'pending')
    OR public._is_business_manager(business_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "wg_bookings_update" ON public.wedding_venue_bookings;
CREATE POLICY "wg_bookings_update" ON public.wedding_venue_bookings
  FOR UPDATE USING (
    public._is_business_manager(business_id)
    OR public.is_admin()
  ) WITH CHECK (
    public._is_business_manager(business_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "wg_bookings_delete" ON public.wedding_venue_bookings;
CREATE POLICY "wg_bookings_delete" ON public.wedding_venue_bookings
  FOR DELETE USING (
    public._is_business_manager(business_id)
    OR public.is_admin()
    OR (auth.uid() = user_id AND status = 'pending')
  );

-- RPC آمنة للزوار: تعيد التواريخ المحجوزة فقط بدون بيانات العملاء الخاصة
CREATE OR REPLACE FUNCTION public.get_venue_booked_dates(p_business_id UUID)
RETURNS TABLE(event_date DATE, status TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.event_date, b.status
  FROM public.wedding_venue_bookings b
  WHERE b.business_id = p_business_id
    AND b.status IN ('approved', 'blocked_by_owner')
    AND b.event_date >= CURRENT_DATE
  ORDER BY b.event_date ASC;
$$;

-- RPC آمنة لإرسال طلب حجز من العميل مع التحقق من عدم التعارض
CREATE OR REPLACE FUNCTION public.create_venue_booking_request(
  p_business_id UUID,
  p_event_date DATE,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.wedding_venue_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_conflict BOOLEAN := FALSE;
  v_row public.wedding_venue_bookings%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'يرجى تسجيل الدخول لإرسال طلب الحجز';
  END IF;

  IF p_event_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'لا يمكن الحجز في تاريخ ماضٍ';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.wedding_venue_bookings
    WHERE business_id = p_business_id
      AND event_date = p_event_date
      AND status IN ('approved', 'blocked_by_owner')
  ) INTO v_conflict;

  IF v_conflict THEN
    RAISE EXCEPTION 'عذراً، هذا التاريخ محجوز مسبقاً';
  END IF;

  INSERT INTO public.wedding_venue_bookings (
    business_id, user_id, event_date, status, customer_name, customer_phone, notes
  ) VALUES (
    p_business_id, v_uid, p_event_date, 'pending', NULLIF(TRIM(p_customer_name), ''), NULLIF(TRIM(p_customer_phone), ''), NULLIF(TRIM(p_notes), '')
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- RPC لإدارة الحجوزات من مالك الصالة أو الإدارة
CREATE OR REPLACE FUNCTION public.manage_venue_booking_status(
  p_booking_id UUID,
  p_status TEXT,
  p_owner_notes TEXT DEFAULT NULL
)
RETURNS public.wedding_venue_bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cur public.wedding_venue_bookings%ROWTYPE;
  v_conflict BOOLEAN := FALSE;
  v_updated public.wedding_venue_bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_cur FROM public.wedding_venue_bookings WHERE id = p_booking_id;
  IF v_cur.id IS NULL THEN
    RAISE EXCEPTION 'طلب الحجز غير موجود';
  END IF;

  IF NOT (public._is_business_manager(v_cur.business_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'غير مصرح لك بإدارة حجوزات هذه المنشأة';
  END IF;

  IF p_status NOT IN ('pending', 'approved', 'rejected', 'blocked_by_owner') THEN
    RAISE EXCEPTION 'حالة حجز غير صالحة';
  END IF;

  IF p_status IN ('approved', 'blocked_by_owner') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.wedding_venue_bookings
      WHERE business_id = v_cur.business_id
        AND event_date = v_cur.event_date
        AND id <> v_cur.id
        AND status IN ('approved', 'blocked_by_owner')
    ) INTO v_conflict;
    IF v_conflict THEN
      RAISE EXCEPTION 'يوجد حجز مؤكد مسبقاً في هذا التاريخ';
    END IF;
  END IF;

  UPDATE public.wedding_venue_bookings
  SET status = p_status,
      owner_notes = COALESCE(NULLIF(TRIM(p_owner_notes), ''), owner_notes),
      updated_at = NOW()
  WHERE id = p_booking_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- RPC لحظر/فتح تاريخ مباشرة من لوحة صاحب الصالة
CREATE OR REPLACE FUNCTION public.upsert_wedding_owner_date_block(
  p_business_id UUID,
  p_event_date DATE,
  p_block BOOLEAN,
  p_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public._is_business_manager(p_business_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'غير مصرح لك بتعديل جدول التواريخ';
  END IF;

  IF p_block THEN
    INSERT INTO public.wedding_venue_bookings (
      business_id, user_id, event_date, status, owner_notes
    ) VALUES (
      p_business_id, auth.uid(), p_event_date, 'blocked_by_owner', COALESCE(NULLIF(TRIM(p_notes), ''), 'محجوز من الإدارة/المالك')
    )
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.wedding_venue_bookings
    WHERE business_id = p_business_id
      AND event_date = p_event_date
      AND status IN ('blocked_by_owner', 'approved');
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
