-- Smart Booking Engine: Slot Alerts, Auto-Assign Table, Pacing Rules, Reminders & Source Tracking

-- 1. Pacing & Access Rules on restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS booking_max_guests_per_slot INTEGER NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS booking_min_party_size INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS booking_max_party_size INTEGER NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS booking_auto_assign_table BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Source Tracking & Reminder Flags on bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_source TEXT NOT NULL DEFAULT 'direct',
  ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS thank_you_sent BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_bookings_source
  ON public.bookings(restaurant_id, booking_source);
CREATE INDEX IF NOT EXISTS idx_bookings_reminders
  ON public.bookings(booking_date, status, reminder_sent);

-- 3. Notify Me / Slot Alerts table
CREATE TABLE IF NOT EXISTS public.slot_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  time_slot TEXT NOT NULL,
  party_size INTEGER NOT NULL DEFAULT 2 CHECK (party_size > 0),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'notified', 'booked', 'cancelled')),
  notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_slot_alerts_lookup
  ON public.slot_alerts(restaurant_id, booking_date, time_slot, status);

ALTER TABLE public.slot_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_slot_alerts" ON public.slot_alerts;
CREATE POLICY "owners_manage_slot_alerts"
  ON public.slot_alerts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = slot_alerts.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = slot_alerts.restaurant_id AND r.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.slot_alerts TO authenticated;
GRANT ALL ON public.slot_alerts TO service_role;

-- 4. Update public_restaurants view so /book/[restaurantSlug] can read safe pacing & auto-assign settings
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
  booking_auto_assign_table
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;
