ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS daily_water_goal_ml integer;

CREATE TABLE public.consultancy_weeks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  week_number integer NOT NULL,
  block_name text,
  target_weight_kg numeric,
  nutrition_notes text,
  training_phase text,
  training_split text,
  cardio_goal_min numeric,
  general_notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, week_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultancy_weeks TO authenticated;
GRANT ALL ON public.consultancy_weeks TO service_role;
ALTER TABLE public.consultancy_weeks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pros manage consultancy weeks" ON public.consultancy_weeks FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'professional'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'professional'::app_role));
CREATE TRIGGER t_cw_upd BEFORE UPDATE ON public.consultancy_weeks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();