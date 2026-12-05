ALTER TABLE public.meals ADD COLUMN IF NOT EXISTS notes text;

COMMENT ON COLUMN public.meals.notes IS 'Observações livres da refeição, visíveis ao profissional e ao paciente';