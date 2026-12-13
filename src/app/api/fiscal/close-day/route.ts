import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  authorizeFiscalStaffOrOwner,
  issueSzamlazzInvoiceForOrder,
  loadDayFiscalData,
} from '@/lib/fiscal';
import { hasFeature } from '@/lib/plans';
import { sanitizeText } from '@/lib/sanitize';

const closeDaySchema = z
  .object({
    restaurantSlug: z.string().trim().min(1).max(120).optional(),
    businessDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'businessDate must be YYYY-MM-DD')
      .optional(),
    openingFloat: z.coerce.number().min(0).max(99999999).default(0),
    countedCash: z.coerce.number().min(0).max(99999999),
    closedBy: z.string().trim().min(1).max(120).default('Cashier'),
    notes: z.string().trim().max(500).optional().default(''),
    forceCloseWithOpenOrders: z.boolean().optional().default(false),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    const parsed = closeDaySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid close-day payload' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const auth = await authorizeFiscalStaffOrOwner(request, body.restaurantSlug);
    if ('error' in auth) return auth.error;

    if (!hasFeature(auth.restaurant.subscription_plan, 'z_report_close')) {
      return NextResponse.json(
        { error: 'Upgrade required', requiredPlan: 'professional' },
        { status: 403 }
      );
    }

    const businessDate = body.businessDate ?? new Date().toISOString().slice(0, 10);
    const data = await loadDayFiscalData({
      admin: auth.admin,
      restaurant: auth.restaurant,
      businessDate,
    });

    // 1. Prevent altering an already locked day
    if (data.existingClosure && data.existingClosure.is_locked) {
      return NextResponse.json(
        {
          error: `Business day ${businessDate} is already CLOSED & LOCKED.`,
          closure: data.existingClosure,
        },
        { status: 409 }
      );
    }

    // 2. Open tables & unpaid checks guard
    if (
      !body.forceCloseWithOpenOrders &&
      (data.openOrders.length > 0 || data.openTables.length > 0)
    ) {
      return NextResponse.json(
        {
          error: `Cannot close day yet: ${data.openOrders.length} open check(s) and ${data.openTables.length} occupied table(s) remain.`,
          openOrdersCount: data.openOrders.length,
          openTablesCount: data.openTables.length,
        },
        { status: 400 }
      );
    }

    // 3. NAV / Számlázz.hu verification: auto-issue receipts for any paid order missing invoice_number
    let navVerifiedCount = 0;
    let autoIssuedCount = 0;
    for (const ord of data.paidOrders) {
      if (ord.invoice_number) {
        navVerifiedCount += 1;
        continue;
      }
      const issued = await issueSzamlazzInvoiceForOrder({
        admin: auth.admin,
        restaurant: auth.restaurant,
        order: ord,
        menuById: data.menuById,
        input: { invoiceType: 'receipt' },
      });
      if (issued.ok) {
        navVerifiedCount += 1;
        autoIssuedCount += 1;
      }
    }

    // 4. Cash + Card vs Orders auto-match calculation
    const expectedCash = Math.round((body.openingFloat + data.expectedCashSales) * 100) / 100;
    const countedCash = Math.round(body.countedCash * 100) / 100;
    const cashDifference = Math.round((countedCash - expectedCash) * 100) / 100;
    const cardTotal =
      Math.round(
        (data.snapshot.byPaymentMethod.card.gross + data.snapshot.byPaymentMethod.split.gross) * 100
      ) / 100;
    const ordersTotal = data.snapshot.totalGrossSales;
    const closedByClean = sanitizeText(body.closedBy, 120) || 'Cashier';
    const notesClean = sanitizeText(body.notes, 500);
    const closedAtIso = new Date().toISOString();

    const closurePayload = {
      restaurant_id: auth.restaurant.id,
      business_date: businessDate,
      expected_cash: expectedCash,
      counted_cash: countedCash,
      cash_difference: cashDifference,
      card_total: cardTotal,
      orders_total: ordersTotal,
      nav_verified_count: navVerifiedCount,
      ntak_snapshot: data.snapshot as unknown as Record<string, unknown>,
      closed_by: closedByClean,
      closed_at: closedAtIso,
      is_locked: true,
    };

    let savedClosure: Record<string, unknown> = {
      id: `closure-${businessDate}`,
      ...closurePayload,
    };

    if (data.dailyClosuresTableAvailable) {
      const { data: insertedClosure, error: closureInsertErr } = await auth.admin
        .from('daily_closures')
        .upsert(closurePayload, { onConflict: 'restaurant_id,business_date' })
        .select('*')
        .single();

      if (!closureInsertErr && insertedClosure) {
        savedClosure = insertedClosure as Record<string, unknown>;
      } else if (
        closureInsertErr &&
        closureInsertErr.code !== '42P01' &&
        closureInsertErr.code !== 'PGRST205'
      ) {
        console.error('[Fiscal /close-day] daily_closures upsert error:', closureInsertErr);
      }
    }

    // Also record a matching daily_z_reports entry so Z-Report history stays synchronized
    let savedZReport: Record<string, unknown> | null = null;
    const { data: zReportRow } = await auth.admin
      .from('daily_z_reports')
      .insert({
        restaurant_id: auth.restaurant.id,
        report_date: businessDate,
        closed_by: closedByClean,
        opening_float: body.openingFloat,
        expected_cash_sales: data.expectedCashSales,
        counted_cash: countedCash,
        cash_difference: cashDifference,
        card_sales_total: data.snapshot.byPaymentMethod.card.gross,
        split_sales_total: data.snapshot.byPaymentMethod.split.gross,
        total_orders_count: data.snapshot.totalOrdersCount,
        total_gross_sales: ordersTotal,
        notes: notesClean || `Auto-reconciled & locked (${navVerifiedCount} NAV verified)`,
      })
      .select('*')
      .maybeSingle();

    if (zReportRow) {
      savedZReport = zReportRow as Record<string, unknown>;
    }

    return NextResponse.json({
      ok: true,
      closure: savedClosure,
      report: savedZReport,
      reconciliation: {
        expectedCash,
        countedCash,
        cashDifference,
        allMatched: Math.abs(cashDifference) < 0.01,
        cardTotal,
        ordersTotal,
        navVerifiedCount,
        autoIssuedCount,
      },
      snapshot: data.snapshot,
    });
  } catch (err) {
    console.error('[API /fiscal/close-day POST] Error:', err);
    return NextResponse.json({ error: 'Failed to close and lock business day' }, { status: 500 });
  }
}
