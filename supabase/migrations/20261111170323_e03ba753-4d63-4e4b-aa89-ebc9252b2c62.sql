ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS whatsapp text,
  ADD COLUMN IF NOT EXISTS plan_end_date date,
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'pix',
  ADD COLUMN IF NOT EXISTS installments integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS churn_reasons text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS churn_note text;

CREATE TABLE public.patient_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  amount numeric NOT NULL,
  installment_number integer NOT NULL DEFAULT 1,
  installments_total integer NOT NULL DEFAULT 1,
  method text NOT NULL DEFAULT 'pix',
  status text NOT NULL DEFAULT 'a_faturar',
  paid_on date,
  snoozed_until date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_charges TO authenticated;
GRANT ALL ON public.patient_charges TO service_role;
ALTER TABLE public.patient_charges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Professionals manage own patient charges" ON public.patient_charges FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()));
CREATE INDEX patient_charges_patient_idx ON public.patient_charges(patient_id, due_date);
CREATE TRIGGER update_patient_charges_updated_at BEFORE UPDATE ON public.patient_charges FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();