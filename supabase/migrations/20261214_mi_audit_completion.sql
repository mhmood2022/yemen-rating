-- Yemen Rating Market Intelligence (Phase 3 Audit Completion)

ALTER TABLE public.mi_external_sources
  ADD COLUMN IF NOT EXISTS connection_status text NOT NULL DEFAULT 'manual_import',
  ADD COLUMN IF NOT EXISTS data_status text NOT NULL DEFAULT 'unavailable',
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS period_covered text,
  ADD COLUMN IF NOT EXISTS last_success_at timestamptz;

UPDATE public.mi_external_sources
SET
  source_url = COALESCE(source_url, 'https://trends.google.com/trends/?geo=YE'),
  connection_status = 'manual_import',
  data_status = CASE
    WHEN EXISTS (SELECT 1 FROM public.mi_external_trends t WHERE t.source_id = mi_external_sources.id) THEN 'actual'
    ELSE 'unavailable'
  END,
  period_covered = COALESCE(period_covered, '30d (YE)')
WHERE code = 'google_trends';

UPDATE public.mi_external_sources
SET
  connection_status = 'manual_import',
  data_status = CASE
    WHEN EXISTS (SELECT 1 FROM public.mi_external_trends t WHERE t.source_id = mi_external_sources.id) THEN 'actual'
    ELSE 'unavailable'
  END
