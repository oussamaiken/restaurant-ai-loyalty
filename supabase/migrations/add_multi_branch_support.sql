-- ==============================================================================
-- Multi-Branch / Chain Owner Support for VisitLoop
-- Allows one owner account (auth.uid()) to create, manage, and switch across
-- multiple restaurant / cafe branches with unified chain-wide RLS and metrics.
-- ==============================================================================

-- 1. Extend public.restaurants with branch metadata
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS branch_label TEXT NOT NULL DEFAULT 'Main Branch',
  ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS group_name TEXT NOT NULL DEFAULT '';

-- Backfill is_primary = TRUE for each owner's earliest restaurant if none marked primary yet
WITH ranked AS (
  SELECT
    id,
    owner_id,
    ROW_NUMBER() OVER (PARTITION BY owner_id ORDER BY created_at ASC) AS rn,
    BOOL_OR(is_primary) OVER (PARTITION BY owner_id) AS has_primary
  FROM public.restaurants
)
UPDATE public.restaurants r
SET is_primary = TRUE
FROM ranked
WHERE r.id = ranked.id
  AND ranked.has_primary = FALSE
  AND ranked.rn = 1;

-- Ensure index supports fast owner multi-branch lookups
CREATE INDEX IF NOT EXISTS idx_restaurants_owner_primary
  ON public.restaurants(owner_id, is_primary DESC, created_at ASC);

-- 2. Remove any legacy single-restaurant-per-owner trigger / unique restriction
DROP TRIGGER IF EXISTS trg_restaurants_enforce_owner_limit ON public.restaurants;
DROP FUNCTION IF EXISTS public.enforce_owner_restaurant_limit();

DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  FOR v_constraint IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'restaurants'
      AND con.contype = 'u'
      AND pg_get_constraintdef(con.oid) ILIKE '%owner_id%'
  LOOP
    EXECUTE format('ALTER TABLE public.restaurants DROP CONSTRAINT IF EXISTS %I', v_constraint);
  END LOOP;
END $$;

-- 3. Update public_restaurants safe view (appends branch fields cleanly at the end)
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
  group_name
FROM public.restaurants;

GRANT SELECT ON public.public_restaurants TO anon, authenticated;

-- 4. Re-assert multi-branch owner RLS across all VisitLoop operational tables
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owners_select_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_select_own_restaurants"
  ON public.restaurants FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_insert_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_insert_own_restaurants"
  ON public.restaurants FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_update_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_update_own_restaurants"
  ON public.restaurants FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_delete_own_restaurants" ON public.restaurants;
CREATE POLICY "owners_delete_own_restaurants"
  ON public.restaurants FOR DELETE TO authenticated
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "owners_manage_venue_tables" ON public.venue_tables;
CREATE POLICY "owners_manage_venue_tables"
  ON public.venue_tables FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_table_orders" ON public.table_orders;
CREATE POLICY "owners_manage_table_orders"
  ON public.table_orders FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_bookings" ON public.bookings;
CREATE POLICY "owners_manage_bookings"
  ON public.bookings FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_menu_items" ON public.menu_items;
CREATE POLICY "owners_manage_menu_items"
  ON public.menu_items FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_inventory_items" ON public.inventory_items;
CREATE POLICY "owners_manage_inventory_items"
  ON public.inventory_items FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_menu_item_recipes" ON public.menu_item_recipes;
CREATE POLICY "owners_manage_menu_item_recipes"
  ON public.menu_item_recipes FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_business_expenses" ON public.business_expenses;
CREATE POLICY "owners_manage_business_expenses"
  ON public.business_expenses FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_staff_members" ON public.staff_members;
CREATE POLICY "owners_manage_staff_members"
  ON public.staff_members FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_staff_work_logs" ON public.staff_work_logs;
CREATE POLICY "owners_manage_staff_work_logs"
  ON public.staff_work_logs FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_staff_payments" ON public.staff_payments;
CREATE POLICY "owners_manage_staff_payments"
  ON public.staff_payments FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_daily_z_reports" ON public.daily_z_reports;
CREATE POLICY "owners_manage_daily_z_reports"
  ON public.daily_z_reports FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_customers" ON public.customers;
CREATE POLICY "owners_manage_customers"
  ON public.customers FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS "owners_manage_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "owners_manage_wheel_prizes"
  ON public.wheel_prizes FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()))
  WITH CHECK (restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid()));
