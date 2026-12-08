import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, StaffMember, StaffPayment, StaffWorkLog } from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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

export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant profile not found' }, { status: 404 });
  }

  const { month, startDate, endDate } = getMonthBounds(
    request.nextUrl.searchParams.get('month')
  );
  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  const [membersRes, logsRes, paymentsRes] = await Promise.all([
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
  ]);

  if (
    isMissingTableError(membersRes.error) ||
    isMissingTableError(logsRes.error) ||
    isMissingTableError(paymentsRes.error)
  ) {
    return NextResponse.json({
      month,
      payrollTablesAvailable: false,
      members: [],
      workLogs: [],
      payments: [],
      workerSummaries: [],
      totals: {
        activeStaffCount: 0,
        totalMonthlyPayrollCost: 0,
        totalAdvancesPaid: 0,
        totalSalariesPaid: 0,
        totalRemainingBalanceDue: 0,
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

  const members = ((membersRes.data as StaffMember[] | null) ?? []).map((m) => ({
    ...m,
    base_rate: Number(m.base_rate || 0),
  }));
  const workLogs = ((logsRes.data as StaffWorkLog[] | null) ?? []).map((l) => ({
    ...l,
    hours_worked: Number(l.hours_worked || 0),
    shifts_count: Number(l.shifts_count || 0),
    tips_or_bonus: Number(l.tips_or_bonus || 0),
  }));
  const payments = ((paymentsRes.data as StaffPayment[] | null) ?? []).map((p) => ({
    ...p,
    amount: Number(p.amount || 0),
  }));

  const logsByStaff = new Map<string, StaffWorkLog[]>();
  for (const log of workLogs) {
    const list = logsByStaff.get(log.staff_id) ?? [];
    list.push(log);
    logsByStaff.set(log.staff_id, list);
  }

  const paymentsByStaff = new Map<string, StaffPayment[]>();
  for (const p of payments) {
    const list = paymentsByStaff.get(p.staff_id) ?? [];
    list.push(p);
    paymentsByStaff.set(p.staff_id, list);
  }

  const workerSummaries = members.map((member) => {
    const mLogs = logsByStaff.get(member.id) ?? [];
    const mPayments = paymentsByStaff.get(member.id) ?? [];

    const hoursWorked = round2(mLogs.reduce((acc, l) => acc + l.hours_worked, 0));
    const shiftsLogged = round2(mLogs.reduce((acc, l) => acc + l.shifts_count, 0));
    const tipsFromLogs = round2(mLogs.reduce((acc, l) => acc + l.tips_or_bonus, 0));

    const advancesPaid = round2(
      mPayments.filter((p) => p.payment_type === 'advance').reduce((acc, p) => acc + p.amount, 0)
    );
    const salariesPaid = round2(
      mPayments.filter((p) => p.payment_type === 'salary').reduce((acc, p) => acc + p.amount, 0)
    );
    const bonusPaid = round2(
      mPayments.filter((p) => p.payment_type === 'bonus').reduce((acc, p) => acc + p.amount, 0)
    );

    const hasActivity = hoursWorked > 0 || shiftsLogged > 0 || mPayments.length > 0;
    let baseEarned = 0;
    if (member.pay_type === 'monthly') {
      baseEarned = member.is_active || hasActivity ? round2(member.base_rate) : 0;
    } else if (member.pay_type === 'hourly') {
      baseEarned = round2(hoursWorked * member.base_rate);
    } else {
      baseEarned = round2(shiftsLogged * member.base_rate);
    }

    const tipsAndBonuses = round2(tipsFromLogs + bonusPaid);
    const grossEarned = round2(baseEarned + tipsAndBonuses);
    const totalPaid = round2(advancesPaid + salariesPaid + bonusPaid);
    const netBalanceDue = round2(grossEarned - totalPaid);

    return {
      staff_id: member.id,
      hoursWorked,
      shiftsLogged,
      tipsFromLogs,
      bonusPaid,
      tipsAndBonuses,
      baseEarned,
      grossEarned,
      advancesPaid,
      salariesPaid,
      totalPaid,
      netBalanceDue,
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
  };

  return NextResponse.json({
    month,
    payrollTablesAvailable: true,
    members,
    workLogs,
    payments,
    workerSummaries,
    totals,
  });
}

const createMemberSchema = z.object({
  entity: z.literal('member'),
  full_name: z.string().trim().min(1, 'Worker name is required').max(120),
  role: z.string().trim().min(1).max(60).default('Waiter'),
  phone: z.string().trim().max(40).nullable().optional().default(''),
  pay_type: z.enum(['hourly', 'daily', 'monthly']).default('monthly'),
  base_rate: z.coerce.number().min(0).max(999999),
  is_active: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).nullable().optional().default(''),
});

const createWorkLogSchema = z.object({
  entity: z.literal('work_log'),
  staff_id: z.string().uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid work date YYYY-MM-DD required'),
  hours_worked: z.coerce.number().min(0).max(24).default(8),
  shifts_count: z.coerce.number().min(0).max(10).default(1),
  tips_or_bonus: z.coerce.number().min(0).max(999999).default(0),
  notes: z.string().trim().max(400).nullable().optional().default(''),
});

const createPaymentSchema = z.object({
  entity: z.literal('payment'),
  staff_id: z.string().uuid(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid payment date YYYY-MM-DD required'),
  period_month: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
  payment_type: z.enum(['salary', 'advance', 'bonus']).default('salary'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than zero').max(999999),
  payment_method: z.enum(['cash', 'bank_transfer']).default('cash'),
  notes: z.string().trim().max(400).nullable().optional().default(''),
});

const payrollPostSchema = z.discriminatedUnion('entity', [
  createMemberSchema,
  createWorkLogSchema,
  createPaymentSchema,
]);

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant profile not found' }, { status: 404 });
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
  const restaurantId = ctx.restaurant.id;
  const input = parsed.data;

  if (input.entity === 'member') {
    const { data, error } = await admin
      .from('staff_members')
      .insert({
        restaurant_id: restaurantId,
        full_name: input.full_name,
        role: input.role,
        phone: input.phone ?? '',
        pay_type: input.pay_type,
        base_rate: round2(input.base_rate),
        is_active: input.is_active,
        notes: input.notes ?? '',
      })
      .select('*')
      .single<StaffMember>();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Could not add staff member' },
        { status: isMissingTableError(error) ? 503 : 500 }
      );
    }

    return NextResponse.json({ member: { ...data, base_rate: Number(data.base_rate) } }, { status: 201 });
  }

  // Verify worker belongs to this restaurant before logging work or payments
  const { data: ownedWorker } = await admin
    .from('staff_members')
    .select('id')
    .eq('id', input.staff_id)
    .eq('restaurant_id', restaurantId)
    .maybeSingle<{ id: string }>();

  if (!ownedWorker) {
    return NextResponse.json({ error: 'Staff member not found' }, { status: 404 });
  }

  if (input.entity === 'work_log') {
    const { data, error } = await admin
      .from('staff_work_logs')
      .insert({
        restaurant_id: restaurantId,
        staff_id: input.staff_id,
        work_date: input.work_date,
        hours_worked: round2(input.hours_worked),
        shifts_count: round2(input.shifts_count),
        tips_or_bonus: round2(input.tips_or_bonus),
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
          shifts_count: Number(data.shifts_count),
          tips_or_bonus: Number(data.tips_or_bonus),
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
  pay_type: z.enum(['hourly', 'daily', 'monthly']).optional(),
  base_rate: z.coerce.number().min(0).max(999999).optional(),
  is_active: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const patchWorkLogSchema = z.object({
  entity: z.literal('work_log'),
  id: z.string().uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hours_worked: z.coerce.number().min(0).max(24).optional(),
  shifts_count: z.coerce.number().min(0).max(10).optional(),
  tips_or_bonus: z.coerce.number().min(0).max(999999).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

const patchPaymentSchema = z.object({
  entity: z.literal('payment'),
  id: z.string().uuid(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  period_month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  payment_type: z.enum(['salary', 'advance', 'bonus']).optional(),
  amount: z.coerce.number().min(0.01).max(999999).optional(),
  payment_method: z.enum(['cash', 'bank_transfer']).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

const payrollPatchSchema = z.discriminatedUnion('entity', [
  patchMemberSchema,
  patchWorkLogSchema,
  patchPaymentSchema,
]);

export async function PATCH(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant profile not found' }, { status: 404 });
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
  const restaurantId = ctx.restaurant.id;
  const input = parsed.data;

  if (input.entity === 'member') {
    const patch: Database['public']['Tables']['staff_members']['Update'] = {};
    if (input.full_name !== undefined) patch.full_name = input.full_name;
    if (input.role !== undefined) patch.role = input.role;
    if (input.phone !== undefined) patch.phone = input.phone ?? '';
    if (input.pay_type !== undefined) patch.pay_type = input.pay_type;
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
      return NextResponse.json({ error: error?.message || 'Update failed' }, { status: 500 });
    }
    return NextResponse.json({ member: { ...data, base_rate: Number(data.base_rate) } });
  }

  if (input.entity === 'work_log') {
    const patch: Database['public']['Tables']['staff_work_logs']['Update'] = {};
    if (input.work_date !== undefined) patch.work_date = input.work_date;
    if (input.hours_worked !== undefined) patch.hours_worked = round2(input.hours_worked);
    if (input.shifts_count !== undefined) patch.shifts_count = round2(input.shifts_count);
    if (input.tips_or_bonus !== undefined) patch.tips_or_bonus = round2(input.tips_or_bonus);
    if (input.notes !== undefined) patch.notes = input.notes ?? '';

    const { data, error } = await admin
      .from('staff_work_logs')
      .update(patch)
      .eq('id', input.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .single<StaffWorkLog>();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Update failed' }, { status: 500 });
    }
    return NextResponse.json({ workLog: data });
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
    return NextResponse.json({ error: error?.message || 'Update failed' }, { status: 500 });
  }
  return NextResponse.json({ payment: data });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant profile not found' }, { status: 404 });
  }

  const entity = request.nextUrl.searchParams.get('entity');
  const id = request.nextUrl.searchParams.get('id');

  if (!id || !['member', 'work_log', 'payment'].includes(entity || '')) {
    return NextResponse.json({ error: 'Valid entity and id required' }, { status: 400 });
  }

  const admin = createAdminClient();
  const tableName =
    entity === 'member'
      ? 'staff_members'
      : entity === 'work_log'
        ? 'staff_work_logs'
        : 'staff_payments';

  const { error } = await admin
    .from(tableName)
    .delete()
    .eq('id', id)
    .eq('restaurant_id', ctx.restaurant.id);

  if (error) {
    return NextResponse.json({ error: error.message || 'Delete failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
