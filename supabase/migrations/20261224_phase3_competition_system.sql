-- ============================================================================
-- Yemen Rating - Phase 3 (Stage 1): Competition System, Snapshots & Insights
-- Safe, Additive, Reuses businesses / categories / reviews / mi_events
-- ============================================================================

-- 1) فهارس أداء إضافية على الجداول الحالية دون تعديل بياناتها
CREATE INDEX IF NOT EXISTS idx_mi_events_entity_created
  ON public.mi_events (entity_type, entity_id, created_at DESC)
  WHERE entity_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_entity_created
  ON public.reviews (entity_id, created_at DESC);

-- 2) جدول إعدادات ومعايير المنافسة (قابل للتعديل من لوحة الإدارة)
CREATE TABLE IF NOT EXISTS public.directory_ranking_settings (
  mode TEXT PRIMARY KEY CHECK (mode IN ('factories', 'workshops')),
  min_reviews_for_rank INTEGER NOT NULL DEFAULT 3 CHECK (min_reviews_for_rank >= 1 AND min_reviews_for_rank <= 100),
  views_window_days INTEGER NOT NULL DEFAULT 30 CHECK (views_window_days >= 1 AND views_window_days <= 365),
  growth_window_days INTEGER NOT NULL DEFAULT 7 CHECK (growth_window_days >= 1 AND growth_window_days <= 90),
  show_unqualified_in_list BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.directory_ranking_settings (mode, min_reviews_for_rank, views_window_days, growth_window_days, show_unqualified_in_list)
VALUES
  ('factories', 3, 30, 7, true),
  ('workshops', 3, 30, 7, true)
ON CONFLICT (mode) DO NOTHING;

ALTER TABLE public.directory_ranking_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dir_settings_public_read" ON public.directory_ranking_settings;
CREATE POLICY "dir_settings_public_read" ON public.directory_ranking_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "dir_settings_admin_write" ON public.directory_ranking_settings;
CREATE POLICY "dir_settings_admin_write" ON public.directory_ranking_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 3) جدول سجل اللقطات التاريخية الحقيقية للترتيب
CREATE TABLE IF NOT EXISTS public.directory_rank_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_date DATE NOT NULL,
  directory_mode TEXT NOT NULL CHECK (directory_mode IN ('factories', 'workshops')),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  is_qualified BOOLEAN NOT NULL DEFAULT false,
  rank_quality INTEGER,
  rank_growth INTEGER,
  rank_views INTEGER,
  avg_rating NUMERIC(4,2) NOT NULL DEFAULT 0,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  qualified_views_window INTEGER NOT NULL DEFAULT 0,
  engagements_window INTEGER NOT NULL DEFAULT 0,
  growth_score NUMERIC(12,4) NOT NULL DEFAULT 0,
  total_in_category INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (snapshot_date, directory_mode, business_id)
);

CREATE INDEX IF NOT EXISTS idx_dir_snapshots_biz_date
  ON public.directory_rank_snapshots (directory_mode, business_id, snapshot_date DESC);

CREATE INDEX IF NOT EXISTS idx_dir_snapshots_cat_date
  ON public.directory_rank_snapshots (directory_mode, category_id, snapshot_date DESC);

ALTER TABLE public.directory_rank_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dir_snapshots_public_read" ON public.directory_rank_snapshots;
CREATE POLICY "dir_snapshots_public_read" ON public.directory_rank_snapshots
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "dir_snapshots_admin_write" ON public.directory_rank_snapshots;
CREATE POLICY "dir_snapshots_admin_write" ON public.directory_rank_snapshots
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4) دالة تصنيف المنشأة بين دليل المصانع أو دليل الورش
CREATE OR REPLACE FUNCTION public.fn_classify_business_directory_mode(
  p_role TEXT,
  p_cat_slug TEXT,
  p_cat_name TEXT,
  p_biz_name TEXT,
  p_sub_cat TEXT,
  p_parent_slug TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_role TEXT := lower(trim(COALESCE(p_role, '')));
  v_slug TEXT := lower(trim(COALESCE(p_cat_slug, '')));
  v_pslug TEXT := lower(trim(COALESCE(p_parent_slug, '')));
  v_hay TEXT;
BEGIN
  IF v_role IN ('distributor', 'retail') THEN
    RETURN NULL;
  END IF;
  IF v_role = 'factory' THEN
    RETURN 'factories';
  END IF;
  IF v_role IN ('workshop', 'service') THEN
    RETURN 'workshops';
  END IF;

  v_hay := translate(
    lower(trim(COALESCE(p_biz_name, '') || ' ' || COALESCE(p_sub_cat, '') || ' ' || COALESCE(p_cat_name, ''))),
    'أإآةى',
    'ااهي'
  );

  IF NOT (v_hay ~ '(موزع|وكيل|وكاله|توزيع|تجاره|سوبرماركت|محل|متجر)' AND v_hay NOT LIKE '%مصنع%') THEN
    IF v_slug = 'factories'
      OR v_slug LIKE 'factories-%'
      OR v_pslug = 'factories'
      OR v_hay ~ '(مصنع|مصانع|صناعات)' THEN
      RETURN 'factories';
    END IF;
  END IF;

  IF v_slug LIKE 'workshops-%'
    OR v_pslug LIKE 'workshops%'
    OR v_slug IN ('cleaning-companies', 'barbershops', 'beauty-salons', 'printing-shops', 'car-rental')
    OR v_hay ~ '(ورشه|ورش|سمكر|دهان|ميكانيك|كهرباء سيار|نجار|مناجر|المنيوم|تكييف|تبريد|صيانه)' THEN
    RETURN 'workshops';
  END IF;

  RETURN NULL;
END;
$$;

-- 5) دالة تسجيل مشاهدة مؤهلة بدون تكرار من نفس الجلسة خلال الساعة
CREATE OR REPLACE FUNCTION public.record_qualified_business_view(
  p_business_id UUID,
  p_session_hash TEXT DEFAULT NULL,
  p_section_slug TEXT DEFAULT 'businesses'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session TEXT;
  v_bucket TEXT;
  v_dedup_key TEXT;
  v_recent_count INTEGER := 0;
  v_inserted INTEGER := 0;
BEGIN
  IF p_business_id IS NULL THEN
    RETURN false;
  END IF;

  v_session := NULLIF(left(trim(COALESCE(p_session_hash, '')), 64), '');
  IF v_session IS NULL THEN
    v_session := 'anon_' || encode(gen_random_bytes(8), 'hex');
  END IF;

  SELECT count(*) INTO v_recent_count
  FROM public.mi_events
  WHERE session_hash = v_session
    AND created_at > now() - interval '10 minutes';

  IF v_recent_count >= 120 THEN
    RETURN false;
  END IF;

  v_bucket := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD-HH24');
  v_dedup_key := 'business_view:' || v_session || ':' || v_bucket || ':business:' || p_business_id::text;

  INSERT INTO public.mi_events (
    event_type, section_slug, entity_type, entity_id, source, session_hash, dedup_key
  )
  VALUES (
    'business_view',
    COALESCE(NULLIF(left(trim(COALESCE(p_section_slug, '')), 80), ''), 'businesses'),
    'business',
    p_business_id::text,
    'business_page',
    v_session,
    v_dedup_key
  )
  ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    UPDATE public.businesses
    SET views_count = COALESCE(views_count, 0) + 1
    WHERE id = p_business_id;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- 6) دالة التقاط اللقطة التاريخية اليومية الحقيقية
