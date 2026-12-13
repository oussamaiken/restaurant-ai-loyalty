import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  releaseTableForBooking,
  triggerSlotAlertsForFreedSlot,
} from '@/lib/booking-engine';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseSafeCodeParam, parseSlugParam } from '@/lib/sqlSafe';
import type { Booking, Restaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

const cancelManageSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  ref: z.string().trim().min(3).max(24),
  action: z.literal('cancel'),
}).strict();

const PUBLIC_BOOKING_SELECT =
  'id, reference_code, guest_name, booking_date, time_slot, party_size, service_or_table, notes, is_vip, status';

function toPublicBookingSummary(booking: Booking) {
  return {
    id: booking.id,
    reference_code: booking.reference_code,
    guest_name: booking.guest_name,
    booking_date: booking.booking_date,
    time_slot: booking.time_slot,
    party_size: booking.party_size,
    service_or_table: booking.service_or_table,
    notes: booking.notes,
    is_vip: booking.is_vip,
    status: booking.status,
  };
}

export async function GET(request: NextRequest) {
  const slug = parseSlugParam(request.nextUrl.searchParams.get('slug'));
  const ref = parseSafeCodeParam(request.nextUrl.searchParams.get('ref'), 3, 24)?.toUpperCase() || '';

  if (!slug || !ref) {
    return NextResponse.json({ error: 'Invalid or missing slug or reference code' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('restaurants')
    .select('id, name, slug')
    .eq('slug', slug)
    .maybeSingle<{ id: string; name: string; slug: string }>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  const { data: booking } = await admin
    .from('bookings')
    .select(PUBLIC_BOOKING_SELECT)
    .eq('restaurant_id', restaurant.id)
    .eq('reference_code', ref)
    .maybeSingle<
      Pick<
        Booking,
        | 'id'
        | 'reference_code'
        | 'guest_name'
        | 'booking_date'
        | 'time_slot'
        | 'party_size'
        | 'service_or_table'
        | 'notes'
        | 'is_vip'
        | 'status'
      >
    >();

  if (!booking) {
    return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
  }

  return NextResponse.json({ restaurantName: restaurant.name, booking });
}

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = cancelManageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid cancellation request' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('restaurants')
    .select('id, name, slug, owner_email')
    .eq('slug', parsed.data.slug)
    .maybeSingle<Pick<Restaurant, 'id' | 'name' | 'slug' | 'owner_email'>>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  const { data: existing } = await admin
    .from('bookings')
    .select('*')
    .eq('restaurant_id', restaurant.id)
    .eq('reference_code', parsed.data.ref.toUpperCase())
    .maybeSingle<Booking>();

  if (!existing) {
    return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
  }

  if (existing.status === 'cancelled') {
    return NextResponse.json({ booking: toPublicBookingSummary(existing), notifiedAlerts: 0 });
  }

  const { data: updated, error } = await admin
    .from('bookings')
    .update({
      status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .select('*')
    .single<Booking>();

  if (error || !updated) {
    return NextResponse.json({ error: 'Could not cancel reservation' }, { status: 500 });
  }

  await releaseTableForBooking({
    admin,
    restaurantId: restaurant.id,
    bookingId: existing.id,
  });

  const baseUrl = request.nextUrl.origin;
  const { notifiedCount } = await triggerSlotAlertsForFreedSlot({
    admin,
    restaurant,
    bookingDate: existing.booking_date,
    timeSlot: existing.time_slot,
    baseUrl,
  });

  return NextResponse.json({
    booking: toPublicBookingSummary(updated),
    notifiedAlerts: notifiedCount,
  });
}
