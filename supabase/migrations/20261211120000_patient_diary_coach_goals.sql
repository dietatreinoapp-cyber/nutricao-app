CREATE TABLE public.patient_diary_metas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('dieta', 'treino')),
  period text NOT NULL CHECK (period IN ('dia', 'semana', 'mês')),
  body text NOT NULL CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 500),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX patient_diary_metas_patient_idx ON public.patient_diary_metas(patient_id, sort_order);

CREATE TABLE public.patient_diary_guidelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('dieta', 'treino')),
  body text NOT NULL CHECK (char_length(trim(body)) > 0 AND char_length(body) <= 4000),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX patient_diary_guidelines_patient_idx ON public.patient_diary_guidelines(patient_id, sort_order);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_diary_metas TO authenticated;
GRANT ALL ON public.patient_diary_metas TO service_role;
ALTER TABLE public.patient_diary_metas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read patient diary metas" ON public.patient_diary_metas FOR SELECT TO authenticated
  USING (public.can_access_patient(patient_id));

CREATE POLICY "pro manages patient diary metas" ON public.patient_diary_metas FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_diary_guidelines TO authenticated;
GRANT ALL ON public.patient_diary_guidelines TO service_role;
ALTER TABLE public.patient_diary_guidelines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read patient diary guidelines" ON public.patient_diary_guidelines FOR SELECT TO authenticated
  USING (public.can_access_patient(patient_id));

CREATE POLICY "pro manages patient diary guidelines" ON public.patient_diary_guidelines FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );