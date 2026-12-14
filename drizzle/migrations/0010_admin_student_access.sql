ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_set_at timestamptz;

CREATE OR REPLACE FUNCTION public.mark_password_set()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.profiles
     SET password_set_at = now()
   WHERE id = auth.uid() AND password_set_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.mark_password_set() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_password_set() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_student_access()
RETURNS TABLE (user_id uuid, last_access_at timestamptz, password_login boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso restrito à administradora' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT u.id,
         NULLIF(GREATEST(
           COALESCE(u.last_sign_in_at, '-infinity'::timestamptz),
           COALESCE((SELECT max(s.updated_at) FROM auth.sessions s WHERE s.user_id = u.id), '-infinity'::timestamptz),
           COALESCE((SELECT max(m.created_at)
                       FROM public.messages m
                       JOIN public.agent_sessions a ON a.id = m.session_id
                      WHERE a.user_id = u.id AND m.role = 'user'), '-infinity'::timestamptz)
         ), '-infinity'::timestamptz),
         EXISTS (
           SELECT 1
             FROM auth.sessions s
             JOIN auth.mfa_amr_claims c ON c.session_id = s.id
            WHERE s.user_id = u.id AND c.authentication_method = 'password'
         )
    FROM auth.users u
    JOIN public.profiles p ON p.id = u.id
   WHERE p.is_admin = false;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_student_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_student_access() TO authenticated;