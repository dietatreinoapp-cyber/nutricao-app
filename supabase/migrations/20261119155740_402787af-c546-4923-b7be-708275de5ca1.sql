CREATE TABLE public.assessment_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  assessment_a uuid NOT NULL REFERENCES public.physical_assessments(id) ON DELETE CASCADE,
  assessment_b uuid NOT NULL REFERENCES public.physical_assessments(id) ON DELETE CASCADE,
  opinion text NOT NULL DEFAULT '',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assessment_reports TO authenticated;
GRANT ALL ON public.assessment_reports TO service_role;
ALTER TABLE public.assessment_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pros manage assessment reports" ON public.assessment_reports FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'professional'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'professional'::public.app_role));