-- Add salted scrypt-hashed per-staff POS PIN column to public.staff_members
ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS pin_code TEXT NOT NULL DEFAULT '';
