-- ==============================================================================
-- Migration: Allow direct table feedback without requiring prior pass signup
-- ==============================================================================

ALTER TABLE public.feedback
  ALTER COLUMN customer_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS guest_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS guest_email TEXT NOT NULL DEFAULT '';
