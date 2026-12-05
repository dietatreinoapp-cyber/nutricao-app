CREATE TABLE public.professional_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 professional_id uuid NOT NULL,
 patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
 kind text NOT NULL,
 title text NOT NULL,
 message text NOT NULL,
 read_at timestamptz,
 pushed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.professional_notifications TO authenticated;
GRANT ALL ON public.professional_notifications TO service_role;
ALTER TABLE public.professional_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY pro_notif_select ON public.professional_notifications FOR SELECT TO authenticated USING (professional_id = auth.uid());
CREATE POLICY pro_notif_update ON public.professional_notifications FOR UPDATE TO authenticated USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());
CREATE INDEX pro_notif_idx ON public.professional_notifications(professional_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.notify_professional_activity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; t text; m text; k text;
BEGIN
  SELECT id, full_name, professional_id, user_id INTO p FROM public.patients WHERE id = NEW.patient_id;
  IF p.id IS NULL OR p.professional_id IS NULL THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() = p.professional_id THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'workout_logs' THEN
    k := 'workout'; t := 'Treino registrado';
    m := p.full_name || ' registrou ' || NEW.activity || ' (' || round(NEW.minutes) || ' min, ' || round(NEW.kcal) || ' kcal).';
  ELSIF TG_TABLE_NAME = 'weight_logs' THEN
    k := 'weight'; t := 'Peso atualizado';
    m := p.full_name || ' registrou ' || replace(NEW.weight_kg::text, '.', ',') || ' kg em ' || to_char(NEW.logged_on, 'DD/MM') || '.';
  ELSE
    k := 'checkin'; t := 'Check-in semanal respondido';
    m := p.full_name || ' respondeu o check-in da semana de ' || to_char(NEW.week_date, 'DD/MM') || '.';
  END IF;
  INSERT INTO public.professional_notifications(professional_id, patient_id, kind, title, message) VALUES (p.professional_id, p.id, k, t, m);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_professional_activity() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pro_notify_workout AFTER INSERT ON public.workout_logs FOR EACH ROW EXECUTE FUNCTION public.notify_professional_activity();
CREATE TRIGGER pro_notify_weight AFTER INSERT OR UPDATE OF weight_kg ON public.weight_logs FOR EACH ROW EXECUTE FUNCTION public.notify_professional_activity();
CREATE TRIGGER pro_notify_checkin AFTER INSERT ON public.weekly_checkins FOR EACH ROW EXECUTE FUNCTION public.notify_professional_activity();

CREATE OR REPLACE FUNCTION public.kick_push_dispatch_pro() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM net.http_post(url := 'https://nutrition-hub-kit.lovable.app/api/public/push/dispatch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.kick_push_dispatch_pro() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pro_notifications_push AFTER INSERT ON public.professional_notifications FOR EACH ROW EXECUTE FUNCTION public.kick_push_dispatch_pro();

ALTER TABLE public.push_subscriptions ALTER COLUMN patient_id DROP NOT NULL;
DROP POLICY push_own ON public.push_subscriptions;
CREATE POLICY push_own ON public.push_subscriptions FOR ALL TO authenticated
 USING (user_id = auth.uid())
 WITH CHECK (user_id = auth.uid() AND (
   (patient_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()))
   OR (patient_id IS NULL AND public.has_role(auth.uid(), 'professional'))));
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON public.push_subscriptions(user_id);