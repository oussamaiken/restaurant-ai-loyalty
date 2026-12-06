-- ==============================================================================
-- Migration: Add menu_items.image_url and restaurants.cover_image_url
-- ==============================================================================

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '';

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT NOT NULL DEFAULT '';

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
  gamification_enabled,
  instagram_url,
  facebook_url,
  tiktok_url,
  cover_image_url
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
