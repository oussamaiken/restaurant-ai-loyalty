import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { verifyCronRequest } from '@/lib/cron-auth';
import { sendFeedbackRequestNotifications } from '@/lib/notifications';
import type { Customer, Restaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * Job C: 2-Hour Post-Scan Feedback & Google Review Funnel Trigger.
 * Finds customers whose last_scan_at is >= 2 hours ago and feedback_requested = false,
 * sends SMS & Email linking to /pass/[token]?rate=1, and marks feedback_requested = true.
 */
export async function GET(request: NextRequest) {
  const unauthorized = verifyCronRequest(request);
  if (unauthorized) return unauthorized;

  const supabase = createAdminClient();
  const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const { data: pendingCustomers, error } = await supabase
    .from('customers')
    .select('*, restaurants(*)')
    .eq('feedback_requested', false)
    .lte('last_scan_at', twoHoursAgoIso)
    .limit(100);

  if (error) {
    return NextResponse.json({ error: 'Failed to query pending feedback guests' }, { status: 500 });
  }

  let sentCount = 0;
  const failures: { customerId: string; error: string }[] = [];

  for (const row of pendingCustomers ?? []) {
    const record = row as unknown as Customer & { restaurants: Restaurant | null };
    const restaurant = record.restaurants;
    if (!restaurant) continue;

    const passUrl = `${env.appUrl()}/pass/${record.access_token}`;
    try {
      await sendFeedbackRequestNotifications({
        restaurant,
        customer: record,
        passUrl,
      });

      await supabase
        .from('customers')
        .update({ feedback_requested: true })
        .eq('id', record.id);

      sentCount++;
    } catch (err) {
      failures.push({
        customerId: record.id,
        error: err instanceof Error ? err.message : 'Unknown feedback followup error',
      });
    }
  }

  return NextResponse.json({
    ok: true,
    job: 'feedback-followup',
    sentCount,
    failures,
  });
}
