import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ACTIVE_BRANCH_COOKIE, getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { authorizeRole } from '@/lib/authGuard';
import { hasFeature } from '@/lib/plans';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, InventoryUnit, Restaurant } from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getLocalIsoDate(timezone?: string | null): string {
  const now = new Date();
  let tz = (timezone || '').trim() || 'UTC';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    tz = 'UTC';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
}

function getCurrentMonthBounds(): { startDate: string; endDate: string; startIso: string } {
  const now = new Date();
  const year = now.getUTCFullYear();
  const monthNum = now.getUTCMonth() + 1;
  const month = `${year}-${String(monthNum).padStart(2, '0')}`;
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const startDate = `${month}-01`;
  const endDate = `${month}-${String(lastDay).padStart(2, '0')}`;
  return {
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00.000Z`,
  };
}

export interface BranchLowStockAlert {
  id: string;
  branch_id: string;
  branch_name: string;
  restaurant_name: string;
  ingredient_name: string;
  unit: InventoryUnit;
  current_stock: number;
  min_stock_alert: number;
  supplier_name: string;
}

export interface BranchMetricsRow {
  id: string;
  name: string;
  slug: string;
  branch_label: string;
  group_name: string;
  is_primary: boolean;
  currency: string;
  timezone: string;
  logo_url: string;
  business_category: string;
  today_sales: number;
  monthly_sales: number;
  monthly_expenses: number;
  monthly_payroll: number;
  monthly_net_profit: number;
  active_tables_count: number;
  total_tables_count: number;
  today_bookings_count: number;
  low_stock_count: number;
}

const createBranchSchema = z.object({
  name: z.string().trim().min(2, 'Branch name is required').max(120),
  branch_label: z.string().trim().min(1, 'Branch label is required').max(80).default('New Branch'),
  group_name: z.string().trim().max(80).optional().default(''),
  slug: z
    .string()
    .trim()
    .min(2, 'URL slug is required')
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
    .default('USD'),
  timezone: z.string().trim().min(2).max(80).default('America/New_York'),
  business_category: z.string().trim().max(40).optional(),
  cloneMenuAndFloor: z.boolean().optional().default(false),
  cloneFromBranchId: z.string().uuid().optional(),
}).strict();

const patchBranchSchema = z.object({
  activeBranchId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  branch_label: z.string().trim().min(1).max(80).optional(),
  group_name: z.string().trim().max(80).optional(),
  is_primary: z.boolean().optional(),
}).strict();

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const branches = ctx.restaurants;
  if (branches.length === 0) {
    return NextResponse.json({
      activeBranchId: null,
      branches: [],
      lowStockAlerts: [],
      totals: {
        total_branches: 0,
        today_sales: 0,
        monthly_sales: 0,
        monthly_expenses: 0,
        monthly_payroll: 0,
        monthly_net_profit: 0,
        active_tables_count: 0,
        total_tables_count: 0,
        today_bookings_count: 0,
        low_stock_count: 0,
        primary_currency: 'USD',
      },
    });
  }

  const admin = createAdminClient();
  const branchIds = branches.map((b) => b.id);
  const { startDate, endDate, startIso } = getCurrentMonthBounds();

  const branchTodayById = new Map<string, string>();
  const todayDates: string[] = [];
  for (const b of branches) {
    const d = getLocalIsoDate(b.timezone);
    branchTodayById.set(b.id, d);
    todayDates.push(d);
  }
  todayDates.sort();
  const minTodayDate = todayDates[0] ?? startDate;
  const maxTodayDate = todayDates[todayDates.length - 1] ?? endDate;

  // Query slightly before month start to accommodate branches ahead/behind UTC cleanly
  const queryStartIso = new Date(Date.parse(startIso) - 24 * 60 * 60 * 1000).toISOString();

  const [ordersRes, expensesRes, payrollRes, tablesRes, bookingsRes, inventoryRes] =
    await Promise.all([
      admin
        .from('table_orders')
        .select('id, restaurant_id, status, total, opened_at, closed_at')
        .in('restaurant_id', branchIds)
        .eq('status', 'paid')
        .gte('opened_at', queryStartIso),
      admin
        .from('business_expenses')
        .select('id, restaurant_id, expense_date, amount')
        .in('restaurant_id', branchIds)
        .gte('expense_date', startDate)
        .lte('expense_date', endDate),
      admin
        .from('staff_payments')
        .select('id, restaurant_id, payment_date, amount')
        .in('restaurant_id', branchIds)
        .gte('payment_date', startDate)
        .lte('payment_date', endDate),
      admin
        .from('venue_tables')
        .select('id, restaurant_id, status')
        .in('restaurant_id', branchIds),
      admin
        .from('bookings')
        .select('id, restaurant_id, booking_date, status')
        .in('restaurant_id', branchIds)
        .gte('booking_date', minTodayDate)
        .lte('booking_date', maxTodayDate),
      admin
        .from('inventory_items')
        .select('id, restaurant_id, name, unit, current_stock, min_stock_alert, supplier_name')
        .in('restaurant_id', branchIds)
        .order('name', { ascending: true }),
    ]);

  const paidOrders = ordersRes.error ? [] : (ordersRes.data ?? []);
  const expenses = expensesRes.error ? [] : (expensesRes.data ?? []);
  const payrollPayments = payrollRes.error ? [] : (payrollRes.data ?? []);
  const venueTables = tablesRes.error ? [] : (tablesRes.data ?? []);
  const bookings = bookingsRes.error ? [] : (bookingsRes.data ?? []);
  const inventoryItems = inventoryRes.error ? [] : (inventoryRes.data ?? []);

  const lowStockAlerts: BranchLowStockAlert[] = [];

  const branchRows: BranchMetricsRow[] = branches.map((branch) => {
    const localToday = branchTodayById.get(branch.id) ?? minTodayDate;
    const branchLabel = (branch.branch_label ?? '').trim() || (branch.is_primary ? 'Main Branch' : branch.name);

    let todaySales = 0;
    let monthlySales = 0;
    for (const o of paidOrders) {
      if (o.restaurant_id !== branch.id) continue;
      const orderTs = o.closed_at || o.opened_at;
      const orderDate = getDateInTimezone(orderTs, branch.timezone);
      const amt = Number(o.total || 0);
      if (orderDate >= startDate && orderDate <= endDate) {
        monthlySales += amt;
      }
      if (orderDate === localToday) {
        todaySales += amt;
      }
    }

    let monthlyExpenses = 0;
    for (const exp of expenses) {
      if (exp.restaurant_id === branch.id) {
        monthlyExpenses += Number(exp.amount || 0);
      }
    }

    let monthlyPayroll = 0;
    for (const pay of payrollPayments) {
      if (pay.restaurant_id === branch.id) {
        monthlyPayroll += Number(pay.amount || 0);
      }
    }

    let activeTablesCount = 0;
    let totalTablesCount = 0;
    for (const t of venueTables) {
      if (t.restaurant_id !== branch.id) continue;
      totalTablesCount++;
      if (t.status === 'occupied') activeTablesCount++;
    }

    let todayBookingsCount = 0;
    for (const bk of bookings) {
      if (bk.restaurant_id !== branch.id) continue;
      if (bk.booking_date === localToday && bk.status !== 'cancelled' && bk.status !== 'no_show') {
        todayBookingsCount++;
      }
    }

    let branchLowStockCount = 0;
    for (const inv of inventoryItems) {
      if (inv.restaurant_id !== branch.id) continue;
      const curr = Number(inv.current_stock || 0);
      const minAlert = Number(inv.min_stock_alert || 0);
      if (curr <= minAlert) {
        branchLowStockCount++;
        lowStockAlerts.push({
          id: inv.id,
          branch_id: branch.id,
          branch_name: branchLabel,
          restaurant_name: branch.name,
          ingredient_name: inv.name,
          unit: inv.unit as InventoryUnit,
          current_stock: curr,
          min_stock_alert: minAlert,
          supplier_name: inv.supplier_name || '',
        });
      }
    }

    const rToday = round2(todaySales);
    const rMonth = round2(monthlySales);
    const rExp = round2(monthlyExpenses);
    const rPay = round2(monthlyPayroll);

    return {
      id: branch.id,
      name: branch.name,
      slug: branch.slug,
      branch_label: branchLabel,
      group_name: branch.group_name || '',
      is_primary: Boolean(branch.is_primary),
      currency: branch.currency || 'USD',
      timezone: branch.timezone || 'UTC',
      logo_url: branch.logo_url || '',
      business_category: branch.business_category || 'restaurant',
      today_sales: rToday,
      monthly_sales: rMonth,
      monthly_expenses: rExp,
      monthly_payroll: rPay,
      monthly_net_profit: round2(rMonth - rExp - rPay),
      active_tables_count: activeTablesCount,
      total_tables_count: totalTablesCount,
      today_bookings_count: todayBookingsCount,
      low_stock_count: branchLowStockCount,
    };
  });

  const totals = branchRows.reduce(
    (acc, row) => {
      acc.today_sales = round2(acc.today_sales + row.today_sales);
      acc.monthly_sales = round2(acc.monthly_sales + row.monthly_sales);
      acc.monthly_expenses = round2(acc.monthly_expenses + row.monthly_expenses);
      acc.monthly_payroll = round2(acc.monthly_payroll + row.monthly_payroll);
      acc.monthly_net_profit = round2(acc.monthly_net_profit + row.monthly_net_profit);
      acc.active_tables_count += row.active_tables_count;
      acc.total_tables_count += row.total_tables_count;
      acc.today_bookings_count += row.today_bookings_count;
      acc.low_stock_count += row.low_stock_count;
      return acc;
    },
    {
      total_branches: branchRows.length,
      today_sales: 0,
      monthly_sales: 0,
      monthly_expenses: 0,
      monthly_payroll: 0,
      monthly_net_profit: 0,
      active_tables_count: 0,
      total_tables_count: 0,
      today_bookings_count: 0,
      low_stock_count: 0,
      primary_currency: ctx.restaurant?.currency || branchRows[0]?.currency || 'USD',
    }
  );

  return NextResponse.json({
    activeBranchId: ctx.restaurant?.id ?? branchRows[0]?.id ?? null,
    branches: branchRows,
    lowStockAlerts,
    totals,
  });
}

function getDateInTimezone(isoTimestamp: string, timezone?: string | null): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp.slice(0, 10);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: (timezone || '').trim() || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.hasActiveAccess) {
    return NextResponse.json({ error: 'Active owner subscription required.' }, { status: 402 });
  }
  const activePlan = ctx.restaurant?.subscription_plan ?? ctx.restaurants[0]?.subscription_plan;
  if (!hasFeature(activePlan, 'multi_branch')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'ultimate' },
      { status: 403 }
    );
  }
  const maxBranches = ctx.restaurant?.max_branches ?? 3;
  if (ctx.restaurants.length >= maxBranches) {
    return NextResponse.json(
      {
        error: `Branch limit reached (${maxBranches}). Contact hello@ourtablo.com to add more locations.`,
        requiredPlan: 'ultimate',
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 });
  }

  const parsed = createBranchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid branch details' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const sourceBranch = input.cloneFromBranchId
    ? ctx.restaurants.find((r) => r.id === input.cloneFromBranchId) ?? null
    : ctx.restaurant ?? ctx.restaurants[0] ?? null;

  if (input.cloneFromBranchId && !sourceBranch) {
    return NextResponse.json({ error: 'Source branch not found for cloning.' }, { status: 404 });
  }

  const admin = createAdminClient();

  const insertPayload: Database['public']['Tables']['restaurants']['Insert'] = {
    owner_id: ctx.userId,
    name: input.name,
    slug: input.slug.toLowerCase(),
    branch_label: input.branch_label,
    group_name: input.group_name || sourceBranch?.group_name || '',
    is_primary: ctx.restaurants.length === 0,
    currency: input.currency || sourceBranch?.currency || 'USD',
    timezone: input.timezone || sourceBranch?.timezone || 'America/New_York',
    business_category: input.business_category || sourceBranch?.business_category || 'restaurant',
    owner_email: sourceBranch?.owner_email || ctx.userEmail,
    staff_pin: sourceBranch?.staff_pin || '1234',
    welcome_offer_text:
      sourceBranch?.welcome_offer_text || 'Get a FREE Appetizer on your next visit!',
    google_review_url: sourceBranch?.google_review_url || '',
    brand_primary_color: sourceBranch?.brand_primary_color || '#EA580C',
    brand_accent_color: sourceBranch?.brand_accent_color || '#18181B',
    vat_dine_in_percent: sourceBranch?.vat_dine_in_percent ?? 27,
    vat_takeaway_percent: sourceBranch?.vat_takeaway_percent ?? 5,
    stamp_card_enabled: sourceBranch?.stamp_card_enabled ?? true,
    stamp_card_target: sourceBranch?.stamp_card_target ?? 4,
    stamp_card_reward_title:
      sourceBranch?.stamp_card_reward_title || 'Free Main Dish on Your Next Visit',
    payment_timing: sourceBranch?.payment_timing || 'pay_after',
  };

  let { data: createdBranch, error: insertError } = await admin
    .from('restaurants')
    .insert(insertPayload)
    .select('*')
    .single<Restaurant>();

  // Fallback if optional branch columns aren't migrated yet
  if (
    insertError &&
    (insertError.code === '42703' ||
      insertError.code === 'PGRST204' ||
      insertError.message?.includes('branch_label') ||
      insertError.message?.includes('group_name'))
  ) {
    const legacyPayload = { ...insertPayload };
    delete legacyPayload.branch_label;
    delete legacyPayload.group_name;
    delete legacyPayload.is_primary;
    const retry = await admin
      .from('restaurants')
      .insert(legacyPayload)
      .select('*')
      .single<Restaurant>();
    createdBranch = retry.data;
    insertError = retry.error;
  }

  if (insertError) {
    if (insertError.code === '23505') {
      return NextResponse.json(
        { error: 'That branch URL slug is already taken. Please choose another slug.' },
        { status: 409 }
      );
    }
    if (
      insertError.code === '23514' ||
      insertError.message?.includes('at most') ||
      insertError.message?.includes('restaurant(s)')
    ) {
      return NextResponse.json(
        {
          error:
            'Please apply supabase/migrations/add_multi_branch_support.sql in Supabase to enable multi-branch creation.',
        },
        { status: 409 }
      );
    }
    console.error('[API /admin/branches POST] Insert error:', insertError);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }

  if (!createdBranch) {
    return NextResponse.json({ error: 'Branch creation returned empty row.' }, { status: 500 });
  }

  let clonedMenuCount = 0;
  let clonedTableCount = 0;

  // Optionally clone menu items, floor tables & wheel prizes from source branch
  if (input.cloneMenuAndFloor && sourceBranch) {
    const [srcMenuRes, srcTablesRes, srcPrizesRes] = await Promise.all([
      admin.from('menu_items').select('*').eq('restaurant_id', sourceBranch.id),
      admin.from('venue_tables').select('*').eq('restaurant_id', sourceBranch.id),
      admin.from('wheel_prizes').select('*').eq('restaurant_id', sourceBranch.id),
    ]);

    const srcMenu = srcMenuRes.data ?? [];
    if (srcMenu.length > 0) {
      const menuCopies = srcMenu.map((m) => ({
        restaurant_id: createdBranch!.id,
        category: m.category,
        name: m.name,
        description: m.description,
        price: m.price,
        ingredients: m.ingredients,
        allergens: m.allergens,
        dietary_tags: m.dietary_tags,
        image_url: m.image_url,
        upsell_hint: m.upsell_hint,
        is_available: true,
        sort_order: m.sort_order ?? 0,
      }));
      const insertedMenu = await admin.from('menu_items').insert(menuCopies).select('id');
      clonedMenuCount = insertedMenu.data?.length ?? 0;
    }

    const srcTables = srcTablesRes.data ?? [];
    if (srcTables.length > 0) {
      const tableCopies = srcTables.map((t) => ({
        restaurant_id: createdBranch!.id,
        label: t.label,
        shape: t.shape,
        zone: t.zone,
        capacity: t.capacity,
        x_pct: t.x_pct,
        y_pct: t.y_pct,
        rotation: t.rotation,
        status: 'available' as const,
        seated_count: 0,
        active_guest_name: null,
        booking_id: null,
        reserved_time: null,
      }));
      const insertedTables = await admin.from('venue_tables').insert(tableCopies).select('id');
      clonedTableCount = insertedTables.data?.length ?? 0;
    }

    const srcPrizes = srcPrizesRes.data ?? [];
    if (srcPrizes.length > 0) {
      const prizeCopies = srcPrizes.map((p) => ({
        restaurant_id: createdBranch!.id,
        label: p.label,
        color: p.color,
        probability_weight: p.probability_weight,
        is_active: p.is_active,
        sort_order: p.sort_order,
      }));
      await admin.from('wheel_prizes').insert(prizeCopies);
    }
  }

  const response = NextResponse.json(
    {
      branch: createdBranch,
      clonedMenuCount,
      clonedTableCount,
    },
    { status: 201 }
  );
  response.cookies.set(ACTIVE_BRANCH_COOKIE, createdBranch.id, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

export async function PATCH(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 });
  }

  const parsed = patchBranchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid branch update' },
      { status: 400 }
    );
  }

  const { activeBranchId, branchId, name, branch_label, group_name, is_primary } = parsed.data;
  const admin = createAdminClient();
  let updatedBranch: Restaurant | null = null;

  // 1. Optional metadata update for an owned branch
  const targetUpdateId = branchId ?? (branch_label !== undefined || group_name !== undefined || name !== undefined || is_primary !== undefined ? activeBranchId ?? ctx.restaurant?.id : undefined);
  if (targetUpdateId) {
    const guard = await authorizeRole(request, targetUpdateId, ['owner']);
    if ('error' in guard) return guard.error;

    const updates: Database['public']['Tables']['restaurants']['Update'] = {};
    if (name !== undefined) updates.name = name;
    if (branch_label !== undefined) updates.branch_label = branch_label;
    if (group_name !== undefined) updates.group_name = group_name;
    if (is_primary !== undefined) updates.is_primary = is_primary;

    if (Object.keys(updates).length > 0) {
      if (is_primary === true) {
        await admin
          .from('restaurants')
          .update({ is_primary: false })
          .eq('owner_id', ctx.userId);
      }

      const { data, error } = await admin
        .from('restaurants')
        .update(updates)
        .eq('id', targetUpdateId)
        .eq('owner_id', ctx.userId)
        .select('*')
        .single<Restaurant>();

      if (error) {
        console.error('[API /admin/branches PATCH] Update error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }
      updatedBranch = data;
    }
  }

  // 2. Switch active branch cookie if activeBranchId was passed
  const response = NextResponse.json({
    ok: true,
    activeBranchId: activeBranchId ?? ctx.restaurant?.id ?? null,
    branch: updatedBranch,
  });

  if (activeBranchId) {
    const owned = ctx.restaurants.find((r) => r.id === activeBranchId);
    if (!owned) {
      return NextResponse.json({ error: 'Branch not found for this owner account.' }, { status: 404 });
    }
    response.cookies.set(ACTIVE_BRANCH_COOKIE, activeBranchId, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return response;
}
