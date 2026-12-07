import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { fetchRestaurantBookings, generateBookingRefCode, getTodayIsoDate } from '@/lib/bookings';
import type { Booking, Database } from '@/types/database';

const createBookingSchema = z.object({
  guest_name: z.string().trim().min(2, 'Guest name is required').max(120),
  guest_phone: z.string().trim().max(40).optional().default(''),
  guest_email: z.string().trim().email('Invalid email address').or(z.literal('')).optional().default(''),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid booking date').optional(),
  time_slot: z.string().trim().min(2, 'Time slot is required').max(20),
  party_size: z.coerce.number().int().min(1).max(100).default(2),
  service_or_table: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(['confirmed', 'checked_in', 'completed', 'cancelled', 'no_show']).optional().default('confirmed'),
  is_vip: z.boolean().optional(),
});

const patchBookingSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['confirmed', 'checked_in', 'completed', 'cancelled', 'no_show']).optional(),
  notes: z.string().trim().max(500).optional(),
  service_or_table: z.string().trim().max(120).optional(),
  time_slot: z.string().trim().min(2).max(20).optional(),
});

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ bookings: [], tableAvailable: true });
  }

  const admin = createAdminClient();
  const result = await fetchRestaurantBookings(admin, ctx.restaurant.id);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Create your business profile first' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid booking details' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const input = parsed.data;
  const bookingDate = input.booking_date || getTodayIsoDate();

  // Check if guest matches an existing repeat customer in CRM
  let customerId: string | null = null;
  let autoVip = Boolean(input.is_vip);
  if (input.guest_email || input.guest_phone) {
    let customerQuery = admin
      .from('customers')
      .select('id, visit_count')
      .eq('restaurant_id', ctx.restaurant.id)
      .limit(1);

    if (input.guest_email) {
      customerQuery = customerQuery.eq('email', input.guest_email.toLowerCase());
    } else if (input.guest_phone) {
      customerQuery = customerQuery.eq('phone', input.guest_phone);
    }

    const { data: matchedCustomer } = await customerQuery.maybeSingle<{
      id: string;
      visit_count: number;
    }>();
    if (matchedCustomer) {
      customerId = matchedCustomer.id;
      if (matchedCustomer.visit_count >= 1) autoVip = true;
    }
  }

  const { data: booking, error } = await admin
    .from('bookings')
    .insert({
      restaurant_id: ctx.restaurant.id,
      customer_id: customerId,
      reference_code: generateBookingRefCode(),
      guest_name: input.guest_name,
      guest_phone: input.guest_phone,
      guest_email: input.guest_email.toLowerCase(),
      booking_date: bookingDate,
      time_slot: input.time_slot,
      party_size: input.party_size,
      service_or_table: input.service_or_table,
      notes: input.notes,
      is_vip: autoVip,
      status: input.status,
      checked_in_at: input.status === 'checked_in' ? new Date().toISOString() : null,
    })
    .select('*')
    .single<Booking>();

  if (error || !booking) {
    return NextResponse.json(
      {
        error:
          error?.code === '42P01' || error?.code === 'PGRST205'
            ? 'Bookings table needs Supabase migration (add_bookings.sql).'
            : error?.message || 'Failed to create booking',
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ booking }, { status: 201 });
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

  const parsed = patchBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid booking update' },
      { status: 400 }
    );
  }

  const { id, ...updates } = parsed.data;
  const payload: Database['public']['Tables']['bookings']['Update'] = {
    ...updates,
    updated_at: new Date().toISOString(),
  };
  if (updates.status === 'checked_in') {
    payload.checked_in_at = new Date().toISOString();
  }

  const admin = createAdminClient();
  const { data: booking, error } = await admin
    .from('bookings')
    .update(payload)
    .eq('id', id)
    .eq('restaurant_id', ctx.restaurant.id)
    .select('*')
    .single<Booking>();

  if (error || !booking) {
    return NextResponse.json({ error: 'Failed to update booking' }, { status: 500 });
  }

  return NextResponse.json({ booking });
}

export async function DELETE(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Business profile not found' }, { status: 404 });
  }

  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'Missing booking id' }, { status: 400 });

  const admin = createAdminClient();
  const { error } = await admin
    .from('bookings')
    .delete()
    .eq('id', id)
    .eq('restaurant_id', ctx.restaurant.id);

  if (error) {
    return NextResponse.json({ error: 'Failed to delete booking' }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
