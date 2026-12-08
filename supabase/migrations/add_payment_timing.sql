-- Per-Restaurant Billing Workflow Mode ("Pay After Eating" vs. "Pay Before Eating")
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS payment_timing TEXT NOT NULL DEFAULT 'pay_after'
  CHECK (payment_timing IN ('pay_after', 'pay_before'));
