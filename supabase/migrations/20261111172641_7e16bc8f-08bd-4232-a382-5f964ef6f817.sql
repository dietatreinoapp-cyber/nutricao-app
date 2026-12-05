CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, email) VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'student'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.patients SET user_id = NEW.id WHERE user_id IS NULL AND lower(email) = lower(NEW.email);
  RETURN NEW;
END; $function$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_access_patient(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_view_diet(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.owns_diet(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_patient(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_view_diet(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.owns_diet(uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.link_patient_user() FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_feedback_dates_from_diet() FROM anon, authenticated, PUBLIC;

DROP POLICY IF EXISTS "access assessments" ON public.physical_assessments;
CREATE POLICY "patients view own assessments" ON public.physical_assessments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = physical_assessments.patient_id AND p.user_id = auth.uid()));
CREATE POLICY "pros manage all assessments" ON public.physical_assessments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'professional'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'professional'::public.app_role));

DROP POLICY IF EXISTS "assessment photos insert" ON storage.objects;
DROP POLICY IF EXISTS "assessment photos delete" ON storage.objects;
CREATE POLICY "assessment photos insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'assessment-photos' AND public.has_role(auth.uid(), 'professional'::public.app_role));
CREATE POLICY "assessment photos delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'assessment-photos' AND public.has_role(auth.uid(), 'professional'::public.app_role));

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;