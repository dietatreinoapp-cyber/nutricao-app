-- Restaura isolamento multi-profissional (RLS) sem apagar dados.
-- A migration 20261015134616 e políticas posteriores do tipo "pros manage all *" permitiram
-- que qualquer profissional autenticado lesse/alterasse pacientes, dietas e tabelas relacionadas
-- de outros profissionais. Corrigimos funções auxiliares, backfill de ownership e políticas
-- escopadas por professional_id / created_by, preservando acesso do aluno ao próprio registro.

-- Alinha dietas órfãs ou com professional_id divergente ao profissional do paciente.
UPDATE public.diets d
SET professional_id = p.professional_id
FROM public.patients p
WHERE d.patient_id = p.id
  AND d.professional_id IS DISTINCT FROM p.professional_id;

-- Leads sem dono: inferir pelo paciente convertido (sem UUID fixo).
UPDATE public.leads l
SET created_by = p.professional_id
FROM public.patients p
WHERE l.converted_patient_id = p.id
  AND l.created_by IS NULL;

CREATE OR REPLACE FUNCTION public.can_access_patient(_patient_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients
    WHERE id = _patient_id AND user_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.patients
    WHERE id = _patient_id
      AND professional_id = auth.uid()
      AND public.has_role(auth.uid(), 'professional'::public.app_role)
  )
$$;

CREATE OR REPLACE FUNCTION public.owns_diet(_diet_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.diets WHERE id = _diet_id AND professional_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION public.can_view_diet(_diet_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.diets d
    JOIN public.patients p ON p.id = d.patient_id
    WHERE d.id = _diet_id
      AND (d.professional_id = auth.uid() OR p.user_id = auth.uid())
  )
$$;

DROP POLICY IF EXISTS "pros manage all patients" ON public.patients;
CREATE POLICY "pro manages own patients" ON public.patients FOR ALL TO authenticated
  USING (professional_id = auth.uid() AND public.has_role(auth.uid(), 'professional'::public.app_role))
  WITH CHECK (professional_id = auth.uid() AND public.has_role(auth.uid(), 'professional'::public.app_role));

DROP POLICY IF EXISTS "pros manage all diets" ON public.diets;
CREATE POLICY "pro manages own diets" ON public.diets FOR ALL TO authenticated
  USING (professional_id = auth.uid())
  WITH CHECK (
    professional_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "pros manage all assessments" ON public.physical_assessments;
CREATE POLICY "pro manages own patient assessments" ON public.physical_assessments FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = physical_assessments.patient_id AND p.professional_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = physical_assessments.patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "pros manage consultancy weeks" ON public.consultancy_weeks;
CREATE POLICY "pro manages own consultancy weeks" ON public.consultancy_weeks FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "pros manage reminders" ON public.patient_reminders;
CREATE POLICY "pro manages own reminders" ON public.patient_reminders FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "pros manage leads" ON public.leads;
CREATE POLICY "pro manages own leads" ON public.leads FOR ALL TO authenticated
  USING (created_by = auth.uid() AND public.has_role(auth.uid(), 'professional'::public.app_role))
  WITH CHECK (created_by = auth.uid() AND public.has_role(auth.uid(), 'professional'::public.app_role));

DROP POLICY IF EXISTS "pros manage all patient charges" ON public.patient_charges;
CREATE POLICY "Professionals manage own patient charges" ON public.patient_charges FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "pros manage monitoring" ON public.patient_monitoring;
CREATE POLICY "pro manages own patient monitoring" ON public.patient_monitoring FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id AND p.professional_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "assessment photos insert" ON storage.objects;
DROP POLICY IF EXISTS "assessment photos delete" ON storage.objects;
CREATE POLICY "assessment photos insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'assessment-photos'
    AND public.can_access_patient(((storage.foldername(name))[1])::uuid)
  );
CREATE POLICY "assessment photos delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'assessment-photos'
    AND public.can_access_patient(((storage.foldername(name))[1])::uuid)
  );