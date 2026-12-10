-- ============================================================================
-- 1) تحديث admin_review_ad_order لحفظ كل خصائص العرض والأزرار للراعي والبانر
-- 2) ربط جدول community_tab_listings بالاشتراكات + دالة نشر ذرية لخصم الرصيد
-- ============================================================================

ALTER TABLE public.community_tab_listings
  ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES public.ad_subscription_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ad_tier TEXT NOT NULL DEFAULT 'basic' CHECK (ad_tier IN ('free', 'basic', 'pro', 'vip')),
  ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_community_tab_listings_order ON public.community_tab_listings(order_id);
CREATE INDEX IF NOT EXISTS idx_community_tab_listings_business ON public.community_tab_listings(business_id);

CREATE OR REPLACE FUNCTION public.admin_review_ad_order(
  p_order_id UUID,
  p_action TEXT,
  p_admin_notes TEXT DEFAULT NULL,
  p_custom_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS public.ad_subscription_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.ad_subscription_orders%ROWTYPE;
  v_pkg public.ad_packages%ROWTYPE;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_pub_id TEXT;
  v_placement_id TEXT;
  v_ad_kind TEXT;
  v_payload JSONB;
  v_ad_data JSONB;
  v_has_btn BOOLEAN;
  v_has_title BOOLEAN;
  v_has_desc BOOLEAN;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'صلاحية الإدارة مطلوبة';
  END IF;

  SELECT * INTO v_order FROM public.ad_subscription_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'طلب الاشتراك غير موجود';
  END IF;
  SELECT * INTO v_pkg FROM public.ad_packages WHERE id = v_order.package_id;

  IF p_action IN ('approve_activate', 'approve_only') THEN
    v_start := COALESCE(v_order.starts_at, NOW());
    v_end := COALESCE(p_custom_end_date, v_start + make_interval(days => v_order.duration_days));

    IF p_action = 'approve_only' THEN
      UPDATE public.ad_subscription_orders
      SET
        status = 'approved',
        starts_at = v_start,
        ends_at = v_end,
        admin_notes = COALESCE(p_admin_notes, admin_notes),
        reviewed_by = v_uid,
        reviewed_at = NOW(),
        updated_at = NOW()
      WHERE id = p_order_id
      RETURNING * INTO v_order;
      RETURN v_order;
    END IF;

    v_pub_id := v_order.published_ad_id;
    IF v_order.ad_type IN ('sponsor', 'banner') THEN
      v_ad_kind := v_order.ad_type;
      v_pub_id := COALESCE(v_pub_id, 'ad_sub_' || REPLACE(v_order.id::text, '-', ''));
      v_placement_id := CASE v_order.section_id
        WHEN 'phones' THEN '9'
        WHEN 'jobs' THEN '7'
        WHEN 'realestate' THEN '5'
        WHEN 'auctions' THEN '6'
        WHEN 'community' THEN CASE WHEN v_order.slot_key = 'slot_1' THEN '1' ELSE '2' END
        ELSE '10'
      END;
      IF v_ad_kind = 'sponsor' THEN
        v_placement_id := 'home_sponsor';
      END IF;

      v_payload := COALESCE(v_order.ad_payload, '{}'::jsonb);
      v_has_title := COALESCE(NULLIF(v_payload->>'headline', ''), NULLIF(v_payload->>'title', '')) IS NOT NULL;
      v_has_desc := NULLIF(v_payload->>'description', '') IS NOT NULL;
      v_has_btn := COALESCE((v_payload->>'showButton')::boolean, TRUE);

      v_ad_data := jsonb_build_object(
        'id', v_pub_id,
        'placementId', v_placement_id,
        'status', 'active',
        'adKind', v_ad_kind,
        'targetSections', ARRAY[v_order.section_id],
        'slotKey', CASE WHEN v_ad_kind = 'sponsor' THEN 'header_sponsor' ELSE v_order.slot_key END,
        'priority', CASE WHEN v_pkg.visual_tier IN ('exclusive', 'featured') THEN 3 ELSE 1 END,
        'startDate', to_char(v_start, 'YYYY-MM-DD'),
        'endDate', to_char(v_end, 'YYYY-MM-DD'),
        'contractExpiry', to_char(v_end, 'YYYY-MM-DD'),
        'advertiserName', COALESCE(v_payload->>'advertiserName', v_payload->>'title', 'معلن'),
        'sponsorTag', COALESCE(v_payload->>'sponsorTag', CASE WHEN v_pkg.is_exclusive THEN 'الراعي الحصري' ELSE 'الراعي الرسمي' END),
        'headline', COALESCE(v_payload->>'headline', v_payload->>'title', ''),
        'title', COALESCE(v_payload->>'title', v_payload->>'headline', v_payload->>'advertiserName', ''),
        'description', COALESCE(v_payload->>'description', ''),
        'mediaUrl', COALESCE(v_payload->>'mediaUrl', v_payload->>'logoUrl', ''),
        'logoUrl', COALESCE(v_payload->>'logoUrl', ''),
        'mediaType', COALESCE(v_payload->>'mediaType', 'image'),
        'actionType', COALESCE(v_payload->>'actionType', 'link'),
        'whatsappPhone', COALESCE(v_payload->>'whatsappPhone', ''),
        'callPhone', COALESCE(v_payload->>'callPhone', ''),
        'targetUrl', COALESCE(v_payload->>'targetUrl', v_payload->>'linkUrl', CASE WHEN v_order.business_id IS NOT NULL THEN '/business-page/' || v_order.business_id::text ELSE '' END),
        'linkUrl', COALESCE(v_payload->>'linkUrl', v_payload->>'targetUrl', CASE WHEN v_order.business_id IS NOT NULL THEN '/business-page/' || v_order.business_id::text ELSE '' END),
        'ctaText', COALESCE(v_payload->>'ctaText', 'زيارة الصفحة'),
        'showButton', v_has_btn,
        'showHeadline', COALESCE((v_payload->>'showHeadline')::boolean, v_has_title),
        'showDescription', COALESCE((v_payload->>'showDescription')::boolean, v_has_desc),
        'showTag', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showTag')::boolean, TRUE) ELSE FALSE END,
        'showName', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showName')::boolean, TRUE) ELSE FALSE END,
        'showPromoText', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showPromoText')::boolean, v_has_title) ELSE FALSE END,
        'showLogo', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showLogo')::boolean, NULLIF(v_payload->>'logoUrl', '') IS NOT NULL) ELSE FALSE END,
        'showAdInfo', TRUE,
        'bgColor', COALESCE(v_payload->>'bgColor', '#090E1A'),
        'accentColor', COALESCE(v_payload->>'accentColor', '#F5C400'),
        'textColor', COALESCE(v_payload->>'textColor', '#FFFFFF'),
        'btnBgColor', COALESCE(v_payload->>'btnBgColor', CASE WHEN v_ad_kind = 'sponsor' THEN '#16A34A' ELSE '#FFFFFF' END),
        'btnTextColor', COALESCE(v_payload->>'btnTextColor', CASE WHEN v_ad_kind = 'sponsor' THEN '#FFFFFF' ELSE '#000000' END),
        'styles', COALESCE(v_payload->'styles', jsonb_build_object(
          'bgColor', COALESCE(v_payload->>'bgColor', '#090E1A'),
          'accentColor', COALESCE(v_payload->>'accentColor', '#F5C400'),
          'textColor', COALESCE(v_payload->>'textColor', '#FFFFFF'),
          'btnBgColor', COALESCE(v_payload->>'btnBgColor', CASE WHEN v_ad_kind = 'sponsor' THEN '#16A34A' ELSE '#FFFFFF' END),
          'btnTextColor', COALESCE(v_payload->>'btnTextColor', CASE WHEN v_ad_kind = 'sponsor' THEN '#FFFFFF' ELSE '#000000' END),
          'showTag', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showTag')::boolean, TRUE) ELSE FALSE END,
          'showButton', v_has_btn,
          'showLogo', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showLogo')::boolean, NULLIF(v_payload->>'logoUrl', '') IS NOT NULL) ELSE FALSE END,
          'showName', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showName')::boolean, TRUE) ELSE FALSE END,
          'showPromoText', CASE WHEN v_ad_kind = 'sponsor' THEN COALESCE((v_payload->>'showPromoText')::boolean, v_has_title) ELSE FALSE END,
          'showAdInfo', TRUE
        )),
        'isSponsor', (v_ad_kind = 'sponsor'),
        'orderId', v_order.id
      );

      INSERT INTO public.published_ads (
        id, placement_id, status, data, views, clicks,
        ad_kind, target_sections, slot_key, priority, start_date, end_date, updated_at
      )
      VALUES (
        v_pub_id,
        v_placement_id,
        'active',
        v_ad_data,
        0,
        0,
        v_ad_kind,
        ARRAY[v_order.section_id],
        CASE WHEN v_ad_kind = 'sponsor' THEN 'header_sponsor' ELSE v_order.slot_key END,
        CASE WHEN v_pkg.visual_tier IN ('exclusive', 'featured') THEN 3 ELSE 1 END,
        v_start::date,
        v_end::date,
        NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        status = 'active',
        data = EXCLUDED.data,
        ad_kind = EXCLUDED.ad_kind,
        target_sections = EXCLUDED.target_sections,
        slot_key = EXCLUDED.slot_key,
        priority = EXCLUDED.priority,
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        updated_at = NOW();
    END IF;

    UPDATE public.ad_subscription_orders
    SET
      status = 'active',
      starts_at = v_start,
      ends_at = v_end,
      published_ad_id = v_pub_id,
      admin_notes = COALESCE(p_admin_notes, admin_notes),
      reviewed_by = v_uid,
      reviewed_at = NOW(),
      updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;

  ELSIF p_action = 'reject' THEN
    UPDATE public.ad_subscription_orders
    SET status = 'rejected', admin_notes = COALESCE(p_admin_notes, admin_notes), reviewed_by = v_uid, reviewed_at = NOW(), updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;
  ELSIF p_action = 'pause' THEN
    UPDATE public.ad_subscription_orders
    SET status = 'approved', admin_notes = COALESCE(p_admin_notes, admin_notes), updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;
    IF v_order.published_ad_id IS NOT NULL THEN
      UPDATE public.published_ads SET status = 'paused', updated_at = NOW() WHERE id = v_order.published_ad_id;
    END IF;
  ELSIF p_action = 'cancel' THEN
    UPDATE public.ad_subscription_orders
    SET status = 'cancelled', admin_notes = COALESCE(p_admin_notes, admin_notes), updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;
    IF v_order.published_ad_id IS NOT NULL THEN
      UPDATE public.published_ads SET status = 'paused', updated_at = NOW() WHERE id = v_order.published_ad_id;
    END IF;
  ELSIF p_action = 'extend' THEN
    IF p_custom_end_date IS NULL THEN
      RAISE EXCEPTION 'يرجى تحديد تاريخ الانتهاء الجديد';
    END IF;
    UPDATE public.ad_subscription_orders
    SET ends_at = p_custom_end_date, status = 'active', admin_notes = COALESCE(p_admin_notes, admin_notes), updated_at = NOW()
    WHERE id = p_order_id
    RETURNING * INTO v_order;
    IF v_order.published_ad_id IS NOT NULL THEN
      UPDATE public.published_ads SET status = 'active', end_date = p_custom_end_date::date, updated_at = NOW() WHERE id = v_order.published_ad_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'إجراء غير معروف: %', p_action;
  END IF;

  RETURN v_order;
END;
$$;

-- دالة نشر إعلان سوق متخصص مع التحقق من الاشتراك وخصم الرصيد ذرياً
CREATE OR REPLACE FUNCTION public.publish_tab_featured_listing(
  p_order_id UUID,
  p_section_id TEXT,
  p_ad_tier TEXT DEFAULT 'basic',
  p_title TEXT DEFAULT '',
  p_description TEXT DEFAULT NULL,
  p_price NUMERIC DEFAULT NULL,
  p_currency TEXT DEFAULT 'YER',
  p_city TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_images JSONB DEFAULT '[]'::jsonb,
  p_field_values JSONB DEFAULT '{}'::jsonb,
  p_form_snapshot JSONB DEFAULT '[]'::jsonb,
  p_business_id UUID DEFAULT NULL
)
RETURNS public.community_tab_listings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.ad_subscription_orders%ROWTYPE;
  v_listing public.community_tab_listings%ROWTYPE;
  v_tier TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_order
  FROM public.ad_subscription_orders
  WHERE id = p_order_id
    AND user_id = v_uid
    AND ad_type = 'phone_feed'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'اشتراك إعلانات السوق غير موجود';
  END IF;

  IF v_order.status <> 'active' OR (v_order.ends_at IS NOT NULL AND v_order.ends_at < NOW()) THEN
    RAISE EXCEPTION 'الاشتراك غير نشط أو انتهت صلاحيته';
  END IF;

  IF v_order.section_id IS NOT NULL AND v_order.section_id <> 'all' AND v_order.section_id <> p_section_id THEN
    RAISE EXCEPTION 'هذا الاشتراك مخصص لقسم آخر';
  END IF;

  IF v_order.remaining_posts <= 0 THEN
    RAISE EXCEPTION 'انتهى رصيد المنشورات المتاح في باقتك الحالية';
  END IF;

  v_tier := CASE WHEN p_ad_tier IN ('basic', 'pro', 'vip') THEN p_ad_tier ELSE 'basic' END;

  UPDATE public.ad_subscription_orders
  SET
    remaining_posts = remaining_posts - 1,
    updated_at = NOW()
  WHERE id = v_order.id;

  INSERT INTO public.community_tab_listings (
    order_id, section_id, user_id, business_id, title, description,
    price, currency, city, phone, images, field_values, form_snapshot,
    ad_tier, is_pinned, is_featured, status, ends_at
  )
  VALUES (
    v_order.id,
    p_section_id,
    v_uid,
    COALESCE(p_business_id, v_order.business_id),
    TRIM(p_title),
    NULLIF(TRIM(COALESCE(p_description, '')), ''),
    p_price,
    COALESCE(NULLIF(p_currency, ''), 'YER'),
    NULLIF(TRIM(COALESCE(p_city, '')), ''),
    NULLIF(TRIM(COALESCE(p_phone, '')), ''),
    COALESCE(p_images, '[]'::jsonb),
    COALESCE(p_field_values, '{}'::jsonb) || jsonb_build_object('adTier', v_tier, 'orderId', v_order.id),
    COALESCE(p_form_snapshot, '[]'::jsonb),
    v_tier,
    (v_tier = 'vip'),
    (v_tier = 'pro'),
    'active',
    COALESCE(v_order.ends_at, NOW() + make_interval(days => v_order.duration_days))
  )
  RETURNING * INTO v_listing;

  RETURN v_listing;
END;
$$;

GRANT EXECUTE ON FUNCTION public.publish_tab_featured_listing(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, JSONB, JSONB, JSONB, UUID) TO authenticated;
