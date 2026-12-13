import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { hasFeature } from '@/lib/plans';
import { hashPinScrypt } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  Database,
  StaffMember,
  StaffPayment,
  StaffPayoutFrequency,
  StaffSalaryCalcMode,
  StaffSchedule,
  StaffWorkLog,
} from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sanitizeStaffMember(m: StaffMember) {
  const { pin_code, ...safeMember } = m;
  return {
    ...safeMember,
    has_pin: Boolean(pin_code && pin_code.length > 0),
    base_rate: Number(m.base_rate || 0),
    payout_frequency: (m.payout_frequency ?? 'monthly') as StaffPayoutFrequency,
    default_payment_method: m.default_payment_method ?? 'cash',
    salary_calc_mode: (m.salary_calc_mode ?? 'fixed') as StaffSalaryCalcMode,
    standard_daily_hours: Number(m.standard_daily_hours ?? 8),
    monthly_working_days: Number(m.monthly_working_days ?? 26),
  };
}

function getMonthBounds(rawMonth?: string | null): {
  month: string;
  startDate: string;
  endDate: string;
} {
  const clean = (rawMonth ?? '').trim();
  const valid = /^\d{4}-\d{2}$/.test(clean)
    ? clean
    : new Date().toISOString().slice(0, 7);
  const [yStr, mStr] = valid.split('-');
  const year = Number(yStr);
  const monthNum = Number(mStr);
  const lastDay = new Date(year, monthNum, 0).getDate();
  return {
    month: valid,
    startDate: `${valid}-01`,
    endDate: `${valid}-${String(lastDay).padStart(2, '0')}`,
  };
}

function computePlannedHours(startTime: string, endTime: string, breakMinutes: number): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (
    !Number.isFinite(sh) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(eh) ||
    !Number.isFinite(em)
  ) {
    return 0;
  }
  const startMins = sh * 60 + sm;
  let endMins = eh * 60 + em;
  if (endMins <= startMins) {
    endMins += 24 * 60; // overnight shift (e.g. 16:00 -> 00:30)
  }
  const workedMins = Math.max(0, endMins - startMins - Math.max(0, breakMinutes));
  return round2(workedMins / 60);
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('staff_members')) ||
    Boolean(err.message?.includes('staff_work_logs')) ||
    Boolean(err.message?.includes('staff_payments'))
  );
}

function isMissingScheduleTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('staff_schedules'))
  );
}

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  if (!hasFeature(guard.restaurant.subscription_plan, 'payroll')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'ultimate' },
      { status: 403 }
    );
  }

  const { month, startDate, endDate } = getMonthBounds(
    request.nextUrl.searchParams.get('month')
  );
  // Optionally widen schedule fetch when a week straddles month boundaries
  const scheduleStart = request.nextUrl.searchParams.get('scheduleStart');
  const scheduleEnd = request.nextUrl.searchParams.get('scheduleEnd');
  const fetchSchedStart =
    scheduleStart && /^\d{4}-\d{2}-\d{2}$/.test(scheduleStart) && scheduleStart < startDate
      ? scheduleStart
      : startDate;
  const fetchSchedEnd =
    scheduleEnd && /^\d{4}-\d{2}-\d{2}$/.test(scheduleEnd) && scheduleEnd > endDate
      ? scheduleEnd
      : endDate;

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;

  const [membersRes, logsRes, paymentsRes, schedulesRes] = await Promise.all([
    admin
      .from('staff_members')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('is_active', { ascending: false })
      .order('full_name', { ascending: true }),
    admin
      .from('staff_work_logs')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('work_date', startDate)
      .lte('work_date', endDate)
      .order('work_date', { ascending: false })
      .order('created_at', { ascending: false }),
    admin
      .from('staff_payments')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .eq('period_month', month)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false }),
    admin
      .from('staff_schedules')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('shift_date', fetchSchedStart)
      .lte('shift_date', fetchSchedEnd)
      .order('shift_date', { ascending: true }),
  ]);

  if (
    isMissingTableError(membersRes.error) ||
    isMissingTableError(logsRes.error) ||
    isMissingTableError(paymentsRes.error)
  ) {
    return NextResponse.json({
      month,
      payrollTablesAvailable: false,
      scheduleTablesAvailable: false,
      members: [],
      workLogs: [],
      payments: [],
      schedules: [],
      workerSummaries: [],
      totals: {
        activeStaffCount: 0,
        totalMonthlyPayrollCost: 0,
        totalAdvancesPaid: 0,
        totalSalariesPaid: 0,
        totalRemainingBalanceDue: 0,
        totalOvertimeAndExtra: 0,
      },
    });
  }

  if (membersRes.error || logsRes.error || paymentsRes.error) {
    return NextResponse.json(
      {
        error:
          membersRes.error?.message ||
          logsRes.error?.message ||
          paymentsRes.error?.message ||
          'Failed loading payroll records',
      },
      { status: 500 }
    );
  }

  const scheduleTablesAvailable = !isMissingScheduleTableError(schedulesRes.error);

  const members = ((membersRes.data as StaffMember[] | null) ?? []).map(sanitizeStaffMember);

  const workLogs = ((logsRes.data as StaffWorkLog[] | null) ?? []).map((l) => ({
    ...l,
    hours_worked: Number(l.hours_worked || 0),
    extra_hours: Number(l.extra_hours ?? 0),
    overtime_multiplier: Number(l.overtime_multiplier ?? 1.5),
    shifts_count: Number(l.shifts_count || 0),
    tips_or_bonus: Number(l.tips_or_bonus || 0),
    extra_money: Number(l.extra_money ?? 0),
  }));

  const payments = ((paymentsRes.data as StaffPayment[] | null) ?? []).map((p) => ({
    ...p,
    amount: Number(p.amount || 0),
  }));

  const schedules = scheduleTablesAvailable
    ? ((schedulesRes.data as StaffSchedule[] | null) ?? []).map((sc) => ({
        ...sc,
        break_minutes: Number(sc.break_minutes || 0),
        planned_hours: Number(sc.planned_hours || 0),
        extra_hours: Number(sc.extra_hours || 0),
        overtime_multiplier: Number(sc.overtime_multiplier ?? 1.5),
        extra_money: Number(sc.extra_money || 0),
      }))
    : [];

  const logsByStaff = new Map<string, typeof workLogs>();
  for (const log of workLogs) {
    const list = logsByStaff.get(log.staff_id) ?? [];
    list.push(log);
    logsByStaff.set(log.staff_id, list);
  }

  const paymentsByStaff = new Map<string, typeof payments>();
  for (const p of payments) {
    const list = paymentsByStaff.get(p.staff_id) ?? [];
    list.push(p);
    paymentsByStaff.set(p.staff_id, list);
  }

  const monthSchedulesByStaff = new Map<string, typeof schedules>();
  for (const sc of schedules) {
    if (sc.shift_date < startDate || sc.shift_date > endDate) continue;
    const list = monthSchedulesByStaff.get(sc.staff_id) ?? [];
    list.push(sc);
    monthSchedulesByStaff.set(sc.staff_id, list);
  }

  const workerSummaries = members.map((member) => {
    const mLogs = logsByStaff.get(member.id) ?? [];
    const mPayments = paymentsByStaff.get(member.id) ?? [];
    const mMonthSchedules = monthSchedulesByStaff.get(member.id) ?? [];

    const loggedDates = new Set(mLogs.map((l) => l.work_date));
    const countableSchedules = mMonthSchedules.filter(
      (sc) => sc.status === 'scheduled' || sc.status === 'completed'
    );
    // Avoid double-counting a day that already has a manual work_log override
    const nonOverlappingSchedules = countableSchedules.filter(
      (sc) => !loggedDates.has(sc.shift_date)
    );

    const scheduledHours = round2(
      countableSchedules.reduce((acc, sc) => acc + sc.planned_hours, 0)
    );
    const regularHours = round2(
      mLogs.reduce((acc, l) => acc + l.hours_worked, 0) +
        nonOverlappingSchedules.reduce((acc, sc) => acc + sc.planned_hours, 0)
    );
    const extraHours = round2(
      mLogs.reduce((acc, l) => acc + (l.extra_hours ?? 0), 0) +
        nonOverlappingSchedules.reduce((acc, sc) => acc + (sc.extra_hours ?? 0), 0)
    );
    const hoursWorked = round2(regularHours + extraHours);
    const shiftsLogged = round2(
      mLogs.reduce((acc, l) => acc + l.shifts_count, 0) + nonOverlappingSchedules.length
    );

    const tipsFromLogs = round2(mLogs.reduce((acc, l) => acc + l.tips_or_bonus, 0));
    const extraMoney = round2(
      mLogs.reduce((acc, l) => acc + (l.extra_money ?? 0), 0) +
        nonOverlappingSchedules.reduce((acc, sc) => acc + (sc.extra_money ?? 0), 0)
    );

    const advancesPaid = round2(
      mPayments.filter((p) => p.payment_type === 'advance').reduce((acc, p) => acc + p.amount, 0)
    );
    const salariesPaid = round2(
      mPayments.filter((p) => p.payment_type === 'salary').reduce((acc, p) => acc + p.amount, 0)
    );
    const bonusPaid = round2(
      mPayments.filter((p) => p.payment_type === 'bonus').reduce((acc, p) => acc + p.amount, 0)
    );

    const stdDailyHours = member.standard_daily_hours || 8;
    const stdMonthDays = member.monthly_working_days || 26;

    let effectiveHourlyRate = 0;
    if (member.pay_type === 'hourly') {
      effectiveHourlyRate = member.base_rate;
    } else if (member.pay_type === 'daily') {
      effectiveHourlyRate = member.base_rate / stdDailyHours;
    } else {
      effectiveHourlyRate = member.base_rate / (stdMonthDays * stdDailyHours);
    }

    const hasActivity =
      regularHours > 0 || extraHours > 0 || shiftsLogged > 0 || mPayments.length > 0;

    let baseEarned = 0;
    if (member.pay_type === 'hourly') {
      baseEarned = round2(regularHours * member.base_rate);
    } else if (member.pay_type === 'daily') {
      baseEarned =
        member.salary_calc_mode === 'schedule_hours'
          ? round2(regularHours * effectiveHourlyRate)
          : round2(shiftsLogged * member.base_rate);
    } else {
      baseEarned =
        member.salary_calc_mode === 'schedule_hours'
          ? round2(regularHours * effectiveHourlyRate)
          : member.is_active || hasActivity
            ? round2(member.base_rate)
            : 0;
    }

    const overtimeEarned = round2(
      mLogs.reduce(
        (acc, l) =>
          acc + (l.extra_hours ?? 0) * effectiveHourlyRate * (l.overtime_multiplier ?? 1.5),
        0
      ) +
        nonOverlappingSchedules.reduce(
          (acc, sc) =>
            acc +
            (sc.extra_hours ?? 0) * effectiveHourlyRate * (sc.overtime_multiplier ?? 1.5),
          0
        )
    );

    const tipsAndBonuses = round2(tipsFromLogs + bonusPaid);
    const extraPayTotal = round2(overtimeEarned + extraMoney + tipsAndBonuses);
    const grossEarned = round2(baseEarned + extraPayTotal);
    const totalPaid = round2(advancesPaid + salariesPaid + bonusPaid);
    const netBalanceDue = round2(grossEarned - totalPaid);

    const freq = member.payout_frequency ?? 'monthly';
    let suggestedInstallment = Math.max(0, netBalanceDue);
    if (freq === 'weekly') {
      suggestedInstallment = Math.min(Math.max(0, netBalanceDue), round2(grossEarned / 4));
    } else if (freq === 'every_10_days') {
      suggestedInstallment = Math.min(Math.max(0, netBalanceDue), round2(grossEarned / 3));
    } else if (freq === 'biweekly') {
      suggestedInstallment = Math.min(Math.max(0, netBalanceDue), round2(grossEarned / 2));
    } else if (freq === 'daily') {
      suggestedInstallment = Math.min(
        Math.max(0, netBalanceDue),
        round2(effectiveHourlyRate * stdDailyHours)
      );
    }

    return {
      staff_id: member.id,
      scheduledHours,
      regularHours,
      extraHours,
      hoursWorked,
      shiftsLogged,
      effectiveHourlyRate: round2(effectiveHourlyRate),
      overtimeEarned,
      extraMoney,
      tipsFromLogs,
      bonusPaid,
      tipsAndBonuses,
      extraPayTotal,
      baseEarned,
      grossEarned,
      advancesPaid,
      salariesPaid,
      totalPaid,
      netBalanceDue,
      suggestedInstallment: round2(suggestedInstallment),
    };
  });

  const totals = {
    activeStaffCount: members.filter((m) => m.is_active).length,
    totalMonthlyPayrollCost: round2(
      workerSummaries.reduce((acc, s) => acc + s.grossEarned, 0)
    ),
    totalAdvancesPaid: round2(
      workerSummaries.reduce((acc, s) => acc + s.advancesPaid, 0)
    ),
    totalSalariesPaid: round2(
      workerSummaries.reduce((acc, s) => acc + s.salariesPaid + s.bonusPaid, 0)
    ),
    totalRemainingBalanceDue: round2(
      workerSummaries.reduce((acc, s) => acc + Math.max(0, s.netBalanceDue), 0)
    ),
    totalOvertimeAndExtra: round2(
      workerSummaries.reduce((acc, s) => acc + s.overtimeEarned + s.extraMoney, 0)
    ),
  };

  return NextResponse.json({
    month,
    payrollTablesAvailable: true,
    scheduleTablesAvailable,
    members,
    workLogs,
    payments,
    schedules,
    workerSummaries,
    totals,
  });
}

