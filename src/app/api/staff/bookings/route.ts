import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  releaseTableForBooking,
  triggerSlotAlertsForFreedSlot,
} from '@/lib/booking-engine';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { fetchRestaurantBookings, generateBookingRefCode, getTodayIsoDate } from '@/lib/bookings';
import { sendPostVisitThankYouEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import { sanitizeText } from '@/lib/sanitize';
import type { Booking, Database, Restaurant } from '@/types/database';

const staffCreateBookingSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  guest_name: z.string().trim().min(2, 'Guest name is required').max(120),
  guest_phone: z.string().trim().max(40).optional().default(''),
  guest_email: z.string().trim().email('Invalid email address').or(z.literal('')).optional().default(''),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time_slot: z.string().trim().min(2).max(20),
  party_size: z.coerce.number().int().min(1).max(100).default(2),
  service_or_table: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(['confirmed', 'checked_in']).optional().default('checked_in'),
}).strict();

const staffPatchBookingSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  id: z.string().uuid(),
  status: z.enum(['confirmed', 'checked_in', 'completed', 'cancelled', 'no_show']),
}).strict();

async function authorizeStaff(request: NextRequest, restaurantSlug: string) {
  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('*')
    .eq('slug', restaurantSlug.trim())
    .maybeSingle();

  if (!restaurant) {
    return { error: NextResponse.json({ error: 'Business not found' }, { status: 404 }) };
  }

  const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
  if (!verifyStaffSession(cookieToken, restaurant.id)) {
    return { error: NextResponse.json({ error: 'Staff PIN verification required' }, { status: 401 }) };
  }

  return { supabase, restaurant };
}

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug')?.trim();
  if (!restaurantSlug) {
    return NextResponse.json({ error: 'Missing restaurantSlug' }, { status: 400 });
  }

  const auth = await authorizeStaff(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const result = await fetchRestaurantBookings(auth.supabase, auth.restaurant.id);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = staffCreateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid walk-in booking payload' },
      { status: 400 }
    );
  }

  const auth = await authorizeStaff(request, parsed.data.restaurantSlug);
  if ('error' in auth) return auth.error;

  const input = parsed.data;
  const { data: booking, error } = await auth.supabase
    .from('bookings')
    .insert({
      restaurant_id: auth.restaurant.id,
      customer_id: null,
      reference_code: generateBookingRefCode(),
      guest_name: sanitizeText(input.guest_name, 120),
      guest_phone: input.guest_phone,
      guest_email: input.guest_email.toLowerCase(),
      booking_date: input.booking_date || getTodayIsoDate(),
      time_slot: input.time_slot,
      party_size: input.party_size,
      service_or_table: sanitizeText(input.service_or_table, 120),
      notes: sanitizeText(input.notes, 500),
      is_vip: false,
      status: input.status,
      checked_in_at: input.status === 'checked_in' ? new Date().toISOString() : null,
    })
    .select('*')
    .single<Booking>();

  if (error || !booking) {
    console.error('[API /staff/bookings POST] Error:', error);
    return NextResponse.json(
      {
        error:
          error?.code === '42P01' || error?.code === 'PGRST205'
            ? 'Bookings table needs Supabase migration (add_bookings.sql).'
            : 'Internal server error',
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ booking }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = staffPatchBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid booking status update' },
      { status: 400 }
    );
  }

  const auth = await authorizeStaff(request, parsed.data.restaurantSlug);
  if ('error' in auth) return auth.error;

  const { data: previous } = await auth.supabase
    .from('bookings')
    .select('status, thank_you_sent')
    .eq('id', parsed.data.id)
    .eq('restaurant_id', auth.restaurant.id)
    .maybeSingle<{ status: string; thank_you_sent?: boolean }>();

  const payload: Database['public']['Tables']['bookings']['Update'] = {
    status: parsed.data.status,
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.status === 'checked_in') {
    payload.checked_in_at = new Date().toISOString();
  }

  const { data: booking, error } = await auth.supabase
    .from('bookings')
    .update(payload)
    .eq('id', parsed.data.id)
    .eq('restaurant_id', auth.restaurant.id)
    .select('*')
    .single<Booking>();

  if (error || !booking) {
    return NextResponse.json({ error: 'Failed to update booking status' }, { status: 500 });
  }

  const fullRest = auth.restaurant as Restaurant;
  const origin = request.nextUrl.origin || env.appUrl() || 'https://madamemonsieurbp.com';

  if (
    (parsed.data.status === 'cancelled' || parsed.data.status === 'no_show') &&
    previous?.status !== parsed.data.status
  ) {
    await releaseTableForBooking({
      admin: auth.supabase,
      restaurantId: auth.restaurant.id,
      bookingId: booking.id,
    });
    await triggerSlotAlertsForFreedSlot({
      admin: auth.supabase,
      restaurant: fullRest,
      bookingDate: booking.booking_date,
      timeSlot: booking.time_slot,
      baseUrl: origin,
    });
  } else if (
    parsed.data.status === 'completed' &&
    booking.guest_email &&
    !previous?.thank_you_sent
  ) {
    const emailRes = await sendPostVisitThankYouEmail({
      restaurant: fullRest,
      booking,
      rewardsUrl: `${origin}/r/${fullRest.slug}`,
      reviewUrl: fullRest.google_review_url || undefined,
    });
    if (emailRes.sent) {
      await auth.supabase
        .from('bookings')
        .update({ thank_you_sent: true })
        .eq('id', booking.id)
        .eq('restaurant_id', auth.restaurant.id);
    }
  }

  return NextResponse.json({ booking });
}
