import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  computeBookingDeposit,
  computeSlotAvailability,
  findSmallestAvailableTableForBooking,
  getRestaurantPacingConfig,
  normalizeBookingSource,
} from '@/lib/booking-engine';
import { generateBookingRefCode, getTodayIsoDate } from '@/lib/bookings';
import { sendBookingConfirmationEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import { sanitizeText } from '@/lib/sanitize';
import { optionalPhoneSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Booking, Restaurant } from '@/types/database';

const publicCreateBookingSchema = z
  .object({
    restaurantSlug: z.string().trim().min(1, 'Business slug is required').max(120),
    customerName: z.string().trim().min(2, 'Please enter your full name').max(120),
    customerPhone: optionalPhoneSchema.optional().default(''),
    customerEmail: z
      .string()
      .trim()
      .email('Please enter a valid email address')
      .or(z.literal(''))
      .optional()
      .default(''),
    bookingDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please pick a valid booking date')
      .optional(),
    bookingTime: z.string().trim().min(2, 'Please select a time slot').max(20),
    partySize: z.coerce.number().int().min(1).max(50).default(2),
    serviceOrTable: z.string().trim().max(120).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
    bookingSource: z.string().trim().max(60).optional().default('direct'),
    depositPaid: z.boolean().optional().default(false),
    depositPaymentRef: z.string().trim().max(120).optional().default(''),
  })
  .strict()
  .refine((data) => Boolean(data.customerPhone || data.customerEmail), {
    message: 'Please provide a phone number or email address for confirmation.',
  });

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = publicCreateBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid booking details' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const bookingDate = input.bookingDate || getTodayIsoDate();
  const minAllowedDate = getTodayIsoDate();
  if (bookingDate < minAllowedDate) {
    return NextResponse.json(
      { error: 'Please select today or an upcoming date.' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('restaurants')
    .select(
      'id, name, slug, owner_email, sender_name, brand_primary_color, currency, timezone, booking_max_guests_per_slot, booking_min_party_size, booking_max_party_size, booking_auto_assign_table, booking_deposit_enabled, booking_deposit_min_guests, booking_deposit_amount, booking_deposit_per_guest'
    )
    .eq('slug', input.restaurantSlug)
    .maybeSingle<Restaurant>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  const pacing = getRestaurantPacingConfig(restaurant);
  if (input.partySize < pacing.minPartySize || input.partySize > pacing.maxPartySize) {
    return NextResponse.json(
      {
        error: `Online bookings support ${pacing.minPartySize} to ${pacing.maxPartySize} guests. Please contact ${restaurant.name} for larger groups.`,
      },
      { status: 400 }
    );
  }

  // Enforce max guests per interval pacing capacity
  const { data: sameDayBookings } = await admin
    .from('bookings')
    .select('booking_date, time_slot, party_size, status')
    .eq('restaurant_id', restaurant.id)
    .eq('booking_date', bookingDate);

  const [slotStatus] = computeSlotAvailability({
    bookings:
      (sameDayBookings as Pick<
        Booking,
        'booking_date' | 'time_slot' | 'party_size' | 'status'
      >[]) ?? [],
    bookingDate,
    timeSlots: [input.bookingTime],
    maxGuestsPerSlot: pacing.maxGuestsPerSlot,
  }).filter((s) => s.timeSlot === input.bookingTime);

  if (slotStatus && slotStatus.remainingSeats < input.partySize) {
    return NextResponse.json(
      {
        error:
          slotStatus.remainingSeats <= 0
            ? `${input.bookingTime} is currently full. Use "Notify Me" to get alerted if a spot opens.`
            : `Only ${slotStatus.remainingSeats} seat${slotStatus.remainingSeats === 1 ? '' : 's'} left at ${input.bookingTime}.`,
        slotFull: true,
        remainingSeats: slotStatus.remainingSeats,
      },
      { status: 409 }
    );
  }

  const normalizedEmail = input.customerEmail.toLowerCase();
  const normalizedPhone = input.customerPhone.trim();

  // Check CRM customers and prior bookings to recognize returning guests / VIPs
  let customerId: string | null = null;
  let isVip = false;

  if (normalizedEmail) {
    const { data: matchedByEmail } = await admin
      .from('customers')
      .select('id, visit_count')
      .eq('restaurant_id', restaurant.id)
      .eq('email', normalizedEmail)
      .limit(1)
      .maybeSingle<{ id: string; visit_count: number }>();

    if (matchedByEmail) {
      customerId = matchedByEmail.id;
      if ((matchedByEmail.visit_count ?? 0) >= 1) isVip = true;
    }
  }

  if (!customerId && normalizedPhone) {
    const { data: matchedByPhone } = await admin
      .from('customers')
      .select('id, visit_count')
      .eq('restaurant_id', restaurant.id)
      .eq('phone', normalizedPhone)
      .limit(1)
      .maybeSingle<{ id: string; visit_count: number }>();

    if (matchedByPhone) {
      customerId = matchedByPhone.id;
      if ((matchedByPhone.visit_count ?? 0) >= 1) isVip = true;
    }
  }

  if (!isVip && normalizedEmail) {
    const { count } = await admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurant.id)
      .neq('status', 'cancelled')
      .eq('guest_email', normalizedEmail);
    if ((count ?? 0) >= 1) isVip = true;
  }

  if (!isVip && normalizedPhone) {
    const { count } = await admin
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurant.id)
      .neq('status', 'cancelled')
      .eq('guest_phone', normalizedPhone);
    if ((count ?? 0) >= 1) isVip = true;
  }

  // Smart Auto-Assign smallest matching floor table when enabled
  const matchedTable = pacing.autoAssignTable
    ? await findSmallestAvailableTableForBooking({
        admin,
        restaurantId: restaurant.id,
        bookingDate,
        timeSlot: input.bookingTime,
        partySize: input.partySize,
      })
    : null;

  const cleanGuestName = sanitizeText(input.customerName, 120);
  const cleanNotes = sanitizeText(input.notes, 500);
  const cleanServiceOrTable = sanitizeText(input.serviceOrTable, 120);

  if (cleanGuestName.length < 2) {
    return NextResponse.json({ error: 'Please enter a valid full name' }, { status: 400 });
  }

  const resolvedServiceOrTable = matchedTable
    ? cleanServiceOrTable
      ? `${matchedTable.label} · ${cleanServiceOrTable}`
      : matchedTable.label
    : cleanServiceOrTable;

  const bookingSource = normalizeBookingSource(input.bookingSource);
  const { depositRequired, depositAmount } = computeBookingDeposit(pacing, input.partySize);
  const refCode = generateBookingRefCode();
  const depositStatus = depositRequired ? (input.depositPaid ? 'paid' : 'pending') : 'none';
  const depositRef = depositRequired && input.depositPaid
    ? input.depositPaymentRef || `DEP-${refCode}`
    : '';

  let { data: booking, error } = await admin
    .from('bookings')
    .insert({
      restaurant_id: restaurant.id,
      customer_id: customerId,
      reference_code: refCode,
      guest_name: cleanGuestName,
      guest_phone: normalizedPhone,
      guest_email: normalizedEmail,
      booking_date: bookingDate,
      time_slot: input.bookingTime,
      party_size: input.partySize,
      service_or_table: resolvedServiceOrTable,
      notes: cleanNotes,
      is_vip: isVip,
      status: 'confirmed',
      booking_source: bookingSource,
      deposit_required: depositRequired,
      deposit_amount: depositAmount,
      deposit_status: depositStatus,
      deposit_payment_ref: depositRef,
      checked_in_at: null,
    })
    .select('*')
    .single<Booking>();

  if (error && (error.code === '42703' || error.message?.includes('deposit_required'))) {
    const fallback = await admin
      .from('bookings')
      .insert({
        restaurant_id: restaurant.id,
        customer_id: customerId,
        reference_code: refCode,
        guest_name: cleanGuestName,
        guest_phone: normalizedPhone,
        guest_email: normalizedEmail,
        booking_date: bookingDate,
        time_slot: input.bookingTime,
        party_size: input.partySize,
        service_or_table: resolvedServiceOrTable,
        notes: cleanNotes,
        is_vip: isVip,
        status: 'confirmed',
        booking_source: bookingSource,
        checked_in_at: null,
      })
      .select('*')
      .single<Booking>();
    booking = fallback.data;
    error = fallback.error;
  }

  if (error || !booking) {
    console.error('[API /bookings POST] Error:', error);
    return NextResponse.json(
      {
        error:
          error?.code === '42P01' || error?.code === 'PGRST205'
            ? 'Bookings are temporarily unavailable while database setup finishes.'
            : 'Internal server error',
      },
      { status: 500 }
    );
  }

  if (matchedTable && bookingDate === minAllowedDate) {
    await admin
      .from('venue_tables')
      .update({
        status: 'reserved',
        booking_id: booking.id,
        active_guest_name: booking.guest_name,
        reserved_time: booking.time_slot,
        updated_at: new Date().toISOString(),
      })
      .eq('id', matchedTable.id)
      .eq('restaurant_id', restaurant.id);
  }

  if (normalizedEmail) {
    await admin
      .from('slot_alerts')
      .update({ status: 'booked' })
      .eq('restaurant_id', restaurant.id)
      .eq('booking_date', bookingDate)
      .eq('time_slot', input.bookingTime)
      .eq('guest_email', normalizedEmail)
      .in('status', ['waiting', 'notified']);
  }

  const origin = request.nextUrl.origin || env.appUrl() || 'https://madamemonsieurbp.com';
  const emailResult = await sendBookingConfirmationEmail({
    restaurant,
    booking,
    manageUrl: `${origin}/book/${restaurant.slug}?ref=${encodeURIComponent(booking.reference_code)}`,
    menuUrl: `${origin}/r/${restaurant.slug}`,
  });

  return NextResponse.json(
    {
      restaurantName: restaurant.name,
      emailSent: emailResult.sent,
      autoAssignedTable: matchedTable?.label ?? null,
      booking: {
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
        booking_source: booking.booking_source ?? bookingSource,
      },
    },
    { status: 201 }
  );
}
