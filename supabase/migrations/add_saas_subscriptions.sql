-- ==============================================================================
-- TablePulse AI — Self-Serve SaaS Subscriptions & 1-Restaurant Enforcement
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'single_restaurant',
  status TEXT NOT NULL DEFAULT 'canceled' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled')),
  max_restaurants INTEGER NOT NULL DEFAULT 1 CHECK (max_restaurants >= 1),
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer ON public.subscriptions(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription ON public.subscriptions(stripe_subscription_id);

-- Automatically maintain updated_at
DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS: authenticated owners can read their own subscription record; service_role manages all
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_subscription" ON public.subscriptions;
CREATE POLICY "users_read_own_subscription"
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;

-- Enforce max_restaurants (default 1 per owner account unless marked super-admin)
CREATE OR REPLACE FUNCTION public.enforce_owner_restaurant_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_count INTEGER;
  v_max_restaurants INTEGER := 1;
  v_is_super_admin BOOLEAN := FALSE;
BEGIN
  -- Check app metadata super_admin role if present on auth.users
  SELECT COALESCE((u.raw_app_meta_data ->> 'role') = 'super_admin', FALSE)
  INTO v_is_super_admin
  FROM auth.users u
  WHERE u.id = NEW.owner_id;

  -- Check subscription limit & super-admin flag
  SELECT
    COALESCE(s.max_restaurants, 1),
    (COALESCE(v_is_super_admin, FALSE) OR COALESCE(s.is_super_admin, FALSE))
  INTO v_max_restaurants, v_is_super_admin
  FROM public.subscriptions s
  WHERE s.user_id = NEW.owner_id;

  IF v_is_super_admin THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*)
  INTO v_existing_count
  FROM public.restaurants r
  WHERE r.owner_id = NEW.owner_id
    AND (TG_OP = 'INSERT' OR r.id <> NEW.id);

  IF v_existing_count >= COALESCE(v_max_restaurants, 1) THEN
    RAISE EXCEPTION 'Each TablePulse AI account may manage at most % restaurant(s) on the current plan.', COALESCE(v_max_restaurants, 1)
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restaurants_enforce_owner_limit ON public.restaurants;
CREATE TRIGGER trg_restaurants_enforce_owner_limit
  BEFORE INSERT OR UPDATE OF owner_id ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_restaurant_limit();
