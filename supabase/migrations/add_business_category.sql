-- Add multi-industry category support to restaurants & public view
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS business_category TEXT NOT NULL DEFAULT 'restaurant';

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
  cover_image_url,
  business_category
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
