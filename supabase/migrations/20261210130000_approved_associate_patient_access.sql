-- Treinadores/nutricionistas aprovados (approved_professionals) precisam acessar a carteira
-- dos donos da plataforma (pacientes com professional_id do owner), sem abrir dados de
-- outros profissionais independentes na mesma instância.

CREATE OR REPLACE FUNCTION public.is_platform_owner_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(trim(coalesce(u.email, ''))) IN (
    'caio.correa.goulart@gmail.com',
    'jlgoulart@gmail.com'
  )
  FROM auth.users u
  WHERE u.id = _user_id
$$;

CREATE OR REPLACE FUNCTION public.is_approved_professional_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    INNER JOIN public.approved_professionals ap ON ap.email = lower(trim(u.email))
    WHERE u.id = _user_id AND ap.active = true
  )
$$;

CREATE OR REPLACE FUNCTION public.professional_owns_or_team_patient(_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.patients pt
    WHERE pt.id = _patient_id
      AND (
        pt.professional_id = auth.uid()
        OR (
          public.is_approved_professional_user(auth.uid())
          AND public.is_platform_owner_user(pt.professional_id)
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.professional_owns_or_team_of_professional(_professional_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _professional_id = auth.uid()
    OR (
      public.is_approved_professional_user(auth.uid())
      AND public.is_platform_owner_user(_professional_id)
    )
$$;

CREATE OR REPLACE FUNCTION public.can_access_patient(_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients
    WHERE id = _patient_id AND user_id = auth.uid()
  ) OR (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(_patient_id)
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_platform_owner_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_approved_professional_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.professional_owns_or_team_patient(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.professional_owns_or_team_of_professional(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_owner_user(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_approved_professional_user(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.professional_owns_or_team_patient(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.professional_owns_or_team_of_professional(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "pro manages own patients" ON public.patients;
CREATE POLICY "pro manages own patients" ON public.patients FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND (
      professional_id = auth.uid()
      OR (
        public.is_approved_professional_user(auth.uid())
        AND public.is_platform_owner_user(professional_id)
      )
    )
  );

DROP POLICY IF EXISTS "pro manages own diets" ON public.diets;
CREATE POLICY "pro manages own diets" ON public.diets FOR ALL TO authenticated
  USING (public.professional_owns_or_team_of_professional(professional_id))
  WITH CHECK (
    public.professional_owns_or_team_of_professional(professional_id)
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = patient_id
        AND public.professional_owns_or_team_patient(p.id)
    )
  );

DROP POLICY IF EXISTS "pro manages own patient assessments" ON public.physical_assessments;
CREATE POLICY "pro manages own patient assessments" ON public.physical_assessments FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );

DROP POLICY IF EXISTS "pro manages own consultancy weeks" ON public.consultancy_weeks;
CREATE POLICY "pro manages own consultancy weeks" ON public.consultancy_weeks FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );

DROP POLICY IF EXISTS "pro manages own reminders" ON public.patient_reminders;
CREATE POLICY "pro manages own reminders" ON public.patient_reminders FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );

DROP POLICY IF EXISTS "Professionals manage own patient charges" ON public.patient_charges;
CREATE POLICY "Professionals manage own patient charges" ON public.patient_charges FOR ALL TO authenticated
  USING (public.professional_owns_or_team_patient(patient_id))
  WITH CHECK (public.professional_owns_or_team_patient(patient_id));

DROP POLICY IF EXISTS "pro manages own patient monitoring" ON public.patient_monitoring;
CREATE POLICY "pro manages own patient monitoring" ON public.patient_monitoring FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'professional'::public.app_role)
    AND public.professional_owns_or_team_patient(patient_id)
  );