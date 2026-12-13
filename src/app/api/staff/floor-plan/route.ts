import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchRestaurantVenueTables } from '@/lib/bookings';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, VenueTable } from '@/types/database';

const staffPatchTableSchema = z.object({
  restaurantSlug: z.string().trim().min(1).max(120),
  id: z.string().uuid(),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']),
  seated_count: z.coerce.number().int().min(0).max(40).optional(),
  partySize: z.coerce.number().int().min(1).max(40).optional(),
  active_guest_name: z.string().trim().max(120).nullable().optional(),
  booking_id: z.string().uuid().nullable().optional(),
  reserved_time: z.string().trim().max(24).nullable().optional(),
}).strict();

async function authorizeStaff(request: NextRequest, restaurantSlug: string) {
  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, slug')
    .eq('slug', restaurantSlug.trim())
    .maybeSingle<{ id: string; slug: string }>();

  if (!restaurant) {
    return { error: NextResponse.json({ error: 'Business not found' }, { status: 404 }) };
  }

  const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
  if (!verifyStaffSession(cookieToken, restaurant.id)) {
    return {
      error: NextResponse.json(
        { error: 'Staff PIN session expired. Please re-enter PIN.' },
        { status: 401 }
      ),
    };
  }

  return { supabase, restaurant };
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug')?.trim() || '';
  if (!restaurantSlug) {
    return NextResponse.json({ error: 'Missing restaurantSlug' }, { status: 400 });
  }

  const auth = await authorizeStaff(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const result = await fetchRestaurantVenueTables(auth.supabase, auth.restaurant.id);
  return NextResponse.json(result);
}

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = staffPatchTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid table update' },
      { status: 400 }
    );
  }

  const auth = await authorizeStaff(request, parsed.data.restaurantSlug);
  if ('error' in auth) return auth.error;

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

  let { data: table, error } = await auth.supabase
    .from('venue_tables')
    .update(updatePayload)
    .eq('id', id)
    .eq('restaurant_id', auth.restaurant.id)
    .select('*')
    .single<VenueTable>();

  if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('seated_count'))) {
    const fallbackPayload = { ...updatePayload };
    delete fallbackPayload.seated_count;
    const retry = await auth.supabase
      .from('venue_tables')
      .update(fallbackPayload)
      .eq('id', id)
      .eq('restaurant_id', auth.restaurant.id)
      .select('*')
      .single<VenueTable>();
    table = retry.data;
    error = retry.error;
  }

  if (error || !table) {
    return NextResponse.json({ error: 'Failed to update table status' }, { status: 500 });
  }

  if (status === 'occupied' && booking_id) {
    await auth.supabase
      .from('bookings')
      .update({
        status: 'checked_in',
        checked_in_at: nowIso,
        service_or_table: table.label,
        updated_at: nowIso,
      })
      .eq('id', booking_id)
      .eq('restaurant_id', auth.restaurant.id);
  }

  return NextResponse.json({
    table: {
      ...table,
      x_pct: Number(table.x_pct),
      y_pct: Number(table.y_pct),
    },
  });
}
