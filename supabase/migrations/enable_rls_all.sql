-- ==============================================================================
-- Idempotent Full RLS Enablement, Force RLS & Owner-Isolation Policies
-- Applies to all tables in public schema
-- ==============================================================================

-- 1. Enable AND Force RLS on every existing table in public
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', rec.tablename);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', rec.tablename);
  END LOOP;
END $$;

-- 2. Direct user-owned tables: restaurants & subscriptions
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

DROP POLICY IF EXISTS "users_read_own_subscription" ON public.subscriptions;
CREATE POLICY "users_read_own_subscription"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 3. Minimal public read policies (available menu items & active wheel prizes)
DROP POLICY IF EXISTS "public_read_available_menu_items" ON public.menu_items;
CREATE POLICY "public_read_available_menu_items"
  ON public.menu_items FOR SELECT TO anon, authenticated
  USING (is_available = TRUE);

DROP POLICY IF EXISTS "public_read_active_wheel_prizes" ON public.wheel_prizes;
CREATE POLICY "public_read_active_wheel_prizes"
  ON public.wheel_prizes FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- 4. Owner-isolated policies for all restaurant_id-scoped tables
DO $$
DECLARE
  t TEXT;
  rest_tables TEXT[] := ARRAY[
    'menu_items',
    'customers',
    'rewards',
    'feedback',
    'wheel_prizes',
    'bookings',
    'venue_tables',
    'slot_alerts',
    'table_orders',
    'staff_members',
    'staff_work_logs',
    'staff_schedules',
    'staff_payments',
    'inventory_items',
    'menu_item_recipes',
    'business_expenses',
    'daily_z_reports'
  ];
BEGIN
  FOREACH t IN ARRAY rest_tables LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'owners_manage_' || t, t);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated ' ||
        'USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = %I.restaurant_id AND r.owner_id = auth.uid())) ' ||
        'WITH CHECK (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = %I.restaurant_id AND r.owner_id = auth.uid()));',
        'owners_manage_' || t, t, t, t
      );
    END IF;
  END LOOP;
END $$;

-- Read-only analytics/log tables for owners
DROP POLICY IF EXISTS "owners_read_chat_logs" ON public.chat_logs;
CREATE POLICY "owners_read_chat_logs"
  ON public.chat_logs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = chat_logs.restaurant_id AND r.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_read_qr_scans" ON public.qr_scans;
CREATE POLICY "owners_read_qr_scans"
  ON public.qr_scans FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurants r
      WHERE r.id = qr_scans.restaurant_id AND r.owner_id = auth.uid()
    )
  );

-- 5. Child table joined via parent order_id: table_order_items
DROP POLICY IF EXISTS "owners_manage_table_order_items" ON public.table_order_items;
CREATE POLICY "owners_manage_table_order_items"
  ON public.table_order_items FOR ALL TO authenticated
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

-- 6. Verification query
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
