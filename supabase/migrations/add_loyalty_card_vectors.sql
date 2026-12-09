-- ==============================================================================
-- Loyalty Card Vector Backgrounds, Stamp Icons & Readability Overlay
-- ==============================================================================

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS stamp_card_bg TEXT NOT NULL DEFAULT 'abstract-timekeeper.svg',
  ADD COLUMN IF NOT EXISTS stamp_card_icon TEXT NOT NULL DEFAULT 'coffee.svg',
  ADD COLUMN IF NOT EXISTS stamp_card_bg_overlay NUMERIC(3, 2) NOT NULL DEFAULT 0.35
    CHECK (stamp_card_bg_overlay >= 0.15 AND stamp_card_bg_overlay <= 0.65);

-- Rebuild public_restaurants view with vector stamp card design fields appended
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
  business_category,
  booking_max_guests_per_slot,
  booking_min_party_size,
  booking_max_party_size,
  booking_auto_assign_table,
  booking_deposit_enabled,
  booking_deposit_min_guests,
  booking_deposit_amount,
  booking_deposit_per_guest,
  vat_dine_in_percent,
  vat_takeaway_percent,
  stamp_card_enabled,
  stamp_card_target,
  stamp_card_reward_title,
  branch_label,
  is_primary,
  group_name,
  stamp_card_bg,
  stamp_card_icon,
  stamp_card_bg_overlay
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
