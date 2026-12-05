REVOKE EXECUTE ON FUNCTION public.defer_weekly_checkin(uuid,date) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.defer_weekly_checkin(uuid,date) TO service_role;
CREATE OR REPLACE FUNCTION public.defer_weekly_checkin(_patient_id uuid,_week_date date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF extract(isodow from _week_date)<>1 OR _week_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'Invalid week'; END IF;
 IF EXISTS(SELECT 1 FROM public.weekly_checkins WHERE patient_id=_patient_id AND week_date=_week_date) THEN RETURN; END IF;
 INSERT INTO public.patient_notifications(patient_id,kind,event_key,title,message,week_date)
 VALUES(_patient_id,'checkin','checkin:'||_patient_id||':'||_week_date,'Check-in semanal pendente','Seu check-in ficou para mais tarde. Responda quando puder.',_week_date)
 ON CONFLICT(event_key) DO UPDATE SET read_at=NULL,resolved_at=NULL,updated_at=now();
END $$;