const payoutFrequencyEnum = z.enum(['monthly', 'every_10_days', 'biweekly', 'weekly', 'daily']);
const paymentMethodEnum = z.enum(['cash', 'bank_transfer']);
const salaryCalcModeEnum = z.enum(['fixed', 'schedule_hours']);
const scheduleStatusEnum = z.enum(['scheduled', 'completed', 'absent', 'day_off']);

const createMemberSchema = z.object({
  entity: z.literal('member'),
  full_name: z.string().trim().min(1, 'Worker name is required').max(120),
  role: z.string().trim().min(1).max(60).default('Waiter'),
  phone: z.string().trim().max(40).nullable().optional().default(''),
  pin_code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'PIN must be 4 digits')
    .or(z.literal(''))
    .nullable()
    .optional(),
  pay_type: z.enum(['hourly', 'daily', 'monthly']).default('monthly'),
  payout_frequency: payoutFrequencyEnum.default('monthly'),
  default_payment_method: paymentMethodEnum.default('cash'),
  salary_calc_mode: salaryCalcModeEnum.default('fixed'),
  standard_daily_hours: z.coerce.number().min(1).max(24).default(8),
  monthly_working_days: z.coerce.number().int().min(1).max(31).default(26),
  base_rate: z.coerce.number().min(0).max(9999999),
  is_active: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).nullable().optional().default(''),
}).strict();

