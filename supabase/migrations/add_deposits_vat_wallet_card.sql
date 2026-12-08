-- Smart Booking Deposits, Automatic VAT Splitting, and Digital Stamp Card / Wallet Pass

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS booking_deposit_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS booking_deposit_min_guests INTEGER NOT NULL DEFAULT 4 CHECK (booking_deposit_min_guests >= 1),
  ADD COLUMN IF NOT EXISTS booking_deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (booking_deposit_amount >= 0),
  ADD COLUMN IF NOT EXISTS booking_deposit_per_guest BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS vat_dine_in_percent NUMERIC(5, 2) NOT NULL DEFAULT 27 CHECK (vat_dine_in_percent >= 0 AND vat_dine_in_percent <= 100),
  ADD COLUMN IF NOT EXISTS vat_takeaway_percent NUMERIC(5, 2) NOT NULL DEFAULT 5 CHECK (vat_takeaway_percent >= 0 AND vat_takeaway_percent <= 100),
  ADD COLUMN IF NOT EXISTS stamp_card_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS stamp_card_target INTEGER NOT NULL DEFAULT 4 CHECK (stamp_card_target >= 1 AND stamp_card_target <= 30),
  ADD COLUMN IF NOT EXISTS stamp_card_reward_title TEXT NOT NULL DEFAULT 'Free Main Dish on Your Next Visit';

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS deposit_required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  ADD COLUMN IF NOT EXISTS deposit_status TEXT NOT NULL DEFAULT 'none'
    CHECK (deposit_status IN ('none', 'pending', 'paid', 'applied', 'forfeited')),
  ADD COLUMN IF NOT EXISTS deposit_payment_ref TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS applied_order_id UUID REFERENCES public.table_orders(id) ON DELETE SET NULL;

ALTER TABLE public.table_orders
  ADD COLUMN IF NOT EXISTS vat_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vat_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deposit_credited NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS visit_stamps INTEGER NOT NULL DEFAULT 0 CHECK (visit_stamps >= 0),
  ADD COLUMN IF NOT EXISTS free_dishes_available INTEGER NOT NULL DEFAULT 0 CHECK (free_dishes_available >= 0),
  ADD COLUMN IF NOT EXISTS wallet_pass_serial TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_wallet_pass_serial
  ON public.customers(wallet_pass_serial)
  WHERE wallet_pass_serial IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_deposit_status
  ON public.bookings(restaurant_id, deposit_status);

CREATE INDEX IF NOT EXISTS idx_table_orders_booking_id
  ON public.table_orders(booking_id);

UPDATE public.customers
SET wallet_pass_serial = 'VL-' || UPPER(SUBSTR(MD5(id::text), 1, 8))
WHERE wallet_pass_serial IS NULL;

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
  stamp_card_reward_title
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
GRANT ALL ON public.restaurants, public.bookings, public.table_orders, public.customers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurants, public.bookings, public.table_orders, public.customers TO authenticated;
