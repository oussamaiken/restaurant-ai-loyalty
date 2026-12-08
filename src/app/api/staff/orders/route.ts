import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { deductOrderStockIfNeeded } from '@/lib/inventory';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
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

    // 2. Fallback to authenticated owner if cookie wasn't set for staff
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

  // No slug provided: require authenticated owner session
  const ownerCtx = await getAuthenticatedOwnerContext();
  if (!ownerCtx?.restaurant) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  return { admin, restaurant: ownerCtx.restaurant };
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
      amount_tendered: o.amount_tendered != null ? Number(o.amount_tendered) : null,
      change_due: o.change_due != null ? Number(o.change_due) : null,
      items: itemsByOrder.get(o.id) ?? [],
    })),
  };
}

async function recalculateAndFetchOrder(
  admin: ReturnType<typeof createAdminClient>,
  orderId: string,
  serviceRate = 0.1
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

  const subtotal = Math.round(
    items.reduce((sum, it) => sum + Number(it.unit_price) * it.quantity, 0) * 100
  ) / 100;
  const effectiveRate = orderRow.order_type === 'takeaway' ? 0 : serviceRate;
  const serviceCharge = Math.round(subtotal * effectiveRate * 100) / 100;
  const total = Math.round((subtotal + serviceCharge) * 100) / 100;

  const { data: updated } = await admin
    .from('table_orders')
    .update({
      subtotal,
      service_charge: serviceCharge,
      total,
    })
    .eq('id', orderId)
    .select('*')
    .single<TableOrder>();

  const finalOrder = updated ?? orderRow;
  return {
    ...finalOrder,
    subtotal: Number(finalOrder.subtotal),
    service_charge: Number(finalOrder.service_charge),
    total: Number(finalOrder.total),
    amount_tendered: finalOrder.amount_tendered != null ? Number(finalOrder.amount_tendered) : null,
    change_due: finalOrder.change_due != null ? Number(finalOrder.change_due) : null,
    items,
  };
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug');
  const auth = await authorizeStaffOrOwner(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const tableId = request.nextUrl.searchParams.get('tableId');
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
  tableLabel: z.string().trim().max(40).nullable().optional(),
  orderType: z.enum(['dine_in', 'takeaway']).optional().default('dine_in'),
  guestName: z.string().trim().max(120).nullable().optional(),
  guestPhone: z.string().trim().max(40).nullable().optional(),
  allergyNotes: z.string().trim().max(400).nullable().optional(),
  includeServiceCharge: z.boolean().optional().default(true),
  addItem: z
    .object({
      menuItemId: z.string().uuid().nullable().optional(),
      name: z.string().trim().min(1).max(140),
      unitPrice: z.coerce.number().min(0).max(99999),
      quantity: z.coerce.number().int().min(1).max(99).default(1),
      notes: z.string().trim().max(240).nullable().optional().default(''),
    })
    .optional(),
  updateItem: z
    .object({
      itemId: z.string().uuid(),
      quantity: z.coerce.number().int().min(0).max(99).optional(),
      notes: z.string().trim().max(240).nullable().optional(),
    })
    .optional(),
});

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

  // Lookup CRM customer by phone if provided
  let matchedCustomer: Pick<Customer, 'id' | 'full_name' | 'loyalty_points' | 'visit_count'> | null =
    null;
  if (input.guestPhone?.trim()) {
    const { data: cust } = await admin
      .from('customers')
      .select('id, full_name, loyalty_points, visit_count')
      .eq('restaurant_id', restaurant.id)
      .eq('phone', input.guestPhone.trim())
      .maybeSingle<Pick<Customer, 'id' | 'full_name' | 'loyalty_points' | 'visit_count'>>();
    matchedCustomer = cust ?? null;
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
    const trackingCode = generateOrderTrackingCode();
    const label =
      input.orderType === 'takeaway'
        ? input.tableLabel || `Takeaway (${trackingCode})`
        : input.tableLabel || 'Table';

    const { data: created, error: createErr } = await admin
      .from('table_orders')
      .insert({
        restaurant_id: restaurant.id,
        table_id: input.tableId ?? null,
        table_label: label,
        tracking_code: trackingCode,
        order_type: input.orderType,
        guest_name: input.guestName || matchedCustomer?.full_name || '',
        guest_phone: input.guestPhone || '',
        customer_id: matchedCustomer?.id ?? null,
        allergy_notes: input.allergyNotes || '',
        status: 'open',
        kitchen_stage: 'received',
      })
      .select('*')
      .single<TableOrder>();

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
    // Update guest/allergy metadata if supplied
    const metaUpdates: Database['public']['Tables']['table_orders']['Update'] = {};
    if (input.guestName !== undefined) metaUpdates.guest_name = input.guestName ?? '';
    if (input.guestPhone !== undefined) metaUpdates.guest_phone = input.guestPhone ?? '';
    if (matchedCustomer) metaUpdates.customer_id = matchedCustomer.id;
    if (input.allergyNotes !== undefined) metaUpdates.allergy_notes = input.allergyNotes ?? '';

    if (Object.keys(metaUpdates).length > 0) {
      await admin
        .from('table_orders')
        .update(metaUpdates)
        .eq('id', orderId)
        .eq('restaurant_id', restaurant.id);
    }
  }

  // Add menu item (merge quantity if identical un-noted item already exists in 'new' state)
  if (input.addItem) {
    const cleanNotes = input.addItem.notes?.trim() || '';
    let merged = false;

    if (!cleanNotes && input.addItem.menuItemId) {
      const { data: existingLine } = await admin
        .from('table_order_items')
        .select('id, quantity')
        .eq('order_id', orderId)
        .eq('menu_item_id', input.addItem.menuItemId)
        .eq('notes', '')
        .eq('kitchen_status', 'new')
        .limit(1)
        .maybeSingle<{ id: string; quantity: number }>();

      if (existingLine) {
        await admin
          .from('table_order_items')
          .update({ quantity: existingLine.quantity + input.addItem.quantity })
          .eq('id', existingLine.id);
        merged = true;
      }
    }

    if (!merged) {
      await admin.from('table_order_items').insert({
        order_id: orderId,
        menu_item_id: input.addItem.menuItemId ?? null,
        name: input.addItem.name,
        unit_price: input.addItem.unitPrice,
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
      if (input.updateItem.notes !== undefined) linePatch.notes = input.updateItem.notes ?? '';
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
    input.includeServiceCharge ? 0.1 : 0
  );

  return NextResponse.json({
    order,
    vipCustomer: matchedCustomer,
  });
}

const posPatchSchema = z.object({
  restaurantSlug: z.string().trim().max(120).nullable().optional(),
  orderId: z.string().uuid(),
  kitchenStage: z.enum(['received', 'preparing', 'ready', 'picked_up']).nullable().optional(),
  action: z.enum(['send_to_kitchen', 'update_stage', 'settle_payment', 'void']).nullable().optional(),
  paymentMethod: z.enum(['cash', 'card', 'split']).nullable().optional(),
  amountTendered: z.coerce.number().min(0).max(999999).nullable().optional(),
  guestName: z.string().trim().max(120).nullable().optional(),
  guestPhone: z.string().trim().max(40).nullable().optional(),
  allergyNotes: z.string().trim().max(400).nullable().optional(),
});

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

    const updated = await recalculateAndFetchOrder(admin, existing.id, existing.order_type === 'takeaway' ? 0 : 0.1);
    return NextResponse.json({
      order: updated,
      autoSoldOutDishes: stockResult.disabledDishNames,
    });
  }

  // 2. Settle & close bill -> honor restaurant payment_timing ('pay_before' vs 'pay_after')
  if (input.action === 'settle_payment') {
    const total = Number(existing.total || 0);
    const paymentMethod = input.paymentMethod ?? 'card';
    const tendered =
      paymentMethod === 'cash'
        ? Math.max(total, Number(input.amountTendered ?? total))
        : total;
    const changeDue = Math.max(0, Math.round((tendered - total) * 100) / 100);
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

    // Award VIP loyalty points if customer_id or guestPhone matches a customer
    let loyaltyAwarded = 0;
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
      const { error: rpcErr } = await admin.rpc('award_customer_loyalty', {
        p_customer_id: targetCustomerId,
        p_points: pointsToAdd,
        p_visits: 1,
      });
      if (!rpcErr) {
        loyaltyAwarded = pointsToAdd;
      }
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

    const updated = await recalculateAndFetchOrder(admin, existing.id, existing.order_type === 'takeaway' ? 0 : 0.1);
    return NextResponse.json({
      order: updated,
      loyaltyAwarded,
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
