import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchRestaurantSlotAlerts } from '@/lib/booking-engine';
import { sendSlotOpenedAlertEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { parseSlugParam } from '@/lib/sqlSafe';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Restaurant, SlotAlert } from '@/types/database';

const staffSlotAlertSchema = z.object({
  restaurantSlug: z.string().trim().min(1).max(120),
  id: z.string().uuid(),
  action: z.enum(['notify_ready', 'cancel']).default('notify_ready'),
}).strict();

async function authorizeStaff(request: NextRequest, restaurantSlug: string) {
  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, name, slug, owner_email')
    .eq('slug', restaurantSlug.trim())
    .maybeSingle<Pick<Restaurant, 'id' | 'name' | 'slug' | 'owner_email'>>();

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
  const restaurantSlug = parseSlugParam(request.nextUrl.searchParams.get('restaurantSlug'));
  if (!restaurantSlug) {
    return NextResponse.json({ error: 'Invalid or missing restaurantSlug' }, { status: 400 });
  }

  const auth = await authorizeStaff(request, restaurantSlug);
  if ('error' in auth) return auth.error;

  const result = await fetchRestaurantSlotAlerts(auth.supabase, auth.restaurant.id);
  return NextResponse.json(result);
}

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = staffSlotAlertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid slot alert update' }, { status: 400 });
  }

  const auth = await authorizeStaff(request, parsed.data.restaurantSlug);
  if ('error' in auth) return auth.error;

  const { data: existing } = await auth.supabase
    .from('slot_alerts')
    .select('*')
    .eq('id', parsed.data.id)
    .eq('restaurant_id', auth.restaurant.id)
    .maybeSingle<SlotAlert>();

  if (!existing) {
    return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
  }

  if (parsed.data.action === 'cancel') {
    const { data: cancelled, error } = await auth.supabase
      .from('slot_alerts')
      .update({ status: 'cancelled' })
      .eq('id', existing.id)
      .eq('restaurant_id', auth.restaurant.id)
      .select('*')
      .single<SlotAlert>();

    if (error || !cancelled) {
      return NextResponse.json({ error: 'Failed to cancel waitlist alert' }, { status: 500 });
    }
    return NextResponse.json({ alert: cancelled, emailSent: false });
  }

  const origin = (request.nextUrl.origin || env.appUrl() || 'https://madamemonsieurbp.com').replace(
    /\/+$/,
    ''
  );
  const claimUrl = `${origin}/book/${auth.restaurant.slug}?date=${encodeURIComponent(
    existing.booking_date
  )}&time=${encodeURIComponent(existing.time_slot)}&party=${existing.party_size}&src=slot-alert`;

  const emailResult = await sendSlotOpenedAlertEmail({
    restaurant: auth.restaurant,
    alert: existing,
    claimUrl,
    reason: 'table_ready',
  });

  const { data: updated, error } = await auth.supabase
    .from('slot_alerts')
    .update({
      status: 'notified',
      notified_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .eq('restaurant_id', auth.restaurant.id)
    .select('*')
    .single<SlotAlert>();

  if (error || !updated) {
    return NextResponse.json({ error: 'Failed to notify guest' }, { status: 500 });
  }

  return NextResponse.json({ alert: updated, emailSent: emailResult.sent });
}
