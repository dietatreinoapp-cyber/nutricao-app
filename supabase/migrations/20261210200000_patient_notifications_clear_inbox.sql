-- Patients may dismiss read inbox items by setting resolved_at (authenticated server fn, RLS).
GRANT UPDATE (resolved_at) ON public.patient_notifications TO authenticated;