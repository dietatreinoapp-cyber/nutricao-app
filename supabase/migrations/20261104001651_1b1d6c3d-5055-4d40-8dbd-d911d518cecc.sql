CREATE TABLE public.patient_monitoring (
  patient_id uuid PRIMARY KEY REFERENCES public.patients(id) ON DELETE CASCADE,
  pinned boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  private_notes text,
  training_cycle_start date,
  training_cycle_weeks integer,
  training_weekly_target integer NOT NULL DEFAULT 5,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_monitoring TO authenticated;
GRANT ALL ON public.patient_monitoring TO service_role;
ALTER TABLE public.patient_monitoring ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pros manage monitoring" ON public.patient_monitoring FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'professional')) WITH CHECK (public.has_role(auth.uid(),'professional'));

CREATE TABLE public.weekly_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  week_date date NOT NULL,
  weight_kg numeric,
  diet_mode text NOT NULL,
  diet_adherence text,
  estimated_daily_kcal numeric,
  trains_with_consultancy boolean,
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, week_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_checkins TO authenticated;
GRANT ALL ON public.weekly_checkins TO service_role;
ALTER TABLE public.weekly_checkins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access weekly checkins" ON public.weekly_checkins FOR ALL TO authenticated
  USING (public.can_access_patient(patient_id)) WITH CHECK (public.can_access_patient(patient_id));

DELETE FROM public.foods f
WHERE f.created_by IS NULL AND f.created_at >= '2026-10-29 23:00+00' AND f.created_at < '2026-10-30 00:00+00'
  AND NOT EXISTS (SELECT 1 FROM public.meal_items m WHERE m.food_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM public.snack_option_items s WHERE s.food_id = f.id);