const createWorkLogSchema = z.object({
  entity: z.literal('work_log'),
  staff_id: z.string().uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid work date YYYY-MM-DD required'),
  hours_worked: z.coerce.number().min(0).max(24).default(8),
  extra_hours: z.coerce.number().min(0).max(24).default(0),
  overtime_multiplier: z.coerce.number().min(1).max(5).default(1.5),
  shifts_count: z.coerce.number().min(0).max(10).default(1),
  tips_or_bonus: z.coerce.number().min(0).max(9999999).default(0),
  extra_money: z.coerce.number().min(0).max(9999999).default(0),
  notes: z.string().trim().max(400).nullable().optional().default(''),
}).strict();

const createPaymentSchema = z.object({
  entity: z.literal('payment'),
  staff_id: z.string().uuid(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid payment date YYYY-MM-DD required'),
  period_month: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
  payment_type: z.enum(['salary', 'advance', 'bonus']).default('salary'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than zero').max(9999999),
  payment_method: paymentMethodEnum.default('cash'),
  notes: z.string().trim().max(400).nullable().optional().default(''),
}).strict();

const upsertScheduleSchema = z.object({
  entity: z.literal('schedule'),
  staff_id: z.string().uuid(),
  shift_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid shift date YYYY-MM-DD required'),
  start_time: z.string().regex(/^\d{2}:\d{2}$/).default('09:00'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/).default('17:00'),
  break_minutes: z.coerce.number().int().min(0).max(240).default(0),
  planned_hours: z.coerce.number().min(0).max(24).optional(),
  extra_hours: z.coerce.number().min(0).max(24).default(0),
  overtime_multiplier: z.coerce.number().min(1).max(5).default(1.5),
  extra_money: z.coerce.number().min(0).max(9999999).default(0),
  station: z.string().trim().max(80).nullable().optional().default(''),
  status: scheduleStatusEnum.default('scheduled'),
  notes: z.string().trim().max(400).nullable().optional().default(''),
}).strict();

const copyWeekScheduleSchema = z.object({
  entity: z.literal('copy_week'),
  source_week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  target_week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict();

const payrollPostSchema = z.discriminatedUnion('entity', [
  createMemberSchema,
  createWorkLogSchema,
  createPaymentSchema,
  upsertScheduleSchema,
  copyWeekScheduleSchema,
]);

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  if (!hasFeature(guard.restaurant.subscription_plan, 'payroll')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'ultimate' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = payrollPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid payroll input' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const input = parsed.data;

  if (input.entity === 'member') {
    const insertPayload: Database['public']['Tables']['staff_members']['Insert'] = {
      restaurant_id: restaurantId,
      full_name: input.full_name,
      role: input.role,
      phone: input.phone ?? '',
      pay_type: input.pay_type,
      payout_frequency: input.payout_frequency,
      default_payment_method: input.default_payment_method,
      salary_calc_mode: input.salary_calc_mode,
      standard_daily_hours: round2(input.standard_daily_hours),
      monthly_working_days: input.monthly_working_days,
      base_rate: round2(input.base_rate),
      is_active: input.is_active,
      notes: input.notes ?? '',
    };
    if (input.pin_code && input.pin_code.length === 4) {
      insertPayload.pin_code = hashPinScrypt(input.pin_code);
    }

    const { data, error } = await admin
      .from('staff_members')
      .insert(insertPayload)
      .select('*')
      .single<StaffMember>();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not add staff member' },
        { status: isMissingTableError(error) ? 503 : 500 }
      );
    }

    return NextResponse.json(
      { member: sanitizeStaffMember(data) },
      { status: 201 }
    );
  }

  if (input.entity === 'copy_week') {
    const srcEnd = addDaysIso(input.source_week_start, 6);
    const { data: sourceShifts, error: srcErr } = await admin
      .from('staff_schedules')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('shift_date', input.source_week_start)
      .lte('shift_date', srcEnd);

    if (srcErr) {
      return NextResponse.json(
        { error: srcErr.message || 'Could not read source week schedule' },
        { status: isMissingScheduleTableError(srcErr) ? 503 : 500 }
      );
    }

    const srcList = (sourceShifts as StaffSchedule[] | null) ?? [];
    if (srcList.length === 0) {
      return NextResponse.json(
        { error: 'No shifts found in previous week to copy' },
        { status: 400 }
      );
    }

    const [sy, sm, sd] = input.source_week_start.split('-').map(Number);
    const [ty, tm, td] = input.target_week_start.split('-').map(Number);
    const dayOffset = Math.round(
      (Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / (24 * 60 * 60 * 1000)
    );

    const rowsToUpsert = srcList.map((sc) => ({
      restaurant_id: restaurantId,
      staff_id: sc.staff_id,
      shift_date: addDaysIso(sc.shift_date, dayOffset),
      start_time: sc.start_time,
      end_time: sc.end_time,
      break_minutes: sc.break_minutes,
      planned_hours: Number(sc.planned_hours),
      extra_hours: 0,
      overtime_multiplier: Number(sc.overtime_multiplier ?? 1.5),
      extra_money: 0,
      station: sc.station,
      status: sc.status === 'day_off' ? ('day_off' as const) : ('scheduled' as const),
      notes: sc.notes,
    }));

    const { error: upsertErr } = await admin
      .from('staff_schedules')
      .upsert(rowsToUpsert, { onConflict: 'staff_id,shift_date' });

    if (upsertErr) {
      console.error('[API /admin/payroll copy_week] Error:', upsertErr);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }

    return NextResponse.json({ copiedCount: rowsToUpsert.length }, { status: 201 });
  }

  // Verify worker belongs to this restaurant before logging work, schedules, or payments
  const { data: ownedWorker } = await admin
    .from('staff_members')
    .select('id')
    .eq('id', input.staff_id)
    .eq('restaurant_id', restaurantId)
    .maybeSingle<{ id: string }>();

  if (!ownedWorker) {
    return NextResponse.json({ error: 'Staff member not found' }, { status: 404 });
  }

  if (input.entity === 'schedule') {
    const computedHours =
      input.status === 'absent' || input.status === 'day_off'
        ? 0
        : input.planned_hours !== undefined
          ? round2(input.planned_hours)
          : computePlannedHours(input.start_time, input.end_time, input.break_minutes);

    const { data, error } = await admin
      .from('staff_schedules')
      .upsert(
        {
          restaurant_id: restaurantId,
          staff_id: input.staff_id,
          shift_date: input.shift_date,
          start_time: input.start_time,
          end_time: input.end_time,
          break_minutes: input.break_minutes,
          planned_hours: computedHours,
          extra_hours:
            input.status === 'absent' || input.status === 'day_off'
              ? 0
              : round2(input.extra_hours),
          overtime_multiplier: round2(input.overtime_multiplier),
          extra_money:
            input.status === 'absent' || input.status === 'day_off'
              ? 0
              : round2(input.extra_money),
          station: input.station ?? '',
          status: input.status,
          notes: input.notes ?? '',
        },
        { onConflict: 'staff_id,shift_date' }
      )
      .select('*')
      .single<StaffSchedule>();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not save schedule shift' },
        { status: isMissingScheduleTableError(error) ? 503 : 500 }
      );
    }

    return NextResponse.json({ schedule: data }, { status: 201 });
  }

  if (input.entity === 'work_log') {
    const { data, error } = await admin
      .from('staff_work_logs')
      .insert({
        restaurant_id: restaurantId,
        staff_id: input.staff_id,
        work_date: input.work_date,
        hours_worked: round2(input.hours_worked),
        extra_hours: round2(input.extra_hours),
        overtime_multiplier: round2(input.overtime_multiplier),
        shifts_count: round2(input.shifts_count),
        tips_or_bonus: round2(input.tips_or_bonus),
        extra_money: round2(input.extra_money),
        notes: input.notes ?? '',
      })
      .select('*')
      .single<StaffWorkLog>();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not save shift/work log' },
        { status: isMissingTableError(error) ? 503 : 500 }
      );
    }

    return NextResponse.json(
      {
        workLog: {
          ...data,
          hours_worked: Number(data.hours_worked),
          extra_hours: Number(data.extra_hours ?? 0),
          overtime_multiplier: Number(data.overtime_multiplier ?? 1.5),
          shifts_count: Number(data.shifts_count),
          tips_or_bonus: Number(data.tips_or_bonus),
          extra_money: Number(data.extra_money ?? 0),
        },
      },
      { status: 201 }
    );
  }

  const periodMonth = input.period_month?.trim() || input.payment_date.slice(0, 7);
  const { data, error } = await admin
    .from('staff_payments')
    .insert({
      restaurant_id: restaurantId,
      staff_id: input.staff_id,
      payment_date: input.payment_date,
      period_month: periodMonth,
      payment_type: input.payment_type,
      amount: round2(input.amount),
      payment_method: input.payment_method,
      notes: input.notes ?? '',
    })
    .select('*')
    .single<StaffPayment>();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Could not record staff payment' },
      { status: isMissingTableError(error) ? 503 : 500 }
    );
  }

  return NextResponse.json({ payment: { ...data, amount: Number(data.amount) } }, { status: 201 });
}

