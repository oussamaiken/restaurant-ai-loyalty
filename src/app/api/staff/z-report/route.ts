import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import type { BusinessExpense, DailyZReport, Restaurant, TableOrder } from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function authorizeStaffOrOwner(request: NextRequest, restaurantSlug?: string | null) {
  const admin = createAdminClient();
  const cleanSlug = restaurantSlug?.trim() || '';

  if (cleanSlug) {
    const { data: restaurant } = await admin
      .from('restaurants')
      .select('*')
      .eq('slug', cleanSlug)
      .maybeSingle<Restaurant>();

    if (!restaurant) {
      return { error: NextResponse.json({ error: 'Restaurant not found' }, { status: 404 }) };
    }

    const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
    if (verifyStaffSession(cookieToken, restaurant.id)) {
      return { admin, restaurant };
    }

    const ownerCtx = await getAuthenticatedOwnerContext();
    if (ownerCtx?.restaurant && ownerCtx.restaurant.id === restaurant.id) {
      return { admin, restaurant };
    }

    return {
      error: NextResponse.json(
        { error: 'Staff PIN or Owner session required.' },
        { status: 401 }
      ),
    };
  }

  const ownerCtx = await getAuthenticatedOwnerContext();
  if (!ownerCtx?.restaurant) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  return { admin, restaurant: ownerCtx.restaurant };
}

function isMissingZReportTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('daily_z_reports'))
  );
}

async function computeLiveDrawerTotals(
  admin: ReturnType<typeof createAdminClient>,
  restaurantId: string,
  reportDate: string
) {
  const startIso = `${reportDate}T00:00:00.000Z`;
  const endIso = `${reportDate}T23:59:59.999Z`;

  const [ordersRes, cashExpRes] = await Promise.all([
    admin
      .from('table_orders')
      .select('id, status, total, payment_method, closed_at, opened_at')
      .eq('restaurant_id', restaurantId)
      .eq('status', 'paid')
      .gte('opened_at', startIso)
      .lte('opened_at', endIso),
    admin
      .from('business_expenses')
      .select('amount, payment_method')
      .eq('restaurant_id', restaurantId)
      .eq('expense_date', reportDate)
      .eq('payment_method', 'cash'),
  ]);

  const paidOrders =
    ordersRes.error && ordersRes.error.code === '42P01'
      ? []
      : ((ordersRes.data as Pick<TableOrder, 'id' | 'total' | 'payment_method'>[] | null) ?? []);

  const cashExpenses =
    cashExpRes.error && (cashExpRes.error.code === '42P01' || cashExpRes.error.code === 'PGRST205')
      ? []
      : ((cashExpRes.data as Pick<BusinessExpense, 'amount' | 'payment_method'>[] | null) ?? []);

  let cashSalesTotal = 0;
  let cardSalesTotal = 0;
  let splitSalesTotal = 0;
  let totalGrossSales = 0;

  for (const order of paidOrders) {
    const total = Number(order.total || 0);
    totalGrossSales += total;
    if (order.payment_method === 'cash') cashSalesTotal += total;
    else if (order.payment_method === 'split') splitSalesTotal += total;
    else cardSalesTotal += total;
  }

  const cashExpensesToday = round2(
    cashExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0)
  );
  const expectedCashSales = round2(cashSalesTotal - cashExpensesToday);

  return {
    cashSalesTotal: round2(cashSalesTotal),
    cardSalesTotal: round2(cardSalesTotal),
    splitSalesTotal: round2(splitSalesTotal),
    cashExpensesToday,
    expectedCashSales,
    totalOrdersCount: paidOrders.length,
    totalGrossSales: round2(totalGrossSales),
  };
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug');
  const auth = await authorizeStaffOrOwner(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const rawDate = request.nextUrl.searchParams.get('date')?.trim();
  const reportDate =
    rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

  const [live, recentRes] = await Promise.all([
    computeLiveDrawerTotals(auth.admin, auth.restaurant.id, reportDate),
    auth.admin
      .from('daily_z_reports')
      .select('*')
      .eq('restaurant_id', auth.restaurant.id)
      .order('closed_at', { ascending: false })
      .limit(14),
  ]);

  const zReportTablesAvailable = !isMissingZReportTableError(recentRes.error);
  const recentReports = zReportTablesAvailable
    ? ((recentRes.data as DailyZReport[] | null) ?? []).map((r) => ({
        ...r,
        opening_float: Number(r.opening_float || 0),
        expected_cash_sales: Number(r.expected_cash_sales || 0),
        counted_cash: Number(r.counted_cash || 0),
        cash_difference: Number(r.cash_difference || 0),
        card_sales_total: Number(r.card_sales_total || 0),
        split_sales_total: Number(r.split_sales_total || 0),
        total_gross_sales: Number(r.total_gross_sales || 0),
      }))
    : [];

  return NextResponse.json({
    reportDate,
    zReportTablesAvailable,
    liveSummary: live,
    recentReports,
  });
}

const createZReportSchema = z.object({
  restaurantSlug: z.string().trim().max(120).nullable().optional(),
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  closed_by: z.string().trim().min(1, 'Cashier name is required').max(100),
  opening_float: z.coerce.number().min(0).max(9999999).default(0),
  counted_cash: z.coerce.number().min(0).max(9999999),
  notes: z.string().trim().max(500).nullable().optional().default(''),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = createZReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid Z-Report input' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const auth = await authorizeStaffOrOwner(request, input.restaurantSlug);
  if ('error' in auth) return auth.error;

  const reportDate = input.report_date ?? new Date().toISOString().slice(0, 10);
  const live = await computeLiveDrawerTotals(auth.admin, auth.restaurant.id, reportDate);

  const openingFloat = round2(input.opening_float);
  const countedCash = round2(input.counted_cash);
  const cashDifference = round2(countedCash - (openingFloat + live.expectedCashSales));

  const { data, error } = await auth.admin
    .from('daily_z_reports')
    .insert({
      restaurant_id: auth.restaurant.id,
      report_date: reportDate,
      closed_by: input.closed_by,
      opening_float: openingFloat,
      expected_cash_sales: live.expectedCashSales,
      counted_cash: countedCash,
      cash_difference: cashDifference,
      card_sales_total: live.cardSalesTotal,
      split_sales_total: live.splitSalesTotal,
      total_orders_count: live.totalOrdersCount,
      total_gross_sales: live.totalGrossSales,
      notes: input.notes ?? '',
    })
    .select('*')
    .single<DailyZReport>();

  if (error || !data) {
    return NextResponse.json(
      {
        error: isMissingZReportTableError(error)
          ? 'Z-Report table is not migrated yet (run add_inventory_finance_zreport.sql).'
          : error?.message || 'Could not save Z-Report',
      },
      { status: isMissingZReportTableError(error) ? 503 : 500 }
    );
  }

  return NextResponse.json(
    {
      report: {
        ...data,
        opening_float: Number(data.opening_float),
        expected_cash_sales: Number(data.expected_cash_sales),
        counted_cash: Number(data.counted_cash),
        cash_difference: Number(data.cash_difference),
        card_sales_total: Number(data.card_sales_total),
        split_sales_total: Number(data.split_sales_total),
        total_gross_sales: Number(data.total_gross_sales),
      },
      liveSummary: live,
    },
    { status: 201 }
  );
}
