import 'server-only';

import Stripe from 'stripe';
import { env } from '@/lib/env';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, SubscriptionStatus } from '@/types/database';

let cachedStripeClient: Stripe | null = null;

export function getStripeClient(): Stripe | null {
  const secretKey = env.stripeSecretKey().trim();
  if (!secretKey) return null;

  if (!cachedStripeClient) {
    cachedStripeClient = new Stripe(secretKey);
  }
  return cachedStripeClient;
}

export function mapStripeSubscriptionStatus(status: string | undefined | null): SubscriptionStatus {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
      return 'past_due';
    default:
      return 'canceled';
  }
}

export function extractPeriodEndIso(sub: Stripe.Subscription): string | null {
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const unixSeconds = typeof itemEnd === 'number' ? itemEnd : typeof legacyEnd === 'number' ? legacyEnd : null;
  if (!unixSeconds) return null;
  return new Date(unixSeconds * 1000).toISOString();
}

export async function syncStripeSubscriptionToDatabase(
  admin: SupabaseClient<Database>,
  sub: Stripe.Subscription,
  fallbackUserId?: string | null
) {
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id || null;
  let userId = fallbackUserId || sub.metadata?.user_id || null;

  if (!userId && customerId) {
    const { data: existingByCustomer } = await admin
      .from('subscriptions')
      .select('user_id')
      .eq('stripe_customer_id', customerId)
      .maybeSingle<{ user_id: string }>();
    userId = existingByCustomer?.user_id ?? null;
  }

  if (!userId) {
    const { data: existingBySub } = await admin
      .from('subscriptions')
      .select('user_id')
      .eq('stripe_subscription_id', sub.id)
      .maybeSingle<{ user_id: string }>();
    userId = existingBySub?.user_id ?? null;
  }

  if (!userId) {
    console.warn('[Stripe Sync] Could not resolve user_id for subscription:', sub.id);
    return null;
  }

  const payload = {
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    plan_tier: sub.metadata?.plan_tier || 'single_restaurant',
    status: mapStripeSubscriptionStatus(sub.status),
    max_restaurants: 1,
    current_period_end: extractPeriodEndIso(sub),
  };

  const { data, error } = await admin
    .from('subscriptions')
    .upsert(payload, { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('[Stripe Sync] Upsert subscriptions error:', error);
    throw error;
  }

  return data;
}
