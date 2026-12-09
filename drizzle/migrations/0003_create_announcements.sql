CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL,
  body text NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin lê avisos" ON public.announcements
  FOR SELECT TO authenticated USING ((select public.is_admin()));

CREATE TABLE public.announcement_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'sending',
  error text,
  sent_at timestamptz,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (announcement_id, user_id)
);
GRANT SELECT ON public.announcement_sends TO authenticated;
GRANT ALL ON public.announcement_sends TO service_role;
ALTER TABLE public.announcement_sends ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin lê envios de avisos" ON public.announcement_sends
  FOR SELECT TO authenticated USING ((select public.is_admin()));