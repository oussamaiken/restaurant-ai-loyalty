-- ==============================================================================
-- Migration: Gamified Spin-the-Wheel Reward System
-- ==============================================================================

-- 1. Add gamification_enabled flag to restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS gamification_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Create wheel_prizes table
CREATE TABLE IF NOT EXISTS public.wheel_prizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#F59E0B',
  probability_weight INTEGER NOT NULL DEFAULT 25 CHECK (probability_weight >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wheel_prizes_restaurant_order
  ON public.wheel_prizes(restaurant_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_wheel_prizes_active
  ON public.wheel_prizes(restaurant_id, is_active)
  WHERE is_active = TRUE;

-- 3. Update public_restaurants view (append gamification_enabled at the end)
CREATE OR REPLACE VIEW public.public_restaurants AS
SELECT
  id,
  name,
  slug,
  google_review_url,
  welcome_offer_text,
  timezone,
  brand_primary_color,
  brand_accent_color,
  currency,
  logo_url,
  gamification_enabled
FROM public.restaurants;

-- 4. Grants & RLS policies for wheel_prizes
GRANT ALL ON public.wheel_prizes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wheel_prizes TO authenticated;
GRANT SELECT ON public.wheel_prizes TO anon;
GRANT SELECT ON public.public_restaurants TO anon, authenticated;

ALTER TABLE public.wheel_prizes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_active_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "public_read_active_wheel_prizes"
  ON public.wheel_prizes FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "owners_manage_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "owners_manage_wheel_prizes"
  ON public.wheel_prizes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = wheel_prizes.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = wheel_prizes.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- 5. Seed 4 default prizes for any existing restaurant that has none yet
INSERT INTO public.wheel_prizes (restaurant_id, label, color, probability_weight, is_active, sort_order)
SELECT r.id, p.label, p.color, p.probability_weight, TRUE, p.sort_order
FROM public.restaurants r
CROSS JOIN (
  VALUES
    ('Free Soft Drink', '#10B981', 40, 0),
    ('Free Appetizer', '#3B82F6', 30, 1),
    ('15% OFF Next Visit', '#F59E0B', 20, 2),
    ('Free Dessert', '#EC4899', 10, 3)
) AS p(label, color, probability_weight, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.wheel_prizes wp WHERE wp.restaurant_id = r.id
);
