ALTER TABLE public.patients ALTER COLUMN can_register_recipes SET DEFAULT true;
ALTER POLICY patient_recipe_authors_manage_snacks ON public.snack_options
USING (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid()))
WITH CHECK (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid()));
ALTER POLICY patient_recipe_authors_manage_items ON public.snack_option_items
USING (EXISTS (SELECT 1 FROM public.snack_options s WHERE s.id = snack_id AND s.created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid())))
WITH CHECK (EXISTS (SELECT 1 FROM public.snack_options s WHERE s.id = snack_id AND s.created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid())));