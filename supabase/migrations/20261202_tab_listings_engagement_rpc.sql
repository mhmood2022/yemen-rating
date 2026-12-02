-- دوال آمنة لتحديث المشاهدات والإعجابات الفعلية لإعلانات التبويبات المخصصة مع إبقاء RLS مفعلاً
CREATE OR REPLACE FUNCTION public.increment_tab_listing_view(p_listing_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_views integer;
BEGIN
  UPDATE public.community_tab_listings
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_listing_id
    AND status = 'active'
    AND NOT is_hidden
  RETURNING views_count INTO v_views;

  RETURN COALESCE(v_views, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_tab_listing_like(p_listing_id uuid, p_delta integer DEFAULT 1)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_likes integer;
BEGIN
  UPDATE public.community_tab_listings
  SET likes_count = GREATEST(0, COALESCE(likes_count, 0) + CASE WHEN p_delta >= 0 THEN 1 ELSE -1 END)
  WHERE id = p_listing_id
    AND status = 'active'
    AND NOT is_hidden
  RETURNING likes_count INTO v_likes;

  RETURN COALESCE(v_likes, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_tab_listing_view(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_tab_listing_like(uuid, integer) TO anon, authenticated;
