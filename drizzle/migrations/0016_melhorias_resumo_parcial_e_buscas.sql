ALTER TABLE public.agent_outputs
  ADD COLUMN IF NOT EXISTS is_partial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS covers_until timestamptz;

COMMENT ON COLUMN public.agent_outputs.is_partial IS 'true = resumo de etapa não concluída (a aluna saiu sem clicar em Concluir)';
COMMENT ON COLUMN public.agent_outputs.covers_until IS 'data da última mensagem que o resumo cobre; só refaz quando há mensagem mais nova';

CREATE TABLE public.web_search_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  agent_id text NOT NULL,
  session_id uuid,
  searches integer NOT NULL DEFAULT 0,
  errors integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_search_usage_created_at_idx ON public.web_search_usage (created_at);
CREATE INDEX web_search_usage_user_id_idx ON public.web_search_usage (user_id);

GRANT SELECT ON public.web_search_usage TO authenticated;
GRANT ALL ON public.web_search_usage TO service_role;

ALTER TABLE public.web_search_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Só a administradora lê o uso de buscas"
  ON public.web_search_usage FOR SELECT TO authenticated
  USING (public.is_admin());