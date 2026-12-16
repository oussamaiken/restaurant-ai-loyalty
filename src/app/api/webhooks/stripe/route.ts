import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import {
  getStripeClient,
  mapStripeSubscriptionStatus,
  syncStripeSubscriptionToDatabase,
} from '@/lib/stripe';

export async function POST(request: NextRequest) {
  const stripe = getStripeClient();
  const webhookSecret = env.stripeWebhookSecret();

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: 'Stripe webhook secret is not configured.' },
      { status: 503 }
    );
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('[Stripe Webhook] Signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  const admin = createAdminClient();

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;

        // Handle reservation deposit payments
        if (
          session.metadata?.checkout_kind === 'booking_deposit' &&
          session.metadata?.booking_id
        ) {
          const { error: depositErr } = await admin
            .from('bookings')
            .update({
              status: 'confirmed',
              deposit_status: 'paid',
              deposit_payment_ref: session.id,
              updated_at: new Date().toISOString(),
            })
            .eq('id', session.metadata.booking_id);
          if (depositErr) {
            console.error('[Stripe Webhook] Failed updating booking deposit_status:', depositErr);
          }
          break;
        }

        const userId = session.client_reference_id || session.metadata?.user_id || null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id;

        const rawPlan =
          session.metadata?.subscription_plan || session.metadata?.plan_tier || 'starter';
        const resolvedPlan =
          rawPlan === 'starter' || rawPlan === 'professional' || rawPlan === 'ultimate'
            ? rawPlan
            : 'starter';
        const maxBranches = resolvedPlan === 'ultimate' ? 3 : 1;

        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          await syncStripeSubscriptionToDatabase(admin, subscription, userId);
        } else if (userId) {
          const customerId =
            typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
          await admin.from('subscriptions').upsert(
            {
              user_id: userId,
              stripe_customer_id: customerId,
              plan_tier: resolvedPlan,
              status: 'active',
              max_restaurants: maxBranches,
            },
            { onConflict: 'user_id' }
          );
        }

        if (userId) {
          const { error: restPlanErr } = await admin
            .from('restaurants')
            .update({
              subscription_plan: resolvedPlan,
              max_branches: maxBranches,
            })
            .eq('owner_id', userId);
          if (restPlanErr && restPlanErr.code !== '42703' && restPlanErr.code !== 'PGRST204') {
            console.error('[Stripe Webhook] Failed updating restaurant subscription_plan:', restPlanErr);
          }
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        await syncStripeSubscriptionToDatabase(admin, subscription);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await admin
          .from('subscriptions')
          .update({
            status: mapStripeSubscriptionStatus(subscription.status || 'canceled'),
          })
          .eq('stripe_subscription_id', subscription.id);
        break;
      }

      case 'account.updated': {
        const account = event.data.object as Stripe.Account;
        if (account.id) {
          const { error: acctErr } = await admin
            .from('restaurants')
            .update({
              stripe_onboarding_complete: Boolean(account.charges_enabled),
              updated_at: new Date().toISOString(),
            })
            .eq('stripe_account_id', account.id);
          if (acctErr && acctErr.code !== '42703' && acctErr.code !== 'PGRST204') {
            console.error('[Stripe Webhook] Failed updating stripe_onboarding_complete:', acctErr);
          }
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[Stripe Webhook] Processing error:', err);
    return NextResponse.json(
      { error: 'Failed to process Stripe webhook event' },
      { status: 500 }
    );
  }
}
