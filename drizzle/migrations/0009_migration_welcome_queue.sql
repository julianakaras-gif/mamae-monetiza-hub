CREATE TABLE public.welcome_run (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  status text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','running','paused','done')),
  started_by uuid,
  started_at timestamptz,
  wait_until timestamptz,
  last_tick_at timestamptz,
  note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.welcome_run TO authenticated;
GRANT ALL ON public.welcome_run TO service_role;
ALTER TABLE public.welcome_run ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin lê estado das boas-vindas" ON public.welcome_run
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
INSERT INTO public.welcome_run (id, status) VALUES (true, 'idle');

CREATE TABLE public.welcome_sends (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','suppressed','error')),
  error text,
  attempts integer NOT NULL DEFAULT 0,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX welcome_sends_status_idx ON public.welcome_sends (status);
GRANT SELECT ON public.welcome_sends TO authenticated;
GRANT ALL ON public.welcome_sends TO service_role;
ALTER TABLE public.welcome_sends ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin lê envios das boas-vindas" ON public.welcome_sends
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));