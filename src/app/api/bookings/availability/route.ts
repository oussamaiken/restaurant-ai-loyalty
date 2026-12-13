import { NextRequest, NextResponse } from 'next/server';
import {
  computeSlotAvailability,
  DEFAULT_BOOKING_TIME_SLOTS,
  getRestaurantPacingConfig,
} from '@/lib/booking-engine';
import { getTodayIsoDate } from '@/lib/bookings';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseSlugParam } from '@/lib/sqlSafe';
import type { Booking, PublicRestaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const restaurantSlug = parseSlugParam(request.nextUrl.searchParams.get('restaurantSlug'));
  const bookingDate =
    request.nextUrl.searchParams.get('date')?.trim() || getTodayIsoDate();

  if (!restaurantSlug) {
    return NextResponse.json({ error: 'Invalid or missing restaurantSlug' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    return NextResponse.json({ error: 'Invalid date parameter' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('public_restaurants')
    .select(
      'id, booking_max_guests_per_slot, booking_min_party_size, booking_max_party_size, booking_auto_assign_table, booking_deposit_enabled, booking_deposit_min_guests, booking_deposit_amount, booking_deposit_per_guest'
    )
    .eq('slug', restaurantSlug)
    .maybeSingle<PublicRestaurant>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  const pacing = getRestaurantPacingConfig(restaurant);
  const { data: dayBookings } = await admin
    .from('bookings')
    .select('booking_date, time_slot, party_size, status')
    .eq('restaurant_id', restaurant.id)
    .eq('booking_date', bookingDate);

  const slots = computeSlotAvailability({
    bookings: (dayBookings as Pick<Booking, 'booking_date' | 'time_slot' | 'party_size' | 'status'>[]) ?? [],
    bookingDate,
    timeSlots: [...DEFAULT_BOOKING_TIME_SLOTS],
    maxGuestsPerSlot: pacing.maxGuestsPerSlot,
  });

  return NextResponse.json({
    bookingDate,
    pacing,
    slots,
  });
}
