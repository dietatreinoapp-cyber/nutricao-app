ALTER TABLE public.patient_reminders ADD COLUMN IF NOT EXISTS dismissed_on date;

CREATE POLICY "patient dismisses own reminders" ON public.patient_reminders
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));