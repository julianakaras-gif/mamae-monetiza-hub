CREATE TABLE public.sofia_diagnostics (
  session_id uuid PRIMARY KEY REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  trilha text,
  segunda text,
  summary text,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sofia_diagnostics_user_id_idx ON public.sofia_diagnostics (user_id);
CREATE INDEX sofia_diagnostics_project_id_idx ON public.sofia_diagnostics (project_id);
GRANT ALL ON public.sofia_diagnostics TO service_role;
ALTER TABLE public.sofia_diagnostics ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.sofia_diagnostics IS 'Estado do diagnóstico da Sofia (nova). Lido e escrito só pelo servidor (service role); sem políticas para o app.';