-- Yemen Rating Market Intelligence (Phase 4: Daily Aggregation & Analytics RPCs)

CREATE OR REPLACE FUNCTION public.mi_refresh_daily_metrics(p_days integer DEFAULT 30)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start date := (CURRENT_DATE - GREATEST(1, LEAST(COALESCE(p_days, 30), 365)));
  v_rows integer := 0;
BEGIN
  IF NOT public.has_permission('intelligence.view') THEN
    RAISE EXCEPTION 'غير مصرح بتحديث تجميعات ذكاء السوق';
  END IF;

  WITH ev AS (
    SELECT
      (created_at AT TIME ZONE 'UTC')::date AS d,
      COALESCE(section_slug, 'all') AS sec,
      COALESCE(governorate, 'all') AS gov,
      count(*) FILTER (WHERE event_type IN ('business_view','listing_view','ad_view'))::int AS views_c,
      count(*) FILTER (WHERE event_type = 'bookmark')::int AS bm_c,
      count(*) FILTER (WHERE event_type = 'contact_click')::int AS contact_c,
      count(*) FILTER (WHERE event_type = 'ad_publish')::int AS new_c,
      count(*) FILTER (WHERE event_type = 'price_update')::int AS price_c,
      count(DISTINCT session_hash)::int AS uniq_s
    FROM public.mi_events
    WHERE created_at >= v_start::timestamptz
    GROUP BY 1, 2, 3
  ),
  sr AS (
    SELECT
      (created_at AT TIME ZONE 'UTC')::date AS d,
      COALESCE(section_slug, 'all') AS sec,
      COALESCE(governorate, 'all') AS gov,
      count(*)::int AS srch_c,
      count(*) FILTER (WHERE NOT had_results)::int AS zero_c,
      count(DISTINCT session_hash)::int AS uniq_s
    FROM public.mi_search_logs
    WHERE created_at >= v_start::timestamptz
    GROUP BY 1, 2, 3
  ),
  merged AS (
    SELECT
      COALESCE(ev.d, sr.d) AS metric_date,
      COALESCE(ev.sec, sr.sec) AS section_slug,
      COALESCE(ev.gov, sr.gov) AS governorate,
      COALESCE(sr.srch_c, 0) AS searches_count,
      COALESCE(sr.zero_c, 0) AS zero_result_searches,
      COALESCE(ev.views_c, 0) AS views_count,
      COALESCE(ev.bm_c, 0) AS bookmarks_count,
      COALESCE(ev.contact_c, 0) AS contacts_count,
      COALESCE(ev.new_c, 0) AS new_listings_count,
      COALESCE(ev.price_c, 0) AS price_updates_count,
      GREATEST(COALESCE(ev.uniq_s, 0), COALESCE(sr.uniq_s, 0)) AS unique_sessions_count
    FROM ev
    FULL OUTER JOIN sr ON ev.d = sr.d AND ev.sec = sr.sec AND ev.gov = sr.gov
  )
  INSERT INTO public.mi_daily_metrics (
    metric_date, section_slug, governorate, searches_count, zero_result_searches,
    views_count, bookmarks_count, contacts_count, new_listings_count,
    price_updates_count, unique_sessions_count, updated_at
  )
  SELECT
    metric_date, section_slug, governorate, searches_count, zero_result_searches,
    views_count, bookmarks_count, contacts_count, new_listings_count,
    price_updates_count, unique_sessions_count, now()
  FROM merged
  ON CONFLICT (metric_date, section_slug, governorate) DO UPDATE SET
    searches_count = EXCLUDED.searches_count,
    zero_result_searches = EXCLUDED.zero_result_searches,
    views_count = EXCLUDED.views_count,
    bookmarks_count = EXCLUDED.bookmarks_count,
    contacts_count = EXCLUDED.contacts_count,
    new_listings_count = EXCLUDED.new_listings_count,
    price_updates_count = EXCLUDED.price_updates_count,
    unique_sessions_count = EXCLUDED.unique_sessions_count,
    updated_at = now();

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

