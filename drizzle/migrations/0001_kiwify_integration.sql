ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS access_until timestamptz,
  ADD COLUMN IF NOT EXISTS access_source text,
  ADD COLUMN IF NOT EXISTS kiwify_subscription_id text;

CREATE TABLE IF NOT EXISTS public.kiwify_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id text,
  event_type text NOT NULL,
  email text,
  product_id text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.kiwify_events TO authenticated;
GRANT ALL ON public.kiwify_events TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS kiwify_events_order_event_uniq ON public.kiwify_events (order_id, event_type) WHERE order_id IS NOT NULL;
ALTER TABLE public.kiwify_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin lê eventos kiwify" ON public.kiwify_events;
CREATE POLICY "Admin lê eventos kiwify" ON public.kiwify_events FOR SELECT TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.prevent_subscription_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  caller_role text;
BEGIN
  caller_role := current_setting('request.jwt.claims', true)::json->>'role';
  IF caller_role = 'service_role' OR auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     OR NEW.subscription_plan IS DISTINCT FROM OLD.subscription_plan
     OR NEW.hotmart_purchase_id IS DISTINCT FROM OLD.hotmart_purchase_id
     OR NEW.access_until IS DISTINCT FROM OLD.access_until
     OR NEW.access_source IS DISTINCT FROM OLD.access_source
     OR NEW.kiwify_subscription_id IS DISTINCT FROM OLD.kiwify_subscription_id THEN
    RAISE EXCEPTION 'Não é permitido alterar dados de assinatura';
  END IF;
  RETURN NEW;
END;
$function$;