const patchMemberSchema = z.object({
  entity: z.literal('member'),
  id: z.string().uuid(),
  full_name: z.string().trim().min(1).max(120).optional(),
  role: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  pin_code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'PIN must be 4 digits')
    .or(z.literal(''))
    .nullable()
    .optional(),
  pay_type: z.enum(['hourly', 'daily', 'monthly']).optional(),
  payout_frequency: payoutFrequencyEnum.optional(),
  default_payment_method: paymentMethodEnum.optional(),
  salary_calc_mode: salaryCalcModeEnum.optional(),
  standard_daily_hours: z.coerce.number().min(1).max(24).optional(),
  monthly_working_days: z.coerce.number().int().min(1).max(31).optional(),
  base_rate: z.coerce.number().min(0).max(9999999).optional(),
  is_active: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
}).strict();

const patchWorkLogSchema = z.object({
  entity: z.literal('work_log'),
  id: z.string().uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hours_worked: z.coerce.number().min(0).max(24).optional(),
  extra_hours: z.coerce.number().min(0).max(24).optional(),
  overtime_multiplier: z.coerce.number().min(1).max(5).optional(),
  shifts_count: z.coerce.number().min(0).max(10).optional(),
  tips_or_bonus: z.coerce.number().min(0).max(9999999).optional(),
  extra_money: z.coerce.number().min(0).max(9999999).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
}).strict();

