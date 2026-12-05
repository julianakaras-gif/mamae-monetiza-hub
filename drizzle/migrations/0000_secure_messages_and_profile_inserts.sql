-- 1) messages: a aluna só grava mensagens de aluna ou de robô (nunca "system"), com tamanho limitado, e não edita mensagens

DROP POLICY IF EXISTS "Users can insert own messages" ON public.messages;

CREATE POLICY "Users can insert own messages" ON public.messages

  FOR INSERT TO authenticated

  WITH CHECK (

    session_id IN (SELECT id FROM public.agent_sessions WHERE user_id = auth.uid())

    AND role IN ('user', 'assistant')

    AND char_length(content) <= 8000

  );

DROP POLICY IF EXISTS "Users can update own messages" ON public.messages;



-- 2) profiles: ninguém cria o próprio perfil como admin ou já ativa

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Users can insert own profile" ON public.profiles

  FOR INSERT TO authenticated

  WITH CHECK (auth.uid() = id AND is_admin = false AND subscription_status = 'inactive');