import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { deductOrderStockIfNeeded } from '@/lib/inventory';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { sanitizeText } from '@/lib/sanitize';
import { parseUuidParam } from '@/lib/sqlSafe';
import { createAdminClient } from '@/lib/supabase/admin';
import type {
  Customer,
  Database,
  MenuItem,
  Restaurant,
  TableOrder,
  TableOrderItem,
  TableOrderWithItems,
} from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildVipSummary(c: Customer) {
  return {
    id: c.id,
    name: c.full_name,
    phone: c.phone || '',
    visit_count: Number(c.visit_count || 0),
    points_balance: Number(c.loyalty_points || 0),
    tier: Number(c.visit_count || 0) >= 5 ? 'VIP' : 'Member',
    visit_stamps: Number(c.visit_stamps ?? 0),
    free_dishes_available: Number(c.free_dishes_available ?? 0),
    wallet_pass_serial: c.wallet_pass_serial ?? null,
  };
}

function generateOrderTrackingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(4);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `ORD-${code}`;
}

async function authorizeStaffOrOwner(request: NextRequest, restaurantSlug?: string | null) {
  const admin = createAdminClient();
  const cleanSlug = restaurantSlug?.trim() || '';

  // 1. Check staff PIN cookie if restaurantSlug is provided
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

    // 2. Fallback to RBAC-verified owner/manager session if PIN cookie wasn't set
    const guard = await authorizeRole(request, restaurant.id, ['owner', 'manager']);
    if (!('error' in guard)) {
      return { admin, restaurant: guard.restaurant };
    }

    return guard;
  }

  // No slug provided: require RBAC-verified owner/manager session
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard;

  return { admin, restaurant: guard.restaurant };
}

async function loadOrdersWithItems(
  admin: ReturnType<typeof createAdminClient>,
  restaurantId: string,
  filters?: { tableId?: string | null; kitchenOnly?: boolean }
): Promise<{ orders: TableOrderWithItems[]; posTablesAvailable: boolean }> {
  let query = admin
    .from('table_orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('opened_at', { ascending: false });

  const twelveHoursAgoIso = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();

  if (filters?.tableId) {
    query = query
      .eq('table_id', filters.tableId)
      .neq('status', 'void')
      .or(`status.eq.open,opened_at.gte.${twelveHoursAgoIso}`);
  } else if (filters?.kitchenOnly) {
    query = query.in('kitchen_stage', ['received', 'preparing', 'ready']).neq('status', 'void');
  } else {
    query = query
      .neq('status', 'void')
      .or(`status.eq.open,opened_at.gte.${twelveHoursAgoIso}`);
  }

  const { data: ordersData, error } = await query;
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.includes('table_orders')) {
      return { orders: [], posTablesAvailable: false };
    }
    console.error('[POS] Failed loading table_orders:', error);
    return { orders: [], posTablesAvailable: true };
  }

  const orders = (ordersData as TableOrder[]) ?? [];
  if (orders.length === 0) {
    return { orders: [], posTablesAvailable: true };
  }

  const orderIds = orders.map((o) => o.id);
  const { data: itemsData } = await admin
    .from('table_order_items')
    .select('*')
    .in('order_id', orderIds)
    .order('created_at', { ascending: true });

  const itemsByOrder = new Map<string, TableOrderItem[]>();
  for (const item of (itemsData as TableOrderItem[] | null) ?? []) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      ...item,
      unit_price: Number(item.unit_price),
    });
    itemsByOrder.set(item.order_id, list);
  }

  return {
    posTablesAvailable: true,
    orders: orders.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      service_charge: Number(o.service_charge),
      total: Number(o.total),
      vat_rate_percent: Number(o.vat_rate_percent ?? 0),
      net_amount: Number(o.net_amount ?? o.total),
      vat_amount: Number(o.vat_amount ?? 0),
      deposit_credited: Number(o.deposit_credited ?? 0),
      amount_tendered: o.amount_tendered != null ? Number(o.amount_tendered) : null,
      change_due: o.change_due != null ? Number(o.change_due) : null,
      items: itemsByOrder.get(o.id) ?? [],
    })),
  };
}

