DROP POLICY "Professionals manage own patient charges" ON public.patient_charges;
CREATE POLICY "pros manage all patient charges" ON public.patient_charges FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'professional')) WITH CHECK (public.has_role(auth.uid(),'professional'));