ALTER TABLE public.businesses
  DROP CONSTRAINT IF EXISTS businesses_directory_role_check;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_directory_role_check
  CHECK (directory_role IN (
    'factory', 'workshop', 'transport', 'restaurant',
    'university', 'school', 'hospital',
    'bank', 'education', 'auto',
    'distributor', 'retail', 'service', 'general'
  ));

ALTER TABLE public.directory_ranking_settings
  DROP CONSTRAINT IF EXISTS directory_ranking_settings_mode_check;

ALTER TABLE public.directory_ranking_settings
  ADD CONSTRAINT directory_ranking_settings_mode_check
  CHECK (mode IN (
    'factories', 'workshops', 'transport', 'restaurants',
    'universities', 'schools', 'hospitals',
    'banks', 'education', 'auto-services'
  ));

INSERT INTO public.directory_ranking_settings (
  mode, min_reviews_for_rank, views_window_days, growth_window_days, show_unqualified_in_list
)
VALUES
  ('banks', 3, 30, 7, true),
  ('education', 3, 30, 7, true),
  ('auto-services', 3, 30, 7, true)
ON CONFLICT (mode) DO NOTHING;

ALTER TABLE public.directory_rank_snapshots
  DROP CONSTRAINT IF EXISTS directory_rank_snapshots_mode_check;

ALTER TABLE public.directory_rank_snapshots
  ADD CONSTRAINT directory_rank_snapshots_mode_check
  CHECK (directory_mode IN (
    'factories', 'workshops', 'transport', 'restaurants',
    'universities', 'schools', 'hospitals',
    'banks', 'education', 'auto-services'
  ));

DO $$
DECLARE
  v_transport_main UUID;
