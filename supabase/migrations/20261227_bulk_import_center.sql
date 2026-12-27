-- ============================================================================
-- Yemen Rating - Bulk Import Center (Admin Only, Safe & Additive)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.bulk_import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_type TEXT NOT NULL CHECK (import_type IN ('businesses', 'products', 'directories', 'unified')),
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  ready_count INTEGER NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  invalid_count INTEGER NOT NULL DEFAULT 0,
  processed_rows INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  batch_size INTEGER NOT NULL DEFAULT 25,
  last_batch_index INTEGER NOT NULL DEFAULT 0,
  column_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  options JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.bulk_import_job_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.bulk_import_jobs(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  validation_status TEXT NOT NULL CHECK (validation_status IN ('ready', 'needs_review', 'duplicate', 'invalid')),
  execution_status TEXT NOT NULL DEFAULT 'pending' CHECK (execution_status IN ('pending', 'imported', 'skipped', 'failed')),
  raw_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  normalized_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_entity_id UUID,
  error_message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (job_id, row_index)
);

CREATE INDEX IF NOT EXISTS idx_bulk_import_jobs_created
  ON public.bulk_import_jobs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bulk_import_rows_resume
  ON public.bulk_import_job_rows (job_id, execution_status, row_index);

ALTER TABLE public.bulk_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulk_import_job_rows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bulk_import_jobs_admin_all" ON public.bulk_import_jobs;
CREATE POLICY "bulk_import_jobs_admin_all" ON public.bulk_import_jobs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "bulk_import_job_rows_admin_all" ON public.bulk_import_job_rows;
CREATE POLICY "bulk_import_job_rows_admin_all" ON public.bulk_import_job_rows
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';
