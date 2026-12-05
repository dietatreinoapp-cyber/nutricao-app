ALTER TABLE public.patients ADD COLUMN weight_goal_weekly_kg numeric, ADD COLUMN weight_goal_start_kg numeric, ADD COLUMN weight_goal_start_date date;
CREATE TABLE public.weight_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE, logged_on date NOT NULL DEFAULT CURRENT_DATE, weight_kg numeric NOT NULL, created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weight_logs TO authenticated;
GRANT ALL ON public.weight_logs TO service_role;
ALTER TABLE public.weight_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "access weight logs" ON public.weight_logs FOR ALL TO authenticated USING (public.can_access_patient(patient_id)) WITH CHECK (public.can_access_patient(patient_id));