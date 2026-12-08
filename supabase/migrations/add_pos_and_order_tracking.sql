-- Integrated Table-Side POS, Kitchen Display System (KDS), and Live QR Order Tracker

-- 1. Extend existing menu_items with upsell hints & sort order cleanly
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  ingredients TEXT NOT NULL DEFAULT '',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT NOT NULL DEFAULT '',
  upsell_hint TEXT NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS upsell_hint TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_menu_items_sort
  ON public.menu_items(restaurant_id, sort_order, category);

-- 2. Table & Takeaway Orders (POS + KDS + Live Tracker)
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

-- 3. Line Items per Order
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

-- 4. RLS & Grants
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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_order_items TO authenticated;
GRANT ALL ON public.table_orders TO service_role;
GRANT ALL ON public.table_order_items TO service_role;

-- Optional Realtime publication for instant Order Tracker updates
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.table_orders;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;
