CREATE OR REPLACE FUNCTION public.protect_project_trilha()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND coalesce(current_setting('request.jwt.claims', true)::json->>'role', '') <> 'service_role' AND NOT public.is_admin() THEN
    IF (TG_OP = 'INSERT' AND NEW.trilha IS NOT NULL) OR (TG_OP = 'UPDATE' AND NEW.trilha IS DISTINCT FROM OLD.trilha) THEN
      RAISE EXCEPTION 'A trilha do projeto é definida pela Sofia';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_project_trilha_assignment BEFORE INSERT OR UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.protect_project_trilha();