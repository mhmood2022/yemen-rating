ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS views_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_businesses_views_count
  ON public.businesses (views_count DESC);

CREATE OR REPLACE FUNCTION public.increment_business_view(p_business_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.businesses
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_business_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
