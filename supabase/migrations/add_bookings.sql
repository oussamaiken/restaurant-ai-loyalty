-- Booked Guests & Reservations table for Owner Dashboard & Host Stand Check-In
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  reference_code TEXT NOT NULL,
  guest_name TEXT NOT NULL,
  guest_phone TEXT NOT NULL DEFAULT '',
  guest_email TEXT NOT NULL DEFAULT '',
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  time_slot TEXT NOT NULL,
  party_size INTEGER NOT NULL DEFAULT 2 CHECK (party_size > 0),
  service_or_table TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  is_vip BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'checked_in', 'completed', 'cancelled', 'no_show')),
  checked_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_restaurant_date
  ON public.bookings(restaurant_id, booking_date, time_slot);
CREATE INDEX IF NOT EXISTS idx_bookings_restaurant_status
  ON public.bookings(restaurant_id, status);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_bookings" ON public.bookings;
CREATE POLICY "owners_manage_bookings"
  ON public.bookings FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = bookings.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = bookings.restaurant_id AND r.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookings TO authenticated;
GRANT ALL ON public.bookings TO service_role;
