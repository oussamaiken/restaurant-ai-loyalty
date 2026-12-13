import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getTodayIsoDate } from '@/lib/bookings';
import { createAdminClient } from '@/lib/supabase/admin';
import type { SlotAlert } from '@/types/database';

const createSlotAlertSchema = z.object({
  restaurantSlug: z.string().trim().min(1).max(120),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSlot: z.string().trim().min(2).max(20),
  partySize: z.coerce.number().int().min(1).max(50).default(2),
  guestName: z.string().trim().min(2, 'Please enter your name').max(120),
  guestEmail: z.string().trim().email('Please enter a valid email address'),
  guestPhone: z.string().trim().max(40).optional().default(''),
}).strict();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = createSlotAlertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid alert details' },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.bookingDate < getTodayIsoDate()) {
    return NextResponse.json({ error: 'Cannot set alert for a past date' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('restaurants')
    .select('id, name')
    .eq('slug', input.restaurantSlug)
    .maybeSingle<{ id: string; name: string }>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  const cleanEmail = input.guestEmail.toLowerCase();

  // Avoid duplicate active alert for same email/slot
  const { data: existing } = await admin
    .from('slot_alerts')
    .select('id, booking_date, time_slot, party_size, status')
    .eq('restaurant_id', restaurant.id)
    .eq('booking_date', input.bookingDate)
    .eq('time_slot', input.timeSlot)
    .eq('guest_email', cleanEmail)
    .eq('status', 'waiting')
    .maybeSingle<Pick<SlotAlert, 'id' | 'booking_date' | 'time_slot' | 'party_size' | 'status'>>();

  if (existing) {
    return NextResponse.json({ alert: existing, alreadySubscribed: true }, { status: 200 });
  }

  const { data: alert, error } = await admin
    .from('slot_alerts')
    .insert({
      restaurant_id: restaurant.id,
      booking_date: input.bookingDate,
      time_slot: input.timeSlot,
      party_size: input.partySize,
      guest_name: input.guestName,
      guest_email: cleanEmail,
      guest_phone: input.guestPhone,
      status: 'waiting',
    })
    .select('id, booking_date, time_slot, party_size, status')
    .single<Pick<SlotAlert, 'id' | 'booking_date' | 'time_slot' | 'party_size' | 'status'>>();

  if (error || !alert) {
    console.error('[API /bookings/slot-alerts POST] Error:', error);
    return NextResponse.json(
      {
        error:
          error?.code === '42P01' || error?.code === 'PGRST205'
            ? 'Slot alerts table has not been migrated yet.'
            : 'Internal server error',
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ alert }, { status: 201 });
}
