-- Migration 1: Commercial Reports Schema, Security, Storage & Dashboard Sync
ALTER TABLE public.mi_external_sources
  ADD COLUMN IF NOT EXISTS connection_status text NOT NULL DEFAULT 'manual_import',
  ADD COLUMN IF NOT EXISTS data_status text NOT NULL DEFAULT 'unavailable',
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS period_covered text,
  ADD COLUMN IF NOT EXISTS last_success_at timestamptz;

UPDATE public.mi_external_sources
SET
  source_url = COALESCE(source_url, 'https://trends.google.com/trends/?geo=YE'),
  connection_status = COALESCE(NULLIF(connection_status, ''), 'manual_import'),
  data_status = CASE WHEN EXISTS (SELECT 1 FROM public.mi_external_trends t WHERE t.source_id = mi_external_sources.id) THEN 'actual' ELSE 'unavailable' END,
  period_covered = COALESCE(period_covered, '30d (YE)')
WHERE code = 'google_trends';

UPDATE public.mi_external_sources
SET
  connection_status = COALESCE(NULLIF(connection_status, ''), 'manual_import'),
  data_status = CASE WHEN EXISTS (SELECT 1 FROM public.mi_external_trends t WHERE t.source_id = mi_external_sources.id) THEN 'actual' ELSE 'unavailable' END
WHERE code IN ('official_economic', 'merchant_consented');

CREATE OR REPLACE FUNCTION public.has_permission(p_permission text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_role text; v_status text; v_blocked boolean;
  v_has_analyst boolean := false; v_has_sales boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  SELECT role, lower(COALESCE(status, '')), COALESCE(is_blocked, false)
  INTO v_role, v_status, v_blocked FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_status <> 'active' OR v_blocked THEN RETURN false; END IF;

  IF v_role = 'super_admin' THEN RETURN true;
  ELSIF v_role = 'admin' THEN
    IF p_permission = ANY (ARRAY[
      'users.view','users.edit','facilities.view','facilities.create',
      'facilities.edit','facilities.delete','ads.view','ads.create',
      'ads.edit','payments.view','payments.manage','settings.view',
      'intelligence.view','intelligence.export','intelligence.sales'
    ]) THEN RETURN true; END IF;
  ELSIF v_role = 'staff' AND p_permission = ANY (ARRAY['users.view','facilities.view','facilities.edit','ads.view']) THEN RETURN true;
  ELSIF v_role = 'owner' AND p_permission = ANY (ARRAY['facilities.view','facilities.edit','ads.view','ads.create']) THEN RETURN true;
  ELSIF v_role = 'visitor' AND p_permission = 'facilities.view' THEN RETURN true;
  END IF;

  SELECT
    EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'market_analyst'),
    EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'sales_rep')
  INTO v_has_analyst, v_has_sales;

  IF v_has_analyst AND p_permission = ANY (ARRAY['intelligence.view','intelligence.export']) THEN RETURN true; END IF;
  IF v_has_sales AND p_permission = ANY (ARRAY['intelligence.sales','intelligence.reports.read']) THEN RETURN true; END IF;
  RETURN false;
END;
$function$;

CREATE TABLE IF NOT EXISTS public.mi_commercial_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  company_name text,
  client_type text NOT NULL DEFAULT 'importer' CHECK (client_type IN ('importer','wholesaler','retailer','distributor','company','investor','brand_owner','other')),
  city text,
  contact_note text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mi_commercial_clients ENABLE ROW LEVEL SECURITY;

CREATE SEQUENCE IF NOT EXISTS public.mi_report_number_seq START 1001;

ALTER TABLE public.mi_reports
  ADD COLUMN IF NOT EXISTS report_number text,
  ADD COLUMN IF NOT EXISTS classification text NOT NULL DEFAULT 'commercial',
  ADD COLUMN IF NOT EXISTS report_tier text NOT NULL DEFAULT 'comprehensive',
  ADD COLUMN IF NOT EXISTS product_keys text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS governorates text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS currencies text[] NOT NULL DEFAULT ARRAY['YER','USD','SAR']::text[],
  ADD COLUMN IF NOT EXISTS comparison_mode text NOT NULL DEFAULT 'previous_period',
  ADD COLUMN IF NOT EXISTS detail_level text NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS analysis_type text NOT NULL DEFAULT 'full',
  ADD COLUMN IF NOT EXISTS readiness_status text NOT NULL DEFAULT 'needs_more_data',
  ADD COLUMN IF NOT EXISTS data_quality_score integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sample_stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.mi_commercial_clients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS client_name text,
  ADD COLUMN IF NOT EXISTS client_company text,
  ADD COLUMN IF NOT EXISTS sale_price numeric(12,2),
  ADD COLUMN IF NOT EXISTS sale_currency text DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'not_for_sale',
  ADD COLUMN IF NOT EXISTS workflow_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS current_version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS pdf_storage_path text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE public.mi_reports
