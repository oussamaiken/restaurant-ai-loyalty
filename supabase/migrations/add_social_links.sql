-- ==============================================================================
-- Migration: Add Instagram, Facebook, and TikTok social links to restaurants
-- ==============================================================================

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS instagram_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS facebook_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tiktok_url TEXT NOT NULL DEFAULT '';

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
  tiktok_url
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
