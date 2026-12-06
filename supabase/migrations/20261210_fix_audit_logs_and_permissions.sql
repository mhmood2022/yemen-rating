-- Fix P1-6 (audit_logs column names) & P0-3 (has_permission RPC)
CREATE OR REPLACE FUNCTION public.has_permission(p_permission text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_status text;
  v_blocked boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  SELECT role, lower(COALESCE(status, '')), COALESCE(is_blocked, false)
  INTO v_role, v_status, v_blocked
  FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR v_status <> 'active' OR v_blocked THEN RETURN false; END IF;
  IF v_role = 'super_admin' THEN RETURN true;
  ELSIF v_role = 'admin' THEN
    RETURN p_permission = ANY (ARRAY[
      'users.view','users.edit','facilities.view','facilities.create',
      'facilities.edit','facilities.delete','ads.view','ads.create',
      'ads.edit','payments.view','payments.manage','settings.view'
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

REVOKE ALL ON FUNCTION public.has_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_permission(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_account(
  p_user_id uuid, p_action text, p_reason text,
  p_profile_kind text DEFAULT NULL, p_full_name text DEFAULT NULL,
  p_phone text DEFAULT NULL, p_city text DEFAULT NULL,
  p_bio text DEFAULT NULL, p_suspended_until timestamptz DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_actor record;
  v_old public.profiles%ROWTYPE;
  v_new public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_actor FROM public._assert_admin_actor();
  IF COALESCE(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'يجب كتابة سبب الإجراء الإداري';
  END IF;
  SELECT * INTO v_old FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحساب غير موجود'; END IF;

  IF p_action = 'edit_info' THEN
    UPDATE public.profiles SET
      full_name = COALESCE(NULLIF(trim(p_full_name), ''), full_name),
      phone = COALESCE(p_phone, phone), city = COALESCE(p_city, city),
      bio = COALESCE(p_bio, bio), profile_kind = COALESCE(p_profile_kind, profile_kind),
      updated_at = now()
    WHERE id = p_user_id;
  ELSIF p_action = 'change_kind' THEN
    UPDATE public.profiles SET
      profile_kind = p_profile_kind,
      account_type = CASE WHEN p_profile_kind IN ('business_owner', 'businessman') THEN 'owner' ELSE account_type END,
      updated_at = now()
    WHERE id = p_user_id;
  ELSIF p_action = 'restrict_posting' THEN
    UPDATE public.profiles SET moderation_status = 'restricted', can_post = false, restriction_reason = trim(p_reason), updated_at = now() WHERE id = p_user_id;
  ELSIF p_action = 'restrict_interactions' THEN
    UPDATE public.profiles SET moderation_status = 'restricted', can_interact = false, restriction_reason = trim(p_reason), updated_at = now() WHERE id = p_user_id;
  ELSIF p_action = 'suspend' THEN
    UPDATE public.profiles SET moderation_status = 'suspended', status = 'suspended', can_post = false, can_interact = false, suspended_until = p_suspended_until, restriction_reason = trim(p_reason), updated_at = now() WHERE id = p_user_id;
  ELSIF p_action = 'ban' THEN
    UPDATE public.profiles SET moderation_status = 'banned', status = 'disabled', is_blocked = true, can_post = false, can_interact = false, restriction_reason = trim(p_reason), updated_at = now() WHERE id = p_user_id;
  ELSIF p_action IN ('activate', 'unban', 'lift_suspension', 'warn') THEN
    IF p_action <> 'warn' THEN
      UPDATE public.profiles SET moderation_status = 'active', status = 'active', is_blocked = false, can_post = true, can_interact = true, suspended_until = NULL, restriction_reason = NULL, updated_at = now() WHERE id = p_user_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'نوع إجراء غير معروف: %', p_action;
  END IF;

  SELECT * INTO v_new FROM public.profiles WHERE id = p_user_id;

  INSERT INTO public.admin_moderation_logs (
    actor_id, actor_name, actor_email, target_type, target_id, target_name,
    action_type, reason, old_value, new_value
  ) VALUES (
    v_actor.actor_uid, v_actor.actor_name, v_actor.actor_email,
    'account', p_user_id::text, COALESCE(v_new.full_name, v_new.username),
    p_action, trim(p_reason),
    jsonb_build_object('moderation_status', v_old.moderation_status, 'status', v_old.status, 'is_blocked', v_old.is_blocked, 'can_post', v_old.can_post, 'can_interact', v_old.can_interact, 'profile_kind', v_old.profile_kind),
    jsonb_build_object('moderation_status', v_new.moderation_status, 'status', v_new.status, 'is_blocked', v_new.is_blocked, 'can_post', v_new.can_post, 'can_interact', v_new.can_interact, 'profile_kind', v_new.profile_kind)
  );

  BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'entity_type') THEN
      INSERT INTO public.audit_logs (user_id, user_name, action, entity_type, entity_id, old_data, new_data)
      VALUES (v_actor.actor_uid, v_actor.actor_name, p_action, 'profiles', p_user_id::text, jsonb_build_object('status', v_old.moderation_status), jsonb_build_object('status', v_new.moderation_status, 'reason', trim(p_reason)));
    ELSE
      INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
      VALUES (v_actor.actor_uid, p_action, 'profiles', p_user_id::text, jsonb_build_object('status', v_old.moderation_status), jsonb_build_object('status', v_new.moderation_status, 'reason', trim(p_reason)));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN to_jsonb(v_new);
END;
$$;
