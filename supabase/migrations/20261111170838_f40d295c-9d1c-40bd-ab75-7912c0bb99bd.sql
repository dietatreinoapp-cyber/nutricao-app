CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  whatsapp text,
  source text NOT NULL DEFAULT 'instagram',
  referred_by text,
  interest text,
  status text NOT NULL DEFAULT 'novo',
  next_contact_date date,
  notes text,
  converted_patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leads TO authenticated;
GRANT ALL ON public.leads TO service_role;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pros manage leads" ON public.leads FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'professional')) WITH CHECK (public.has_role(auth.uid(),'professional'));
CREATE TRIGGER update_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();