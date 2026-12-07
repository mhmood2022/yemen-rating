-- Yemen Rating Market Intelligence System (Phase 2: Core Schema & Security)

CREATE TABLE IF NOT EXISTS public.mi_keyword_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alias_normalized text NOT NULL UNIQUE,
  canonical_topic text NOT NULL,
  section_slug text,
  local_term_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mi_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN (
    'search','search_click','listing_view','business_view','ad_view',
    'bookmark','contact_click','ad_publish','price_update','order_intent'
  )),
  section_slug text,
  category_slug text,
  entity_type text,
  entity_id text,
  product_key text,
  governorate text,
  price_amount numeric(15,2),
  currency text CHECK (currency IN ('YER','USD','SAR') OR currency IS NULL),
  source text NOT NULL DEFAULT 'web',
  session_hash text,
  dedup_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mi_events_created ON public.mi_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_events_type_created ON public.mi_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_events_section_created ON public.mi_events(section_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_events_gov_created ON public.mi_events(governorate, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_events_session_created ON public.mi_events(session_hash, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mi_events_dedup ON public.mi_events(dedup_key) WHERE dedup_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.mi_search_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_query text NOT NULL,
  normalized_query text NOT NULL,
  canonical_topic text NOT NULL,
  section_slug text,
  category_slug text,
  governorate text,
  results_count integer NOT NULL DEFAULT 0,
  had_results boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'search_page',
  session_hash text,
  dedup_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mi_search_created ON public.mi_search_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_search_topic ON public.mi_search_logs(canonical_topic, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_search_zero ON public.mi_search_logs(had_results, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mi_search_gov ON public.mi_search_logs(governorate, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mi_search_dedup ON public.mi_search_logs(dedup_key) WHERE dedup_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.mi_daily_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date date NOT NULL,
  section_slug text NOT NULL DEFAULT 'all',
  governorate text NOT NULL DEFAULT 'all',
  searches_count integer NOT NULL DEFAULT 0,
  zero_result_searches integer NOT NULL DEFAULT 0,
  views_count integer NOT NULL DEFAULT 0,
  bookmarks_count integer NOT NULL DEFAULT 0,
  contacts_count integer NOT NULL DEFAULT 0,
  new_listings_count integer NOT NULL DEFAULT 0,
  price_updates_count integer NOT NULL DEFAULT 0,
  unique_sessions_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(metric_date, section_slug, governorate)
);

CREATE TABLE IF NOT EXISTS public.mi_external_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  provider_type text NOT NULL CHECK (provider_type IN ('google_trends','official_economic','trade_reference','merchant_consented')),
  collection_method text NOT NULL,
  official_terms_note text,
  is_active boolean NOT NULL DEFAULT false,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mi_external_trends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.mi_external_sources(id) ON DELETE CASCADE,
  keyword text NOT NULL,
  region_code text NOT NULL DEFAULT 'YE',
  timeframe text NOT NULL DEFAULT '30d',
  interest_index numeric(10,2),
  price_value numeric(15,2),
  currency text,
  unit text,
  period_date date NOT NULL DEFAULT CURRENT_DATE,
  raw_notes text,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mi_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  report_type text NOT NULL CHECK (report_type IN (
    'daily','weekly','monthly','yearly','sector','governorate',
    'pricing','supply_demand','search_trends','opportunities'
  )),
  period_start date NOT NULL,
  period_end date NOT NULL,
  section_slug text,
  governorate text,
  data_collection_started_at timestamptz,
  data_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mi_commercial_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  price_yer numeric(15,2) NOT NULL DEFAULT 0,
  price_usd numeric(15,2) NOT NULL DEFAULT 0,
  duration_days integer NOT NULL DEFAULT 30,
  allowed_report_types text[] NOT NULL DEFAULT '{}',
  max_exports_per_month integer NOT NULL DEFAULT 10,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mi_commercial_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid,
  subscriber_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.mi_commercial_plans(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','expired','cancelled')),
  payment_reference text,
  amount_paid numeric(15,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'YER',
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mi_keyword_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_search_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_external_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_external_trends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_commercial_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mi_commercial_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_permission(p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_role text; v_status text; v_blocked boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  SELECT role, lower(COALESCE(status, '')), COALESCE(is_blocked, false)
  INTO v_role, v_status, v_blocked FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_status <> 'active' OR v_blocked THEN RETURN false; END IF;
  IF v_role = 'super_admin' THEN RETURN true;
  ELSIF v_role = 'admin' THEN
    RETURN p_permission = ANY (ARRAY[
      'users.view','users.edit','facilities.view','facilities.create',
      'facilities.edit','facilities.delete','ads.view','ads.create',
      'ads.edit','payments.view','payments.manage','settings.view',
      'intelligence.view','intelligence.export'
    ]);
  ELSIF v_role = 'staff' THEN
    RETURN p_permission = ANY (ARRAY['users.view','facilities.view','facilities.edit','ads.view']);
  ELSIF v_role = 'owner' THEN
    RETURN p_permission = ANY (ARRAY['facilities.view','facilities.edit','ads.view','ads.create']);
  ELSIF v_role = 'visitor' THEN
    RETURN p_permission = 'facilities.view';
  END IF;
  RETURN false;
END;
$$;

DROP POLICY IF EXISTS "mi_events_admin_read" ON public.mi_events;
CREATE POLICY "mi_events_admin_read" ON public.mi_events FOR SELECT USING (public.has_permission('intelligence.view'));

DROP POLICY IF EXISTS "mi_search_admin_read" ON public.mi_search_logs;
CREATE POLICY "mi_search_admin_read" ON public.mi_search_logs FOR SELECT USING (public.has_permission('intelligence.view'));

DROP POLICY IF EXISTS "mi_daily_admin_read" ON public.mi_daily_metrics;
CREATE POLICY "mi_daily_admin_read" ON public.mi_daily_metrics FOR SELECT USING (public.has_permission('intelligence.view'));

DROP POLICY IF EXISTS "mi_aliases_admin_all" ON public.mi_keyword_aliases;
CREATE POLICY "mi_aliases_admin_all" ON public.mi_keyword_aliases FOR ALL
  USING (public.has_permission('intelligence.view')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_ext_sources_admin_all" ON public.mi_external_sources;
CREATE POLICY "mi_ext_sources_admin_all" ON public.mi_external_sources FOR ALL
  USING (public.has_permission('intelligence.view')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_ext_trends_admin_all" ON public.mi_external_trends;
CREATE POLICY "mi_ext_trends_admin_all" ON public.mi_external_trends FOR ALL
  USING (public.has_permission('intelligence.view')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_reports_admin_all" ON public.mi_reports;
CREATE POLICY "mi_reports_admin_all" ON public.mi_reports FOR ALL
  USING (public.has_permission('intelligence.view')) WITH CHECK (public.has_permission('intelligence.export'));

DROP POLICY IF EXISTS "mi_plans_read" ON public.mi_commercial_plans;
CREATE POLICY "mi_plans_read" ON public.mi_commercial_plans FOR SELECT
  USING (is_active = true OR public.has_permission('intelligence.view'));

DROP POLICY IF EXISTS "mi_plans_manage" ON public.mi_commercial_plans;
CREATE POLICY "mi_plans_manage" ON public.mi_commercial_plans FOR ALL
  USING (public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_subs_read" ON public.mi_commercial_subscriptions;
CREATE POLICY "mi_subs_read" ON public.mi_commercial_subscriptions FOR SELECT
  USING (auth.uid() = subscriber_user_id OR public.has_permission('intelligence.view'));

DROP POLICY IF EXISTS "mi_subs_manage" ON public.mi_commercial_subscriptions;
CREATE POLICY "mi_subs_manage" ON public.mi_commercial_subscriptions FOR ALL
  USING (public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.manage'));

CREATE OR REPLACE FUNCTION public.mi_normalize_arabic(p_text text)
RETURNS text LANGUAGE sql IMMUTABLE
AS $$
  SELECT trim(regexp_replace(
    replace(replace(replace(replace(replace(
      regexp_replace(lower(COALESCE(p_text, '')), '[\u064B-\u065F\u0670]', '', 'g'),
      'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ى', 'ي'), 'ة', 'ه'),
    '\s+', ' ', 'g'
  ));
$$;

CREATE OR REPLACE FUNCTION public.mi_track_event(
  p_event_type text,
  p_section_slug text DEFAULT NULL,
  p_category_slug text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_entity_id text DEFAULT NULL,
  p_product_key text DEFAULT NULL,
  p_governorate text DEFAULT NULL,
  p_price_amount numeric DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_source text DEFAULT 'web',
  p_session_hash text DEFAULT NULL,
  p_dedup_key text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_recent_count integer := 0;
  v_clean_meta jsonb;
BEGIN
  IF p_event_type NOT IN (
    'search','search_click','listing_view','business_view','ad_view',
    'bookmark','contact_click','ad_publish','price_update','order_intent'
  ) THEN
    RETURN false;
  END IF;

  IF p_session_hash IS NOT NULL AND length(p_session_hash) > 0 THEN
    SELECT count(*) INTO v_recent_count
    FROM public.mi_events
    WHERE session_hash = left(p_session_hash, 64) AND created_at > now() - interval '10 minutes';
    IF v_recent_count >= 120 THEN RETURN false; END IF;
  END IF;

  v_clean_meta := COALESCE(p_metadata, '{}'::jsonb)
    - 'phone' - 'mobile' - 'whatsapp' - 'email' - 'password' - 'token' - 'message' - 'chat';

  INSERT INTO public.mi_events (
    event_type, section_slug, category_slug, entity_type, entity_id,
    product_key, governorate, price_amount, currency, source, session_hash, dedup_key, metadata
  ) VALUES (
    p_event_type,
    NULLIF(left(trim(COALESCE(p_section_slug, '')), 80), ''),
    NULLIF(left(trim(COALESCE(p_category_slug, '')), 80), ''),
    NULLIF(left(trim(COALESCE(p_entity_type, '')), 40), ''),
    NULLIF(left(trim(COALESCE(p_entity_id, '')), 120), ''),
    NULLIF(left(trim(COALESCE(p_product_key, '')), 160), ''),
    NULLIF(left(trim(COALESCE(p_governorate, '')), 60), ''),
    CASE WHEN p_price_amount IS NOT NULL AND p_price_amount > 0 THEN p_price_amount ELSE NULL END,
    CASE WHEN upper(COALESCE(p_currency, '')) IN ('YER','USD','SAR') THEN upper(p_currency) ELSE NULL END,
    COALESCE(NULLIF(left(trim(COALESCE(p_source, '')), 40), ''), 'web'),
    NULLIF(left(trim(COALESCE(p_session_hash, '')), 64), ''),
    NULLIF(left(trim(COALESCE(p_dedup_key, '')), 160), ''),
    v_clean_meta
  )
  ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.mi_track_search(
  p_raw_query text,
  p_section_slug text DEFAULT NULL,
  p_category_slug text DEFAULT NULL,
  p_governorate text DEFAULT NULL,
  p_results_count integer DEFAULT 0,
  p_source text DEFAULT 'search_page',
  p_session_hash text DEFAULT NULL,
  p_dedup_key text DEFAULT NULL
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_raw text := left(trim(COALESCE(p_raw_query, '')), 160);
  v_norm text;
  v_topic text;
  v_recent_count integer := 0;
BEGIN
  IF length(v_raw) < 2 THEN RETURN false; END IF;
  IF v_raw ~ '(\d{7,}|@)' THEN RETURN false; END IF;

  IF p_session_hash IS NOT NULL AND length(p_session_hash) > 0 THEN
    SELECT count(*) INTO v_recent_count
    FROM public.mi_search_logs
    WHERE session_hash = left(p_session_hash, 64) AND created_at > now() - interval '10 minutes';
    IF v_recent_count >= 80 THEN RETURN false; END IF;
  END IF;

  v_norm := public.mi_normalize_arabic(v_raw);
  SELECT canonical_topic INTO v_topic FROM public.mi_keyword_aliases WHERE alias_normalized = v_norm LIMIT 1;
  IF v_topic IS NULL THEN v_topic := v_norm; END IF;

  INSERT INTO public.mi_search_logs (
    raw_query, normalized_query, canonical_topic, section_slug, category_slug,
    governorate, results_count, had_results, source, session_hash, dedup_key
  ) VALUES (
    v_raw, v_norm, v_topic,
    NULLIF(left(trim(COALESCE(p_section_slug, '')), 80), ''),
    NULLIF(left(trim(COALESCE(p_category_slug, '')), 80), ''),
    NULLIF(left(trim(COALESCE(p_governorate, '')), 60), ''),
    GREATEST(0, COALESCE(p_results_count, 0)),
    COALESCE(p_results_count, 0) > 0,
    COALESCE(NULLIF(left(trim(COALESCE(p_source, '')), 40), ''), 'search_page'),
    NULLIF(left(trim(COALESCE(p_session_hash, '')), 64), ''),
    NULLIF(left(trim(COALESCE(p_dedup_key, '')), 160), '')
  )
  ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.mi_track_event(text,text,text,text,text,text,text,numeric,text,text,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_track_event(text,text,text,text,text,text,text,numeric,text,text,text,text,jsonb) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.mi_track_search(text,text,text,text,integer,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_track_search(text,text,text,text,integer,text,text,text) TO anon, authenticated;

INSERT INTO public.mi_keyword_aliases (alias_normalized, canonical_topic, section_slug, local_term_note) VALUES
  ('ايفون', 'آيفون', 'phones', 'توحيد همزة آيفون'),
  ('iphone', 'آيفون', 'phones', 'مطابقة البحث الإنجليزي لآيفون'),
  ('سامسونج', 'سامسونج', 'phones', 'توحيد سامسونج'),
  ('جالكسي', 'سامسونج', 'phones', 'مصطلح السوق اليمني لجالكسي'),
  ('شاحن', 'شواحن', 'phones', 'توحيد المفرد والجمع'),
  ('شاحن اصلي', 'شواحن', 'phones', 'توحيد مصطلح شاحن أصلي'),
  ('طاقه شمسيه', 'طاقة شمسية', 'energy', 'توحيد الطاقة الشمسية'),
  ('الواح شمسيه', 'طاقة شمسية', 'energy', 'مرادف منظومة شمسية'),
  ('شقه', 'شقق', 'real-estate', 'توحيد مفرد وجمع شقق'),
  ('ارض', 'أراضي', 'real-estate', 'توحيد مفرد وجمع أراضي')
ON CONFLICT (alias_normalized) DO NOTHING;

INSERT INTO public.mi_external_sources (code, name, provider_type, collection_method, official_terms_note, is_active) VALUES
  ('google_trends', 'Google Trends (اتجاهات البحث العامة)', 'google_trends', 'استيراد يدوي/مجدول موثق (لا يوجد API عام مجاني غير مقيد)', 'يُستخدم كمؤشر عام منفصل فقط وفق شروط Google بدون خلط مع بيانات المنصة', false),
  ('official_economic', 'البيانات والإحصاءات الاقتصادية الرسمية', 'official_economic', 'رفع أو ربط رسمي موثق بالمصدر والتاريخ', 'بيانات رسمية منفصلة عن أسعار المنصة المعلنة', false),
  ('merchant_consented', 'بيانات التجار المقدمة بموافقتهم', 'merchant_consented', 'إدخال طوعي بموافقة التاجر', 'تُعرض مجمعة فقط دون كشف هوية التاجر أو بياناته الخاصة', false)
ON CONFLICT (code) DO NOTHING;