SET report_number = 'YR-MI-' || to_char(COALESCE(created_at, now()), 'YYYY') || '-' || lpad(nextval('public.mi_report_number_seq')::text, 4, '0')
WHERE report_number IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mi_reports_number ON public.mi_reports(report_number) WHERE report_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mi_reports_workflow ON public.mi_reports(workflow_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mi_report_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.mi_reports(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  report_number text NOT NULL,
  title text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  readiness_status text NOT NULL,
  data_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  report_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_notes text,
  change_summary text,
  pdf_storage_path text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_mi_report_versions_report ON public.mi_report_versions(report_id, version_number DESC);
ALTER TABLE public.mi_report_versions ENABLE ROW LEVEL SECURITY;

INSERT INTO public.mi_report_versions (
  report_id, version_number, report_number, title, period_start, period_end,
  readiness_status, data_sources, report_payload, change_summary, created_by, created_at
)
SELECT r.id, 1, r.report_number, r.title, r.period_start, r.period_end,
  r.readiness_status, r.data_sources, COALESCE(r.summary, '{}'::jsonb),
  'نسخة مرجعية مبدئية قبل الترقية', r.created_by, r.created_at
FROM public.mi_reports r
WHERE NOT EXISTS (SELECT 1 FROM public.mi_report_versions v WHERE v.report_id = r.id);

DROP POLICY IF EXISTS "mi_aliases_admin_all" ON public.mi_keyword_aliases;
DROP POLICY IF EXISTS "mi_aliases_select" ON public.mi_keyword_aliases;
DROP POLICY IF EXISTS "mi_aliases_manage" ON public.mi_keyword_aliases;
CREATE POLICY "mi_aliases_select" ON public.mi_keyword_aliases FOR SELECT USING (public.has_permission('intelligence.view'));
CREATE POLICY "mi_aliases_manage" ON public.mi_keyword_aliases FOR ALL USING (public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_ext_sources_admin_all" ON public.mi_external_sources;
DROP POLICY IF EXISTS "mi_ext_sources_select" ON public.mi_external_sources;
DROP POLICY IF EXISTS "mi_ext_sources_manage" ON public.mi_external_sources;
CREATE POLICY "mi_ext_sources_select" ON public.mi_external_sources FOR SELECT USING (public.has_permission('intelligence.view'));
CREATE POLICY "mi_ext_sources_manage" ON public.mi_external_sources FOR ALL USING (public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_ext_trends_admin_all" ON public.mi_external_trends;
DROP POLICY IF EXISTS "mi_ext_trends_select" ON public.mi_external_trends;
DROP POLICY IF EXISTS "mi_ext_trends_manage" ON public.mi_external_trends;
CREATE POLICY "mi_ext_trends_select" ON public.mi_external_trends FOR SELECT USING (public.has_permission('intelligence.view'));
CREATE POLICY "mi_ext_trends_manage" ON public.mi_external_trends FOR ALL USING (public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_reports_admin_all" ON public.mi_reports;
DROP POLICY IF EXISTS "mi_reports_select" ON public.mi_reports;
DROP POLICY IF EXISTS "mi_reports_insert" ON public.mi_reports;
DROP POLICY IF EXISTS "mi_reports_update" ON public.mi_reports;
DROP POLICY IF EXISTS "mi_reports_delete" ON public.mi_reports;
CREATE POLICY "mi_reports_select" ON public.mi_reports FOR SELECT USING (
  public.has_permission('intelligence.view') OR public.has_permission('intelligence.export')
  OR (public.has_permission('intelligence.sales') AND workflow_status IN ('ready','issued','sold'))
);
CREATE POLICY "mi_reports_insert" ON public.mi_reports FOR INSERT WITH CHECK (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage'));
CREATE POLICY "mi_reports_update" ON public.mi_reports FOR UPDATE
  USING (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage') OR public.has_permission('intelligence.sales'))
  WITH CHECK (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage') OR public.has_permission('intelligence.sales'));
CREATE POLICY "mi_reports_delete" ON public.mi_reports FOR DELETE USING (public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_report_versions_select" ON public.mi_report_versions;
DROP POLICY IF EXISTS "mi_report_versions_insert" ON public.mi_report_versions;
DROP POLICY IF EXISTS "mi_report_versions_update" ON public.mi_report_versions;
CREATE POLICY "mi_report_versions_select" ON public.mi_report_versions FOR SELECT USING (public.has_permission('intelligence.view') OR public.has_permission('intelligence.export') OR public.has_permission('intelligence.sales'));
CREATE POLICY "mi_report_versions_insert" ON public.mi_report_versions FOR INSERT WITH CHECK (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage'));
CREATE POLICY "mi_report_versions_update" ON public.mi_report_versions FOR UPDATE USING (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage')) WITH CHECK (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage'));

DROP POLICY IF EXISTS "mi_clients_select" ON public.mi_commercial_clients;
DROP POLICY IF EXISTS "mi_clients_manage" ON public.mi_commercial_clients;
CREATE POLICY "mi_clients_select" ON public.mi_commercial_clients FOR SELECT USING (public.has_permission('intelligence.manage') OR public.has_permission('intelligence.sales'));
CREATE POLICY "mi_clients_manage" ON public.mi_commercial_clients FOR ALL USING (public.has_permission('intelligence.manage') OR public.has_permission('intelligence.sales')) WITH CHECK (public.has_permission('intelligence.manage') OR public.has_permission('intelligence.sales'));

INSERT INTO storage.buckets (id, name, public) VALUES ('mi-commercial-reports', 'mi-commercial-reports', false) ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  DROP POLICY IF EXISTS "mi_pdf_bucket_read" ON storage.objects;
  DROP POLICY IF EXISTS "mi_pdf_bucket_write" ON storage.objects;
  DROP POLICY IF EXISTS "mi_pdf_bucket_update" ON storage.objects;
  DROP POLICY IF EXISTS "mi_pdf_bucket_delete" ON storage.objects;
  CREATE POLICY "mi_pdf_bucket_read" ON storage.objects FOR SELECT USING (bucket_id = 'mi-commercial-reports' AND (public.has_permission('intelligence.view') OR public.has_permission('intelligence.export') OR public.has_permission('intelligence.sales')));
  CREATE POLICY "mi_pdf_bucket_write" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'mi-commercial-reports' AND (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage')));
  CREATE POLICY "mi_pdf_bucket_update" ON storage.objects FOR UPDATE USING (bucket_id = 'mi-commercial-reports' AND (public.has_permission('intelligence.export') OR public.has_permission('intelligence.manage')));
  CREATE POLICY "mi_pdf_bucket_delete" ON storage.objects FOR DELETE USING (bucket_id = 'mi-commercial-reports' AND public.has_permission('intelligence.manage'));
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Configure mi-commercial-reports bucket policies manually if needed.';
END $$;

CREATE OR REPLACE FUNCTION public.mi_get_filter_catalog()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_products jsonb; v_govs jsonb;
BEGIN
  IF NOT (public.has_permission('intelligence.view') OR public.has_permission('intelligence.export')) THEN
    RAISE EXCEPTION 'غير مصرح بعرض كتالوج ذكاء السوق';
  END IF;
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_products FROM (
    SELECT label, section_slug, sum(cnt)::int AS occurrences FROM (
      SELECT canonical_topic AS label, COALESCE(section_slug, 'all') AS section_slug, count(*)::int AS cnt FROM public.mi_search_logs WHERE canonical_topic IS NOT NULL AND length(trim(canonical_topic)) >= 2 GROUP BY canonical_topic, COALESCE(section_slug, 'all')
      UNION ALL SELECT product_key AS label, COALESCE(section_slug, 'all') AS section_slug, count(*)::int AS cnt FROM public.mi_events WHERE product_key IS NOT NULL AND length(trim(product_key)) >= 2 GROUP BY product_key, COALESCE(section_slug, 'all')
      UNION ALL SELECT title AS label, section_id AS section_slug, count(*)::int AS cnt FROM public.community_tab_listings WHERE COALESCE(is_hidden, false) = false AND status = 'active' AND length(trim(title)) >= 2 GROUP BY title, section_id
      UNION ALL SELECT COALESCE(NULLIF(property_type, ''), title) AS label, 'properties' AS section_slug, count(*)::int AS cnt FROM public.properties WHERE COALESCE(is_hidden, false) = false AND status = 'ACTIVE' GROUP BY COALESCE(NULLIF(property_type, ''), title)
      UNION ALL SELECT COALESCE(NULLIF(category, ''), title) AS label, 'auctions' AS section_slug, count(*)::int AS cnt FROM public.auctions WHERE COALESCE(is_hidden, false) = false GROUP BY COALESCE(NULLIF(category, ''), title)
    ) raw_topics GROUP BY label, section_slug ORDER BY occurrences DESC, label ASC LIMIT 120
  ) t;
  SELECT COALESCE(jsonb_agg(DISTINCT g ORDER BY g), '[]'::jsonb) INTO v_govs FROM (
    SELECT governorate AS g FROM public.mi_events WHERE governorate IS NOT NULL AND trim(governorate) <> ''
    UNION SELECT governorate AS g FROM public.mi_search_logs WHERE governorate IS NOT NULL AND trim(governorate) <> ''
    UNION SELECT COALESCE(NULLIF(governorate, ''), name) AS g FROM public.cities WHERE COALESCE(NULLIF(governorate, ''), name) IS NOT NULL
    UNION SELECT city AS g FROM public.businesses WHERE COALESCE(is_hidden, false) = false AND city IS NOT NULL AND trim(city) <> ''
  ) all_g;
  RETURN jsonb_build_object('products', v_products, 'governorates', v_govs);
END;
$$;

REVOKE ALL ON FUNCTION public.mi_get_filter_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mi_get_filter_catalog() TO authenticated;
NOTIFY pgrst, 'reload schema';
