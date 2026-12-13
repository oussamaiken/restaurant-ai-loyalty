import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeFiscalStaffOrOwner, issueSzamlazzInvoiceForOrder } from '@/lib/fiscal';
import { hasFeature } from '@/lib/plans';
import { sanitizeText } from '@/lib/sanitize';
import type { MenuItem, TableOrder, TableOrderItem, TableOrderWithItems } from '@/types/database';

const szamlazzRequestSchema = z
  .object({
    restaurantSlug: z.string().trim().min(1).max(120).optional(),
    orderId: z.string().uuid('Valid orderId UUID is required'),
    invoiceType: z.enum(['receipt', 'company']).default('receipt'),
    buyerName: z.string().trim().max(160).optional(),
    buyerTaxNumber: z.string().trim().max(40).optional(),
    buyerZip: z.string().trim().max(20).optional(),
    buyerCity: z.string().trim().max(80).optional(),
    buyerAddress: z.string().trim().max(200).optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    const parsed = szamlazzRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid invoice request' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const auth = await authorizeFiscalStaffOrOwner(request, body.restaurantSlug);
    if ('error' in auth) return auth.error;

    if (!hasFeature(auth.restaurant.subscription_plan, 'szamlazz_nav')) {
      return NextResponse.json(
        { error: 'Upgrade required', requiredPlan: 'professional' },
        { status: 403 }
      );
    }

    if (body.invoiceType === 'company') {
      const cleanTax = (body.buyerTaxNumber || '').trim();
      if (!cleanTax || cleanTax.length < 8) {
        return NextResponse.json(
          { error: 'Valid Hungarian Tax ID (Adószám, e.g. 12345678-2-42) is required for company invoices.' },
          { status: 400 }
        );
      }
      if (!(body.buyerName || '').trim()) {
        return NextResponse.json(
          { error: 'Company name is required for company tax invoices.' },
          { status: 400 }
        );
      }
    }

    const { data: orderRow, error: orderErr } = await auth.admin
      .from('table_orders')
      .select('*')
      .eq('id', body.orderId)
      .eq('restaurant_id', auth.restaurant.id)
      .maybeSingle<TableOrder>();

    if (orderErr || !orderRow) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const [itemsRes, menuRes] = await Promise.all([
      auth.admin
        .from('table_order_items')
        .select('*')
        .eq('order_id', orderRow.id)
        .order('created_at', { ascending: true }),
      auth.admin.from('menu_items').select('*').eq('restaurant_id', auth.restaurant.id),
    ]);

    const orderWithItems: TableOrderWithItems = {
      ...orderRow,
      subtotal: Number(orderRow.subtotal || 0),
      service_charge: Number(orderRow.service_charge || 0),
      total: Number(orderRow.total || 0),
      items: ((itemsRes.data as TableOrderItem[] | null) ?? []).map((it) => ({
        ...it,
        unit_price: Number(it.unit_price || 0),
      })),
    };

    const menuById = new Map<string, MenuItem>(
      ((menuRes.data as MenuItem[] | null) ?? []).map((m) => [m.id, m])
    );

    const result = await issueSzamlazzInvoiceForOrder({
      admin: auth.admin,
      restaurant: auth.restaurant,
      order: orderWithItems,
      menuById,
      input: {
        invoiceType: body.invoiceType,
        buyerName: body.buyerName ? sanitizeText(body.buyerName, 160) : undefined,
        buyerTaxNumber: body.buyerTaxNumber ? sanitizeText(body.buyerTaxNumber, 40) : undefined,
        buyerZip: body.buyerZip ? sanitizeText(body.buyerZip, 20) : undefined,
        buyerCity: body.buyerCity ? sanitizeText(body.buyerCity, 80) : undefined,
        buyerAddress: body.buyerAddress ? sanitizeText(body.buyerAddress, 200) : undefined,
      },
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Could not issue Számlázz.hu e-invoice' },
        { status: 502 }
      );
    }

    const updatedOrder: TableOrderWithItems = {
      ...orderWithItems,
      invoice_provider: result.invoiceProvider,
      invoice_number: result.invoiceNumber,
      invoice_pdf_url: result.invoicePdfUrl,
      nav_status: result.navStatus,
      buyer_tax_number: result.buyerTaxNumber || null,
      buyer_name: result.buyerName || null,
      buyer_address: result.buyerAddress || null,
    };

    return NextResponse.json({
      ok: true,
      demoMode: result.demoMode,
      invoiceProvider: result.invoiceProvider,
      invoiceNumber: result.invoiceNumber,
      invoicePdfUrl: result.invoicePdfUrl,
      navStatus: result.navStatus,
      order: updatedOrder,
    });
  } catch (err) {
    console.error('[API /fiscal/szamlazz POST] Error:', err);
    return NextResponse.json({ error: 'Failed to process Számlázz.hu e-invoice' }, { status: 500 });
  }
}
