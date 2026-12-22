REVOKE ALL ON public.bridge_prompts FROM anon, authenticated;
GRANT SELECT ON public.bridge_prompts TO authenticated;
GRANT UPDATE (content, copied_at) ON public.bridge_prompts TO authenticated;