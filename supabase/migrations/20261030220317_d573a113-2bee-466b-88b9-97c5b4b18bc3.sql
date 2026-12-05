ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS service_type text NOT NULL DEFAULT 'dieta',
  ADD COLUMN IF NOT EXISTS billing_cycle text NOT NULL DEFAULT 'mensal',
  ADD COLUMN IF NOT EXISTS plan_price numeric,
  ADD COLUMN IF NOT EXISTS payment_due_date date,
  ADD COLUMN IF NOT EXISTS feedback_15d_date date,
  ADD COLUMN IF NOT EXISTS feedback_30d_date date;

CREATE TABLE public.patient_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  message text NOT NULL,
  show_on date NOT NULL DEFAULT CURRENT_DATE,
  repeat_days integer,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_reminders TO authenticated;
GRANT ALL ON public.patient_reminders TO service_role;
ALTER TABLE public.patient_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pros manage reminders" ON public.patient_reminders FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'professional')) WITH CHECK (public.has_role(auth.uid(), 'professional'));
CREATE POLICY "patient reads own reminders" ON public.patient_reminders FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));
CREATE TRIGGER update_patient_reminders_updated_at BEFORE UPDATE ON public.patient_reminders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.set_feedback_dates_from_diet()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.start_date IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.start_date IS DISTINCT FROM OLD.start_date) THEN
    UPDATE public.patients
      SET feedback_15d_date = NEW.start_date + 15,
          feedback_30d_date = NEW.start_date + 30
      WHERE id = NEW.patient_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_feedback_dates_from_diet() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER diets_set_feedback_dates AFTER INSERT OR UPDATE OF start_date ON public.diets
  FOR EACH ROW EXECUTE FUNCTION public.set_feedback_dates_from_diet();