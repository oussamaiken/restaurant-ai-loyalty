import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { getLocalDateParts, verifyCronRequest } from '@/lib/cron-auth';
import { generatePromoCode } from '@/lib/promo';
import { sendBirthdayOfferNotifications } from '@/lib/notifications';
import type { Customer, Restaurant, Reward } from '@/types/database';

export const dynamic = 'force-dynamic';

/**
 * Job B: Birthday Offer (7 days before customer's birthday).
 * Runs hourly via Vercel Cron and fires for restaurants whose local time is 10:00 AM
 * (or all restaurants when ?force=1 is supplied).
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

  let restaurantsProcessed = 0;
  let birthdayOffersCreated = 0;
  const failures: { customerId: string; error: string }[] = [];

  for (const restaurant of restaurants as Restaurant[]) {
    const localNow = getLocalDateParts(restaurant.timezone, 0);
    if (!forceRun && localNow.hour !== 10) {
      continue;
    }
    restaurantsProcessed++;

    const targetDate = getLocalDateParts(restaurant.timezone, 7);

    const { data: birthdayCustomers } = await supabase
      .from('customers')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('birth_month', targetDate.month)
      .eq('birth_day', targetDate.day);

    if (!birthdayCustomers || birthdayCustomers.length === 0) continue;

    const thirtyDaysAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const expiresAtIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

    for (const customer of birthdayCustomers as Customer[]) {
      try {
        // Prevent duplicate birthday offers within 30 days
        const { data: existingBirthday } = await supabase
          .from('rewards')
          .select('id')
          .eq('customer_id', customer.id)
          .eq('type', 'birthday')
          .gte('created_at', thirtyDaysAgoIso)
          .limit(1);

        if (existingBirthday && existingBirthday.length > 0) {
          continue;
        }

        let createdReward: Reward | null = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = generatePromoCode('BDAY');
          const { data, error } = await supabase
            .from('rewards')
            .insert({
              restaurant_id: restaurant.id,
              customer_id: customer.id,
              type: 'birthday',
              code,
              description: `Special Birthday Treat at ${restaurant.name}`,
              status: 'active',
              reminder_sent: false,
              expires_at: expiresAtIso,
            })
            .select('*')
            .single<Reward>();

          if (!error && data) {
            createdReward = data;
            break;
          }
          if (error?.code !== '23505') {
            throw new Error(error?.message || 'Insert failed');
          }
        }

        if (!createdReward) {
          throw new Error('Could not generate unique BDAY promo code');
        }

        const passUrl = `${env.appUrl()}/pass/${customer.access_token}`;
        await sendBirthdayOfferNotifications({
          restaurant,
          customer,
          reward: createdReward,
          passUrl,
        });

        birthdayOffersCreated++;
      } catch (err) {
        failures.push({
          customerId: customer.id,
          error: err instanceof Error ? err.message : 'Unknown birthday offer error',
        });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    job: 'birthday-offers',
    restaurantsProcessed,
    birthdayOffersCreated,
    failures,
  });
}
