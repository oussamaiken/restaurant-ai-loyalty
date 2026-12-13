import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeFiscalStaffOrOwner,
  loadDayFiscalData,
  NTAK_CATEGORY_LABELS,
} from '@/lib/fiscal';
import { hasFeature } from '@/lib/plans';
import type { NtakCategory } from '@/types/database';

function csvEscape(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug');
  const auth = await authorizeFiscalStaffOrOwner(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  if (!hasFeature(auth.restaurant.subscription_plan, 'ntak_reports')) {
    return NextResponse.json(
      { error: 'Upgrade required', requiredPlan: 'professional' },
      { status: 403 }
    );
  }

  const rawDate = request.nextUrl.searchParams.get('date') || new Date().toISOString().slice(0, 10);
  const businessDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);
  const format = request.nextUrl.searchParams.get('format') || 'json';

  const data = await loadDayFiscalData({
    admin: auth.admin,
    restaurant: auth.restaurant,
    businessDate,
  });

  if (format === 'csv') {
    const rows: string[] = [
      ['Section', 'Code', 'Label (HU)', 'Orders / Qty', 'Gross Total', 'Currency']
        .map(csvEscape)
        .join(','),
    ];

    const categories: NtakCategory[] = ['ETEL', 'ALKOHOLMENTES', 'ALKOHOLOS', 'EGYEB'];
    for (const cat of categories) {
      rows.push(
        [
          'NTAK_CATEGORY',
          cat,
          NTAK_CATEGORY_LABELS[cat].hu,
          data.snapshot.byCategory[cat].quantity,
          Math.round(data.snapshot.byCategory[cat].gross * 100) / 100,
          data.snapshot.currency,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    rows.push(
      [
        'SERVICE_TYPE',
        'DINE_IN',
        'Helyben fogyasztás',
        data.snapshot.byServiceType.dine_in.orders,
        Math.round(data.snapshot.byServiceType.dine_in.gross * 100) / 100,
        data.snapshot.currency,
      ]
        .map(csvEscape)
        .join(','),
      [
        'SERVICE_TYPE',
        'TAKEAWAY',
        'Elvitel',
        data.snapshot.byServiceType.takeaway.orders,
        Math.round(data.snapshot.byServiceType.takeaway.gross * 100) / 100,
        data.snapshot.currency,
      ]
        .map(csvEscape)
        .join(','),
      [
        'PAYMENT',
        'CASH',
        'Készpénz',
        data.snapshot.byPaymentMethod.cash.orders,
        Math.round(data.snapshot.byPaymentMethod.cash.gross * 100) / 100,
        data.snapshot.currency,
      ]
        .map(csvEscape)
        .join(','),
      [
        'PAYMENT',
        'CARD',
        'Bankkártya',
        data.snapshot.byPaymentMethod.card.orders,
        Math.round(data.snapshot.byPaymentMethod.card.gross * 100) / 100,
        data.snapshot.currency,
      ]
        .map(csvEscape)
        .join(','),
      [
        'PAYMENT',
        'SPLIT',
        'Vegyes / Megosztott',
        data.snapshot.byPaymentMethod.split.orders,
        Math.round(data.snapshot.byPaymentMethod.split.gross * 100) / 100,
        data.snapshot.currency,
      ]
        .map(csvEscape)
        .join(',')
    );

    return new NextResponse(rows.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ntak-daily-report-${businessDate}.csv"`,
      },
    });
  }

  return NextResponse.json({
    businessDate,
    snapshot: data.snapshot,
    expectedCashSales: data.expectedCashSales,
    cashExpensesToday: data.cashExpensesToday,
    openOrdersCount: data.openOrders.length,
    openTablesCount: data.openTables.length,
    openOrders: data.openOrders,
    openTables: data.openTables,
    paidOrdersCount: data.paidOrders.length,
    navVerifiedCount: data.navVerifiedCount,
    missingNavCount: Math.max(0, data.paidOrders.length - data.navVerifiedCount),
    hasSzamlazzKey: Boolean((auth.restaurant.szamlazz_agent_key || '').trim()),
    existingClosure: data.existingClosure,
    dailyClosuresTableAvailable: data.dailyClosuresTableAvailable,
  });
}