async function recalculateAndFetchOrder(
  admin: ReturnType<typeof createAdminClient>,
  orderId: string,
  serviceRate = 0.1,
  vatConfig?: { dineInPercent?: number; takeawayPercent?: number }
): Promise<TableOrderWithItems | null> {
  const { data: orderRow } = await admin
    .from('table_orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle<TableOrder>();

  if (!orderRow) return null;

  const { data: itemsData } = await admin
    .from('table_order_items')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });

  const items = ((itemsData as TableOrderItem[] | null) ?? []).map((it) => ({
    ...it,
    unit_price: Number(it.unit_price),
  }));

  const subtotal = round2(items.reduce((sum, it) => sum + Number(it.unit_price) * it.quantity, 0));
  const effectiveRate = orderRow.order_type === 'takeaway' ? 0 : serviceRate;
  const serviceCharge = round2(subtotal * effectiveRate);
  const total = round2(subtotal + serviceCharge);

  const dineInVat = Number.isFinite(Number(vatConfig?.dineInPercent))
    ? Number(vatConfig?.dineInPercent)
    : 27;
  const takeawayVat = Number.isFinite(Number(vatConfig?.takeawayPercent))
    ? Number(vatConfig?.takeawayPercent)
    : 5;
  const vatRate = orderRow.order_type === 'takeaway' ? takeawayVat : dineInVat;
  const netAmount = vatRate > 0 ? round2(total / (1 + vatRate / 100)) : total;
  const vatAmount = round2(total - netAmount);

  const { data: updData, error: updErr } = await admin
    .from('table_orders')
    .update({
      subtotal,
      service_charge: serviceCharge,
      total,
      vat_rate_percent: vatRate,
      net_amount: netAmount,
      vat_amount: vatAmount,
    })
    .eq('id', orderId)
    .select('*')
    .single<TableOrder>();

  let updated = updData;
  if (updErr && (updErr.code === '42703' || updErr.code === 'PGRST204' || updErr.message?.includes('vat_rate_percent'))) {
    const fallback = await admin
      .from('table_orders')
      .update({ subtotal, service_charge: serviceCharge, total })
      .eq('id', orderId)
      .select('*')
      .single<TableOrder>();
    updated = fallback.data;
  }

  const finalOrder = updated ?? orderRow;
  return {
    ...finalOrder,
    subtotal: Number(finalOrder.subtotal),
    service_charge: Number(finalOrder.service_charge),
    total: Number(finalOrder.total),
    vat_rate_percent: Number(finalOrder.vat_rate_percent ?? vatRate),
    net_amount: Number(finalOrder.net_amount ?? netAmount),
    vat_amount: Number(finalOrder.vat_amount ?? vatAmount),
    deposit_credited: Number(finalOrder.deposit_credited ?? 0),
    amount_tendered: finalOrder.amount_tendered != null ? Number(finalOrder.amount_tendered) : null,
    change_due: finalOrder.change_due != null ? Number(finalOrder.change_due) : null,
    items,
  };
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug');
  const auth = await authorizeStaffOrOwner(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const rawTableId = request.nextUrl.searchParams.get('tableId');
  const tableId = rawTableId ? parseUuidParam(rawTableId) : null;
  if (rawTableId && !tableId) {
    return NextResponse.json({ error: 'Invalid tableId UUID' }, { status: 400 });
  }
  const kitchenOnly = request.nextUrl.searchParams.get('kitchen') === 'true';
  const includeMenu = request.nextUrl.searchParams.get('includeMenu') === 'true';
  const includeTodaySummary = request.nextUrl.searchParams.get('includeTodaySummary') === 'true';

  const result = await loadOrdersWithItems(auth.admin, auth.restaurant.id, {
    tableId,
    kitchenOnly,
  });

  let menuItems: MenuItem[] | undefined;
  if (includeMenu) {
    const { data: menu } = await auth.admin
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', auth.restaurant.id)
      .eq('is_available', true)
      .order('category', { ascending: true })
      .order('name', { ascending: true });
    menuItems = (menu as MenuItem[]) ?? [];
  }

  let todaySummary: { revenue: number; paidCount: number; openCount: number } | undefined;
  if (includeTodaySummary && result.posTablesAvailable) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { data: todayRows } = await auth.admin
      .from('table_orders')
      .select('status, total, closed_at, opened_at')
      .eq('restaurant_id', auth.restaurant.id)
      .gte('opened_at', startOfDay.toISOString());

    const rows = (todayRows as { status: string; total: number }[] | null) ?? [];
    todaySummary = {
      revenue:
        Math.round(
          rows
            .filter((r) => r.status === 'paid')
            .reduce((sum, r) => sum + Number(r.total || 0), 0) * 100
        ) / 100,
      paidCount: rows.filter((r) => r.status === 'paid').length,
      openCount: rows.filter((r) => r.status === 'open').length,
    };
  }

  return NextResponse.json({
    ...result,
    paymentTiming: auth.restaurant.payment_timing === 'pay_before' ? 'pay_before' : 'pay_after',
    ...(menuItems ? { menuItems } : {}),
    ...(todaySummary ? { todaySummary } : {}),
  });
}