CREATE OR REPLACE FUNCTION public.mi_get_dashboard_data(
  p_days integer DEFAULT 30,
  p_section text DEFAULT NULL,
  p_governorate text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := GREATEST(1, LEAST(COALESCE(p_days, 30), 365));
  v_now timestamptz := now();
  v_cur_start timestamptz := v_now - make_interval(days => v_days);
  v_prev_start timestamptz := v_now - make_interval(days => v_days * 2);
  v_started_at timestamptz;
  v_res jsonb;
BEGIN
  IF NOT public.has_permission('intelligence.view') THEN
    RAISE EXCEPTION 'غير مصرح بالوصول إلى بيانات ذكاء السوق';
  END IF;

  SELECT LEAST(
    (SELECT min(created_at) FROM public.mi_events),
    (SELECT min(created_at) FROM public.mi_search_logs)
  ) INTO v_started_at;

  SELECT jsonb_build_object(
    'data_collection_started_at', v_started_at,
    'period_days', v_days,
    'kpis', (
      SELECT jsonb_build_object(
        'total_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'prev_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_prev_start AND created_at < v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'unique_products_searched', (SELECT count(DISTINCT canonical_topic) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'zero_result_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND NOT had_results AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'total_views', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'prev_views', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_prev_start AND created_at < v_cur_start AND event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'total_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'contact_click' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'prev_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_prev_start AND created_at < v_cur_start AND event_type = 'contact_click' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'total_bookmarks', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'bookmark' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
        'active_ads_count', (SELECT count(*) FROM public.ad_subscription_orders WHERE status IN ('active','approved')),
        'active_merchants_count', (SELECT count(*) FROM public.businesses WHERE COALESCE(is_hidden, false) = false)
      )
    ),
    'timeline', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.day) FROM (
        SELECT
          d::date AS day,
          (SELECT count(*) FROM public.mi_search_logs s WHERE (s.created_at AT TIME ZONE 'UTC')::date = d::date AND (p_section IS NULL OR s.section_slug = p_section) AND (p_governorate IS NULL OR s.governorate = p_governorate)) AS searches,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS views,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type = 'contact_click' AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS contacts,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type = 'bookmark' AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS bookmarks
        FROM generate_series(v_cur_start::date, CURRENT_DATE, interval '1 day') AS d
      ) t
    ), '[]'::jsonb),
    'top_searches', COALESCE((
      SELECT jsonb_agg(row_to_json(ts)) FROM (
        SELECT
          canonical_topic AS topic,
          count(*)::int AS current_count,
          (SELECT count(*)::int FROM public.mi_search_logs p WHERE p.canonical_topic = s.canonical_topic AND p.created_at >= v_prev_start AND p.created_at < v_cur_start) AS prev_count,
          count(*) FILTER (WHERE NOT had_results)::int AS zero_results_count
        FROM public.mi_search_logs s
        WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY canonical_topic
        ORDER BY current_count DESC
        LIMIT 25
      ) ts
    ), '[]'::jsonb),
    'zero_result_queries', COALESCE((
      SELECT jsonb_agg(row_to_json(zq)) FROM (
        SELECT canonical_topic AS topic, count(*)::int AS count, max(created_at) AS last_seen
        FROM public.mi_search_logs
        WHERE created_at >= v_cur_start AND NOT had_results AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY canonical_topic
        ORDER BY count DESC
        LIMIT 20
      ) zq
    ), '[]'::jsonb),
    'top_products', COALESCE((
      SELECT jsonb_agg(row_to_json(tp)) FROM (
        SELECT
          COALESCE(product_key, entity_id) AS item_name,
          max(section_slug) AS section_slug,
          count(*) FILTER (WHERE event_type IN ('listing_view','business_view','ad_view'))::int AS views_count,
          count(*) FILTER (WHERE event_type = 'bookmark')::int AS bookmarks_count,
          count(*) FILTER (WHERE event_type = 'contact_click')::int AS contacts_count
        FROM public.mi_events
        WHERE created_at >= v_cur_start AND COALESCE(product_key, entity_id) IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY COALESCE(product_key, entity_id)
        ORDER BY (count(*) FILTER (WHERE event_type = 'contact_click') * 3 + count(*) FILTER (WHERE event_type = 'bookmark') * 2 + count(*)) DESC
        LIMIT 25
      ) tp
    ), '[]'::jsonb),
    'price_stats', COALESCE((
      SELECT jsonb_agg(row_to_json(ps)) FROM (
        SELECT
          COALESCE(section_slug, 'عام') AS section_slug,
          COALESCE(product_key, 'سلعة/خدمة') AS item_name,
          currency,
          round(avg(price_amount), 2) AS avg_declared_price,
          min(price_amount) AS min_declared_price,
          max(price_amount) AS max_declared_price,
          count(*)::int AS observations_count
        FROM public.mi_events
        WHERE created_at >= v_cur_start AND price_amount IS NOT NULL AND currency IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY COALESCE(section_slug, 'عام'), COALESCE(product_key, 'سلعة/خدمة'), currency
        HAVING count(*) >= 1
        ORDER BY observations_count DESC
        LIMIT 30
      ) ps
    ), '[]'::jsonb),
    'governorates', COALESCE((
      SELECT jsonb_agg(row_to_json(gv)) FROM (
        SELECT
          g.governorate,
          CASE WHEN g.uniq_sessions < 3 THEN true ELSE false END AS privacy_suppressed,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.searches END AS searches,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.views END AS views,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.contacts END AS contacts,
          (SELECT count(*)::int FROM public.businesses b WHERE COALESCE(b.is_hidden, false) = false AND b.city ILIKE '%' || g.governorate || '%') AS active_merchants
        FROM (
          SELECT
            COALESCE(e.governorate, s.governorate) AS governorate,
            GREATEST(count(DISTINCT e.session_hash), count(DISTINCT s.session_hash)) AS uniq_sessions,
            count(DISTINCT s.id)::int AS searches,
            count(DISTINCT e.id) FILTER (WHERE e.event_type IN ('business_view','listing_view','ad_view'))::int AS views,
            count(DISTINCT e.id) FILTER (WHERE e.event_type = 'contact_click')::int AS contacts
          FROM public.mi_events e
          FULL OUTER JOIN public.mi_search_logs s ON e.governorate = s.governorate AND s.created_at >= v_cur_start
          WHERE COALESCE(e.governorate, s.governorate) IS NOT NULL
            AND (e.created_at IS NULL OR e.created_at >= v_cur_start)
          GROUP BY COALESCE(e.governorate, s.governorate)
        ) g
        ORDER BY COALESCE(g.searches, 0) + COALESCE(g.views, 0) DESC
      ) gv
    ), '[]'::jsonb)
  ) INTO v_res;

  RETURN v_res;
END;
$$;

REVOKE ALL ON FUNCTION public.mi_refresh_daily_metrics(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_refresh_daily_metrics(integer) TO authenticated;

REVOKE ALL ON FUNCTION public.mi_get_dashboard_data(integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_get_dashboard_data(integer,text,text) TO authenticated;
