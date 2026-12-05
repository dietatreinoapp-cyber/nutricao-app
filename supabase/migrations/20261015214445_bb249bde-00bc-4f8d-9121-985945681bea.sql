ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS birth_date date;
ALTER TABLE public.diets ADD COLUMN IF NOT EXISTS strategy text, ADD COLUMN IF NOT EXISTS days_of_week smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}';
ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS parent_meal_id uuid REFERENCES public.meals(id) ON DELETE CASCADE;