CREATE OR REPLACE FUNCTION public.capture_directory_rank_snapshots(
  p_date DATE DEFAULT NULL,
  p_force BOOLEAN DEFAULT false
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := COALESCE(p_date, (now() AT TIME ZONE 'Asia/Aden')::date);
  v_mode TEXT;
  v_min_rev INTEGER;
  v_views_days INTEGER;
  v_growth_days INTEGER;
  v_total_inserted INTEGER := 0;
  v_rows INTEGER := 0;
BEGIN
  IF p_force AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can force snapshot overwrite';
  END IF;

  FOR v_mode IN SELECT unnest(ARRAY['factories', 'workshops']) LOOP
    IF NOT p_force AND EXISTS (
      SELECT 1 FROM public.directory_rank_snapshots
      WHERE snapshot_date = v_today AND directory_mode = v_mode
      LIMIT 1
    ) THEN
      CONTINUE;
    END IF;

    SELECT min_reviews_for_rank, views_window_days, growth_window_days
    INTO v_min_rev, v_views_days, v_growth_days
    FROM public.directory_ranking_settings
    WHERE mode = v_mode;

    v_min_rev := COALESCE(v_min_rev, 3);
    v_views_days := COALESCE(v_views_days, 30);
    v_growth_days := COALESCE(v_growth_days, 7);

    IF p_force THEN
      DELETE FROM public.directory_rank_snapshots
      WHERE snapshot_date = v_today AND directory_mode = v_mode;
    END IF;

    WITH active_biz AS (
      SELECT
        b.id,
        b.category_id,
        b.is_verified,
        b.created_at,
        public.fn_classify_business_directory_mode(
          b.directory_role,
          c.slug,
          c.name,
          b.name,
          to_jsonb(b)->>'sub_category',
          pc.slug
        ) AS dir_mode
      FROM public.businesses b
      LEFT JOIN public.categories c ON c.id = b.category_id
      LEFT JOIN public.categories pc ON pc.id = c.parent_id
      WHERE COALESCE((to_jsonb(b)->>'is_active')::boolean, true) = true
        AND COALESCE((to_jsonb(b)->>'is_hidden')::boolean, false) = false
        AND lower(COALESCE(b.status, 'active')) NOT IN ('hidden', 'suspended', 'banned', 'rejected')
    ),
    scoped_biz AS (
      SELECT * FROM active_biz WHERE dir_mode = v_mode
    ),
    rev_agg AS (
      SELECT
        r.entity_id AS business_id,
        ROUND(AVG(COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric)), 2) AS avg_rating,
        COUNT(*)::int AS reviews_count,
        COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => v_growth_days))::int AS recent_reviews_count,
        COALESCE(AVG(COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric))
          FILTER (WHERE r.created_at >= now() - make_interval(days => v_growth_days)), 0) AS recent_avg_rating
      FROM public.reviews r
      JOIN scoped_biz sb ON sb.id = r.entity_id
      WHERE COALESCE((to_jsonb(r)->>'is_hidden')::boolean, false) = false
        AND lower(COALESCE(to_jsonb(r)->>'status', 'approved')) NOT IN ('rejected', 'hidden')
        AND COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric) BETWEEN 1 AND 5
      GROUP BY r.entity_id
    ),
    listing_map AS (
      SELECT ml.id::text AS listing_id_text, ml.business_id
      FROM public.market_listings ml
      JOIN scoped_biz sb ON sb.id = ml.business_id
    ),
    ev_agg AS (
      SELECT
        sb.id AS business_id,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business' AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => v_views_days))::int AS views_win,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business' AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => v_growth_days))::int AS views_curr,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business' AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                  AND e.created_at < now() - make_interval(days => v_growth_days))::int AS views_prev,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent') AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => v_growth_days))::int AS eng_curr,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent') AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                  AND e.created_at < now() - make_interval(days => v_growth_days))::int AS eng_prev,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent') AND e.entity_id = sb.id::text
                  AND e.created_at >= now() - make_interval(days => v_views_days))::int AS eng_win
      FROM scoped_biz sb
      LEFT JOIN public.mi_events e
        ON e.entity_id = sb.id::text
        AND e.created_at >= now() - make_interval(days => GREATEST(v_views_days, v_growth_days * 2))
      GROUP BY sb.id
    ),
    prod_ev AS (
      SELECT
        lm.business_id,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.created_at >= now() - make_interval(days => v_growth_days))::int AS prod_views_curr,
        COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
          FILTER (WHERE e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                  AND e.created_at < now() - make_interval(days => v_growth_days))::int AS prod_views_prev
      FROM listing_map lm
      JOIN public.mi_events e
        ON e.entity_type = 'listing'
        AND e.event_type IN ('listing_view', 'contact_click', 'order_intent')
        AND e.entity_id = lm.listing_id_text
        AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
      GROUP BY lm.business_id
    ),
    metrics AS (
      SELECT
        sb.id AS business_id,
        sb.category_id,
        sb.is_verified,
        sb.created_at,
        COALESCE(ra.avg_rating, 0)::numeric(4,2) AS avg_rating,
        COALESCE(ra.reviews_count, 0)::int AS reviews_count,
        (COALESCE(ra.reviews_count, 0) >= v_min_rev) AS is_qualified,
        COALESCE(ea.views_win, 0)::int AS qualified_views_window,
        COALESCE(ea.eng_win, 0)::int AS engagements_window,
        (
          GREATEST(0, COALESCE(ea.views_curr, 0) - COALESCE(ea.views_prev, 0)) * 1.0
          + GREATEST(0, COALESCE(pe.prod_views_curr, 0) - COALESCE(pe.prod_views_prev, 0)) * 1.2
          + GREATEST(0, COALESCE(ea.eng_curr, 0) - COALESCE(ea.eng_prev, 0)) * 3.0
          + CASE
              WHEN COALESCE(ra.recent_reviews_count, 0) > 0 AND COALESCE(ra.recent_avg_rating, 0) >= 3.5
              THEN COALESCE(ra.recent_reviews_count, 0) * (COALESCE(ra.recent_avg_rating, 0) - 2.5) * 2.5
              ELSE 0
            END
        )::numeric(12,4) AS growth_score,
        COUNT(*) OVER (PARTITION BY sb.category_id)::int AS total_in_category
      FROM scoped_biz sb
      LEFT JOIN rev_agg ra ON ra.business_id = sb.id
      LEFT JOIN ev_agg ea ON ea.business_id = sb.id
      LEFT JOIN prod_ev pe ON pe.business_id = sb.id
    ),
    ranked AS (
      SELECT
        m.*,
        CASE WHEN m.is_qualified THEN
          ROW_NUMBER() OVER (
            PARTITION BY m.category_id, m.is_qualified
            ORDER BY m.avg_rating DESC, m.reviews_count DESC, COALESCE(m.is_verified, false) DESC, m.created_at ASC
          )::int
        ELSE NULL END AS rank_quality,
        CASE WHEN m.growth_score > 0 THEN
          ROW_NUMBER() OVER (
            PARTITION BY m.category_id, (m.growth_score > 0)
            ORDER BY m.growth_score DESC, m.avg_rating DESC, m.reviews_count DESC
          )::int
        ELSE NULL END AS rank_growth,
        CASE WHEN m.qualified_views_window > 0 THEN
          ROW_NUMBER() OVER (
            PARTITION BY m.category_id, (m.qualified_views_window > 0)
            ORDER BY m.qualified_views_window DESC, m.engagements_window DESC, m.reviews_count DESC
          )::int
        ELSE NULL END AS rank_views
      FROM metrics m
    )
    INSERT INTO public.directory_rank_snapshots (
      snapshot_date, directory_mode, category_id, business_id, is_qualified,
      rank_quality, rank_growth, rank_views, avg_rating, reviews_count,
      qualified_views_window, engagements_window, growth_score, total_in_category
    )
    SELECT
      v_today, v_mode, r.category_id, r.business_id, r.is_qualified,
      r.rank_quality, r.rank_growth, r.rank_views, r.avg_rating, r.reviews_count,
      r.qualified_views_window, r.engagements_window, r.growth_score, r.total_in_category
    FROM ranked r
    ON CONFLICT (snapshot_date, directory_mode, business_id) DO NOTHING;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_total_inserted := v_total_inserted + v_rows;
  END LOOP;

  RETURN v_total_inserted;