const posPostSchema = z.object({
  restaurantSlug: z.string().trim().max(120).nullable().optional(),
  orderId: z.string().uuid().nullable().optional(),
  tableId: z.string().uuid().nullable().optional(),
  bookingId: z.string().uuid().nullable().optional(),
  tableLabel: z.string().trim().max(40).nullable().optional(),
  orderType: z.enum(['dine_in', 'takeaway']).optional().default('dine_in'),
  guestName: z.string().trim().max(120).nullable().optional(),
  guestPhone: z.string().trim().max(40).nullable().optional(),
  allergyNotes: z.string().trim().max(400).nullable().optional(),
  includeServiceCharge: z.boolean().optional().default(true),
  addItem: z
    .object({
      menuItemId: z.string().uuid().nullable().optional(),
      quantity: z.coerce.number().int().min(1).max(99).default(1),
      notes: z.string().trim().max(240).nullable().optional().default(''),
    }).strict()
    .optional(),
  updateItem: z
    .object({
      itemId: z.string().uuid(),
      quantity: z.coerce.number().int().min(0).max(99).optional(),
      notes: z.string().trim().max(240).nullable().optional(),
    }).strict()
    .optional(),
}).strict();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = posPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid POS request' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const auth = await authorizeStaffOrOwner(request, input.restaurantSlug);
  if ('error' in auth) return auth.error;

  const { admin, restaurant } = auth;

  // Lookup CRM customer by phone if provided (or by order's customer_id)
  let matchedCustomerRow: Customer | null = null;
  if (input.guestPhone?.trim()) {
    const { data: cust } = await admin
      .from('customers')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('phone', input.guestPhone.trim())
      .maybeSingle<Customer>();
    matchedCustomerRow = cust ?? null;
  }

  // Find or create order
  let orderId = input.orderId ?? undefined;
  if (!orderId && input.tableId && input.orderType === 'dine_in') {
    const { data: existingOpen } = await admin
      .from('table_orders')
      .select('id')
      .eq('restaurant_id', restaurant.id)
      .eq('table_id', input.tableId)
      .eq('status', 'open')
      .order('opened_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string }>();

    if (existingOpen) {
      orderId = existingOpen.id;
    }
  }

  if (!orderId) {
    // Check if table is linked to a booking with a paid deposit
    let resolvedBookingId = input.bookingId ?? null;
    if (!resolvedBookingId && input.tableId) {
      const { data: tbl } = await admin
        .from('venue_tables')
        .select('booking_id')
        .eq('id', input.tableId)
        .eq('restaurant_id', restaurant.id)
        .maybeSingle<{ booking_id: string | null }>();
      resolvedBookingId = tbl?.booking_id ?? null;
    }

    let depositCredited = 0;
    let bookingGuestName = '';
    let bookingGuestPhone = '';
    let bookingCustomerId: string | null = null;

    if (resolvedBookingId) {
      const { data: linkedBooking } = await admin
        .from('bookings')
        .select('id, guest_name, guest_phone, customer_id, deposit_amount, deposit_status')
        .eq('id', resolvedBookingId)
        .eq('restaurant_id', restaurant.id)
        .maybeSingle<{
          id: string;
          guest_name: string;
          guest_phone: string;
          customer_id: string | null;
          deposit_amount?: number;
          deposit_status?: string;
        }>();

      if (linkedBooking) {
        bookingGuestName = linkedBooking.guest_name || '';
        bookingGuestPhone = linkedBooking.guest_phone || '';
        bookingCustomerId = linkedBooking.customer_id ?? null;
        if (linkedBooking.deposit_status === 'paid' && Number(linkedBooking.deposit_amount || 0) > 0) {
          depositCredited = round2(Number(linkedBooking.deposit_amount));
        }
      }
    }

    if (!matchedCustomerRow && bookingCustomerId) {
      const { data: cust } = await admin
        .from('customers')
        .select('*')
        .eq('id', bookingCustomerId)
        .maybeSingle<Customer>();
      matchedCustomerRow = cust ?? null;
    }

    const trackingCode = generateOrderTrackingCode();
    const cleanInputGuestName = sanitizeText(input.guestName, 120);
    const cleanAllergyNotes = sanitizeText(input.allergyNotes, 400);
    const cleanTableLabel = sanitizeText(input.tableLabel, 80);
    const label =
      input.orderType === 'takeaway'
        ? cleanTableLabel || `Takeaway (${trackingCode})`
        : cleanTableLabel || 'Table';

    let { data: created, error: createErr } = await admin
      .from('table_orders')
      .insert({
        restaurant_id: restaurant.id,
        table_id: input.tableId ?? null,
        table_label: label,
        tracking_code: trackingCode,
        order_type: input.orderType,
        guest_name: cleanInputGuestName || matchedCustomerRow?.full_name || bookingGuestName || '',
        guest_phone: input.guestPhone || matchedCustomerRow?.phone || bookingGuestPhone || '',
        customer_id: matchedCustomerRow?.id ?? bookingCustomerId ?? null,
        allergy_notes: cleanAllergyNotes,
        booking_id: resolvedBookingId,
        deposit_credited: depositCredited,
        status: 'open',
        kitchen_stage: 'received',
      })
      .select('*')
      .single<TableOrder>();

    if (createErr && (createErr.code === '42703' || createErr.code === 'PGRST204' || createErr.message?.includes('deposit_credited'))) {
      const fallback = await admin
        .from('table_orders')
        .insert({
          restaurant_id: restaurant.id,
          table_id: input.tableId ?? null,
          table_label: label,
          tracking_code: trackingCode,
          order_type: input.orderType,
          guest_name: cleanInputGuestName || matchedCustomerRow?.full_name || bookingGuestName || '',
          guest_phone: input.guestPhone || matchedCustomerRow?.phone || bookingGuestPhone || '',
          customer_id: matchedCustomerRow?.id ?? bookingCustomerId ?? null,
          allergy_notes: cleanAllergyNotes,
          status: 'open',
          kitchen_stage: 'received',
        })
        .select('*')
        .single<TableOrder>();
      created = fallback.data;
      createErr = fallback.error;
    }

    if (createErr || !created) {
      const missing =
        createErr?.code === '42P01' ||
        createErr?.code === 'PGRST205' ||
        createErr?.message?.includes('table_orders');
      return NextResponse.json(
        {
          error: missing
            ? 'POS tables are not migrated yet (run add_pos_and_order_tracking.sql).'
            : createErr?.message || 'Failed to open order',
        },
        { status: missing ? 503 : 500 }
      );
    }

    orderId = created.id;

    // Auto-seat table if opening a dine-in order (preserving existing party seated_count if > 0)
    if (input.tableId && input.orderType === 'dine_in') {
      const { data: currentTable } = await admin
        .from('venue_tables')
        .select('status, seated_count')
        .eq('id', input.tableId)
        .eq('restaurant_id', restaurant.id)
        .maybeSingle<{ status: string; seated_count?: number }>();

      const nextSeatedCount =
        currentTable?.status === 'occupied' && (currentTable.seated_count ?? 0) > 0
          ? currentTable.seated_count!
          : 1;

      const { error: seatErr } = await admin
        .from('venue_tables')
        .update({
          status: 'occupied',
          seated_count: nextSeatedCount,
          active_guest_name: created.guest_name || label,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.tableId)
        .eq('restaurant_id', restaurant.id);

      if (seatErr && (seatErr.code === '42703' || seatErr.code === 'PGRST204' || seatErr.message?.includes('seated_count'))) {
        await admin
          .from('venue_tables')
          .update({
            status: 'occupied',
            active_guest_name: created.guest_name || label,
            updated_at: new Date().toISOString(),
          })
          .eq('id', input.tableId)
          .eq('restaurant_id', restaurant.id);
      }
    }
  } else {
    const { data: existingOrder } = await admin
      .from('table_orders')
      .select('id, status')
      .eq('id', orderId)
      .eq('restaurant_id', restaurant.id)
      .maybeSingle<{ id: string; status: string }>();

    if (!existingOrder || existingOrder.status !== 'open') {
      return NextResponse.json(
        { error: 'Open order not found for this restaurant' },
        { status: 400 }
      );
    }

    // Update guest/allergy metadata if supplied
    const metaUpdates: Database['public']['Tables']['table_orders']['Update'] = {};
    if (input.guestName !== undefined) metaUpdates.guest_name = sanitizeText(input.guestName, 120);
    if (input.guestPhone !== undefined) metaUpdates.guest_phone = input.guestPhone ?? '';
    if (matchedCustomerRow) metaUpdates.customer_id = matchedCustomerRow.id;
    if (input.allergyNotes !== undefined) {
      metaUpdates.allergy_notes = sanitizeText(input.allergyNotes, 400);
    }

    if (Object.keys(metaUpdates).length > 0) {
      await admin
        .from('table_orders')
        .update(metaUpdates)
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);
    }
  }

  // Add menu item strictly using authoritative price & name from public.menu_items
  if (input.addItem) {
    if (!input.addItem.menuItemId) {
      return NextResponse.json(
        { error: 'A valid menuItemId is required to add an item' },
        { status: 400 }
      );
    }

    const { data: menuItemRow } = await admin
      .from('menu_items')
      .select('id, name, price, is_available')
      .eq('id', input.addItem.menuItemId)
      .eq('restaurant_id', restaurant.id)
      .maybeSingle<Pick<MenuItem, 'id' | 'name' | 'price' | 'is_available'>>();

    if (!menuItemRow || !menuItemRow.is_available) {
      return NextResponse.json(
        { error: 'Menu item not found or currently unavailable' },
        { status: 400 }
      );
    }

    const authoritativeUnitPrice = round2(Math.max(0, Number(menuItemRow.price)));
    const authoritativeName = menuItemRow.name;
    const cleanNotes = sanitizeText(input.addItem.notes, 240);
    let merged = false;

    if (!cleanNotes) {
      const { data: existingLine } = await admin
        .from('table_order_items')
        .select('id, quantity')
        .eq('order_id', orderId)
        .eq('menu_item_id', menuItemRow.id)
        .eq('notes', '')
        .eq('kitchen_status', 'new')
        .limit(1)
        .maybeSingle<{ id: string; quantity: number }>();

      if (existingLine) {
        await admin
          .from('table_order_items')
          .update({ quantity: existingLine.quantity + input.addItem.quantity })
          .eq('id', existingLine.id)
          .eq('order_id', orderId);
        merged = true;
      }
    }

    if (!merged) {
      await admin.from('table_order_items').insert({
        order_id: orderId,
        menu_item_id: menuItemRow.id,
        name: authoritativeName,
        unit_price: authoritativeUnitPrice,
        quantity: input.addItem.quantity,
        notes: cleanNotes,
        kitchen_status: 'new',
      });
    }
  }

  // Increment / decrement / update note or delete line item
  if (input.updateItem) {
    if (input.updateItem.quantity !== undefined && input.updateItem.quantity <= 0) {
      await admin
        .from('table_order_items')
        .delete()
        .eq('id', input.updateItem.itemId)
        .eq('order_id', orderId);
    } else {
      const linePatch: Database['public']['Tables']['table_order_items']['Update'] = {};
      if (input.updateItem.quantity !== undefined) linePatch.quantity = input.updateItem.quantity;
      if (input.updateItem.notes !== undefined) {
        linePatch.notes = sanitizeText(input.updateItem.notes, 240);
      }
      if (Object.keys(linePatch).length > 0) {
        await admin
          .from('table_order_items')
          .update(linePatch)
          .eq('id', input.updateItem.itemId)
          .eq('order_id', orderId);
      }
    }
  }

  const order = await recalculateAndFetchOrder(
    admin,
    orderId,
    input.includeServiceCharge ? 0.1 : 0,
    {
      dineInPercent: restaurant.vat_dine_in_percent,
      takeawayPercent: restaurant.vat_takeaway_percent,
    }
  );

  if (!matchedCustomerRow && order?.customer_id) {
    const { data: cust } = await admin
      .from('customers')
      .select('*')
      .eq('id', order.customer_id)
      .maybeSingle<Customer>();
    matchedCustomerRow = cust ?? null;
  }

  return NextResponse.json({
    order,
    vipCustomer: matchedCustomerRow ? buildVipSummary(matchedCustomerRow) : null,
  });
}

