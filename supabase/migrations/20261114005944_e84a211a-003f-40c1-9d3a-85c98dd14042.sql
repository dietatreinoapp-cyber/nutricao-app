ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS can_register_recipes boolean NOT NULL DEFAULT false;

CREATE TABLE public.patient_meal_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  meal_id uuid NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
  name text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patient_meal_options_meal_idx ON public.patient_meal_options(meal_id, position);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_meal_options TO authenticated;
GRANT ALL ON public.patient_meal_options TO service_role;
ALTER TABLE public.patient_meal_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY patient_meal_options_read ON public.patient_meal_options FOR SELECT TO authenticated USING (public.can_access_patient(patient_id));
CREATE POLICY patient_meal_options_manage ON public.patient_meal_options FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE TRIGGER patient_meal_options_updated BEFORE UPDATE ON public.patient_meal_options FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.recipe_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  preparation text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'nova' CHECK (status IN ('nova','arquivada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX recipe_suggestions_professional_idx ON public.recipe_suggestions(professional_id, status, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.recipe_suggestions TO authenticated;
GRANT UPDATE (status) ON public.recipe_suggestions TO authenticated;
GRANT ALL ON public.recipe_suggestions TO service_role;
ALTER TABLE public.recipe_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY recipe_suggestions_read ON public.recipe_suggestions FOR SELECT TO authenticated
  USING (professional_id = auth.uid() OR EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE POLICY recipe_suggestions_insert ON public.recipe_suggestions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid() AND p.professional_id = professional_id));
CREATE POLICY recipe_suggestions_archive ON public.recipe_suggestions FOR UPDATE TO authenticated
  USING (professional_id = auth.uid() AND public.has_role(auth.uid(), 'professional'))
  WITH CHECK (professional_id = auth.uid() AND public.has_role(auth.uid(), 'professional'));
CREATE POLICY recipe_suggestions_delete ON public.recipe_suggestions FOR DELETE TO authenticated USING (professional_id = auth.uid());
CREATE TRIGGER recipe_suggestions_updated BEFORE UPDATE ON public.recipe_suggestions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY patient_recipe_authors_manage_snacks ON public.snack_options FOR ALL TO authenticated
  USING (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.can_register_recipes))
  WITH CHECK (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.can_register_recipes));
CREATE POLICY patient_recipe_authors_manage_items ON public.snack_option_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.snack_options s WHERE s.id = snack_id AND s.created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.can_register_recipes)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.snack_options s WHERE s.id = snack_id AND s.created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.can_register_recipes)));