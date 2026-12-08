-- Staff, Shifts & Payroll Management System

CREATE TABLE IF NOT EXISTS public.staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Waiter',
  phone TEXT NOT NULL DEFAULT '',
  pay_type TEXT NOT NULL DEFAULT 'monthly'
    CHECK (pay_type IN ('hourly', 'daily', 'monthly')),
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
  shifts_count NUMERIC(4, 1) NOT NULL DEFAULT 1 CHECK (shifts_count >= 0),
  tips_or_bonus NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (tips_or_bonus >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_payments ENABLE ROW LEVEL SECURITY;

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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_work_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_payments TO authenticated;
GRANT ALL ON public.staff_members TO service_role;
GRANT ALL ON public.staff_work_logs TO service_role;
GRANT ALL ON public.staff_payments TO service_role;
