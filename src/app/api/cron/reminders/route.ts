import { NextRequest, NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/cron-auth';
import { sendPreVisitReminderEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Booking, Restaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

function getLocalClockNow(timezone: string): { dateIso: string; minutesOfDay: number } {
  let tz = timezone || 'UTC';
  const now = new Date();
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(now);
  } catch {
    tz = 'UTC';
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dateIso: `${year}-${month}-${day}`,
    minutesOfDay: hour * 60 + minute,
  };
}

function parseSlotMinutes(slot: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(slot.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Automated 2-Hour Pre-Visit Booking Reminder Cron Endpoint.
 * Secured with CRON_SECRET via Authorization: Bearer <CRON_SECRET> or x-cron-secret.
 */
export async function GET(request: NextRequest) {
  const unauthorized = verifyCronRequest(request);
  if (unauthorized) return unauthorized;

  const forceRun = request.nextUrl.searchParams.get('force') === '1';
  const admin = createAdminClient();

  const { data: restaurants, error: restErr } = await admin
    .from('restaurants')
    .select('id, name, slug, owner_email, timezone');

  if (restErr || !restaurants) {
    return NextResponse.json({ error: 'Failed to load businesses' }, { status: 500 });
  }

  const origin = env.appUrl() || 'https://madamemonsieurbp.com';
  let remindersSent = 0;
  let checkedBookings = 0;
  const failures: { bookingId: string; error: string }[] = [];

  for (const rest of restaurants as Pick<
    Restaurant,
    'id' | 'name' | 'slug' | 'owner_email' | 'timezone'
  >[]) {
    const localClock = getLocalClockNow(rest.timezone);

    const { data: pendingBookings, error: bkErr } = await admin
      .from('bookings')
      .select('*')
      .eq('restaurant_id', rest.id)
      .eq('booking_date', localClock.dateIso)
      .eq('status', 'confirmed')
      .eq('reminder_sent', false);

    if (bkErr || !pendingBookings || pendingBookings.length === 0) continue;

    for (const booking of pendingBookings as Booking[]) {
      checkedBookings++;
      if (!booking.guest_email?.trim()) continue;

      const slotMinutes = parseSlotMinutes(booking.time_slot);
      if (slotMinutes === null) continue;

      const minutesUntilArrival = slotMinutes - localClock.minutesOfDay;
      if (!forceRun && (minutesUntilArrival < 0 || minutesUntilArrival > 125)) {
        continue;
      }

      const emailResult = await sendPreVisitReminderEmail({
        restaurant: rest,
        booking,
        bookingUrl: `${origin}/book/${rest.slug}?ref=${encodeURIComponent(
          booking.reference_code
        )}`,
      });

      if (emailResult.sent || emailResult.fallbackLogged) {
        await admin
          .from('bookings')
          .update({ reminder_sent: true })
          .eq('id', booking.id);
        remindersSent++;
      } else if (emailResult.error) {
        failures.push({ bookingId: booking.id, error: emailResult.error });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    job: 'booking-reminders',
    checkedBookings,
    remindersSent,
    failures,
  });
}
