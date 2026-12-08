-- Track per-chair occupancy count on floor plan tables
ALTER TABLE public.venue_tables
  ADD COLUMN IF NOT EXISTS seated_count INTEGER NOT NULL DEFAULT 0 CHECK (seated_count >= 0);