const patchPaymentSchema = z.object({
  entity: z.literal('payment'),
  id: z.string().uuid(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  period_month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  payment_type: z.enum(['salary', 'advance', 'bonus']).optional(),
  amount: z.coerce.number().min(0.01).max(9999999).optional(),
  payment_method: paymentMethodEnum.optional(),
  notes: z.string().trim().max(400).nullable().optional(),
}).strict();

const patchScheduleSchema = z.object({
  entity: z.literal('schedule'),
  id: z.string().uuid(),
  start_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  end_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  break_minutes: z.coerce.number().int().min(0).max(240).optional(),
  planned_hours: z.coerce.number().min(0).max(24).optional(),
  extra_hours: z.coerce.number().min(0).max(24).optional(),
  overtime_multiplier: z.coerce.number().min(1).max(5).optional(),
  extra_money: z.coerce.number().min(0).max(9999999).optional(),
  station: z.string().trim().max(80).nullable().optional(),
  status: scheduleStatusEnum.optional(),
  notes: z.string().trim().max(400).nullable().optional(),
}).strict();

const deletePayrollQuerySchema = z
  .object({
    entity: z.enum(['member', 'work_log', 'payment', 'schedule']),
    id: z.string().trim().uuid('Valid UUID id required'),
  })
  .strict();

const payrollPatchSchema = z.discriminatedUnion('entity', [
  patchMemberSchema,
  patchWorkLogSchema,
  patchPaymentSchema,
  patchScheduleSchema,
]);

export async function PATCH(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  if (!hasFeature(guard.restaurant.subscription_plan, 'payroll')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'ultimate' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = payrollPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid payroll update' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const input = parsed.data;

  if (input.entity === 'member') {
    const patch: Database['public']['Tables']['staff_members']['Update'] = {};
    if (input.full_name !== undefined) patch.full_name = input.full_name;
    if (input.role !== undefined) patch.role = input.role;
    if (input.phone !== undefined) patch.phone = input.phone ?? '';
    if (input.pin_code !== undefined) {
      patch.pin_code = input.pin_code ? hashPinScrypt(input.pin_code) : '';
    }
    if (input.pay_type !== undefined) patch.pay_type = input.pay_type;
    if (input.payout_frequency !== undefined) patch.payout_frequency = input.payout_frequency;
    if (input.default_payment_method !== undefined) {
      patch.default_payment_method = input.default_payment_method;
    }
    if (input.salary_calc_mode !== undefined) patch.salary_calc_mode = input.salary_calc_mode;
    if (input.standard_daily_hours !== undefined) {
      patch.standard_daily_hours = round2(input.standard_daily_hours);
    }
    if (input.monthly_working_days !== undefined) {
      patch.monthly_working_days = input.monthly_working_days;
    }
    if (input.base_rate !== undefined) patch.base_rate = round2(input.base_rate);
    if (input.is_active !== undefined) patch.is_active = input.is_active;
    if (input.notes !== undefined) patch.notes = input.notes ?? '';

    const { data, error } = await admin
      .from('staff_members')
      .update(patch)
      .eq('id', input.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .single<StaffMember>();

    if (error || !data) {
      console.error('[API /admin/payroll PATCH member] Error:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
    return NextResponse.json({ member: sanitizeStaffMember(data) });
  }

  if (input.entity === 'work_log') {
    const patch: Database['public']['Tables']['staff_work_logs']['Update'] = {};
    if (input.work_date !== undefined) patch.work_date = input.work_date;
    if (input.hours_worked !== undefined) patch.hours_worked = round2(input.hours_worked);
    if (input.extra_hours !== undefined) patch.extra_hours = round2(input.extra_hours);
    if (input.overtime_multiplier !== undefined) {
      patch.overtime_multiplier = round2(input.overtime_multiplier);
    }
    if (input.shifts_count !== undefined) patch.shifts_count = round2(input.shifts_count);
    if (input.tips_or_bonus !== undefined) patch.tips_or_bonus = round2(input.tips_or_bonus);
    if (input.extra_money !== undefined) patch.extra_money = round2(input.extra_money);
    if (input.notes !== undefined) patch.notes = input.notes ?? '';

    const { data, error } = await admin
      .from('staff_work_logs')
      .update(patch)
      .eq('id', input.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .single<StaffWorkLog>();

    if (error || !data) {
      console.error('[API /admin/payroll PATCH work_log] Error:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
    return NextResponse.json({ workLog: data });
  }

  if (input.entity === 'schedule') {
    const patch: Database['public']['Tables']['staff_schedules']['Update'] = {};
    if (input.start_time !== undefined) patch.start_time = input.start_time;
    if (input.end_time !== undefined) patch.end_time = input.end_time;
    if (input.break_minutes !== undefined) patch.break_minutes = input.break_minutes;
    if (input.planned_hours !== undefined) patch.planned_hours = round2(input.planned_hours);
    if (input.extra_hours !== undefined) patch.extra_hours = round2(input.extra_hours);
    if (input.overtime_multiplier !== undefined) {
      patch.overtime_multiplier = round2(input.overtime_multiplier);
    }
    if (input.extra_money !== undefined) patch.extra_money = round2(input.extra_money);
    if (input.station !== undefined) patch.station = input.station ?? '';
    if (input.status !== undefined) patch.status = input.status;
    if (input.notes !== undefined) patch.notes = input.notes ?? '';

    const { data, error } = await admin
      .from('staff_schedules')
      .update(patch)
      .eq('id', input.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .single<StaffSchedule>();

    if (error || !data) {
      console.error('[API /admin/payroll PATCH schedule] Error:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
    return NextResponse.json({ schedule: data });
  }

  const patch: Database['public']['Tables']['staff_payments']['Update'] = {};
  if (input.payment_date !== undefined) patch.payment_date = input.payment_date;
  if (input.period_month !== undefined) patch.period_month = input.period_month;
  if (input.payment_type !== undefined) patch.payment_type = input.payment_type;
  if (input.amount !== undefined) patch.amount = round2(input.amount);
  if (input.payment_method !== undefined) patch.payment_method = input.payment_method;
  if (input.notes !== undefined) patch.notes = input.notes ?? '';

  const { data, error } = await admin
    .from('staff_payments')
    .update(patch)
    .eq('id', input.id)
    .eq('restaurant_id', restaurantId)
    .select('*')
    .single<StaffPayment>();

  if (error || !data) {
    console.error('[API /admin/payroll PATCH payment] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
  return NextResponse.json({ payment: data });
}

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  if (!hasFeature(guard.restaurant.subscription_plan, 'payroll')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'ultimate' },
      { status: 403 }
    );
  }

  const parsedQuery = deletePayrollQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues[0]?.message || 'Valid entity and UUID id required' },
      { status: 400 }
    );
  }
  const { entity, id } = parsedQuery.data;

  const admin = createAdminClient();
  const tableName =
    entity === 'member'
      ? 'staff_members'
      : entity === 'work_log'
        ? 'staff_work_logs'
        : entity === 'schedule'
          ? 'staff_schedules'
          : 'staff_payments';

  const { error } = await admin
    .from(tableName)
    .delete()
    .eq('id', id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    console.error('[API /admin/payroll DELETE] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