END;
$$;

-- 7) دالة جلب بيانات الدليلين والمسارات الثلاثة المستقلة وحركة الترتيب
CREATE OR REPLACE FUNCTION public.get_specialized_directory_board(
  p_mode TEXT,
  p_track TEXT DEFAULT 'quality',
  p_category_id UUID DEFAULT NULL,
  p_governorate TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL
)
RETURNS TABLE (
  business_id UUID,
  name TEXT,
  logo_url TEXT,
  cover_url TEXT,
  description TEXT,
  city TEXT,
  address TEXT,
  phone TEXT,
  whatsapp TEXT,
  sub_category TEXT,
  category_id UUID,
  category_name TEXT,
  category_slug TEXT,
  directory_role TEXT,
  is_verified BOOLEAN,
  badge_type TEXT,
  created_at TIMESTAMPTZ,
  avg_rating NUMERIC,
  reviews_count INTEGER,
  is_qualified BOOLEAN,
  qualified_views_window INTEGER,
  total_views_count INTEGER,
  engagements_window INTEGER,
  growth_score NUMERIC,
  products_count INTEGER,
  sample_products TEXT[],
  offers_count INTEGER,
  services_count INTEGER,
  sample_services TEXT[],
  is_sponsored BOOLEAN,
  current_rank INTEGER,
  previous_rank INTEGER,
  rank_delta INTEGER,
  movement_status TEXT,
  total_in_category INTEGER,
  min_reviews_for_rank INTEGER,
  views_window_days INTEGER,
  growth_window_days INTEGER,
  has_history BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode TEXT := CASE WHEN lower(COALESCE(p_mode, '')) = 'workshops' THEN 'workshops' ELSE 'factories' END;
  v_track TEXT := CASE WHEN lower(COALESCE(p_track, '')) IN ('quality', 'growth', 'views') THEN lower(p_track) ELSE 'quality' END;
  v_today DATE := (now() AT TIME ZONE 'Asia/Aden')::date;
  v_prev_date DATE;
  v_min_rev INTEGER := 3;
  v_views_days INTEGER := 30;
  v_growth_days INTEGER := 7;
  v_show_unqual BOOLEAN := true;
  v_q TEXT := NULLIF(translate(lower(trim(COALESCE(p_search, ''))), 'أإآةى', 'ااهي'), '');
  v_gov TEXT := NULLIF(translate(lower(trim(COALESCE(p_governorate, ''))), 'أإآةى', 'ااهي'), '');
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.directory_rank_snapshots s
    WHERE s.snapshot_date = v_today AND s.directory_mode = v_mode
    LIMIT 1
  ) THEN
    PERFORM public.capture_directory_rank_snapshots(v_today, false);
  END IF;

  SELECT s.min_reviews_for_rank, s.views_window_days, s.growth_window_days, s.show_unqualified_in_list
  INTO v_min_rev, v_views_days, v_growth_days, v_show_unqual
  FROM public.directory_ranking_settings s
  WHERE s.mode = v_mode;

  v_min_rev := COALESCE(v_min_rev, 3);
  v_views_days := COALESCE(v_views_days, 30);
  v_growth_days := COALESCE(v_growth_days, 7);
  v_show_unqual := COALESCE(v_show_unqual, true);

  SELECT MAX(s.snapshot_date)
  INTO v_prev_date
  FROM public.directory_rank_snapshots s
  WHERE s.directory_mode = v_mode
    AND s.snapshot_date < v_today;

  RETURN QUERY
  WITH active_biz AS (
    SELECT
      b.id,
      b.name::text AS name,
      b.logo_url::text AS logo_url,
      b.cover_url::text AS cover_url,
      b.description::text AS description,
      COALESCE(to_jsonb(b)->>'city', '')::text AS city,
      COALESCE(b.address, '')::text AS address,
      COALESCE(b.phone, '')::text AS phone,
      COALESCE(b.whatsapp, '')::text AS whatsapp,
      COALESCE(to_jsonb(b)->>'sub_category', '')::text AS sub_category,
      b.category_id,
      COALESCE(c.name, '')::text AS category_name,
      COALESCE(c.slug, '')::text AS category_slug,
      COALESCE(b.directory_role, '')::text AS directory_role,
      COALESCE(b.is_verified, false) AS is_verified,
      COALESCE(b.badge_type, 'none')::text AS badge_type,
      b.created_at,
      COALESCE((to_jsonb(b)->>'views_count')::int, 0) AS total_views_count
    FROM public.businesses b
    LEFT JOIN public.categories c ON c.id = b.category_id
    LEFT JOIN public.categories pc ON pc.id = c.parent_id
    WHERE COALESCE((to_jsonb(b)->>'is_active')::boolean, true) = true
      AND COALESCE((to_jsonb(b)->>'is_hidden')::boolean, false) = false
      AND lower(COALESCE(b.status, 'active')) NOT IN ('hidden', 'suspended', 'banned', 'rejected')
      AND public.fn_classify_business_directory_mode(
        b.directory_role,
        c.slug,
        c.name,
        b.name,
        to_jsonb(b)->>'sub_category',
        pc.slug
      ) = v_mode
  ),
  rev_agg AS (
    SELECT
      r.entity_id AS biz_id,
      ROUND(AVG(COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric)), 2) AS avg_rating,
      COUNT(*)::int AS reviews_count,
      COUNT(*) FILTER (WHERE r.created_at >= now() - make_interval(days => v_growth_days))::int AS recent_reviews_count,
      COALESCE(AVG(COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric))
        FILTER (WHERE r.created_at >= now() - make_interval(days => v_growth_days)), 0) AS recent_avg_rating
    FROM public.reviews r
    JOIN active_biz ab ON ab.id = r.entity_id
    WHERE COALESCE((to_jsonb(r)->>'is_hidden')::boolean, false) = false
      AND lower(COALESCE(to_jsonb(r)->>'status', 'approved')) NOT IN ('rejected', 'hidden')
      AND COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric) BETWEEN 1 AND 5
    GROUP BY r.entity_id
  ),
  prod_agg AS (
    SELECT
      ml.business_id AS biz_id,
      COUNT(*)::int AS products_count,
      (ARRAY_AGG(ml.title::text ORDER BY ml.created_at DESC) FILTER (WHERE ml.title IS NOT NULL))[1:2] AS sample_products,
      string_agg(COALESCE(ml.title, ''), ' ') AS products_hay
    FROM public.market_listings ml
    JOIN active_biz ab ON ab.id = ml.business_id
    WHERE COALESCE(to_jsonb(ml)->>'publish_status', 'published') = 'published'
      AND COALESCE((to_jsonb(ml)->>'is_banned')::boolean, false) = false
    GROUP BY ml.business_id
  ),
  off_agg AS (
    SELECT
      mo.business_id AS biz_id,
      COUNT(*)::int AS offers_count
    FROM public.market_offers mo
    JOIN active_biz ab ON ab.id = mo.business_id
    WHERE mo.status = 'active'
      AND (mo.starts_at IS NULL OR mo.starts_at <= now())
      AND (mo.ends_at IS NULL OR mo.ends_at > now())
    GROUP BY mo.business_id
  ),
  svc_agg AS (
    SELECT
      bs.business_id AS biz_id,
      COUNT(*)::int AS services_count,
      (ARRAY_AGG(
        COALESCE(NULLIF(to_jsonb(bs)->>'name_ar', ''), to_jsonb(bs)->>'name', '')
        ORDER BY COALESCE((to_jsonb(bs)->>'sort_order')::int, 0) ASC
      ) FILTER (WHERE COALESCE(NULLIF(to_jsonb(bs)->>'name_ar', ''), to_jsonb(bs)->>'name', '') <> ''))[1:3] AS sample_services,
      string_agg(COALESCE(NULLIF(to_jsonb(bs)->>'name_ar', ''), to_jsonb(bs)->>'name', '') || ' ' || COALESCE(bs.description, ''), ' ') AS services_hay
    FROM public.business_services bs
    JOIN active_biz ab ON ab.id = bs.business_id
    WHERE COALESCE((to_jsonb(bs)->>'is_enabled')::boolean, COALESCE(to_jsonb(bs)->>'status', 'active') = 'active') = true
    GROUP BY bs.business_id
  ),
  ad_agg AS (
    SELECT DISTINCT o.business_id AS biz_id
    FROM public.ad_subscription_orders o
    JOIN active_biz ab ON ab.id = o.business_id
    WHERE o.status = 'active'
      AND (o.starts_at IS NULL OR o.starts_at <= now())
      AND (o.ends_at IS NULL OR o.ends_at > now())
  ),
  listing_map AS (
    SELECT ml.id::text AS listing_id_text, ml.business_id
    FROM public.market_listings ml
    JOIN active_biz ab ON ab.id = ml.business_id
  ),
  ev_agg AS (
    SELECT
      ab.id AS biz_id,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business'
                AND e.created_at >= now() - make_interval(days => v_views_days))::int AS views_win,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business'
                AND e.created_at >= now() - make_interval(days => v_growth_days))::int AS views_curr,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type = 'business_view' AND e.entity_type = 'business'
                AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                AND e.created_at < now() - make_interval(days => v_growth_days))::int AS views_prev,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent')
                AND e.created_at >= now() - make_interval(days => v_growth_days))::int AS eng_curr,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent')
                AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                AND e.created_at < now() - make_interval(days => v_growth_days))::int AS eng_prev,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.event_type IN ('contact_click', 'bookmark', 'order_intent')
                AND e.created_at >= now() - make_interval(days => v_views_days))::int AS eng_win
    FROM active_biz ab
    LEFT JOIN public.mi_events e
      ON e.entity_id = ab.id::text
      AND e.created_at >= now() - make_interval(days => GREATEST(v_views_days, v_growth_days * 2))
    GROUP BY ab.id
  ),
  prod_ev AS (
    SELECT
      lm.business_id AS biz_id,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.created_at >= now() - make_interval(days => v_growth_days))::int AS prod_views_curr,
      COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
        FILTER (WHERE e.created_at >= now() - make_interval(days => (v_growth_days * 2))
                AND e.created_at < now() - make_interval(days => v_growth_days))::int AS prod_views_prev
    FROM listing_map lm
    JOIN public.mi_events e
      ON e.entity_type = 'listing'
      AND e.event_type IN ('listing_view', 'contact_click', 'order_intent')
      AND e.entity_id = lm.listing_id_text
      AND e.created_at >= now() - make_interval(days => (v_growth_days * 2))
    GROUP BY lm.business_id
  ),
  combined AS (
    SELECT
      ab.*,
      COALESCE(ra.avg_rating, 0)::numeric(4,2) AS avg_rating,
      COALESCE(ra.reviews_count, 0)::int AS reviews_count,
      (COALESCE(ra.reviews_count, 0) >= v_min_rev) AS is_qualified,
      COALESCE(ea.views_win, 0)::int AS qualified_views_window,
      COALESCE(ea.eng_win, 0)::int AS engagements_window,
      (
        GREATEST(0, COALESCE(ea.views_curr, 0) - COALESCE(ea.views_prev, 0)) * 1.0
        + GREATEST(0, COALESCE(pe.prod_views_curr, 0) - COALESCE(pe.prod_views_prev, 0)) * 1.2
        + GREATEST(0, COALESCE(ea.eng_curr, 0) - COALESCE(ea.eng_prev, 0)) * 3.0
        + CASE
            WHEN COALESCE(ra.recent_reviews_count, 0) > 0 AND COALESCE(ra.recent_avg_rating, 0) >= 3.5
            THEN COALESCE(ra.recent_reviews_count, 0) * (COALESCE(ra.recent_avg_rating, 0) - 2.5) * 2.5
            ELSE 0
          END
      )::numeric(12,4) AS growth_score,
      COALESCE(pa.products_count, 0)::int AS products_count,
      COALESCE(pa.sample_products, ARRAY[]::text[]) AS sample_products,
      COALESCE(pa.products_hay, '') AS products_hay,
      COALESCE(oa.offers_count, 0)::int AS offers_count,
      COALESCE(sa.services_count, 0)::int AS services_count,
      COALESCE(sa.sample_services, ARRAY[]::text[]) AS sample_services,
      COALESCE(sa.services_hay, '') AS services_hay,
      (aa.biz_id IS NOT NULL) AS is_sponsored,
      COUNT(*) OVER (PARTITION BY ab.category_id)::int AS total_in_category
    FROM active_biz ab
    LEFT JOIN rev_agg ra ON ra.biz_id = ab.id
    LEFT JOIN prod_agg pa ON pa.biz_id = ab.id
    LEFT JOIN off_agg oa ON oa.biz_id = ab.id
    LEFT JOIN svc_agg sa ON sa.biz_id = ab.id
    LEFT JOIN ad_agg aa ON aa.biz_id = ab.id
    LEFT JOIN ev_agg ea ON ea.biz_id = ab.id
    LEFT JOIN prod_ev pe ON pe.biz_id = ab.id
  ),
  ranked AS (
    SELECT
      c.*,
      CASE WHEN c.is_qualified THEN
        ROW_NUMBER() OVER (
          PARTITION BY c.category_id, c.is_qualified
          ORDER BY c.avg_rating DESC, c.reviews_count DESC, c.is_verified DESC, c.created_at ASC
        )::int
      ELSE NULL END AS r_quality,
      CASE WHEN c.growth_score > 0 THEN
        ROW_NUMBER() OVER (
          PARTITION BY c.category_id, (c.growth_score > 0)
          ORDER BY c.growth_score DESC, c.avg_rating DESC, c.reviews_count DESC
        )::int
      ELSE NULL END AS r_growth,
      CASE WHEN c.qualified_views_window > 0 THEN
        ROW_NUMBER() OVER (
          PARTITION BY c.category_id, (c.qualified_views_window > 0)
          ORDER BY c.qualified_views_window DESC, c.engagements_window DESC, c.reviews_count DESC
        )::int
      ELSE NULL END AS r_views
    FROM combined c
  ),
  with_history AS (
    SELECT
      rk.*,
      CASE v_track
        WHEN 'growth' THEN rk.r_growth
        WHEN 'views' THEN rk.r_views
        ELSE rk.r_quality
      END AS active_curr_rank,
      CASE v_track
        WHEN 'growth' THEN prev.rank_growth
        WHEN 'views' THEN prev.rank_views
        ELSE prev.rank_quality
      END AS active_prev_rank,
      (prev.id IS NOT NULL) AS had_prev_row
    FROM ranked rk
    LEFT JOIN public.directory_rank_snapshots prev
      ON prev.snapshot_date = v_prev_date
      AND prev.directory_mode = v_mode
      AND prev.business_id = rk.id
  )
  SELECT
    wh.id AS business_id,
    wh.name,
    wh.logo_url,
    wh.cover_url,
    wh.description,
    wh.city,
    wh.address,
    wh.phone,
    wh.whatsapp,
    wh.sub_category,
    wh.category_id,
    wh.category_name,
    wh.category_slug,
    wh.directory_role,
    wh.is_verified,
    wh.badge_type,
    wh.created_at,
    wh.avg_rating,
    wh.reviews_count,
    wh.is_qualified,
    wh.qualified_views_window,
    wh.total_views_count,
    wh.engagements_window,
    wh.growth_score,
    wh.products_count,
    wh.sample_products,
    wh.offers_count,
    wh.services_count,
    wh.sample_services,
    wh.is_sponsored,
    wh.active_curr_rank AS current_rank,
    wh.active_prev_rank AS previous_rank,
    CASE
      WHEN wh.active_curr_rank IS NOT NULL AND wh.active_prev_rank IS NOT NULL
      THEN (wh.active_prev_rank - wh.active_curr_rank)::int
      ELSE NULL
    END AS rank_delta,
    CASE
      WHEN v_track = 'quality' AND NOT wh.is_qualified THEN 'unqualified'
      WHEN wh.active_curr_rank IS NULL THEN 'unqualified'
      WHEN v_prev_date IS NULL THEN 'no_history'
      WHEN NOT wh.had_prev_row THEN 'new'
      WHEN wh.active_prev_rank IS NULL THEN 'new'
      WHEN wh.active_prev_rank > wh.active_curr_rank THEN 'up'
      WHEN wh.active_prev_rank < wh.active_curr_rank THEN 'down'
      ELSE 'same'
    END::text AS movement_status,
    wh.total_in_category,
    v_min_rev AS min_reviews_for_rank,
    v_views_days AS views_window_days,
    v_growth_days AS growth_window_days,
    (v_prev_date IS NOT NULL) AS has_history
  FROM with_history wh
  WHERE (p_category_id IS NULL OR wh.category_id = p_category_id)
    AND (v_show_unqual OR v_track <> 'quality' OR wh.is_qualified)
    AND (
      v_gov IS NULL
      OR v_gov = 'all'
      OR translate(lower(wh.city || ' ' || wh.address), 'أإآةى', 'ااهي') LIKE '%' || v_gov || '%'
    )
    AND (
      v_q IS NULL
      OR translate(
        lower(wh.name || ' ' || wh.description || ' ' || wh.city || ' ' || wh.address || ' ' || wh.sub_category || ' ' || wh.category_name || ' ' || wh.products_hay || ' ' || wh.services_hay),
        'أإآةى',
        'ااهي'
      ) LIKE '%' || v_q || '%'
    )
  ORDER BY
    CASE WHEN v_track = 'quality' THEN (CASE WHEN wh.is_qualified THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE WHEN v_track = 'growth' THEN (CASE WHEN wh.growth_score > 0 THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE WHEN v_track = 'views' THEN (CASE WHEN wh.qualified_views_window > 0 THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE v_track
      WHEN 'growth' THEN wh.growth_score
      WHEN 'views' THEN wh.qualified_views_window::numeric
      ELSE wh.avg_rating
    END DESC,
    wh.reviews_count DESC,
    wh.is_verified DESC,
    wh.created_at ASC;
END;
$$;

-- 8) دالة تحليلات "أدائي والمنافسون" لصاحب المنشأة
CREATE OR REPLACE FUNCTION public.get_owner_competitor_insights(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz RECORD;
  v_mode TEXT;
  v_today DATE := (now() AT TIME ZONE 'Asia/Aden')::date;
  v_allowed BOOLEAN := false;
  v_min_rev INTEGER := 3;
  v_views_days INTEGER := 30;
  v_growth_days INTEGER := 7;
  v_today_snap RECORD;
  v_prev_snap RECORD;
  v_week_snap RECORD;
  v_month_snap RECORD;
  v_series JSONB := '[]'::jsonb;
  v_rating_timeline JSONB := '[]'::jsonb;
  v_ahead JSONB := '[]'::jsonb;
  v_nearby JSONB := '[]'::jsonb;
  v_product_views_win INTEGER := 0;
  v_contact_clicks JSONB := '{}'::jsonb;
  v_products_cnt INTEGER := 0;
  v_offers_cnt INTEGER := 0;
  v_services_cnt INTEGER := 0;
  v_unreplied_reviews INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    b.*,
    c.name AS cat_name,
    c.slug AS cat_slug,
    pc.slug AS parent_slug
  INTO v_biz
  FROM public.businesses b
  LEFT JOIN public.categories c ON c.id = b.category_id
  LEFT JOIN public.categories pc ON pc.id = c.parent_id
  WHERE b.id = p_business_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  v_allowed := (v_biz.owner_id = v_uid)
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.page_admins pa
      WHERE pa.business_id = p_business_id
        AND pa.user_id = v_uid
        AND pa.is_active = true
    );

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  v_mode := public.fn_classify_business_directory_mode(
    v_biz.directory_role,
    v_biz.cat_slug,
    v_biz.cat_name,
    v_biz.name,
    to_jsonb(v_biz)->>'sub_category',
    v_biz.parent_slug
  );

  IF v_mode IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'not_in_directory',
      'business_name', v_biz.name
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.directory_rank_snapshots
    WHERE snapshot_date = v_today AND directory_mode = v_mode
    LIMIT 1
  ) THEN
    PERFORM public.capture_directory_rank_snapshots(v_today, false);
  END IF;

  SELECT min_reviews_for_rank, views_window_days, growth_window_days
  INTO v_min_rev, v_views_days, v_growth_days
  FROM public.directory_ranking_settings
  WHERE mode = v_mode;

  SELECT * INTO v_today_snap
  FROM public.directory_rank_snapshots
  WHERE directory_mode = v_mode AND business_id = p_business_id AND snapshot_date = v_today
  LIMIT 1;

  SELECT * INTO v_prev_snap
  FROM public.directory_rank_snapshots
  WHERE directory_mode = v_mode AND business_id = p_business_id AND snapshot_date < v_today
  ORDER BY snapshot_date DESC
  LIMIT 1;

  SELECT * INTO v_week_snap
  FROM public.directory_rank_snapshots
  WHERE directory_mode = v_mode AND business_id = p_business_id
    AND snapshot_date BETWEEN (v_today - 9) AND (v_today - 6)
  ORDER BY ABS(snapshot_date - (v_today - 7)) ASC
  LIMIT 1;

  SELECT * INTO v_month_snap
  FROM public.directory_rank_snapshots
  WHERE directory_mode = v_mode AND business_id = p_business_id
    AND snapshot_date BETWEEN (v_today - 35) AND (v_today - 25)
  ORDER BY ABS(snapshot_date - (v_today - 30)) ASC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(row_to_json(s) ORDER BY s.snapshot_date ASC), '[]'::jsonb)
  INTO v_series
  FROM (
    SELECT snapshot_date, rank_quality, rank_growth, rank_views, avg_rating, reviews_count, qualified_views_window, engagements_window
    FROM public.directory_rank_snapshots
    WHERE directory_mode = v_mode AND business_id = p_business_id
    ORDER BY snapshot_date DESC
    LIMIT 30
  ) s;

  SELECT COALESCE(jsonb_agg(row_to_json(rt) ORDER BY rt.period ASC), '[]'::jsonb)
  INTO v_rating_timeline
  FROM (
    SELECT
      to_char(date_trunc('month', r.created_at), 'YYYY-MM') AS period,
      ROUND(AVG(COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric)), 2) AS avg_rating,
      COUNT(*)::int AS count
    FROM public.reviews r
    WHERE r.entity_id = p_business_id
      AND COALESCE((to_jsonb(r)->>'is_hidden')::boolean, false) = false
      AND lower(COALESCE(to_jsonb(r)->>'status', 'approved')) NOT IN ('rejected', 'hidden')
      AND COALESCE(NULLIF(to_jsonb(r)->>'stars', '')::numeric, NULLIF(to_jsonb(r)->>'rating', '')::numeric) BETWEEN 1 AND 5
    GROUP BY date_trunc('month', r.created_at)
    ORDER BY date_trunc('month', r.created_at) DESC
    LIMIT 6
  ) rt;

  SELECT COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))::int
  INTO v_product_views_win
  FROM public.market_listings ml
  JOIN public.mi_events e
    ON e.entity_type = 'listing'
    AND e.event_type = 'listing_view'
    AND e.entity_id = ml.id::text
    AND e.created_at >= now() - make_interval(days => COALESCE(v_views_days, 30))
  WHERE ml.business_id = p_business_id;

  SELECT jsonb_build_object(
    'whatsapp', COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text)) FILTER (WHERE e.metadata->>'channel' = 'whatsapp'),
    'phone', COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text)) FILTER (WHERE e.metadata->>'channel' = 'phone'),
    'dm', COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text)) FILTER (WHERE e.metadata->>'channel' = 'dm'),
    'website', COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text)) FILTER (WHERE e.metadata->>'channel' = 'website'),
    'total', COUNT(DISTINCT COALESCE(e.session_hash, e.dedup_key, e.id::text))
  )
  INTO v_contact_clicks
  FROM public.mi_events e
  WHERE e.entity_type = 'business'
    AND e.entity_id = p_business_id::text
    AND e.event_type = 'contact_click'
    AND e.created_at >= now() - make_interval(days => COALESCE(v_views_days, 30));

  SELECT COUNT(*)::int INTO v_products_cnt
  FROM public.market_listings ml
  WHERE ml.business_id = p_business_id
    AND COALESCE(to_jsonb(ml)->>'publish_status', 'published') = 'published'
    AND COALESCE((to_jsonb(ml)->>'is_banned')::boolean, false) = false;

  SELECT COUNT(*)::int INTO v_offers_cnt
  FROM public.market_offers mo
  WHERE mo.business_id = p_business_id AND mo.status = 'active'
    AND (mo.ends_at IS NULL OR mo.ends_at > now());

  SELECT COUNT(*)::int INTO v_services_cnt
  FROM public.business_services bs
  WHERE bs.business_id = p_business_id
    AND COALESCE((to_jsonb(bs)->>'is_enabled')::boolean, true) = true;

  SELECT COUNT(*)::int INTO v_unreplied_reviews
  FROM public.reviews r
  WHERE r.entity_id = p_business_id
    AND COALESCE((to_jsonb(r)->>'is_hidden')::boolean, false) = false
    AND NULLIF(trim(COALESCE(to_jsonb(r)->>'reply', to_jsonb(r)->>'owner_reply', '')), '') IS NULL;

  SELECT COALESCE(jsonb_agg(row_to_json(a)), '[]'::jsonb)
  INTO v_ahead
  FROM (
    SELECT
      b.id, b.name, b.logo_url, COALESCE(to_jsonb(b)->>'city', '') AS city,
      b.is_verified, b.badge_type,
      s.rank_quality, s.avg_rating, s.reviews_count, s.qualified_views_window
    FROM public.directory_rank_snapshots s
    JOIN public.businesses b ON b.id = s.business_id
    WHERE s.snapshot_date = v_today
      AND s.directory_mode = v_mode
      AND s.category_id IS NOT DISTINCT FROM v_biz.category_id
      AND s.business_id <> p_business_id
      AND s.rank_quality IS NOT NULL
      AND (v_today_snap.rank_quality IS NULL OR s.rank_quality < v_today_snap.rank_quality)
    ORDER BY s.rank_quality DESC
    LIMIT 3
  ) a;

  SELECT COALESCE(jsonb_agg(row_to_json(nb)), '[]'::jsonb)
  INTO v_nearby
  FROM (
    SELECT
      b.id, b.name, b.logo_url, COALESCE(to_jsonb(b)->>'city', '') AS city,
      b.is_verified, b.badge_type,
      s.rank_quality, s.avg_rating, s.reviews_count, s.qualified_views_window
    FROM public.directory_rank_snapshots s
    JOIN public.businesses b ON b.id = s.business_id
    WHERE s.snapshot_date = v_today
      AND s.directory_mode = v_mode
      AND s.category_id IS NOT DISTINCT FROM v_biz.category_id
      AND s.business_id <> p_business_id
      AND s.rank_quality IS NOT NULL
      AND v_today_snap.rank_quality IS NOT NULL
      AND s.rank_quality > v_today_snap.rank_quality
    ORDER BY s.rank_quality ASC
    LIMIT 3
  ) nb;

  RETURN jsonb_build_object(
    'ok', true,
    'directory_mode', v_mode,
    'category', jsonb_build_object('id', v_biz.category_id, 'name', v_biz.cat_name, 'slug', v_biz.cat_slug),
    'settings', jsonb_build_object(
      'min_reviews_for_rank', COALESCE(v_min_rev, 3),
      'views_window_days', COALESCE(v_views_days, 30),
      'growth_window_days', COALESCE(v_growth_days, 7)
    ),
    'profile_completeness', jsonb_build_object(
      'has_logo', (NULLIF(trim(COALESCE(v_biz.logo_url, '')), '') IS NOT NULL),
      'has_cover', (NULLIF(trim(COALESCE(v_biz.cover_url, '')), '') IS NOT NULL),
      'has_description', (length(trim(COALESCE(v_biz.description, ''))) >= 25),
      'has_phone', (NULLIF(trim(COALESCE(v_biz.phone, '')), '') IS NOT NULL),
      'products_count', v_products_cnt,
      'offers_count', v_offers_cnt,
      'services_count', v_services_cnt,
      'unreplied_reviews', v_unreplied_reviews
    ),
    'current', row_to_json(v_today_snap),
    'previous', CASE WHEN v_prev_snap.id IS NOT NULL THEN row_to_json(v_prev_snap) ELSE NULL END,
    'last_week', CASE WHEN v_week_snap.id IS NOT NULL THEN row_to_json(v_week_snap) ELSE NULL END,
    'last_month', CASE WHEN v_month_snap.id IS NOT NULL THEN row_to_json(v_month_snap) ELSE NULL END,
    'history_series', v_series,
    'rating_timeline', v_rating_timeline,
    'product_views_window', v_product_views_win,
    'contact_clicks', v_contact_clicks,
    'competitors_ahead', v_ahead,
    'competitors_nearby', v_nearby
  );
END;
$$;

GRANT SELECT ON public.directory_ranking_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.directory_ranking_settings TO authenticated;
GRANT SELECT ON public.directory_rank_snapshots TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_classify_business_directory_mode(text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_qualified_business_view(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_directory_rank_snapshots(date, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_specialized_directory_board(text, text, uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_owner_competitor_insights(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
