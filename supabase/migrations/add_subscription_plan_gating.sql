-- 3-Tier Plan Feature Gating (starter | professional | ultimate)

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS subscription_plan text NOT NULL DEFAULT 'starter',
  ADD COLUMN IF NOT EXISTS max_branches integer NOT NULL DEFAULT 1;

UPDATE public.restaurants
SET subscription_plan = 'ultimate',
    max_branches = 3
WHERE slug = 'trattoriamaestrale';
