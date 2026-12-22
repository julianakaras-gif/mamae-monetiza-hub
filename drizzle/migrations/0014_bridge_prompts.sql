CREATE TABLE public.bridge_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  agent_id text NOT NULL,
  delivery_type text NOT NULL CHECK (delivery_type IN ('ebook', 'planner', 'template', 'planilha')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 60000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  copied_at timestamptz
);

CREATE INDEX bridge_prompts_user_created_idx ON public.bridge_prompts (user_id, created_at DESC);
CREATE INDEX bridge_prompts_session_idx ON public.bridge_prompts (session_id, created_at DESC);
CREATE INDEX bridge_prompts_project_idx ON public.bridge_prompts (project_id);

GRANT SELECT ON public.bridge_prompts TO authenticated;
GRANT UPDATE (content, copied_at) ON public.bridge_prompts TO authenticated;
GRANT ALL ON public.bridge_prompts TO service_role;

ALTER TABLE public.bridge_prompts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Aluna lê os próprios prompts-ponte" ON public.bridge_prompts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Aluna altera os próprios prompts-ponte" ON public.bridge_prompts
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TRIGGER bridge_prompts_updated_at BEFORE UPDATE ON public.bridge_prompts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();