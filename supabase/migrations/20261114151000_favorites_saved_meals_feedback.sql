CREATE TABLE IF NOT EXISTS public.food_favorites (
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  food_id uuid NOT NULL REFERENCES public.foods(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (patient_id, food_id)
);
GRANT SELECT, INSERT, DELETE ON public.food_favorites TO authenticated;
GRANT ALL ON public.food_favorites TO service_role;
ALTER TABLE public.food_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY food_favorites_read ON public.food_favorites FOR SELECT TO authenticated USING (public.can_access_patient(patient_id));
CREATE POLICY food_favorites_manage ON public.food_favorites FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.saved_meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_meals_patient_idx ON public.saved_meals(patient_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_meals TO authenticated;
GRANT ALL ON public.saved_meals TO service_role;
ALTER TABLE public.saved_meals ENABLE ROW LEVEL SECURITY;
CREATE POLICY saved_meals_read ON public.saved_meals FOR SELECT TO authenticated USING (public.can_access_patient(patient_id));
CREATE POLICY saved_meals_manage ON public.saved_meals FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE TRIGGER saved_meals_updated BEFORE UPDATE ON public.saved_meals FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.app_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_feedback_professional_idx ON public.app_feedback(professional_id, created_at DESC);
GRANT SELECT, INSERT ON public.app_feedback TO authenticated;
GRANT UPDATE (read_at) ON public.app_feedback TO authenticated;
GRANT ALL ON public.app_feedback TO service_role;
ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_feedback_read ON public.app_feedback FOR SELECT TO authenticated
  USING (professional_id = auth.uid() OR EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE POLICY app_feedback_insert ON public.app_feedback FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid() AND p.professional_id = professional_id));
CREATE POLICY app_feedback_mark_read ON public.app_feedback FOR UPDATE TO authenticated
  USING (professional_id = auth.uid()) WITH CHECK (professional_id = auth.uid());
