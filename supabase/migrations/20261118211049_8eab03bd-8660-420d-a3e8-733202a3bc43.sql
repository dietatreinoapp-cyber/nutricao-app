CREATE TABLE public.push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 endpoint text NOT NULL UNIQUE,
 p256dh text NOT NULL,
 auth text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY push_own ON public.push_subscriptions FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE INDEX push_subscriptions_patient ON public.push_subscriptions(patient_id);

ALTER TABLE public.patient_notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
UPDATE public.patient_notifications SET pushed_at = now() WHERE pushed_at IS NULL;

CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.kick_push_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.available_at <= now() + interval '1 minute' THEN
    PERFORM net.http_post(url := 'https://nutrition-hub-kit.lovable.app/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.kick_push_dispatch() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER notifications_push AFTER INSERT ON public.patient_notifications FOR EACH ROW EXECUTE FUNCTION public.kick_push_dispatch();

-- Hourly backstop for notices scheduled for a later time.
SELECT cron.schedule('push-dispatch-hourly', '0 * * * *',
 $$ SELECT net.http_post(url := 'https://nutrition-hub-kit.lovable.app/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $$);