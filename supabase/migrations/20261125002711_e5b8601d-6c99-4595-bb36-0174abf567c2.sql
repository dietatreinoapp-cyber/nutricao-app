CREATE TABLE public.patient_financial_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Plano',
  service_type text NOT NULL DEFAULT 'dieta',
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_amount numeric NOT NULL,
  installments integer NOT NULL DEFAULT 1,
  payment_method text NOT NULL DEFAULT 'pix',
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_financial_plans TO authenticated;
GRANT ALL ON public.patient_financial_plans TO service_role;
ALTER TABLE public.patient_financial_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Professionals manage own patient financial plans" ON public.patient_financial_plans FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()));
CREATE INDEX patient_financial_plans_patient_idx ON public.patient_financial_plans(patient_id, start_date);
CREATE TRIGGER update_patient_financial_plans_updated_at BEFORE UPDATE ON public.patient_financial_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.renewal_forecasts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  expected_month date NOT NULL,
  amount numeric NOT NULL,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.renewal_forecasts TO authenticated;
GRANT ALL ON public.renewal_forecasts TO service_role;
ALTER TABLE public.renewal_forecasts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Professionals manage own renewal forecasts" ON public.renewal_forecasts FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()));
CREATE INDEX renewal_forecasts_patient_idx ON public.renewal_forecasts(patient_id, expected_month);
CREATE TRIGGER update_renewal_forecasts_updated_at BEFORE UPDATE ON public.renewal_forecasts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.consultancy_finance_settings (
  professional_id uuid PRIMARY KEY,
  monthly_goal numeric NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultancy_finance_settings TO authenticated;
GRANT ALL ON public.consultancy_finance_settings TO service_role;
ALTER TABLE public.consultancy_finance_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Professionals manage own finance settings" ON public.consultancy_finance_settings FOR ALL TO authenticated
  USING (auth.uid() = professional_id)
  WITH CHECK (auth.uid() = professional_id);
CREATE TRIGGER update_consultancy_finance_settings_updated_at BEFORE UPDATE ON public.consultancy_finance_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.patient_charges ADD COLUMN plan_id uuid REFERENCES public.patient_financial_plans(id) ON DELETE SET NULL;
ALTER TABLE public.patient_charges ADD COLUMN is_manual boolean NOT NULL DEFAULT false;
ALTER TABLE public.patient_charges ADD COLUMN notes text;
CREATE INDEX patient_charges_plan_idx ON public.patient_charges(plan_id, due_date);
NOTIFY pgrst, 'reload schema';