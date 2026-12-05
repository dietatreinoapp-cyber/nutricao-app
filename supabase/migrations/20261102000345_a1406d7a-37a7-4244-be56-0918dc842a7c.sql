ALTER TABLE public.diets
  ADD COLUMN geb_kcal numeric,
  ADD COLUMN calorie_adjustment_kcal numeric,
  ADD COLUMN patient_weight_kg numeric;