-- Add free cancellation cutoff hours for large-group reservation deposits
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS booking_deposit_cutoff_hours integer NOT NULL DEFAULT 24;
