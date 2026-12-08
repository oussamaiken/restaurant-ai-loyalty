import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getRestaurantPacingConfig } from '@/lib/booking-engine';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Restaurant } from '@/types/database';

const pacingSettingsSchema = z
  .object({
    booking_max_guests_per_slot: z.coerce.number().int().min(1).max(500),
    booking_min_party_size: z.coerce.number().int().min(1).max(50),
    booking_max_party_size: z.coerce.number().int().min(1).max(100),
    booking_auto_assign_table: z.boolean(),
  })
  .refine((d) => d.booking_max_party_size >= d.booking_min_party_size, {
    message: 'Maximum party size must be greater than or equal to minimum party size.',
  });

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ pacing: getRestaurantPacingConfig(ctx.restaurant) });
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

  const parsed = pacingSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid pacing settings' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from('restaurants')
    .update({
      booking_max_guests_per_slot: parsed.data.booking_max_guests_per_slot,
      booking_min_party_size: parsed.data.booking_min_party_size,
      booking_max_party_size: parsed.data.booking_max_party_size,
      booking_auto_assign_table: parsed.data.booking_auto_assign_table,
      updated_at: new Date().toISOString(),
    })
    .eq('id', ctx.restaurant.id)
    .select('*')
    .single<Restaurant>();

  if (error || !updated) {
    const missing =
      error?.code === '42703' || error?.message?.includes('booking_max_guests_per_slot');
    return NextResponse.json(
      {
        error: missing
          ? 'Please run add_booking_engine_features.sql in Supabase first.'
          : error?.message || 'Failed to update pacing settings',
      },
      { status: missing ? 503 : 500 }
    );
  }

  return NextResponse.json({
    pacing: getRestaurantPacingConfig(updated),
    restaurant: updated,
  });
}
