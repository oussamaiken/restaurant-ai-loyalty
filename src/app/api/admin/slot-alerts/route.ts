import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { fetchRestaurantSlotAlerts } from '@/lib/booking-engine';
import { sendSlotOpenedAlertEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import type { SlotAlert } from '@/types/database';

const notifyAlertSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(['notify_ready', 'cancel']).default('notify_ready'),
}).strict();

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const result = await fetchRestaurantSlotAlerts(admin, guard.restaurantId);
  return NextResponse.json(result);
}

export async function PATCH(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  const ctx = { restaurant: guard.restaurant };

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = notifyAlertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid slot alert request' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('slot_alerts')
    .select('*')
    .eq('id', parsed.data.id)
    .eq('restaurant_id', ctx.restaurant.id)
    .maybeSingle<SlotAlert>();

  if (!existing) {
    return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
  }

  if (parsed.data.action === 'cancel') {
    const { data: cancelled, error } = await admin
      .from('slot_alerts')
      .update({ status: 'cancelled' })
      .eq('id', existing.id)
      .eq('restaurant_id', ctx.restaurant.id)
      .select('*')
      .single<SlotAlert>();

    if (error || !cancelled) {
      return NextResponse.json({ error: 'Could not cancel alert' }, { status: 500 });
    }
    return NextResponse.json({ alert: cancelled, emailSent: false });
  }

  const origin = (request.nextUrl.origin || env.appUrl() || 'https://madamemonsieurbp.com').replace(
    /\/+$/,
    ''
  );
  const claimUrl = `${origin}/book/${ctx.restaurant.slug}?date=${encodeURIComponent(
    existing.booking_date
  )}&time=${encodeURIComponent(existing.time_slot)}&party=${existing.party_size}&src=slot-alert`;

  const emailResult = await sendSlotOpenedAlertEmail({
    restaurant: ctx.restaurant,
    alert: existing,
    claimUrl,
    reason: 'table_ready',
  });

  const { data: updated, error } = await admin
    .from('slot_alerts')
    .update({
      status: 'notified',
      notified_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .eq('restaurant_id', ctx.restaurant.id)
    .select('*')
    .single<SlotAlert>();

  if (error || !updated) {
    return NextResponse.json({ error: 'Failed to update alert status' }, { status: 500 });
  }

  return NextResponse.json({ alert: updated, emailSent: emailResult.sent });
}
