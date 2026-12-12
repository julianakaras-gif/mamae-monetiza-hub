DROP POLICY IF EXISTS "Users can delete own messages" ON public.messages;
DROP POLICY IF EXISTS "Users can delete own sessions" ON public.agent_sessions;
CREATE POLICY "Só com acesso ativo cria projeto" ON public.projects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_active_access()));