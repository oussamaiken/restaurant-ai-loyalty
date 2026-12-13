import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { syncMenuAvailabilityForIngredients } from '@/lib/inventory';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeText } from '@/lib/sanitize';
import type {
  BusinessExpense,
  DailyZReport,
  InventoryItem,
  StaffPayment,
  TableOrder,
} from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function getPeriodRange(
  rawMonth?: string | null,
  rawDate?: string | null
): {
  mode: 'month' | 'date';
  periodLabel: string;
  month: string;
  startDate: string;
  endDate: string;
} {
  const cleanDate = (rawDate ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return {
      mode: 'date',
      periodLabel: cleanDate,
      month: cleanDate.slice(0, 7),
      startDate: cleanDate,
      endDate: cleanDate,
    };
  }

  const cleanMonth = (rawMonth ?? '').trim();
  const month = /^\d{4}-\d{2}$/.test(cleanMonth)
    ? cleanMonth
    : new Date().toISOString().slice(0, 7);
  const [yStr, mStr] = month.split('-');
  const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
  return {
    mode: 'month',
    periodLabel: month,
    month,
    startDate: `${month}-01`,
    endDate: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
}

function isMissingFinanceError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('business_expenses')) ||
    Boolean(err.message?.includes('daily_z_reports'))
  );
}

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const { mode, periodLabel, month, startDate, endDate } = getPeriodRange(
    request.nextUrl.searchParams.get('month'),
    request.nextUrl.searchParams.get('date')
  );

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const startIso = `${startDate}T00:00:00.000Z`;
  const endIso = `${endDate}T23:59:59.999Z`;

  const [ordersRes, expensesRes, paymentsRes, zReportsRes, invRes] = await Promise.all([
    admin
      .from('table_orders')
      .select('id, tracking_code, order_type, status, subtotal, service_charge, total, vat_rate_percent, net_amount, vat_amount, deposit_credited, payment_method, closed_at, opened_at')
      .eq('restaurant_id', restaurantId)
      .eq('status', 'paid')
      .gte('opened_at', startIso)
      .lte('opened_at', endIso)
      .order('opened_at', { ascending: false }),
    admin
      .from('business_expenses')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('expense_date', startDate)
      .lte('expense_date', endDate)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false }),
    admin
      .from('staff_payments')
      .select('id, payment_date, period_month, payment_type, amount')
      .eq('restaurant_id', restaurantId)
      .gte('payment_date', startDate)
      .lte('payment_date', endDate),
    admin
      .from('daily_z_reports')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('report_date', startDate)
      .lte('report_date', endDate)
      .order('closed_at', { ascending: false }),
    admin
      .from('inventory_items')
      .select('id, name, unit, current_stock, unit_cost')
      .eq('restaurant_id', restaurantId)
      .order('name', { ascending: true }),
  ]);

  const financeTablesAvailable = !isMissingFinanceError(expensesRes.error);
  const zReportTablesAvailable = !isMissingFinanceError(zReportsRes.error);

  const paidOrders =
    ordersRes.error && ordersRes.error.code === '42P01'
      ? []
      : ((ordersRes.data as Pick<
          TableOrder,
          | 'id'
          | 'tracking_code'
          | 'order_type'
          | 'status'
          | 'subtotal'
          | 'service_charge'
          | 'total'
          | 'vat_rate_percent'
          | 'net_amount'
          | 'vat_amount'
          | 'deposit_credited'
          | 'payment_method'
          | 'closed_at'
          | 'opened_at'
        >[] | null) ?? []);

  const expenses = financeTablesAvailable
    ? ((expensesRes.data as BusinessExpense[] | null) ?? []).map((e) => ({
        ...e,
        amount: Number(e.amount || 0),
        restock_quantity: Number(e.restock_quantity || 0),
      }))
    : [];

  const payrollPayments =
    paymentsRes.error && paymentsRes.error.code === '42P01'
      ? []
      : ((paymentsRes.data as Pick<
          StaffPayment,
          'id' | 'payment_date' | 'period_month' | 'payment_type' | 'amount'
        >[] | null) ?? []);

  const zReports = zReportTablesAvailable
    ? ((zReportsRes.data as DailyZReport[] | null) ?? []).map((z) => ({
        ...z,
        opening_float: Number(z.opening_float || 0),
        expected_cash_sales: Number(z.expected_cash_sales || 0),
        counted_cash: Number(z.counted_cash || 0),
        cash_difference: Number(z.cash_difference || 0),
        card_sales_total: Number(z.card_sales_total || 0),
        split_sales_total: Number(z.split_sales_total || 0),
        total_gross_sales: Number(z.total_gross_sales || 0),
      }))
    : [];

  const inventoryItems =
    invRes.error && (invRes.error.code === '42P01' || invRes.error.code === 'PGRST205')
      ? []
      : ((invRes.data as Pick<
          InventoryItem,
          'id' | 'name' | 'unit' | 'current_stock' | 'unit_cost'
        >[] | null) ?? []);

  // Build daily rollup map
  const dailyMap = new Map<
    string,
    {
      date: string;
      grossSales: number;
      ordersCount: number;
      expenses: number;
      payrollPaid: number;
      netProfit: number;
    }
  >();

  const ensureDay = (d: string) => {
    let row = dailyMap.get(d);
    if (!row) {
      row = {
        date: d,
        grossSales: 0,
        ordersCount: 0,
        expenses: 0,
        payrollPaid: 0,
        netProfit: 0,
      };
      dailyMap.set(d, row);
    }
    return row;
  };

  let cashSales = 0;
  let cardSales = 0;
  let splitSales = 0;
  let grossPosSales = 0;

  const defaultDineInVat = Number(guard.restaurant.vat_dine_in_percent ?? 27);
  const defaultTakeawayVat = Number(guard.restaurant.vat_takeaway_percent ?? 5);

  let dineInOrdersCount = 0;
  let dineInGross = 0;
  let dineInNet = 0;
  let dineInVat = 0;
  let takeawayOrdersCount = 0;
  let takeawayGross = 0;
  let takeawayNet = 0;
  let takeawayVat = 0;

  const vatOrderLedger = paidOrders.map((order) => {
    const amt = Number(order.total || 0);
    grossPosSales += amt;
    if (order.payment_method === 'cash') cashSales += amt;
    else if (order.payment_method === 'split') splitSales += amt;
    else cardSales += amt;

    const d = (order.closed_at || order.opened_at).slice(0, 10);
    const day = ensureDay(d);
    day.grossSales = round2(day.grossSales + amt);
    day.ordersCount += 1;

    const fallbackRate =
      order.order_type === 'takeaway' ? defaultTakeawayVat : defaultDineInVat;
    const vatRate =
      order.vat_rate_percent !== undefined && Number(order.vat_rate_percent) > 0
        ? Number(order.vat_rate_percent)
        : fallbackRate;
    const netAmt =
      order.net_amount !== undefined && Number(order.net_amount) > 0
        ? Number(order.net_amount)
        : vatRate > 0
          ? round2(amt / (1 + vatRate / 100))
          : amt;
    const vatAmt =
      order.vat_amount !== undefined && Number(order.vat_amount) > 0
        ? Number(order.vat_amount)
        : round2(amt - netAmt);

    if (order.order_type === 'takeaway') {
      takeawayOrdersCount += 1;
      takeawayGross += amt;
      takeawayNet += netAmt;
      takeawayVat += vatAmt;
    } else {
      dineInOrdersCount += 1;
      dineInGross += amt;
      dineInNet += netAmt;
      dineInVat += vatAmt;
    }

    return {
      id: order.id,
      date: d,
      tracking_code: order.tracking_code || order.id.slice(0, 8),
      order_type: order.order_type || 'dine_in',
      payment_method: order.payment_method || 'card',
      net_amount: round2(netAmt),
      vat_rate_percent: vatRate,
      vat_amount: round2(vatAmt),
      total: round2(amt),
      deposit_credited: round2(Number(order.deposit_credited ?? 0)),
    };
  });

  let totalExpenses = 0;
  for (const exp of expenses) {
    totalExpenses += exp.amount;
    const day = ensureDay(exp.expense_date);
    day.expenses = round2(day.expenses + exp.amount);
  }

  let staffPayroll = 0;
  for (const pay of payrollPayments) {
    const amt = Number(pay.amount || 0);
    staffPayroll += amt;
    const day = ensureDay(pay.payment_date);
    day.payrollPaid = round2(day.payrollPaid + amt);
  }

  const dailyBreakdown = Array.from(dailyMap.values())
    .map((d) => ({
      ...d,
      netProfit: round2(d.grossSales - d.expenses - d.payrollPaid),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  grossPosSales = round2(grossPosSales);
  totalExpenses = round2(totalExpenses);
  staffPayroll = round2(staffPayroll);
  const trueNetProfit = round2(grossPosSales - totalExpenses - staffPayroll);
  const profitMarginPct =
    grossPosSales > 0 ? round2((trueNetProfit / grossPosSales) * 100) : 0;

  return NextResponse.json({
    mode,
    periodLabel,
    month,
    financeTablesAvailable,
    zReportTablesAvailable,
    summary: {
      grossPosSales,
      cashSales: round2(cashSales),
      cardSales: round2(cardSales),
      splitSales: round2(splitSales),
      totalOrdersCount: paidOrders.length,
      totalExpenses,
      staffPayroll,
      trueNetProfit,
      profitMarginPct,
    },
    expenses,
    dailyBreakdown,
    zReports,
    vatSettings: {
      vat_dine_in_percent: defaultDineInVat,
      vat_takeaway_percent: defaultTakeawayVat,
    },
    vatSummary: {
      dineInRate: defaultDineInVat,
      takeawayRate: defaultTakeawayVat,
      dineInOrdersCount,
      dineInGross: round2(dineInGross),
      dineInNet: round2(dineInNet),
      dineInVat: round2(dineInVat),
      takeawayOrdersCount,
      takeawayGross: round2(takeawayGross),
      takeawayNet: round2(takeawayNet),
      takeawayVat: round2(takeawayVat),
      totalVatCollected: round2(dineInVat + takeawayVat),
      totalNetSales: round2(dineInNet + takeawayNet),
      totalGrossSales: grossPosSales,
    },
    vatOrderLedger,
    inventoryOptions: inventoryItems.map((i) => ({
      ...i,
      current_stock: Number(i.current_stock || 0),
      unit_cost: Number(i.unit_cost || 0),
    })),
  });
}

const createExpenseSchema = z.object({
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid expense date YYYY-MM-DD required'),
  category: z
    .enum(['supplier_stock', 'utilities', 'rent', 'maintenance', 'marketing', 'other'])
    .default('supplier_stock'),
  vendor_name: z.string().trim().min(1, 'Vendor / supplier name is required').max(140),
  invoice_number: z.string().trim().max(80).nullable().optional().default(''),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than zero').max(9999999),
  payment_method: z.enum(['cash', 'card', 'bank_transfer']).default('cash'),
  receipt_image_url: z.string().trim().max(2000).nullable().optional().default(''),
  restock_inventory_id: z.string().uuid().nullable().optional(),
  restock_quantity: z.coerce.number().min(0).max(999999).optional().default(0),
  notes: z.string().trim().max(500).nullable().optional().default(''),
}).strict();

const deleteExpenseQuerySchema = z
  .object({
    id: z.string().trim().uuid('Valid expense UUID id is required'),
  })
  .strict();

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid expense input' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const input = parsed.data;

  let validatedInventoryId: string | null = null;
  if (input.restock_inventory_id) {
    const { data: inv } = await admin
      .from('inventory_items')
      .select('id, current_stock')
      .eq('id', input.restock_inventory_id)
      .eq('restaurant_id', restaurantId)
      .maybeSingle<{ id: string; current_stock: number }>();

    if (inv) {
      validatedInventoryId = inv.id;
      if (input.restock_quantity > 0) {
        const nextStock = round3(Number(inv.current_stock || 0) + input.restock_quantity);
        await admin
          .from('inventory_items')
          .update({
            current_stock: nextStock,
            updated_at: new Date().toISOString(),
          })
          .eq('id', inv.id)
          .eq('restaurant_id', restaurantId);

        await syncMenuAvailabilityForIngredients(admin, restaurantId, [inv.id]);
      }
    }
  }

  const { data, error } = await admin
    .from('business_expenses')
    .insert({
      restaurant_id: restaurantId,
      expense_date: input.expense_date,
      category: input.category,
      vendor_name: sanitizeText(input.vendor_name, 140),
      invoice_number: sanitizeText(input.invoice_number, 80),
      amount: round2(input.amount),
      payment_method: input.payment_method,
      receipt_image_url: input.receipt_image_url ?? '',
      restock_inventory_id: validatedInventoryId,
      restock_quantity: validatedInventoryId ? round3(input.restock_quantity) : 0,
      notes: sanitizeText(input.notes, 500),
    })
    .select('*')
    .single<BusinessExpense>();

  if (error || !data) {
    console.error('[API /admin/finance POST] Error:', error);
    return NextResponse.json(
      { error: isMissingFinanceError(error) ? 'Finance tables setup required' : 'Internal server error' },
      { status: isMissingFinanceError(error) ? 503 : 500 }
    );
  }

  return NextResponse.json({ expense: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsedQuery = deleteExpenseQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues[0]?.message || 'Invalid expense id' },
      { status: 400 }
    );
  }
  const id = parsedQuery.data.id;

  const admin = createAdminClient();
  const { error } = await admin
    .from('business_expenses')
    .delete()
    .eq('id', id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    console.error('[API /admin/finance DELETE] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
