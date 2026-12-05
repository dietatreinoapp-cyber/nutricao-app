ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS water_guidelines text;
NOTIFY pgrst, 'reload schema';