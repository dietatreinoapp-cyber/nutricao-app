CREATE TABLE public.daily_meal_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  meal_id uuid,
  meal_name text NOT NULL,
  source text NOT NULL DEFAULT 'planned',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  kcal numeric NOT NULL DEFAULT 0, carbs numeric NOT NULL DEFAULT 0, protein numeric NOT NULL DEFAULT 0, fat numeric NOT NULL DEFAULT 0, fiber numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.daily_meal_logs(patient_id, log_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_meal_logs TO authenticated;
GRANT ALL ON public.daily_meal_logs TO service_role;
ALTER TABLE public.daily_meal_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access meal logs" ON public.daily_meal_logs FOR ALL TO authenticated USING (can_access_patient(patient_id)) WITH CHECK (can_access_patient(patient_id));
CREATE TRIGGER t_dml_upd BEFORE UPDATE ON public.daily_meal_logs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.workout_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  activity text NOT NULL,
  met numeric NOT NULL,
  minutes numeric NOT NULL,
  weight_kg numeric NOT NULL,
  kcal numeric NOT NULL,
  source text NOT NULL DEFAULT 'manual',
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.workout_logs(patient_id, log_date);
CREATE UNIQUE INDEX workout_logs_external_uq ON public.workout_logs(source, external_id) WHERE external_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workout_logs TO authenticated;
GRANT ALL ON public.workout_logs TO service_role;
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access workout logs" ON public.workout_logs FOR ALL TO authenticated USING (can_access_patient(patient_id)) WITH CHECK (can_access_patient(patient_id));

CREATE TABLE public.daily_journal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  water_ml integer NOT NULL DEFAULT 0,
  water_goal_ml integer NOT NULL DEFAULT 3000,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, log_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_journal TO authenticated;
GRANT ALL ON public.daily_journal TO service_role;
ALTER TABLE public.daily_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access journal" ON public.daily_journal FOR ALL TO authenticated USING (can_access_patient(patient_id)) WITH CHECK (can_access_patient(patient_id));
CREATE TRIGGER t_dj_upd BEFORE UPDATE ON public.daily_journal FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();