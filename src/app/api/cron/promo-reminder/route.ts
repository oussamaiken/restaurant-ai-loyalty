import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { getLocalDateParts, verifyCronRequest } from '@/lib/cron-auth';
import { sendPromoReminderNotifications } from '@/lib/notifications';
import type { Customer, Restaurant, Reward } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * Job A: 7-Day Unredeemed Promo Reminder.
 * Runs hourly via Vercel Cron and fires for restaurants whose local time is 10:00 AM
 * (or all restaurants when ?force=1 is supplied for manual testing).
 */
export async function GET(request: NextRequest) {
  const unauthorized = verifyCronRequest(request);
  if (unauthorized) return unauthorized;

  const forceRun = request.nextUrl.searchParams.get('force') === '1';
  const supabase = createAdminClient();

  const { data: restaurants, error: restError } = await supabase
    .from('restaurants')
    .select('*');

  if (restError || !restaurants) {
    return NextResponse.json({ error: 'Failed to load restaurants' }, { status: 500 });
  }

  const nowIso = new Date().toISOString();
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let restaurantsProcessed = 0;
  let remindersSent = 0;
  const failures: { rewardId: string; error: string }[] = [];

  for (const restaurant of restaurants as Restaurant[]) {
    const local = getLocalDateParts(restaurant.timezone);
    if (!forceRun && local.hour !== 10) {
      continue;
    }
    restaurantsProcessed++;

    const { data: pendingRewards } = await supabase
      .from('rewards')
      .select('*, customers(*)')
      .eq('restaurant_id', restaurant.id)
      .eq('status', 'active')
      .eq('reminder_sent', false)
      .lte('created_at', sevenDaysAgoIso)
      .gt('expires_at', nowIso);

    if (!pendingRewards || pendingRewards.length === 0) continue;

    for (const row of pendingRewards) {
      const reward = row as unknown as Reward & { customers: Customer | null };
      const customer = reward.customers;
      if (!customer) continue;

      const passUrl = `${env.appUrl()}/pass/${customer.access_token}`;
      try {
        await sendPromoReminderNotifications({
          restaurant,
          customer,
          reward,
          passUrl,
        });

        await supabase
          .from('rewards')
          .update({ reminder_sent: true })
          .eq('id', reward.id);

        remindersSent++;
      } catch (err) {
        failures.push({
          rewardId: reward.id,
          error: err instanceof Error ? err.message : 'Unknown reminder error',
        });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    job: 'promo-reminder',
    restaurantsProcessed,
    remindersSent,
    failures,
  });
}
