DROP POLICY "Users can view own ebook builds" ON public.ebook_builds;
CREATE POLICY "Users can view own ebook builds"
  ON public.ebook_builds FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);