-- Interactive Floor Plan Designer & Live Table Status table
CREATE TABLE IF NOT EXISTS public.venue_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  shape TEXT NOT NULL DEFAULT '4-seat'
    CHECK (shape IN ('2-seat', '4-seat', '6-seat', 'round-vip', 'station')),
  zone TEXT NOT NULL DEFAULT 'Main Dining Room',
  capacity INTEGER NOT NULL DEFAULT 2 CHECK (capacity > 0),
  x_pct NUMERIC NOT NULL DEFAULT 50,
  y_pct NUMERIC NOT NULL DEFAULT 50,
  rotation INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'occupied', 'reserved', 'cleaning')),
  active_guest_name TEXT,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  reserved_time TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venue_tables_restaurant_zone
  ON public.venue_tables(restaurant_id, zone);

ALTER TABLE public.venue_tables ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_venue_tables" ON public.venue_tables;
CREATE POLICY "owners_manage_venue_tables"
  ON public.venue_tables FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = venue_tables.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = venue_tables.restaurant_id AND r.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.venue_tables TO authenticated;
GRANT ALL ON public.venue_tables TO service_role;
