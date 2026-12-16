-- Add Stripe Connect Express payout columns to restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS stripe_account_id text,
  ADD COLUMN IF NOT EXISTS stripe_onboarding_complete boolean NOT NULL DEFAULT false;
