-- Inventory & Recipe Costing, Supplier Invoices & Finance Ledger, and End-of-Day Z-Report

ALTER TABLE public.table_orders
  ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN NOT NULL DEFAULT FALSE;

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
