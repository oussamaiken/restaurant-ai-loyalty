-- Upgrade Staff, Shifts & Payroll with Payout Cadence, Salary-from-Schedule Modes,
-- Extra Hours / Overtime, Extra Money, and Daily/Weekly Shift Schedules.

ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS payout_frequency TEXT NOT NULL DEFAULT 'monthly'
    CHECK (payout_frequency IN ('monthly', 'every_10_days', 'biweekly', 'weekly', 'daily')),
  ADD COLUMN IF NOT EXISTS default_payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (default_payment_method IN ('cash', 'bank_transfer')),
  ADD COLUMN IF NOT EXISTS salary_calc_mode TEXT NOT NULL DEFAULT 'fixed'
    CHECK (salary_calc_mode IN ('fixed', 'schedule_hours')),
  ADD COLUMN IF NOT EXISTS standard_daily_hours NUMERIC(4, 2) NOT NULL DEFAULT 8
    CHECK (standard_daily_hours > 0 AND standard_daily_hours <= 24),
  ADD COLUMN IF NOT EXISTS monthly_working_days INTEGER NOT NULL DEFAULT 26
    CHECK (monthly_working_days >= 1 AND monthly_working_days <= 31);

ALTER TABLE public.staff_work_logs
  ADD COLUMN IF NOT EXISTS extra_hours NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (extra_hours >= 0),
  ADD COLUMN IF NOT EXISTS overtime_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5 CHECK (overtime_multiplier >= 1),
  ADD COLUMN IF NOT EXISTS extra_money NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (extra_money >= 0);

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

CREATE INDEX IF NOT EXISTS idx_staff_schedules_restaurant_date
  ON public.staff_schedules(restaurant_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_staff_schedules_restaurant_staff
  ON public.staff_schedules(restaurant_id, staff_id, shift_date);

ALTER TABLE public.staff_schedules ENABLE ROW LEVEL SECURITY;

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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_schedules TO authenticated;
GRANT ALL ON public.staff_schedules TO service_role;
