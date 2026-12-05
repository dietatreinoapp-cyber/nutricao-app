ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS access_blocked boolean NOT NULL DEFAULT false;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS plan_start_date date;