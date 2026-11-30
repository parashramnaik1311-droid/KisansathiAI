-- Allow 'per_person' rate_unit on existing Supabase public.providers table
ALTER TABLE public.providers DROP CONSTRAINT IF EXISTS providers_rate_unit_check;
ALTER TABLE public.providers
  ADD CONSTRAINT providers_rate_unit_check
  CHECK (rate_unit IN ('per_day', 'per_acre', 'per_hour', 'per_person'));
