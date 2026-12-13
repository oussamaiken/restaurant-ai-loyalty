-- ==============================================================================
-- Strict Multi-Tenant Row-Level Security Isolation Policies
-- Ensures every authenticated user can ONLY SELECT/INSERT/UPDATE/DELETE
-- rows belonging to their own user_id or owned restaurant_id(s).
-- ==============================================================================

-- 1. Drop all existing policies across public schema tables for clean state
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I;',
      pol.policyname, pol.schemaname, pol.tablename
    );
  END LOOP;
END $$;

-- 2. Ensure RLS is enabled & forced on all public tables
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

-- 3. RESTAURANTS (owner_id = auth.uid())
CREATE POLICY "tenant_restaurants_select"
  ON public.restaurants FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

CREATE POLICY "tenant_restaurants_insert"
  ON public.restaurants FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "tenant_restaurants_update"
  ON public.restaurants FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "tenant_restaurants_delete"
  ON public.restaurants FOR DELETE TO authenticated
  USING (auth.uid() = owner_id);

-- 4. SUBSCRIPTIONS (user_id = auth.uid(); billing mutations remain service_role only)
CREATE POLICY "tenant_subscriptions_select"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 5. Minimal public read policies for guest QR menu & wheel
CREATE POLICY "public_read_available_menu_items"
  ON public.menu_items FOR SELECT TO anon, authenticated
  USING (is_available = TRUE);

CREATE POLICY "public_read_active_wheel_prizes"
  ON public.wheel_prizes FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- 6. Strict explicit SELECT / INSERT / UPDATE / DELETE isolation on every
--    restaurant_id-scoped table in public
DO $$
DECLARE
  t TEXT;
  rest_tables TEXT[] := ARRAY[
    'menu_items',
    'customers',
    'rewards',
    'feedback',
    'chat_logs',
    'qr_scans',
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
  cond TEXT;
BEGIN
  FOREACH t IN ARRAY rest_tables LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      cond := 'restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())';
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s);', 'tenant_' || t || '_select', t, cond);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s);', 'tenant_' || t || '_insert', t, cond);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s);', 'tenant_' || t || '_update', t, cond, cond);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (%s);', 'tenant_' || t || '_delete', t, cond);
    END IF;
  END LOOP;
END $$;

-- 7. TABLE ORDER ITEMS (scoped via parent table_orders.restaurant_id)
CREATE POLICY "tenant_table_order_items_select"
  ON public.table_order_items FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.table_orders
      WHERE restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())
    )
  );

CREATE POLICY "tenant_table_order_items_insert"
  ON public.table_order_items FOR INSERT TO authenticated
  WITH CHECK (
    order_id IN (
      SELECT id FROM public.table_orders
      WHERE restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())
    )
  );

CREATE POLICY "tenant_table_order_items_update"
  ON public.table_order_items FOR UPDATE TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.table_orders
      WHERE restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())
    )
  )
  WITH CHECK (
    order_id IN (
      SELECT id FROM public.table_orders
      WHERE restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())
    )
  );

CREATE POLICY "tenant_table_order_items_delete"
  ON public.table_order_items FOR DELETE TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.table_orders
      WHERE restaurant_id IN (SELECT id FROM public.restaurants WHERE owner_id = auth.uid())
    )
  );

-- 8. Verify policy coverage per table
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;
