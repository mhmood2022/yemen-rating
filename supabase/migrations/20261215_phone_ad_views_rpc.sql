-- دالة آمنة لزيادة عداد المشاهدات الحقيقي لإعلانات سوق الهاتف السحابية
CREATE OR REPLACE FUNCTION public.increment_phone_ad_view(p_post_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_views integer;
BEGIN
  UPDATE public.phone_ad_posts
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_post_id
    AND status = 'active'
  RETURNING views_count INTO v_views;

  RETURN COALESCE(v_views, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_phone_ad_view(uuid) TO anon, authenticated;