const posPatchSchema = z.object({
  restaurantSlug: z.string().trim().max(120).nullable().optional(),
  orderId: z.string().uuid(),
  itemId: z.string().uuid().nullable().optional(),
  kitchenStage: z.enum(['received', 'preparing', 'ready', 'picked_up']).nullable().optional(),
  action: z
    .enum(['send_to_kitchen', 'update_stage', 'settle_payment', 'void', 'redeem_free_dish'])
    .nullable()
    .optional(),
  paymentMethod: z.enum(['cash', 'card', 'split']).nullable().optional(),
  amountTendered: z.coerce.number().min(0).max(999999).nullable().optional(),
  guestName: z.string().trim().max(120).nullable().optional(),
  guestPhone: z.string().trim().max(40).nullable().optional(),
  allergyNotes: z.string().trim().max(400).nullable().optional(),
}).strict();

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = posPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid POS update' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const auth = await authorizeStaffOrOwner(request, input.restaurantSlug);
  if ('error' in auth) return auth.error;

  const { admin, restaurant } = auth;
  const { data: existing } = await admin
    .from('table_orders')
    .select('*')
    .eq('id', input.orderId)
    .eq('restaurant_id', restaurant.id)
    .maybeSingle<TableOrder>();

  if (!existing) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();

  // 1. Kitchen stage transition (POS "Send to Kitchen" OR KDS stage advance)
  if (input.action === 'send_to_kitchen' || input.kitchenStage) {
    const nextStage =
      input.kitchenStage ??
      (existing.kitchen_stage === 'received' ? 'preparing' : existing.kitchen_stage);

    const stagePatch: Database['public']['Tables']['table_orders']['Update'] = {
      kitchen_stage: nextStage,
    };
    if (input.guestName !== undefined) stagePatch.guest_name = input.guestName ?? '';
    if (input.guestPhone !== undefined) stagePatch.guest_phone = input.guestPhone ?? '';
    if (input.allergyNotes !== undefined) stagePatch.allergy_notes = input.allergyNotes ?? '';
    if (nextStage === 'ready' && !existing.ready_at) {
      stagePatch.ready_at = nowIso;
    }

    await admin
      .from('table_orders')
      .update(stagePatch)
      .eq('id', existing.id)
      .eq('restaurant_id', restaurant.id);

    if (nextStage === 'preparing') {
      await admin
        .from('table_order_items')
        .update({ kitchen_status: 'preparing' })
        .eq('order_id', existing.id)
        .eq('kitchen_status', 'new');
    } else if (nextStage === 'ready' || nextStage === 'picked_up') {
      await admin
        .from('table_order_items')
        .update({ kitchen_status: 'served' })
        .eq('order_id', existing.id);
    }

    const stockResult =
      input.action === 'send_to_kitchen' || nextStage !== 'received'
        ? await deductOrderStockIfNeeded(admin, restaurant.id, existing.id)
        : { deducted: false, disabledDishNames: [] };

    const updated = await recalculateAndFetchOrder(
      admin,
      existing.id,
      existing.order_type === 'takeaway' ? 0 : 0.1,
      {
        dineInPercent: restaurant.vat_dine_in_percent,
        takeawayPercent: restaurant.vat_takeaway_percent,
      }
    );
    return NextResponse.json({
      order: updated,
      autoSoldOutDishes: stockResult.disabledDishNames,
    });
  }

  // 1b. Redeem Free Dish Stamp Card Reward
  if (input.action === 'redeem_free_dish') {
    if (existing.status !== 'open') {
      return NextResponse.json(
        { error: 'Order is already paid or voided' },
        { status: 400 }
      );
    }

    let custRow: Customer | null = null;
    if (existing.customer_id) {
      const { data } = await admin
        .from('customers')
        .select('*')
        .eq('id', existing.customer_id)
        .eq('restaurant_id', restaurant.id)
        .maybeSingle<Customer>();
      custRow = data ?? null;
    } else if (input.guestPhone?.trim() || existing.guest_phone?.trim()) {
      const phone = (input.guestPhone?.trim() || existing.guest_phone?.trim())!;
      const { data } = await admin
        .from('customers')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('phone', phone)
        .maybeSingle<Customer>();
      custRow = data ?? null;
    }

    if (!custRow || Number(custRow.free_dishes_available ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'Customer does not have an unlocked Free Dish reward available.' },
        { status: 400 }
      );
    }

    const { data: orderItems } = await admin
      .from('table_order_items')
      .select('*')
      .eq('order_id', existing.id)
      .order('unit_price', { ascending: false });

    const eligibleItems = ((orderItems as TableOrderItem[] | null) ?? []).filter(
      (i) => Number(i.unit_price) > 0 && i.quantity > 0
    );

    const targetItem =
      (input.itemId ? eligibleItems.find((i) => i.id === input.itemId) : eligibleItems[0]) ??
      eligibleItems[0];

    if (!targetItem) {
      return NextResponse.json(
        { error: 'Add at least one priced dish to the check before redeeming the Free Dish reward.' },
        { status: 400 }
      );
    }

    if (targetItem.quantity > 1) {
      await admin
        .from('table_order_items')
        .update({ quantity: targetItem.quantity - 1 })
        .eq('id', targetItem.id);
      await admin.from('table_order_items').insert({
        order_id: existing.id,
        menu_item_id: targetItem.menu_item_id,
        name: `${targetItem.name} (Free Dish Reward)`,
        unit_price: 0,
        quantity: 1,
        notes: 'Stamp Card Free Dish',
        kitchen_status: targetItem.kitchen_status,
      });
    } else {
      const nextNote = targetItem.notes
        ? `${targetItem.notes} • Stamp Card Free Dish`
        : 'Stamp Card Free Dish';
      await admin
        .from('table_order_items')
        .update({
          unit_price: 0,
          notes: nextNote,
        })
        .eq('id', targetItem.id);
    }

    const nextFree = Math.max(0, Number(custRow.free_dishes_available ?? 0) - 1);
    const { data: updatedCust } = await admin
      .from('customers')
      .update({ free_dishes_available: nextFree })
      .eq('id', custRow.id)
      .eq('restaurant_id', restaurant.id)
      .select('*')
      .single<Customer>();

    const updated = await recalculateAndFetchOrder(
      admin,
      existing.id,
      existing.order_type === 'takeaway' ? 0 : 0.1,
      {
        dineInPercent: restaurant.vat_dine_in_percent,
        takeawayPercent: restaurant.vat_takeaway_percent,
      }
    );

    return NextResponse.json({
      order: updated,
      vipCustomer: updatedCust ? buildVipSummary(updatedCust) : buildVipSummary({ ...custRow, free_dishes_available: nextFree }),
      redeemedDishName: targetItem.name,
    });
  }

  // 2. Settle & close bill -> recompute authoritative totals from DB items & honor payment_timing
  if (input.action === 'settle_payment') {
    if (existing.status !== 'open') {
      return NextResponse.json(
        { error: 'Order is already paid or voided' },
        { status: 400 }
      );
    }

    const authoritativeOrder = await recalculateAndFetchOrder(
      admin,
      existing.id,
      existing.order_type === 'takeaway' || Number(existing.service_charge) <= 0 ? 0 : 0.1,
      {
        dineInPercent: restaurant.vat_dine_in_percent,
        takeawayPercent: restaurant.vat_takeaway_percent,
      }
    );

    const total = Number(authoritativeOrder?.total ?? existing.total ?? 0);
    let depositCredited = 0;
    if (existing.booking_id) {
      const { data: linkedBk } = await admin
        .from('bookings')
        .select('deposit_amount, deposit_status')
        .eq('id', existing.booking_id)
        .eq('restaurant_id', restaurant.id)
        .maybeSingle<{ deposit_amount?: number; deposit_status?: string }>();
      if (linkedBk?.deposit_status === 'paid') {
        depositCredited = round2(Math.max(0, Number(linkedBk.deposit_amount ?? 0)));
      }
    } else {
      depositCredited = round2(Math.max(0, Number(existing.deposit_credited ?? 0)));
    }
    const balanceDue = Math.max(0, round2(total - depositCredited));
    const paymentMethod = input.paymentMethod ?? 'card';
    const tendered =
      paymentMethod === 'cash'
        ? Math.max(balanceDue, Number(input.amountTendered ?? balanceDue))
        : balanceDue;
    const changeDue = Math.max(0, round2(tendered - balanceDue));
    const isPayBefore = restaurant.payment_timing === 'pay_before';

    const settlementPatch: Database['public']['Tables']['table_orders']['Update'] = {
      status: 'paid',
      payment_method: paymentMethod,
      amount_tendered: tendered,
      change_due: changeDue,
      closed_at: nowIso,
    };
    if (input.guestName !== undefined) settlementPatch.guest_name = input.guestName ?? '';
    if (input.guestPhone !== undefined) settlementPatch.guest_phone = input.guestPhone ?? '';
    if (input.allergyNotes !== undefined) settlementPatch.allergy_notes = input.allergyNotes ?? '';
    if (isPayBefore && existing.kitchen_stage === 'received') {
      settlementPatch.kitchen_stage = 'preparing';
    }

    await admin
      .from('table_orders')
      .update(settlementPatch)
      .eq('id', existing.id)
      .eq('restaurant_id', restaurant.id);

    if (isPayBefore) {
      await admin
        .from('table_order_items')
        .update({ kitchen_status: 'preparing' })
        .eq('order_id', existing.id)
        .eq('kitchen_status', 'new');
    }

    const stockResult = await deductOrderStockIfNeeded(admin, restaurant.id, existing.id);

    // Award VIP loyalty points + visit stamp progression if customer_id or guestPhone matches
    let pointsAdded = 0;
    let visitCountAfter = 0;
    let visitStampsAfter = 0;
    let freeDishesAfter = 0;
    let freeDishUnlocked = false;
    const stampTarget = Math.max(1, Number(restaurant.stamp_card_target ?? 4));
    const stampEnabled = restaurant.stamp_card_enabled !== false;

    let targetCustomerId = existing.customer_id;
    const phoneLookup = input.guestPhone?.trim() || existing.guest_phone?.trim();
    if (!targetCustomerId && phoneLookup) {
      const { data: cust } = await admin
        .from('customers')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('phone', phoneLookup)
        .maybeSingle<{ id: string }>();
      targetCustomerId = cust?.id ?? null;
    }

    if (targetCustomerId) {
      const pointsToAdd = Math.max(15, Math.min(250, Math.round(total)));
      const { data: rpcCust, error: rpcErr } = await admin.rpc('award_customer_loyalty', {
        p_customer_id: targetCustomerId,
        p_points: pointsToAdd,
        p_visits: 1,
      });
      if (!rpcErr) {
        pointsAdded = pointsToAdd;
        const awardedRow = rpcCust as Customer | null;
        visitCountAfter = Number(awardedRow?.visit_count ?? 1);
        const currStamps = Number(awardedRow?.visit_stamps ?? 0);
        const currFree = Number(awardedRow?.free_dishes_available ?? 0);

        if (stampEnabled) {
          const nextSum = currStamps + 1;
          if (nextSum >= stampTarget) {
            visitStampsAfter = 0;
            freeDishesAfter = currFree + 1;
            freeDishUnlocked = true;
          } else {
            visitStampsAfter = nextSum;
            freeDishesAfter = currFree;
          }

          await admin
            .from('customers')
            .update({
              visit_stamps: visitStampsAfter,
              free_dishes_available: freeDishesAfter,
            })
            .eq('id', targetCustomerId)
            .eq('restaurant_id', restaurant.id);
        } else {
          visitStampsAfter = currStamps;
          freeDishesAfter = currFree;
        }
      }
    }

    if (existing.booking_id) {
      await admin
        .from('bookings')
        .update({
          deposit_status: 'applied',
          applied_order_id: existing.id,
        })
        .eq('id', existing.booking_id)
        .eq('restaurant_id', restaurant.id)
        .eq('deposit_status', 'paid');
    }

    // Floor table state: keep occupied in 'pay_before', mark 'cleaning' in 'pay_after'
    if (existing.table_id) {
      if (isPayBefore) {
        await admin
          .from('venue_tables')
          .update({
            status: 'occupied',
            active_guest_name:
              (input.guestName ?? existing.guest_name)?.trim() || existing.table_label || 'Paid Guest',
            updated_at: nowIso,
          })
          .eq('id', existing.table_id)
          .eq('restaurant_id', restaurant.id);
      } else {
        const { error: cleanErr } = await admin
          .from('venue_tables')
          .update({
            status: 'cleaning',
            seated_count: 0,
            active_guest_name: null,
            booking_id: null,
            reserved_time: null,
            updated_at: nowIso,
          })
          .eq('id', existing.table_id)
          .eq('restaurant_id', restaurant.id);

        if (cleanErr && (cleanErr.code === '42703' || cleanErr.code === 'PGRST204' || cleanErr.message?.includes('seated_count'))) {
          await admin
            .from('venue_tables')
            .update({
              status: 'cleaning',
              active_guest_name: null,
              booking_id: null,
              reserved_time: null,
              updated_at: nowIso,
            })
            .eq('id', existing.table_id)
            .eq('restaurant_id', restaurant.id);
        }
      }
    }

    const updated = await recalculateAndFetchOrder(
      admin,
      existing.id,
      existing.order_type === 'takeaway' ? 0 : 0.1,
      {
        dineInPercent: restaurant.vat_dine_in_percent,
        takeawayPercent: restaurant.vat_takeaway_percent,
      }
    );
    return NextResponse.json({
      order: updated,
      loyaltyAwarded: targetCustomerId
        ? {
            pointsAdded,
            visitCount: visitCountAfter,
            tier: visitCountAfter >= 5 ? 'VIP' : 'Member',
            visitStamps: visitStampsAfter,
            stampTarget,
            freeDishesAvailable: freeDishesAfter,
            freeDishUnlocked,
          }
        : null,
      paymentTiming: isPayBefore ? 'pay_before' : 'pay_after',
      autoSoldOutDishes: stockResult.disabledDishNames,
    });
  }

  // 3. Void order & release floor table
  if (input.action === 'void') {
    await admin
      .from('table_orders')
      .update({
        status: 'void',
        closed_at: nowIso,
      })
      .eq('id', existing.id)
      .eq('restaurant_id', restaurant.id);

    if (existing.table_id) {
      const { error: voidTableErr } = await admin
        .from('venue_tables')
        .update({
          status: 'available',
          seated_count: 0,
          active_guest_name: null,
          booking_id: null,
          reserved_time: null,
          updated_at: nowIso,
        })
        .eq('id', existing.table_id)
        .eq('restaurant_id', restaurant.id);

      if (voidTableErr && (voidTableErr.code === '42703' || voidTableErr.code === 'PGRST204' || voidTableErr.message?.includes('seated_count'))) {
        await admin
          .from('venue_tables')
          .update({
            status: 'available',
            active_guest_name: null,
            booking_id: null,
            reserved_time: null,
            updated_at: nowIso,
          })
          .eq('id', existing.table_id)
          .eq('restaurant_id', restaurant.id);
      }
    }

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'No action performed' }, { status: 400 });
}
