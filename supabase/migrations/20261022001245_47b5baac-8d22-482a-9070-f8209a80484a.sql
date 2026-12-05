CREATE TABLE public.snack_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  preparation text,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.snack_options TO authenticated;
GRANT ALL ON public.snack_options TO service_role;
ALTER TABLE public.snack_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read snacks" ON public.snack_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "pros manage snacks" ON public.snack_options FOR ALL TO authenticated USING (has_role(auth.uid(),'professional')) WITH CHECK (has_role(auth.uid(),'professional'));
CREATE TRIGGER snack_options_updated BEFORE UPDATE ON public.snack_options FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.snack_option_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  snack_id uuid NOT NULL REFERENCES public.snack_options(id) ON DELETE CASCADE,
  food_id uuid NOT NULL REFERENCES public.foods(id),
  grams numeric NOT NULL DEFAULT 100,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.snack_option_items TO authenticated;
GRANT ALL ON public.snack_option_items TO service_role;
ALTER TABLE public.snack_option_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read snack items" ON public.snack_option_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "pros manage snack items" ON public.snack_option_items FOR ALL TO authenticated USING (has_role(auth.uid(),'professional')) WITH CHECK (has_role(auth.uid(),'professional'));

CREATE TABLE public.meal_snack_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_id uuid NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
  snack_id uuid NOT NULL REFERENCES public.snack_options(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meal_id, snack_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_snack_options TO authenticated;
GRANT ALL ON public.meal_snack_options TO service_role;
ALTER TABLE public.meal_snack_options ENABLE ROW LEVEL SECURITY;
CREATE POLICY "view meal snacks" ON public.meal_snack_options FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.can_view_diet(m.diet_id)));
CREATE POLICY "pro manage meal snacks" ON public.meal_snack_options FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.owns_diet(m.diet_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.owns_diet(m.diet_id)));