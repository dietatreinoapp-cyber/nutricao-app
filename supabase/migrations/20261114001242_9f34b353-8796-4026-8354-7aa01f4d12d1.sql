CREATE TABLE public.patient_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
 kind text NOT NULL,
 event_key text NOT NULL UNIQUE,
 title text NOT NULL,
 message text NOT NULL,
 diet_id uuid REFERENCES public.diets(id) ON DELETE CASCADE,
 week_date date,
 available_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 resolved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.patient_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.patient_notifications TO authenticated;
GRANT ALL ON public.patient_notifications TO service_role;
ALTER TABLE public.patient_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_read ON public.patient_notifications FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id=patient_id AND (p.user_id=auth.uid() OR (p.professional_id=auth.uid() AND public.has_role(auth.uid(),'professional')))));
CREATE POLICY notifications_read_receipt ON public.patient_notifications FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id=patient_id AND p.user_id=auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id=patient_id AND p.user_id=auth.uid()));
CREATE INDEX patient_notifications_inbox ON public.patient_notifications(patient_id, available_at DESC);
CREATE TRIGGER notifications_updated BEFORE UPDATE ON public.patient_notifications FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.diets ADD COLUMN published_at timestamptz;
CREATE FUNCTION public.notify_patient_reminder() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO public.patient_notifications(patient_id,kind,event_key,title,message,available_at)
 VALUES (NEW.patient_id,'reminder','reminder:'||NEW.id||':'||NEW.updated_at,'Mensagem do seu nutricionista',NEW.message,GREATEST(now(),NEW.show_on::timestamp AT TIME ZONE 'America/Sao_Paulo'));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_patient_reminder() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER reminder_notification AFTER INSERT OR UPDATE OF message,show_on ON public.patient_reminders FOR EACH ROW EXECUTE FUNCTION public.notify_patient_reminder();
CREATE FUNCTION public.notify_diet_publication() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.is_active AND (NEW.published_at IS DISTINCT FROM OLD.published_at OR NOT OLD.is_active) THEN
 INSERT INTO public.patient_notifications(patient_id,kind,event_key,title,message,diet_id)
 VALUES(NEW.patient_id,'diet','diet:'||NEW.id||':'||NEW.updated_at,'Sua dieta foi atualizada','Seu nutricionista publicou alterações no plano '||NEW.name||'. Confira sua dieta no Diário.',NEW.id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_diet_publication() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER diet_publication_notification AFTER UPDATE OF published_at,is_active ON public.diets FOR EACH ROW EXECUTE FUNCTION public.notify_diet_publication();
CREATE FUNCTION public.defer_weekly_checkin(_patient_id uuid,_week_date date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.patients WHERE id=_patient_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF extract(isodow from _week_date)<>1 OR _week_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Invalid week'; END IF;
 IF EXISTS(SELECT 1 FROM public.weekly_checkins WHERE patient_id=_patient_id AND week_date=_week_date) THEN RETURN; END IF;
 INSERT INTO public.patient_notifications(patient_id,kind,event_key,title,message,week_date)
 VALUES(_patient_id,'checkin','checkin:'||_patient_id||':'||_week_date,'Check-in semanal pendente','Seu check-in ficou para mais tarde. Responda quando puder.',_week_date)
 ON CONFLICT(event_key) DO UPDATE SET read_at=NULL,resolved_at=NULL,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.defer_weekly_checkin(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.defer_weekly_checkin(uuid,date) TO authenticated;
CREATE FUNCTION public.resolve_weekly_checkin_notice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.patient_notifications SET resolved_at=now(),read_at=COALESCE(read_at,now()) WHERE patient_id=NEW.patient_id AND kind='checkin' AND week_date=NEW.week_date;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.resolve_weekly_checkin_notice() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER checkin_notice_completed AFTER INSERT ON public.weekly_checkins FOR EACH ROW EXECUTE FUNCTION public.resolve_weekly_checkin_notice();