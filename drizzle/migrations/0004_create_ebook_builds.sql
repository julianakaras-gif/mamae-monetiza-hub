CREATE TABLE public.ebook_builds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.agent_sessions(id) ON DELETE CASCADE,
  source_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ok', 'failed')),
  content jsonb,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ebook_builds TO authenticated;
GRANT ALL ON public.ebook_builds TO service_role;

ALTER TABLE public.ebook_builds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own ebook builds"
  ON public.ebook_builds FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX ebook_builds_user_created_idx ON public.ebook_builds (user_id, created_at DESC);
CREATE INDEX ebook_builds_session_hash_idx ON public.ebook_builds (session_id, source_hash);
CREATE INDEX ebook_builds_project_idx ON public.ebook_builds (project_id);