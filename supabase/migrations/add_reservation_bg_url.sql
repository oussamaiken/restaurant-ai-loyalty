-- Custom Background Image for Public Reservation Page (/book/[slug])

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS reservation_bg_url text;
