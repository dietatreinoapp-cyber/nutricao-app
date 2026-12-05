CREATE OR REPLACE FUNCTION public.sync_patient_payment_due_from_charges()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _patient_id uuid;
BEGIN
  _patient_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.patient_id ELSE NEW.patient_id END;
  UPDATE public.patients
  SET payment_due_date = (
    SELECT MIN(c.due_date)
    FROM public.patient_charges c
    WHERE c.patient_id = _patient_id AND c.status = 'a_faturar'
  )
  WHERE id = _patient_id;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_patient_payment_due_from_charges
AFTER INSERT OR UPDATE OR DELETE ON public.patient_charges
FOR EACH ROW EXECUTE FUNCTION public.sync_patient_payment_due_from_charges();
NOTIFY pgrst, 'reload schema';