BEGIN
  SELECT id INTO v_transport_main FROM public.categories WHERE slug = 'main-transport' LIMIT 1;
  IF v_transport_main IS NOT NULL THEN
    UPDATE public.categories
    SET name = 'البناشرة وتغيير الزيوت والإطارات',
        category_level = 'sub',
        parent_id = v_transport_main,
        is_active = true
    WHERE slug = 'cat-my0uwnfm';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_classify_business_directory_mode(
  p_role text,
  p_cat_slug text,
  p_cat_name text,
  p_biz_name text,
  p_sub_cat text,
  p_parent_slug text DEFAULT NULL::text
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $function$
DECLARE
  v_role TEXT := lower(trim(COALESCE(p_role, '')));
  v_slug TEXT := lower(trim(COALESCE(p_cat_slug, '')));
  v_pslug TEXT := lower(trim(COALESCE(p_parent_slug, '')));
  v_hay TEXT;
BEGIN
  IF v_role IN ('distributor', 'retail') THEN RETURN NULL; END IF;
  IF v_role = 'factory' THEN RETURN 'factories'; END IF;
  IF v_role IN ('workshop', 'service') THEN RETURN 'workshops'; END IF;
  IF v_role = 'bank' THEN RETURN 'banks'; END IF;
  IF v_role IN ('university', 'school', 'education') THEN RETURN 'education'; END IF;
  IF v_role = 'hospital' THEN RETURN 'hospitals'; END IF;
  IF v_role = 'restaurant' THEN RETURN 'restaurants'; END IF;
  IF v_role = 'auto' THEN RETURN 'auto-services'; END IF;
  IF v_role = 'transport' THEN RETURN 'transport'; END IF;

  v_hay := translate(
    lower(trim(COALESCE(p_biz_name, '') || ' ' || COALESCE(p_sub_cat, '') || ' ' || COALESCE(p_cat_name, ''))),
    'أإآةى',
    'ااهي'
  );

  IF NOT (v_hay ~ '(موزع|وكيل|وكاله|توزيع|تجاره|سوبرماركت|محل|متجر)' AND v_hay NOT LIKE '%مصنع%') THEN
    IF v_slug = 'factories' OR v_slug LIKE 'factories-%' OR v_slug LIKE '%-factories' OR v_pslug = 'factories' OR v_hay ~ '(مصنع|مصانع|صناعات)' THEN
      RETURN 'factories';
    END IF;
  END IF;

  IF v_pslug = 'main-finance'
    OR v_slug IN ('banks', 'exchanges', 'wallets', 'insurance-offices', 'cat-mx6xiida')
    OR v_hay ~ '(بنك|مصرف|صرافه|محفظه|تامين|bank|exchange|wallet)' THEN
    RETURN 'banks';
  END IF;

  IF v_pslug = 'main-education'
    OR v_slug IN ('universities', 'schools', 'language-institutes', 'vocational-training', 'technical-training', 'educational-courses', 'e-learning-centers', 'driving-schools', 'colleges', 'higher-institutes')
    OR v_slug LIKE 'universities-%' OR v_slug LIKE 'schools-%'
    OR v_hay ~ '(جامعه|جامعات|كليه|مدرسه|مدارس|معهد|معاهد|اكاديميه|تدريب|ثانويه|روضه|university|school|institute)' THEN
    RETURN 'education';
  END IF;

  IF v_pslug = 'main-health'
    OR v_slug IN ('hospitals', 'clinics', 'pharmacies', 'laboratories', 'dental-centers', 'radiology-centers', 'physiotherapy', 'medical-rehab', 'nutrition-centers', 'alternative-medicine', 'optics-hearing', 'hearing-centers', 'medical-centers')
    OR v_slug LIKE 'hospitals-%'
    OR v_hay ~ '(مستشفي|مجمع طبي|مركز طبي|مستوصف|عياده|عيادات|صيدلي|مختبر|تحاليل|اسنان|اشعه|بصريات|علاج طبيعي|hospital|clinic|pharmacy|lab)' THEN
    RETURN 'hospitals';
  END IF;

  IF v_slug = 'restaurants' OR v_slug LIKE 'restaurants-%' OR v_pslug = 'restaurants'
    OR v_slug IN ('cafes', 'buffets', 'bakeries', 'sweets-shops')
    OR v_hay ~ '(مطعم|مطاعم|مطبخ|مشويات|شاورما|كافيه|مقاهي|بوفيه|مخبز|مخابز|حلويات|بروست|مندي|حنيذ)' THEN
    RETURN 'restaurants';
  END IF;

  IF v_slug IN (
      'car-dealerships', 'car-parts', 'car-rental', 'oil-change', 'cat-my0uwnfm',
      'car-maintenance', 'car-inspection', 'car-electrical', 'car-mechanics',
      'workshops-auto-electric', 'workshops-auto-mechanic', 'workshops-body-paint',
      'car-accessories', 'car-wash', 'fuel-stations',
      'motorcycle-dealerships', 'motorcycle-parts', 'car-market', 'car-auction'
    )
    OR v_hay ~ '(معرض سيار|معارض سيار|قطع غيار|تاجير سيار|بنشر|بناشر|تغيير زيوت|اطارات|سمكر|ميكانيك|كهرباء سيار|فحص سيار|زينه سيار|غسيل سيار|محطه وقود)' THEN
    RETURN 'auto-services';
  END IF;

  IF v_slug = 'transport' OR v_slug LIKE 'transport-%' OR v_pslug = 'transport'
    OR v_slug IN ('shipping-delivery', 'logistics', 'shipping')
    OR v_hay ~ '(شركه نقل|نقليات|شحن|توصيل طرود|لوجست|سفريات)' THEN
    RETURN 'transport';
  END IF;

  IF v_slug LIKE 'workshops-%' OR v_pslug LIKE 'workshops%'
    OR v_slug IN ('aluminum-glass-companies', 'solar-energy', 'electronics-repair', 'computer-repair', 'cleaning-companies', 'barbershops', 'beauty-salons', 'printing-shops', 'laundries', 'tailoring-shops')
    OR v_hay ~ '(ورشه|ورش|نجار|مناجر|المنيوم|تكييف|تبريد|صيانه)' THEN
    RETURN 'workshops';
  END IF;

  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_directory_rank_snapshots(
  p_date date DEFAULT NULL::date,
  p_force boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

  FOR v_mode IN SELECT unnest(ARRAY[
    'factories', 'workshops', 'transport', 'restaurants',
    'banks', 'education', 'hospitals', 'auto-services'
  ]) LOOP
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

    v_min_rev := COALESCE(v_min_rev, 1);
    v_views_days := COALESCE(v_views_days, 30);
    v_growth_days := COALESCE(v_growth_days, 7);

    IF p_force THEN
      DELETE FROM public.directory_rank_snapshots
      WHERE snapshot_date = v_today AND directory_mode = v_mode;
    END IF;

    WITH active_biz AS (
      SELECT
        b.id, b.category_id, b.is_verified, b.created_at,
        public.fn_classify_business_directory_mode(
          b.directory_role, c.slug, c.name, b.name, to_jsonb(b)->>'sub_category', pc.slug
        ) AS dir_mode
      FROM public.businesses b
      LEFT JOIN public.categories c ON c.id = b.category_id
      LEFT JOIN public.categories pc ON pc.id = c.parent_id
      WHERE COALESCE((to_jsonb(b)->>'is_active')::boolean, true) = true
        AND COALESCE((to_jsonb(b)->>'is_hidden')::boolean, false) = false
        AND lower(COALESCE(b.status, 'active')) NOT IN ('hidden', 'suspended', 'banned', 'rejected')
    ),
    scoped_biz AS (SELECT * FROM active_biz WHERE dir_mode = v_mode),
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
        sb.id AS business_id, sb.category_id, sb.is_verified, sb.created_at,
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
          ROW_NUMBER() OVER (PARTITION BY m.category_id, m.is_qualified ORDER BY m.avg_rating DESC, m.reviews_count DESC, COALESCE(m.is_verified, false) DESC, m.created_at ASC)::int
        ELSE NULL END AS rank_quality,
        CASE WHEN m.growth_score > 0 THEN
          ROW_NUMBER() OVER (PARTITION BY m.category_id, (m.growth_score > 0) ORDER BY m.growth_score DESC, m.avg_rating DESC, m.reviews_count DESC)::int
        ELSE NULL END AS rank_growth,
        CASE WHEN m.qualified_views_window > 0 THEN
          ROW_NUMBER() OVER (PARTITION BY m.category_id, (m.qualified_views_window > 0) ORDER BY m.qualified_views_window DESC, m.engagements_window DESC, m.reviews_count DESC)::int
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
$function$;

CREATE OR REPLACE FUNCTION public.get_specialized_directory_board(
  p_mode text,
  p_track text DEFAULT 'quality'::text,
  p_category_id uuid DEFAULT NULL::uuid,
  p_governorate text DEFAULT NULL::text,
  p_search text DEFAULT NULL::text
)
RETURNS TABLE(
  business_id uuid, name text, logo_url text, cover_url text, description text,
  city text, address text, phone text, whatsapp text, sub_category text,
  category_id uuid, category_name text, category_slug text, directory_role text,
  is_verified boolean, badge_type text, created_at timestamp with time zone,
  avg_rating numeric, reviews_count integer, is_qualified boolean,
  qualified_views_window integer, total_views_count integer, engagements_window integer,
  growth_score numeric, products_count integer, sample_products text[],
  offers_count integer, services_count integer, sample_services text[],
  is_sponsored boolean, current_rank integer, previous_rank integer,
  rank_delta integer, movement_status text, total_in_category integer,
  min_reviews_for_rank integer, views_window_days integer, growth_window_days integer,
  has_history boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_raw TEXT := lower(COALESCE(p_mode, ''));
  v_mode TEXT := CASE
    WHEN v_raw IN ('universities', 'schools', 'education') THEN 'education'
    WHEN v_raw IN ('workshops', 'transport', 'restaurants', 'factories', 'hospitals', 'banks', 'auto-services') THEN v_raw
    ELSE 'factories'
  END;
  v_track TEXT := CASE WHEN lower(COALESCE(p_track, '')) IN ('quality', 'growth', 'views') THEN lower(p_track) ELSE 'quality' END;
  v_today DATE := (now() AT TIME ZONE 'Asia/Aden')::date;
  v_prev_date DATE;
  v_min_rev INTEGER := 1;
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

  v_min_rev := COALESCE(v_min_rev, 1);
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
      b.id, b.name::text AS name, b.logo_url::text AS logo_url, b.cover_url::text AS cover_url,
      b.description::text AS description, COALESCE(to_jsonb(b)->>'city', '')::text AS city,
      COALESCE(b.address, '')::text AS address, COALESCE(b.phone, '')::text AS phone,
      COALESCE(b.whatsapp, '')::text AS whatsapp, COALESCE(to_jsonb(b)->>'sub_category', '')::text AS sub_category,
      b.category_id, COALESCE(c.name, '')::text AS category_name, COALESCE(c.slug, '')::text AS category_slug,
      COALESCE(b.directory_role, '')::text AS directory_role, COALESCE(b.is_verified, false) AS is_verified,
      COALESCE(b.badge_type, 'none')::text AS badge_type, b.created_at,
      COALESCE((to_jsonb(b)->>'views_count')::int, 0) AS total_views_count
    FROM public.businesses b
    LEFT JOIN public.categories c ON c.id = b.category_id
    LEFT JOIN public.categories pc ON pc.id = c.parent_id
    WHERE COALESCE((to_jsonb(b)->>'is_active')::boolean, true) = true
      AND COALESCE((to_jsonb(b)->>'is_hidden')::boolean, false) = false
      AND lower(COALESCE(b.status, 'active')) NOT IN ('hidden', 'suspended', 'banned', 'rejected')
      AND public.fn_classify_business_directory_mode(
        b.directory_role, c.slug, c.name, b.name, to_jsonb(b)->>'sub_category', pc.slug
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
      ml.business_id AS biz_id, COUNT(*)::int AS products_count,
      (ARRAY_AGG(ml.title::text ORDER BY ml.created_at DESC) FILTER (WHERE ml.title IS NOT NULL))[1:2] AS sample_products,
      string_agg(COALESCE(ml.title, ''), ' ') AS products_hay
    FROM public.market_listings ml
    JOIN active_biz ab ON ab.id = ml.business_id
    WHERE COALESCE(to_jsonb(ml)->>'publish_status', 'published') = 'published'
      AND COALESCE((to_jsonb(ml)->>'is_banned')::boolean, false) = false
    GROUP BY ml.business_id
  ),
  off_agg AS (
    SELECT mo.business_id AS biz_id, COUNT(*)::int AS offers_count
    FROM public.market_offers mo
    JOIN active_biz ab ON ab.id = mo.business_id
    WHERE mo.status = 'active'
      AND (mo.starts_at IS NULL OR mo.starts_at <= now())
      AND (mo.ends_at IS NULL OR mo.ends_at > now())
    GROUP BY mo.business_id
  ),
  svc_agg AS (
    SELECT
      bs.business_id AS biz_id, COUNT(*)::int AS services_count,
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
        ROW_NUMBER() OVER (PARTITION BY c.category_id, c.is_qualified ORDER BY c.avg_rating DESC, c.reviews_count DESC, c.is_verified DESC, c.created_at ASC)::int
      ELSE NULL END AS r_quality,
      CASE WHEN c.growth_score > 0 THEN
        ROW_NUMBER() OVER (PARTITION BY c.category_id, (c.growth_score > 0) ORDER BY c.growth_score DESC, c.avg_rating DESC, c.reviews_count DESC)::int
      ELSE NULL END AS r_growth,
      CASE WHEN c.qualified_views_window > 0 THEN
        ROW_NUMBER() OVER (PARTITION BY c.category_id, (c.qualified_views_window > 0) ORDER BY c.qualified_views_window DESC, c.engagements_window DESC, c.reviews_count DESC)::int
      ELSE NULL END AS r_views
    FROM combined c
  ),
  with_history AS (
    SELECT
      rk.*,
      CASE v_track WHEN 'growth' THEN rk.r_growth WHEN 'views' THEN rk.r_views ELSE rk.r_quality END AS active_curr_rank,
      CASE v_track WHEN 'growth' THEN prev.rank_growth WHEN 'views' THEN prev.rank_views ELSE prev.rank_quality END AS active_prev_rank,
      (prev.id IS NOT NULL) AS had_prev_row
    FROM ranked rk
    LEFT JOIN public.directory_rank_snapshots prev
      ON prev.snapshot_date = v_prev_date AND prev.directory_mode = v_mode AND prev.business_id = rk.id
  )
  SELECT
    wh.id AS business_id, wh.name, wh.logo_url, wh.cover_url, wh.description,
    wh.city, wh.address, wh.phone, wh.whatsapp, wh.sub_category,
    wh.category_id, wh.category_name, wh.category_slug, wh.directory_role,
    wh.is_verified, wh.badge_type, wh.created_at, wh.avg_rating, wh.reviews_count,
    wh.is_qualified, wh.qualified_views_window, wh.total_views_count,
    wh.engagements_window, wh.growth_score, wh.products_count, wh.sample_products,
    wh.offers_count, wh.services_count, wh.sample_services, wh.is_sponsored,
    wh.active_curr_rank AS current_rank, wh.active_prev_rank AS previous_rank,
    CASE WHEN wh.active_curr_rank IS NOT NULL AND wh.active_prev_rank IS NOT NULL
         THEN (wh.active_prev_rank - wh.active_curr_rank)::int ELSE NULL END AS rank_delta,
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
    wh.total_in_category, v_min_rev AS min_reviews_for_rank,
    v_views_days AS views_window_days, v_growth_days AS growth_window_days,
    (v_prev_date IS NOT NULL) AS has_history
  FROM with_history wh
  WHERE (p_category_id IS NULL OR wh.category_id = p_category_id)
    AND (v_show_unqual OR v_track <> 'quality' OR wh.is_qualified)
    AND (v_gov IS NULL OR v_gov = 'all' OR translate(lower(wh.city || ' ' || wh.address), 'أإآةى', 'ااهي') LIKE '%' || v_gov || '%')
    AND (v_q IS NULL OR translate(lower(wh.name || ' ' || wh.description || ' ' || wh.city || ' ' || wh.address || ' ' || wh.sub_category || ' ' || wh.category_name || ' ' || wh.products_hay || ' ' || wh.services_hay), 'أإآةى', 'ااهي') LIKE '%' || v_q || '%')
  ORDER BY
    CASE WHEN v_track = 'quality' THEN (CASE WHEN wh.is_qualified THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE WHEN v_track = 'growth' THEN (CASE WHEN wh.growth_score > 0 THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE WHEN v_track = 'views' THEN (CASE WHEN wh.qualified_views_window > 0 THEN 0 ELSE 1 END) ELSE 0 END ASC,
    CASE v_track WHEN 'growth' THEN wh.growth_score WHEN 'views' THEN wh.qualified_views_window::numeric ELSE wh.avg_rating END DESC,
    wh.reviews_count DESC, wh.is_verified DESC, wh.created_at ASC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_specialized_directory_board(text, text, uuid, text, text) TO anon, authenticated;
DELETE FROM public.directory_rank_snapshots WHERE snapshot_date = (now() AT TIME ZONE 'Asia/Aden')::date;
SELECT public.capture_directory_rank_snapshots(NULL, false);
NOTIFY pgrst, 'reload schema';
