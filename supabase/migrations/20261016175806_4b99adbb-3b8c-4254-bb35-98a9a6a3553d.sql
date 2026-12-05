CREATE OR REPLACE FUNCTION public.can_access_patient(_patient_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(),'professional') OR EXISTS (SELECT 1 FROM public.patients WHERE id = _patient_id AND user_id = auth.uid())
$$;

CREATE TABLE public.physical_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  assessed_on date NOT NULL DEFAULT current_date,
  weight_kg numeric,
  circumferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  skinfolds jsonb NOT NULL DEFAULT '{}'::jsonb,
  body_fat_pct numeric,
  photos text[] NOT NULL DEFAULT '{}',
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.physical_assessments TO authenticated;
GRANT ALL ON public.physical_assessments TO service_role;
ALTER TABLE public.physical_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access assessments" ON public.physical_assessments FOR ALL TO authenticated
  USING (public.can_access_patient(patient_id)) WITH CHECK (public.can_access_patient(patient_id));
CREATE TRIGGER physical_assessments_updated BEFORE UPDATE ON public.physical_assessments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "assessment photos read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'assessment-photos' AND public.can_access_patient(((storage.foldername(name))[1])::uuid));
CREATE POLICY "assessment photos insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'assessment-photos' AND public.can_access_patient(((storage.foldername(name))[1])::uuid));
CREATE POLICY "assessment photos delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'assessment-photos' AND public.can_access_patient(((storage.foldername(name))[1])::uuid));