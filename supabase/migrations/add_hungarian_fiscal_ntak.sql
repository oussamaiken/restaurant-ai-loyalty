-- Hungarian Fiscal & Hospitality Compliance:
-- Számlázz.hu NAV E-Invoicing, NTAK Categorization & 1-Click Locked Daily Closures

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS szamlazz_agent_key text,
  ADD COLUMN IF NOT EXISTS szamlazz_prefix text NOT NULL DEFAULT 'OT',
  ADD COLUMN IF NOT EXISTS vat_mode text NOT NULL DEFAULT 'standard_hu',
  ADD COLUMN IF NOT EXISTS ntak_reg_number text;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS ntak_category text NOT NULL DEFAULT 'ETEL';

ALTER TABLE public.table_orders
  ADD COLUMN IF NOT EXISTS invoice_provider text,
  ADD COLUMN IF NOT EXISTS invoice_number text,
  ADD COLUMN IF NOT EXISTS invoice_pdf_url text,
  ADD COLUMN IF NOT EXISTS nav_status text,
  ADD COLUMN IF NOT EXISTS buyer_tax_number text,
  ADD COLUMN IF NOT EXISTS buyer_name text,
  ADD COLUMN IF NOT EXISTS buyer_address text;

CREATE TABLE IF NOT EXISTS public.daily_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  business_date date NOT NULL,
  expected_cash numeric(10, 2) NOT NULL DEFAULT 0,
  counted_cash numeric(10, 2) NOT NULL DEFAULT 0,
  cash_difference numeric(10, 2) NOT NULL DEFAULT 0,
  card_total numeric(10, 2) NOT NULL DEFAULT 0,
  orders_total numeric(10, 2) NOT NULL DEFAULT 0,
  nav_verified_count int NOT NULL DEFAULT 0,
  ntak_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_by text NOT NULL DEFAULT 'Cashier',
  closed_at timestamptz NOT NULL DEFAULT now(),
  is_locked boolean NOT NULL DEFAULT true,
  UNIQUE (restaurant_id, business_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_closures_restaurant_date
  ON public.daily_closures (restaurant_id, business_date DESC);

ALTER TABLE public.daily_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_closures FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage own daily_closures" ON public.daily_closures;
CREATE POLICY "Owners manage own daily_closures"
  ON public.daily_closures
  FOR ALL
  TO authenticated
  USING (
    restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
    )
  )
  WITH CHECK (
    restaurant_id IN (
      SELECT id FROM public.restaurants WHERE owner_id = auth.uid()
    )
  );

GRANT ALL ON TABLE public.daily_closures TO authenticated, service_role;
