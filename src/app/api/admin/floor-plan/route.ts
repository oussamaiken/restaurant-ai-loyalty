import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { fetchRestaurantVenueTables } from '@/lib/bookings';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, VenueTable } from '@/types/database';

const floorTableItemSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1, 'Table label is required').max(32),
  shape: z.enum(['2-seat', '4-seat', '6-seat', 'round-vip', 'station']),
  zone: z.string().trim().min(1).max(64).default('Main Dining Room'),
  capacity: z.coerce.number().int().min(1).max(40).default(2),
  x_pct: z.coerce.number().min(4).max(96),
  y_pct: z.coerce.number().min(6).max(94),
  rotation: z.coerce.number().int().min(0).max(359).default(0),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']).default('available'),
  seated_count: z.coerce.number().int().min(0).max(40).optional().default(0),
  active_guest_name: z.string().trim().max(120).nullable().optional().default(null),
  booking_id: z.string().uuid().nullable().optional().default(null),
  reserved_time: z.string().trim().max(24).nullable().optional().default(null),
});

const putFloorPlanSchema = z.object({
  tables: z.array(floorTableItemSchema).max(120),
});

const patchTableStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']),
  seated_count: z.coerce.number().int().min(0).max(40).optional(),
  partySize: z.coerce.number().int().min(1).max(40).optional(),
  active_guest_name: z.string().trim().max(120).nullable().optional(),
  booking_id: z.string().uuid().nullable().optional(),
  reserved_time: z.string().trim().max(24).nullable().optional(),
});

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ tables: [], floorTableAvailable: true });
  }

  const admin = createAdminClient();
  const result = await fetchRestaurantVenueTables(admin, ctx.restaurant.id);
  return NextResponse.json(result);
}

export async function PUT(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Business profile not found' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = putFloorPlanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid floor layout data' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;
  const nowIso = new Date().toISOString();

  // Check existing tables so we can remove deleted ones cleanly while keeping existing UUIDs
  const { data: existingRows, error: fetchErr } = await admin
    .from('venue_tables')
    .select('id')
    .eq('restaurant_id', restaurantId);

  if (fetchErr) {
    const missing =
      fetchErr.code === '42P01' || fetchErr.code === 'PGRST205' || fetchErr.message?.includes('venue_tables');
    return NextResponse.json(
      {
        error: missing
          ? 'venue_tables table has not been migrated in Supabase yet (run add_venue_tables.sql).'
          : fetchErr.message || 'Failed to save floor layout',
        tableMissing: missing,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const existingIds = new Set(((existingRows as { id: string }[] | null) ?? []).map((r) => r.id));
  const incomingWithIds = parsed.data.tables.filter((t) => t.id && existingIds.has(t.id));
  const keepIds = new Set(incomingWithIds.map((t) => t.id as string));
  const deleteIds = Array.from(existingIds).filter((id) => !keepIds.has(id));

  if (deleteIds.length > 0) {
    await admin
      .from('venue_tables')
      .delete()
      .eq('restaurant_id', restaurantId)
      .in('id', deleteIds);
  }

  if (parsed.data.tables.length > 0) {
    const upsertRows: Database['public']['Tables']['venue_tables']['Insert'][] = parsed.data.tables.map((t) => ({
      ...(t.id && existingIds.has(t.id) ? { id: t.id } : {}),
      restaurant_id: restaurantId,
      label: t.label,
      shape: t.shape,
      zone: t.zone,
      capacity: t.capacity,
      x_pct: Math.round(t.x_pct * 10) / 10,
      y_pct: Math.round(t.y_pct * 10) / 10,
      rotation: ((t.rotation % 360) + 360) % 360,
      status: t.status,
      active_guest_name: t.active_guest_name ?? null,
      booking_id: t.booking_id ?? null,
      reserved_time: t.reserved_time ?? null,
      updated_at: nowIso,
    }));

    const { error: upsertErr } = await admin.from('venue_tables').upsert(upsertRows);
    if (upsertErr) {
      return NextResponse.json(
        { error: upsertErr.message || 'Failed to save tables' },
        { status: 500 }
      );
    }
  }

  const updated = await fetchRestaurantVenueTables(admin, restaurantId);
  return NextResponse.json(updated);
}

export async function PATCH(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Business profile not found' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = patchTableStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid table status update' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { id, status, seated_count, partySize, active_guest_name, booking_id, reserved_time } =
    parsed.data;
  const nowIso = new Date().toISOString();

  const resolvedSeatedCount =
    status === 'available' || status === 'cleaning'
      ? 0
      : seated_count !== undefined
        ? seated_count
        : status === 'occupied'
          ? partySize ?? 1
          : partySize ?? 0;

  const updatePayload: Database['public']['Tables']['venue_tables']['Update'] = {
    status,
    seated_count: resolvedSeatedCount,
    updated_at: nowIso,
    active_guest_name: status === 'available' || status === 'cleaning' ? null : active_guest_name ?? null,
    booking_id: status === 'available' || status === 'cleaning' ? null : booking_id ?? null,
    reserved_time: status === 'available' || status === 'cleaning' ? null : reserved_time ?? null,
  };

  let { data: table, error } = await admin
    .from('venue_tables')
    .update(updatePayload)
    .eq('id', id)
    .eq('restaurant_id', ctx.restaurant.id)
    .select('*')
    .single<VenueTable>();

  if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('seated_count'))) {
    const fallbackPayload = { ...updatePayload };
    delete fallbackPayload.seated_count;
    const retry = await admin
      .from('venue_tables')
      .update(fallbackPayload)
      .eq('id', id)
      .eq('restaurant_id', ctx.restaurant.id)
      .select('*')
      .single<VenueTable>();
    table = retry.data;
    error = retry.error;
  }

  if (error || !table) {
    return NextResponse.json({ error: 'Failed to update table status' }, { status: 500 });
  }

  if (status === 'occupied' && booking_id) {
    await admin
      .from('bookings')
      .update({
        status: 'checked_in',
        checked_in_at: nowIso,
        service_or_table: table.label,
        updated_at: nowIso,
      })
      .eq('id', booking_id)
      .eq('restaurant_id', ctx.restaurant.id);
  }

  return NextResponse.json({
    table: {
      ...table,
      x_pct: Number(table.x_pct),
      y_pct: Number(table.y_pct),
    },
  });
}
