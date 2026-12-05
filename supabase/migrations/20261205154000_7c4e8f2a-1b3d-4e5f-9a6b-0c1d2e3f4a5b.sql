-- Point push dispatch triggers and the hourly pg_cron backstop at production
-- (replaces https://nutrition-hub-kit.lovable.app/api/public/push/dispatch on remotes
-- that already applied the original migrations).

CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.kick_push_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.available_at <= now() + interval '1 minute' THEN
    PERFORM net.http_post(url := 'https://dietaetreino.app.br/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.kick_push_dispatch() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.kick_push_dispatch_pro() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(url := 'https://dietaetreino.app.br/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.kick_push_dispatch_pro() FROM PUBLIC, anon, authenticated;

DO $cron$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'push-dispatch-hourly'
       OR command LIKE '%nutrition-hub-kit.lovable.app/api/public/push/dispatch%'
  LOOP
    PERFORM cron.unschedule(r.jobid);
  END LOOP;
END $cron$;

SELECT cron.schedule(
  'push-dispatch-hourly',
  '0 * * * *',
  $$ SELECT net.http_post(url := 'https://dietaetreino.app.br/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $$
);