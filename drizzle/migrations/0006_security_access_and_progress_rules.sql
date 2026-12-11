CREATE OR REPLACE FUNCTION public.has_active_access()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT coalesce(
    (SELECT p.subscription_status = 'active' AND (p.access_until IS NULL OR p.access_until > now())
       FROM public.profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.has_active_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_access() TO authenticated, service_role;

CREATE POLICY "Só com acesso ativo abre conversa nova"
  ON public.agent_sessions AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_active_access()));

CREATE POLICY "Só com acesso ativo grava mensagem"
  ON public.messages AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_active_access()));

DROP POLICY IF EXISTS "Users can insert own progress" ON public.user_progress;
DROP POLICY IF EXISTS "Users can update own progress" ON public.user_progress;

DROP POLICY IF EXISTS "Public read depoimentos" ON storage.objects;
DROP POLICY IF EXISTS "Robos images are publicly accessible" ON storage.objects;

CREATE POLICY "Admin can list depoimentos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'depoimentos' AND public.is_admin());

CREATE POLICY "Admin can list robos images"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'robos' AND public.is_admin());