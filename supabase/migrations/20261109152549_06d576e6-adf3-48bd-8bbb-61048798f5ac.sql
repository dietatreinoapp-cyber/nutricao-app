ALTER TABLE public.weekly_checkins
  ADD COLUMN hunger_periods text[] NOT NULL DEFAULT '{}',
  ADD COLUMN hunger_intensity integer,
  ADD COLUMN bowel_frequency text,
  ADD COLUMN bowel_consistency text,
  ADD COLUMN sleep_hours text,
  ADD COLUMN sleep_quality text;