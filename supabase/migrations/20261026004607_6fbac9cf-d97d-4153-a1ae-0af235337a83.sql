DROP POLICY IF EXISTS "auth read snacks" ON public.snack_options;
DROP POLICY IF EXISTS "auth read snack items" ON public.snack_option_items;
CREATE POLICY "view linked snacks" ON public.snack_options FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'professional'::app_role) OR EXISTS (
    SELECT 1 FROM public.meal_snack_options mso JOIN public.meals m ON m.id = mso.meal_id
    WHERE mso.snack_id = snack_options.id AND public.can_view_diet(m.diet_id)));
CREATE POLICY "view linked snack items" ON public.snack_option_items FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'professional'::app_role) OR EXISTS (
    SELECT 1 FROM public.meal_snack_options mso JOIN public.meals m ON m.id = mso.meal_id
    WHERE mso.snack_id = snack_option_items.snack_id AND public.can_view_diet(m.diet_id)));