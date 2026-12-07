import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateBookingRefCode, getTodayIsoDate } from '@/lib/bookings';
import type { Booking } from '@/types/database';

const publicCreateBookingSchema = z
  .object({
    restaurantSlug: z.string().trim().min(1, 'Business slug is required').max(120),
    customerName: z.string().trim().min(2, 'Please enter your full name').max(120),
    customerPhone: z.string().trim().max(40).optional().default(''),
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
  })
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
    .select('id, name, slug')
    .eq('slug', input.restaurantSlug)
    .maybeSingle<{ id: string; name: string; slug: string }>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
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

  const { data: booking, error } = await admin
    .from('bookings')
    .insert({
      restaurant_id: restaurant.id,
      customer_id: customerId,
      reference_code: generateBookingRefCode(),
      guest_name: input.customerName,
      guest_phone: normalizedPhone,
      guest_email: normalizedEmail,
      booking_date: bookingDate,
      time_slot: input.bookingTime,
      party_size: input.partySize,
      service_or_table: input.serviceOrTable,
      notes: input.notes,
      is_vip: isVip,
      status: 'confirmed',
      checked_in_at: null,
    })
    .select('*')
    .single<Booking>();

  if (error || !booking) {
    return NextResponse.json(
      {
        error:
          error?.code === '42P01' || error?.code === 'PGRST205'
            ? 'Bookings are temporarily unavailable while database setup finishes.'
            : error?.message || 'Could not confirm your reservation. Please try again.',
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      restaurantName: restaurant.name,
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
      },
    },
    { status: 201 }
  );
}
