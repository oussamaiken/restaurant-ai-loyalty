-- ==============================================================================
-- AI Restaurant Marketing & Loyalty Automation System
-- Complete Supabase PostgreSQL Schema, Indexes, Functions & RLS Policies
-- ==============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. RESTAURANTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  google_review_url TEXT NOT NULL DEFAULT '',
  welcome_offer_text TEXT NOT NULL DEFAULT 'Get a FREE Appetizer on your next visit!',
  staff_pin TEXT NOT NULL DEFAULT '1234' CHECK (staff_pin ~ '^[0-9]{4}$'),
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  currency TEXT NOT NULL DEFAULT 'USD',
  logo_url TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  gamification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  instagram_url TEXT NOT NULL DEFAULT '',
  facebook_url TEXT NOT NULL DEFAULT '',
  tiktok_url TEXT NOT NULL DEFAULT '',
  owner_email TEXT NOT NULL DEFAULT '',
  brand_primary_color TEXT NOT NULL DEFAULT '#D97706',
  brand_accent_color TEXT NOT NULL DEFAULT '#111827',
  sender_name TEXT NOT NULL DEFAULT '',
  twilio_sender_number TEXT NOT NULL DEFAULT '',
  business_category TEXT NOT NULL DEFAULT 'restaurant',
  booking_max_guests_per_slot INTEGER NOT NULL DEFAULT 24,
  booking_min_party_size INTEGER NOT NULL DEFAULT 1,
  booking_max_party_size INTEGER NOT NULL DEFAULT 12,
  booking_auto_assign_table BOOLEAN NOT NULL DEFAULT TRUE,
  booking_deposit_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  booking_deposit_min_guests INTEGER NOT NULL DEFAULT 4,
  booking_deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  booking_deposit_per_guest BOOLEAN NOT NULL DEFAULT FALSE,
  vat_dine_in_percent NUMERIC(5, 2) NOT NULL DEFAULT 27,
  vat_takeaway_percent NUMERIC(5, 2) NOT NULL DEFAULT 5,
  stamp_card_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  stamp_card_target INTEGER NOT NULL DEFAULT 4,
  stamp_card_reward_title TEXT NOT NULL DEFAULT 'Free Main Dish on Your Next Visit',
  payment_timing TEXT NOT NULL DEFAULT 'pay_after' CHECK (payment_timing IN ('pay_after', 'pay_before')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurants_owner_id ON public.restaurants(owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurants_slug ON public.restaurants(slug);

-- ------------------------------------------------------------------------------
-- 2. MENU ITEMS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  ingredients TEXT NOT NULL DEFAULT '',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT NOT NULL DEFAULT '',
  upsell_hint TEXT NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_id ON public.menu_items(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_available ON public.menu_items(restaurant_id, is_available);
CREATE INDEX IF NOT EXISTS idx_menu_items_category ON public.menu_items(restaurant_id, category);

-- ------------------------------------------------------------------------------
-- 3. CUSTOMERS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT NOT NULL,
  birth_month INTEGER NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  birth_day INTEGER NOT NULL CHECK (birth_day BETWEEN 1 AND 31),
  birth_year INTEGER CHECK (birth_year IS NULL OR (birth_year BETWEEN 1900 AND 2100)),
  loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
  visit_count INTEGER NOT NULL DEFAULT 0 CHECK (visit_count >= 0),
  referral_code TEXT NOT NULL,
  referred_by_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  access_token TEXT NOT NULL UNIQUE,
  table_number TEXT,
  last_scan_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  feedback_requested BOOLEAN NOT NULL DEFAULT FALSE,
  visit_stamps INTEGER NOT NULL DEFAULT 0 CHECK (visit_stamps >= 0),
  free_dishes_available INTEGER NOT NULL DEFAULT 0 CHECK (free_dishes_available >= 0),
  wallet_pass_serial TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_customers_restaurant_phone UNIQUE (restaurant_id, phone),
  CONSTRAINT uq_customers_restaurant_email UNIQUE (restaurant_id, email),
  CONSTRAINT uq_customers_restaurant_referral UNIQUE (restaurant_id, referral_code)
);

CREATE INDEX IF NOT EXISTS idx_customers_restaurant_id ON public.customers(restaurant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_access_token ON public.customers(access_token);
CREATE INDEX IF NOT EXISTS idx_customers_birthday ON public.customers(birth_month, birth_day);
CREATE INDEX IF NOT EXISTS idx_customers_feedback_pending
  ON public.customers(feedback_requested, last_scan_at)
  WHERE feedback_requested = FALSE;
CREATE INDEX IF NOT EXISTS idx_customers_referred_by ON public.customers(referred_by_customer_id);

-- ------------------------------------------------------------------------------
-- 4. REWARDS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('welcome', 'birthday', 'referral')),
  code TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'expired')),
  reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  redeemed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rewards_restaurant_code UNIQUE (restaurant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_rewards_restaurant_code ON public.rewards(restaurant_id, code);
CREATE INDEX IF NOT EXISTS idx_rewards_customer_id ON public.rewards(customer_id);
CREATE INDEX IF NOT EXISTS idx_rewards_active_reminder
  ON public.rewards(status, reminder_sent, created_at)
  WHERE status = 'active' AND reminder_sent = FALSE;
CREATE INDEX IF NOT EXISTS idx_rewards_expires_at ON public.rewards(expires_at);

-- ------------------------------------------------------------------------------
-- 5. FEEDBACK
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL DEFAULT '',
  guest_email TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  redirected_to_google BOOLEAN NOT NULL DEFAULT FALSE,
  google_bonus_awarded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_restaurant_id ON public.feedback(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_feedback_customer_id ON public.feedback(customer_id);
CREATE INDEX IF NOT EXISTS idx_feedback_rating ON public.feedback(restaurant_id, rating);

-- ------------------------------------------------------------------------------
-- 6. CHAT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  session_id TEXT,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_logs_restaurant_id ON public.chat_logs(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_chat_logs_customer_id ON public.chat_logs(customer_id);
CREATE INDEX IF NOT EXISTS idx_chat_logs_created_at ON public.chat_logs(restaurant_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 7. QR SCANS (Tracks Total Table QR Scans for Owner Analytics)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.qr_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_number TEXT,
  referral_code TEXT,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_scans_restaurant_id ON public.qr_scans(restaurant_id, scanned_at DESC);

-- ------------------------------------------------------------------------------
-- 8. WHEEL PRIZES (Gamified Spin-the-Wheel Welcome Offers)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wheel_prizes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#F59E0B',
  probability_weight INTEGER NOT NULL DEFAULT 25 CHECK (probability_weight >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wheel_prizes_restaurant_order
  ON public.wheel_prizes(restaurant_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS idx_wheel_prizes_active
  ON public.wheel_prizes(restaurant_id, is_active)
  WHERE is_active = TRUE;

-- ------------------------------------------------------------------------------
-- 9. SAAS SUBSCRIPTIONS (1-Restaurant Billing & Owner Limits)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'single_restaurant',
  status TEXT NOT NULL DEFAULT 'canceled' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled')),
  max_restaurants INTEGER NOT NULL DEFAULT 1 CHECK (max_restaurants >= 1),
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer ON public.subscriptions(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_subscription ON public.subscriptions(stripe_subscription_id);

-- ------------------------------------------------------------------------------
-- UPDATED_AT TRIGGER FOR RESTAURANTS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restaurants_updated_at ON public.restaurants;
CREATE TRIGGER trg_restaurants_updated_at
  BEFORE UPDATE ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_owner_restaurant_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_count INTEGER;
  v_max_restaurants INTEGER := 1;
  v_is_super_admin BOOLEAN := FALSE;
BEGIN
  SELECT COALESCE((u.raw_app_meta_data ->> 'role') = 'super_admin', FALSE)
  INTO v_is_super_admin
  FROM auth.users u
  WHERE u.id = NEW.owner_id;

  SELECT
    COALESCE(s.max_restaurants, 1),
    (COALESCE(v_is_super_admin, FALSE) OR COALESCE(s.is_super_admin, FALSE))
  INTO v_max_restaurants, v_is_super_admin
  FROM public.subscriptions s
  WHERE s.user_id = NEW.owner_id;

  IF v_is_super_admin THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*)
  INTO v_existing_count
  FROM public.restaurants r
  WHERE r.owner_id = NEW.owner_id
    AND (TG_OP = 'INSERT' OR r.id <> NEW.id);

  IF v_existing_count >= COALESCE(v_max_restaurants, 1) THEN
    RAISE EXCEPTION 'Each TablePulse AI account may manage at most % restaurant(s) on the current plan.', COALESCE(v_max_restaurants, 1)
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restaurants_enforce_owner_limit ON public.restaurants;
CREATE TRIGGER trg_restaurants_enforce_owner_limit
  BEFORE INSERT OR UPDATE OF owner_id ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_restaurant_limit();

-- ------------------------------------------------------------------------------
-- ATOMIC HELPER FUNCTIONS (SECURITY DEFINER for Server-Side Operations)
-- ------------------------------------------------------------------------------

-- Atomically increment customer loyalty points (and optionally visit count)
CREATE OR REPLACE FUNCTION public.award_customer_loyalty(
  p_customer_id UUID,
  p_points INTEGER,
  p_visits INTEGER DEFAULT 0
)
RETURNS public.customers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer public.customers;
BEGIN
  UPDATE public.customers
  SET
    loyalty_points = loyalty_points + GREATEST(p_points, 0),
    visit_count = visit_count + GREATEST(p_visits, 0)
  WHERE id = p_customer_id
  RETURNING * INTO v_customer;

  RETURN v_customer;
END;
$$;

-- Atomically redeem an active, unexpired reward and update customer + referrer points
CREATE OR REPLACE FUNCTION public.redeem_reward_atomic(
  p_restaurant_id UUID,
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reward public.rewards;
  v_customer public.customers;
  v_referrer public.customers;
  v_is_first_referral_conversion BOOLEAN := FALSE;
BEGIN
  -- Lock the reward row to prevent double-redemption race conditions
  SELECT *
  INTO v_reward
  FROM public.rewards
  WHERE restaurant_id = p_restaurant_id
    AND UPPER(code) = UPPER(TRIM(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Reward code not found for this restaurant.');
  END IF;

  IF v_reward.status = 'redeemed' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'This reward code has already been redeemed.');
  END IF;

  IF v_reward.status = 'expired' OR v_reward.expires_at <= NOW() THEN
    UPDATE public.rewards SET status = 'expired' WHERE id = v_reward.id;
    RETURN jsonb_build_object('ok', FALSE, 'error', 'This reward code has expired.');
  END IF;

  -- Mark reward as redeemed
  UPDATE public.rewards
  SET status = 'redeemed',
      redeemed_at = NOW()
  WHERE id = v_reward.id
  RETURNING * INTO v_reward;

  -- Increment customer visit_count (+1) and loyalty_points (+50)
  SELECT * INTO v_customer
  FROM public.customers
  WHERE id = v_reward.customer_id
  FOR UPDATE;

  v_is_first_referral_conversion := (v_customer.referred_by_customer_id IS NOT NULL AND v_customer.visit_count = 0);

  UPDATE public.customers
  SET visit_count = visit_count + 1,
      loyalty_points = loyalty_points + 50
  WHERE id = v_customer.id
  RETURNING * INTO v_customer;

  -- Credit referrer with +100 loyalty points on the referred customer's first redeemed visit
  IF v_is_first_referral_conversion THEN
    UPDATE public.customers
    SET loyalty_points = loyalty_points + 100
    WHERE id = v_customer.referred_by_customer_id
    RETURNING * INTO v_referrer;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'reward', to_jsonb(v_reward),
    'customer', to_jsonb(v_customer),
    'referrer', CASE WHEN v_referrer.id IS NOT NULL THEN to_jsonb(v_referrer) ELSE NULL END
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- BOOKED GUESTS & RESERVATIONS
-- ------------------------------------------------------------------------------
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
  deposit_required BOOLEAN NOT NULL DEFAULT FALSE,
  deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  deposit_status TEXT NOT NULL DEFAULT 'none'
    CHECK (deposit_status IN ('none', 'pending', 'paid', 'applied', 'forfeited')),
  deposit_payment_ref TEXT NOT NULL DEFAULT '',
  applied_order_id UUID REFERENCES public.table_orders(id) ON DELETE SET NULL,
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

-- ------------------------------------------------------------------------------
-- INTERACTIVE FLOOR PLAN & LIVE VENUE TABLES
-- ------------------------------------------------------------------------------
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
  seated_count INTEGER NOT NULL DEFAULT 0 CHECK (seated_count >= 0),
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

-- ------------------------------------------------------------------------------
-- SLOT AVAILABILITY ALERTS ("NOTIFY ME" WAITLIST)
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- TABLE ORDERS & ORDER ITEMS (POS + KDS + LIVE QR ORDER TRACKER)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.table_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id UUID REFERENCES public.venue_tables(id) ON DELETE SET NULL,
  table_label TEXT NOT NULL,
  tracking_code TEXT NOT NULL UNIQUE,
  order_type TEXT NOT NULL DEFAULT 'dine_in'
    CHECK (order_type IN ('dine_in', 'takeaway')),
  guest_name TEXT NOT NULL DEFAULT '',
  guest_phone TEXT NOT NULL DEFAULT '',
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  allergy_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'paid', 'void')),
  kitchen_stage TEXT NOT NULL DEFAULT 'received'
    CHECK (kitchen_stage IN ('received', 'preparing', 'ready', 'picked_up')),
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  service_charge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT
    CHECK (payment_method IS NULL OR payment_method IN ('cash', 'card', 'split')),
  amount_tendered NUMERIC(10, 2),
  change_due NUMERIC(10, 2),
  stock_deducted BOOLEAN NOT NULL DEFAULT FALSE,
  vat_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  net_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  vat_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  deposit_credited NUMERIC(10, 2) NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ready_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_table_orders_restaurant_status
  ON public.table_orders(restaurant_id, status);
CREATE INDEX IF NOT EXISTS idx_table_orders_kitchen_stage
  ON public.table_orders(restaurant_id, kitchen_stage);
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_orders_tracking_code
  ON public.table_orders(tracking_code);

CREATE TABLE IF NOT EXISTS public.table_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.table_orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  notes TEXT NOT NULL DEFAULT '',
  kitchen_status TEXT NOT NULL DEFAULT 'new'
    CHECK (kitchen_status IN ('new', 'preparing', 'served')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_table_order_items_order_id
  ON public.table_order_items(order_id);

ALTER TABLE public.table_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_table_orders" ON public.table_orders;
CREATE POLICY "owners_manage_table_orders"
  ON public.table_orders FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = table_orders.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = table_orders.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_table_order_items" ON public.table_order_items;
CREATE POLICY "owners_manage_table_order_items"
  ON public.table_order_items FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.table_orders o
      JOIN public.restaurants r ON r.id = o.restaurant_id
      WHERE o.id = table_order_items.order_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.table_orders o
      JOIN public.restaurants r ON r.id = o.restaurant_id
      WHERE o.id = table_order_items.order_id AND r.owner_id = auth.uid()
    )
  );

-- ------------------------------------------------------------------------------
-- PUBLIC SAFE VIEW (Excludes staff_pin and private owner fields for anon reads)
-- ------------------------------------------------------------------------------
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

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.menu_items TO anon;
GRANT SELECT ON public.public_restaurants TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_customer_loyalty(UUID, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_reward_atomic(UUID, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wheel_prizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_subscription" ON public.subscriptions;
CREATE POLICY "users_read_own_subscription"
  ON public.subscriptions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- RESTAURANTS: Owners have full CRUD on their own restaurants
DROP POLICY IF EXISTS "owners_select_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_select_own_restaurants"
  ON public.restaurants FOR SELECT
  TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_insert_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_insert_own_restaurants"
  ON public.restaurants FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_update_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_update_own_restaurants"
  ON public.restaurants FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_delete_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_delete_own_restaurants"
  ON public.restaurants FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- MENU ITEMS: Public can read available items; owners have full CRUD
DROP POLICY IF EXISTS "public_read_available_menu_items" ON public.menu_items;
CREATE POLICY "public_read_available_menu_items"
  ON public.menu_items FOR SELECT
  TO anon, authenticated
  USING (is_available = TRUE);

DROP POLICY IF EXISTS "owners_manage_menu_items" ON public.menu_items;
CREATE POLICY "owners_manage_menu_items"
  ON public.menu_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = menu_items.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- CUSTOMERS: Owners can read/manage their restaurant's customers; server API uses service_role
DROP POLICY IF EXISTS "owners_manage_customers" ON public.customers;
CREATE POLICY "owners_manage_customers"
  ON public.customers FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = customers.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = customers.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- REWARDS: Owners can read/manage their restaurant's rewards
DROP POLICY IF EXISTS "owners_manage_rewards" ON public.rewards;
CREATE POLICY "owners_manage_rewards"
  ON public.rewards FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = rewards.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = rewards.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- FEEDBACK: Owners can read/manage feedback for their restaurants
DROP POLICY IF EXISTS "owners_manage_feedback" ON public.feedback;
CREATE POLICY "owners_manage_feedback"
  ON public.feedback FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = feedback.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = feedback.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- CHAT LOGS: Owners can read chat logs for their restaurants
DROP POLICY IF EXISTS "owners_read_chat_logs" ON public.chat_logs;
CREATE POLICY "owners_read_chat_logs"
  ON public.chat_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = chat_logs.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- QR SCANS: Owners can read QR scan analytics for their restaurants
DROP POLICY IF EXISTS "owners_read_qr_scans" ON public.qr_scans;
CREATE POLICY "owners_read_qr_scans"
  ON public.qr_scans FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = qr_scans.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- WHEEL PRIZES: Public can read active prizes; owners have full CRUD
DROP POLICY IF EXISTS "public_read_active_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "public_read_active_wheel_prizes"
  ON public.wheel_prizes FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "owners_manage_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "owners_manage_wheel_prizes"
  ON public.wheel_prizes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = wheel_prizes.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = wheel_prizes.restaurant_id AND r.owner_id = auth.uid()
    )
  );


-- ------------------------------------------------------------------------------
-- STAFF, SHIFTS & PAYROLL MANAGEMENT
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Waiter',
  phone TEXT NOT NULL DEFAULT '',
  pay_type TEXT NOT NULL DEFAULT 'monthly'
    CHECK (pay_type IN ('hourly', 'daily', 'monthly')),
  payout_frequency TEXT NOT NULL DEFAULT 'monthly'
    CHECK (payout_frequency IN ('monthly', 'every_10_days', 'biweekly', 'weekly', 'daily')),
  default_payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (default_payment_method IN ('cash', 'bank_transfer')),
  salary_calc_mode TEXT NOT NULL DEFAULT 'fixed'
    CHECK (salary_calc_mode IN ('fixed', 'schedule_hours')),
  standard_daily_hours NUMERIC(4, 2) NOT NULL DEFAULT 8
    CHECK (standard_daily_hours > 0 AND standard_daily_hours <= 24),
  monthly_working_days INTEGER NOT NULL DEFAULT 26
    CHECK (monthly_working_days >= 1 AND monthly_working_days <= 31),
  base_rate NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_work_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  hours_worked NUMERIC(5, 2) NOT NULL DEFAULT 8 CHECK (hours_worked >= 0),
  extra_hours NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (extra_hours >= 0),
  overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5 CHECK (overtime_multiplier >= 1),
  shifts_count NUMERIC(4, 1) NOT NULL DEFAULT 1 CHECK (shifts_count >= 0),
  tips_or_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tips_or_bonus >= 0),
  extra_money NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (extra_money >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  shift_date DATE NOT NULL,
  start_time TEXT NOT NULL DEFAULT '09:00',
  end_time TEXT NOT NULL DEFAULT '17:00',
  break_minutes INTEGER NOT NULL DEFAULT 0 CHECK (break_minutes >= 0 AND break_minutes <= 240),
  planned_hours NUMERIC(5, 2) NOT NULL DEFAULT 8 CHECK (planned_hours >= 0),
  extra_hours NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (extra_hours >= 0),
  overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5 CHECK (overtime_multiplier >= 1),
  extra_money NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (extra_money >= 0),
  station TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'completed', 'absent', 'day_off')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (staff_id, shift_date)
);

CREATE TABLE IF NOT EXISTS public.staff_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  period_month TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'salary'
    CHECK (payment_type IN ('salary', 'advance', 'bonus')),
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'bank_transfer')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_members_restaurant
  ON public.staff_members(restaurant_id, is_active, full_name);
CREATE INDEX IF NOT EXISTS idx_staff_work_logs_restaurant_staff
  ON public.staff_work_logs(restaurant_id, staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_work_logs_restaurant_date
  ON public.staff_work_logs(restaurant_id, work_date);
CREATE INDEX IF NOT EXISTS idx_staff_payments_restaurant_staff
  ON public.staff_payments(restaurant_id, staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_payments_restaurant_period
  ON public.staff_payments(restaurant_id, period_month);
CREATE INDEX IF NOT EXISTS idx_staff_schedules_restaurant_date
  ON public.staff_schedules(restaurant_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_staff_schedules_restaurant_staff
  ON public.staff_schedules(restaurant_id, staff_id, shift_date);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_staff_members" ON public.staff_members;
CREATE POLICY "owners_manage_staff_members"
  ON public.staff_members FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_members.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_members.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_staff_work_logs" ON public.staff_work_logs;
CREATE POLICY "owners_manage_staff_work_logs"
  ON public.staff_work_logs FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_work_logs.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_work_logs.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_staff_payments" ON public.staff_payments;
CREATE POLICY "owners_manage_staff_payments"
  ON public.staff_payments FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_payments.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_payments.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_staff_schedules" ON public.staff_schedules;
CREATE POLICY "owners_manage_staff_schedules"
  ON public.staff_schedules FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_schedules.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = staff_schedules.restaurant_id AND r.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_work_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_schedules TO authenticated;
GRANT ALL ON public.staff_members TO service_role;
GRANT ALL ON public.staff_work_logs TO service_role;
GRANT ALL ON public.staff_payments TO service_role;
GRANT ALL ON public.staff_schedules TO service_role;

-- ------------------------------------------------------------------------------
-- INVENTORY, RECIPE COSTING, FINANCE EXPENSES & END-OF-DAY Z-REPORT
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'g', 'L', 'ml', 'pcs')),
  current_stock NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  min_stock_alert NUMERIC(12, 3) NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
  unit_cost NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  supplier_name TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.menu_item_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  quantity_required NUMERIC(12, 3) NOT NULL DEFAULT 1 CHECK (quantity_required > 0),
  UNIQUE (menu_item_id, inventory_item_id)
);

CREATE TABLE IF NOT EXISTS public.business_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category TEXT NOT NULL DEFAULT 'supplier_stock'
    CHECK (category IN ('supplier_stock', 'utilities', 'rent', 'maintenance', 'marketing', 'other')),
  vendor_name TEXT NOT NULL,
  invoice_number TEXT NOT NULL DEFAULT '',
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'card', 'bank_transfer')),
  receipt_image_url TEXT NOT NULL DEFAULT '',
  restock_inventory_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  restock_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (restock_quantity >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_z_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  report_date DATE NOT NULL DEFAULT CURRENT_DATE,
  closed_by TEXT NOT NULL DEFAULT 'Cashier',
  opening_float NUMERIC(10, 2) NOT NULL DEFAULT 0,
  expected_cash_sales NUMERIC(10, 2) NOT NULL DEFAULT 0,
  counted_cash NUMERIC(10, 2) NOT NULL DEFAULT 0,
  cash_difference NUMERIC(10, 2) NOT NULL DEFAULT 0,
  card_sales_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  split_sales_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_orders_count INTEGER NOT NULL DEFAULT 0,
  total_gross_sales NUMERIC(10, 2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_restaurant_stock
  ON public.inventory_items(restaurant_id, current_stock);
CREATE INDEX IF NOT EXISTS idx_menu_item_recipes_menu_item
  ON public.menu_item_recipes(menu_item_id);
CREATE INDEX IF NOT EXISTS idx_business_expenses_restaurant_date
  ON public.business_expenses(restaurant_id, expense_date);
CREATE INDEX IF NOT EXISTS idx_daily_z_reports_restaurant_date
  ON public.daily_z_reports(restaurant_id, report_date);

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_z_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_manage_inventory_items" ON public.inventory_items;
CREATE POLICY "owners_manage_inventory_items"
  ON public.inventory_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = inventory_items.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = inventory_items.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_menu_item_recipes" ON public.menu_item_recipes;
CREATE POLICY "owners_manage_menu_item_recipes"
  ON public.menu_item_recipes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = menu_item_recipes.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = menu_item_recipes.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_business_expenses" ON public.business_expenses;
CREATE POLICY "owners_manage_business_expenses"
  ON public.business_expenses FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = business_expenses.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = business_expenses.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_manage_daily_z_reports" ON public.daily_z_reports;
CREATE POLICY "owners_manage_daily_z_reports"
  ON public.daily_z_reports FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = daily_z_reports.restaurant_id AND r.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = daily_z_reports.restaurant_id AND r.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_item_recipes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_expenses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_z_reports TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
GRANT ALL ON public.menu_item_recipes TO service_role;
GRANT ALL ON public.business_expenses TO service_role;
GRANT ALL ON public.daily_z_reports TO service_role;