WHERE code IN ('official_economic', 'merchant_consented');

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
    'kpis', jsonb_build_object(
      'total_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'prev_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_prev_start AND created_at < v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'unique_products_searched', (SELECT count(DISTINCT canonical_topic) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'zero_result_searches', (SELECT count(*) FROM public.mi_search_logs WHERE created_at >= v_cur_start AND NOT had_results AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'total_views', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'prev_views', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_prev_start AND created_at < v_cur_start AND event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'total_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'contact_click' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'prev_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_prev_start AND created_at < v_cur_start AND event_type = 'contact_click' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'whatsapp_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'contact_click' AND metadata->>'channel' = 'whatsapp' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'phone_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'contact_click' AND metadata->>'channel' = 'phone' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'dm_contacts', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'contact_click' AND metadata->>'channel' = 'dm' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'total_bookmarks', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'bookmark' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'search_clicks_count', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'search_click' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'published_ads_count', (SELECT count(*) FROM public.mi_events WHERE created_at >= v_cur_start AND event_type = 'ad_publish' AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)),
      'unique_sessions', (
        SELECT count(DISTINCT s_hash) FROM (
          SELECT session_hash AS s_hash FROM public.mi_events WHERE created_at >= v_cur_start AND session_hash IS NOT NULL AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
          UNION
          SELECT session_hash AS s_hash FROM public.mi_search_logs WHERE created_at >= v_cur_start AND session_hash IS NOT NULL AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        ) u
      ),
      'active_ads_count', (SELECT count(*) FROM public.ad_subscription_orders WHERE status IN ('active','approved')),
      'active_merchants_count', (SELECT count(*) FROM public.businesses WHERE COALESCE(is_hidden, false) = false)
    ),
    'timeline', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.day) FROM (
        SELECT d::date AS day,
          (SELECT count(*) FROM public.mi_search_logs s WHERE (s.created_at AT TIME ZONE 'UTC')::date = d::date AND (p_section IS NULL OR s.section_slug = p_section) AND (p_governorate IS NULL OR s.governorate = p_governorate)) AS searches,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type IN ('business_view','listing_view','ad_view') AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS views,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type = 'contact_click' AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS contacts,
          (SELECT count(*) FROM public.mi_events e WHERE (e.created_at AT TIME ZONE 'UTC')::date = d::date AND e.event_type = 'bookmark' AND (p_section IS NULL OR e.section_slug = p_section) AND (p_governorate IS NULL OR e.governorate = p_governorate)) AS bookmarks
        FROM generate_series(v_cur_start::date, CURRENT_DATE, interval '1 day') AS d
      ) t
    ), '[]'::jsonb),
    'top_searches', COALESCE((
      SELECT jsonb_agg(row_to_json(ts)) FROM (
        SELECT canonical_topic AS topic, count(*)::int AS current_count,
          (SELECT count(*)::int FROM public.mi_search_logs p WHERE p.canonical_topic = s.canonical_topic AND p.created_at >= v_prev_start AND p.created_at < v_cur_start) AS prev_count,
          count(*) FILTER (WHERE NOT had_results)::int AS zero_results_count
        FROM public.mi_search_logs s
        WHERE created_at >= v_cur_start AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY canonical_topic ORDER BY current_count DESC LIMIT 25
      ) ts
    ), '[]'::jsonb),
    'zero_result_queries', COALESCE((
      SELECT jsonb_agg(row_to_json(zq)) FROM (
        SELECT canonical_topic AS topic, count(*)::int AS count, max(created_at) AS last_seen
        FROM public.mi_search_logs
        WHERE created_at >= v_cur_start AND NOT had_results AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY canonical_topic ORDER BY count DESC LIMIT 20
      ) zq
    ), '[]'::jsonb),
    'top_products', COALESCE((
      SELECT jsonb_agg(row_to_json(tp)) FROM (
        SELECT COALESCE(product_key, entity_id) AS item_name, max(section_slug) AS section_slug,
          count(*) FILTER (WHERE event_type IN ('listing_view','business_view','ad_view'))::int AS views_count,
          count(*) FILTER (WHERE event_type = 'bookmark')::int AS bookmarks_count,
          count(*) FILTER (WHERE event_type = 'contact_click')::int AS contacts_count
        FROM public.mi_events
        WHERE created_at >= v_cur_start AND COALESCE(product_key, entity_id) IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section) AND (p_governorate IS NULL OR governorate = p_governorate)
        GROUP BY COALESCE(product_key, entity_id)
        ORDER BY (count(*) FILTER (WHERE event_type = 'contact_click') * 3 + count(*) FILTER (WHERE event_type = 'bookmark') * 2 + count(*)) DESC LIMIT 25
      ) tp
    ), '[]'::jsonb),
    'price_stats', COALESCE((
      WITH distinct_listing_prices AS (
        SELECT DISTINCT ON (
          COALESCE(section_slug, 'عام'),
          COALESCE(product_key, 'سلعة/خدمة'),
          currency,
          COALESCE(entity_id, id::text)
        )
          COALESCE(section_slug, 'عام') AS section_slug,
          COALESCE(product_key, 'سلعة/خدمة') AS item_name,
          currency,
          price_amount,
          created_at
        FROM public.mi_events
        WHERE created_at >= v_cur_start
          AND price_amount IS NOT NULL
          AND price_amount > 0
          AND currency IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section)
          AND (p_governorate IS NULL OR governorate = p_governorate)
        ORDER BY
          COALESCE(section_slug, 'عام'),
          COALESCE(product_key, 'سلعة/خدمة'),
          currency,
          COALESCE(entity_id, id::text),
          created_at DESC
      )
      SELECT jsonb_agg(row_to_json(ps)) FROM (
        SELECT
          section_slug,
          item_name,
          currency,
          round(avg(price_amount), 2) AS avg_declared_price,
          min(price_amount) AS min_declared_price,
          max(price_amount) AS max_declared_price,
          count(*)::int AS observations_count,
          max(created_at) AS last_updated
        FROM distinct_listing_prices
        GROUP BY section_slug, item_name, currency
        ORDER BY observations_count DESC, last_updated DESC
        LIMIT 30
      ) ps
    ), '[]'::jsonb),
    'governorates', COALESCE((
      WITH ev_g AS (
        SELECT governorate,
          count(DISTINCT session_hash)::int AS uniq_s,
          count(*) FILTER (WHERE event_type IN ('business_view','listing_view','ad_view'))::int AS views,
          count(*) FILTER (WHERE event_type = 'contact_click')::int AS contacts
        FROM public.mi_events
        WHERE created_at >= v_cur_start AND governorate IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section)
        GROUP BY governorate
      ),
      sr_g AS (
        SELECT governorate,
          count(DISTINCT session_hash)::int AS uniq_s,
          count(*)::int AS searches
        FROM public.mi_search_logs
        WHERE created_at >= v_cur_start AND governorate IS NOT NULL
          AND (p_section IS NULL OR section_slug = p_section)
        GROUP BY governorate
      ),
      gov_merged AS (
        SELECT COALESCE(ev_g.governorate, sr_g.governorate) AS governorate,
          GREATEST(COALESCE(ev_g.uniq_s, 0), COALESCE(sr_g.uniq_s, 0)) AS uniq_sessions,
          COALESCE(sr_g.searches, 0) AS searches,
          COALESCE(ev_g.views, 0) AS views,
          COALESCE(ev_g.contacts, 0) AS contacts
        FROM ev_g FULL OUTER JOIN sr_g ON ev_g.governorate = sr_g.governorate
      )
      SELECT jsonb_agg(row_to_json(gv)) FROM (
        SELECT g.governorate,
          (g.uniq_sessions < 3) AS privacy_suppressed,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.searches END AS searches,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.views END AS views,
          CASE WHEN g.uniq_sessions < 3 THEN NULL ELSE g.contacts END AS contacts,
          (SELECT count(*)::int FROM public.businesses b WHERE COALESCE(b.is_hidden, false) = false AND b.city ILIKE '%' || g.governorate || '%') AS active_merchants
        FROM gov_merged g
        ORDER BY g.searches + g.views DESC
      ) gv
    ), '[]'::jsonb)
  ) INTO v_res;

  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.mi_get_metric_details(
  p_metric text,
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
  v_cur_start timestamptz := now() - make_interval(days => v_days);
  v_rows jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.has_permission('intelligence.view') THEN
    RAISE EXCEPTION 'غير مصرح بعرض التفاصيل التحليلية';
  END IF;

  IF p_metric IN ('searches', 'unique_products') THEN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rows FROM (
      SELECT
        canonical_topic AS label,
        COALESCE(section_slug, 'all') AS section_slug,
        source,
        count(*)::int AS total_count,
        count(*) FILTER (WHERE NOT had_results)::int AS zero_count,
        max(created_at) AS last_at
      FROM public.mi_search_logs
      WHERE created_at >= v_cur_start
        AND (p_section IS NULL OR section_slug = p_section)
        AND (p_governorate IS NULL OR governorate = p_governorate)
      GROUP BY canonical_topic, COALESCE(section_slug, 'all'), source
      ORDER BY total_count DESC
      LIMIT 30
    ) r;
  ELSIF p_metric = 'zero_results' THEN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rows FROM (
      SELECT
        canonical_topic AS label,
        COALESCE(section_slug, 'all') AS section_slug,
        source,
        count(*)::int AS total_count,
        max(created_at) AS last_at
      FROM public.mi_search_logs
      WHERE created_at >= v_cur_start AND NOT had_results
        AND (p_section IS NULL OR section_slug = p_section)
        AND (p_governorate IS NULL OR governorate = p_governorate)
      GROUP BY canonical_topic, COALESCE(section_slug, 'all'), source
      ORDER BY total_count DESC
      LIMIT 30
    ) r;
  ELSIF p_metric IN ('views', 'contacts', 'bookmarks') THEN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rows FROM (
      SELECT
        COALESCE(product_key, entity_id, 'عنصر') AS label,
        COALESCE(section_slug, 'عام') AS section_slug,
        COALESCE(metadata->>'channel', event_type) AS channel,
        count(*)::int AS total_count,
        max(created_at) AS last_at
      FROM public.mi_events
      WHERE created_at >= v_cur_start
        AND (
          (p_metric = 'views' AND event_type IN ('business_view','listing_view','ad_view')) OR
          (p_metric = 'contacts' AND event_type = 'contact_click') OR
          (p_metric = 'bookmarks' AND event_type = 'bookmark')
        )
        AND (p_section IS NULL OR section_slug = p_section)
        AND (p_governorate IS NULL OR governorate = p_governorate)
      GROUP BY COALESCE(product_key, entity_id, 'عنصر'), COALESCE(section_slug, 'عام'), COALESCE(metadata->>'channel', event_type)
      ORDER BY total_count DESC
      LIMIT 30
    ) r;
  ELSIF p_metric = 'active_ads' THEN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rows FROM (
      SELECT
        package_name_snapshot AS label,
        section_id AS section_slug,
        ad_type AS channel,
        count(*)::int AS total_count,
        max(created_at) AS last_at
      FROM public.ad_subscription_orders
      WHERE status IN ('active','approved')
        AND (p_section IS NULL OR section_id = p_section)
      GROUP BY package_name_snapshot, section_id, ad_type
      ORDER BY total_count DESC
      LIMIT 30
    ) r;
  ELSIF p_metric = 'active_merchants' THEN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_rows FROM (
      SELECT
        COALESCE(city, 'غير محدد') AS label,
        COALESCE(sub_category, 'عام') AS section_slug,
        count(*)::int AS total_count,
        max(created_at) AS last_at
      FROM public.businesses
      WHERE COALESCE(is_hidden, false) = false
        AND (p_governorate IS NULL OR city ILIKE '%' || p_governorate || '%')
      GROUP BY COALESCE(city, 'غير محدد'), COALESCE(sub_category, 'عام')
      ORDER BY total_count DESC
      LIMIT 30
    ) r;
  END IF;

  RETURN jsonb_build_object(
    'metric', p_metric,
    'period_days', v_days,
    'section', COALESCE(p_section, 'all'),
    'governorate', COALESCE(p_governorate, 'all'),
    'rows', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mi_get_metric_details(text,integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_get_metric_details(text,integer,text,text) TO authenticated;
