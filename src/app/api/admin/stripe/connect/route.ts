import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { env } from '@/lib/env';
import { getStripeClient } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Restaurant } from '@/types/database';

const connectPostSchema = z
  .object({
    action: z.enum(['onboard', 'dashboard']).optional().default('onboard'),
  })
  .strict();

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const restaurant = guard.restaurant;
  const stripeAccountId = restaurant.stripe_account_id || null;
  let onboardingComplete = Boolean(restaurant.stripe_onboarding_complete);
  let chargesEnabled = onboardingComplete;
  let payoutsEnabled = onboardingComplete;
  let detailsSubmitted = onboardingComplete;

  const stripe = getStripeClient();
  if (stripe && stripeAccountId) {
    try {
      const account = await stripe.accounts.retrieve(stripeAccountId);
      chargesEnabled = Boolean(account.charges_enabled);
      payoutsEnabled = Boolean(account.payouts_enabled);
      detailsSubmitted = Boolean(account.details_submitted);
      const nextComplete = chargesEnabled;

      if (nextComplete !== onboardingComplete) {
        onboardingComplete = nextComplete;
        const admin = createAdminClient();
        const { error: syncErr } = await admin
          .from('restaurants')
          .update({
            stripe_onboarding_complete: nextComplete,
            updated_at: new Date().toISOString(),
          })
          .eq('id', restaurant.id);
        if (syncErr && syncErr.code !== '42703' && syncErr.code !== 'PGRST204') {
          console.error('[API /admin/stripe/connect GET] Sync error:', syncErr);
        }
      }
    } catch (err) {
      console.error('[API /admin/stripe/connect GET] Stripe retrieve error:', err);
    }
  }

  return NextResponse.json({
    stripeConfigured: Boolean(stripe),
    stripeAccountId,
    onboardingComplete,
    chargesEnabled,
    payoutsEnabled,
    detailsSubmitted,
  });
}

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { error: 'Stripe is not configured on this server.' },
      { status: 503 }
    );
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = connectPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid Stripe Connect action' }, { status: 400 });
  }

  const restaurant = guard.restaurant;
  const admin = createAdminClient();
  const origin = (request.nextUrl.origin || env.appUrl() || 'https://ourtablo.com').replace(
    /\/+$/,
    ''
  );

  let stripeAccountId = restaurant.stripe_account_id || null;

  try {
    if (!stripeAccountId) {
      const account = await stripe.accounts.create({
        country: 'HU',
        email: restaurant.owner_email || undefined,
        controller: {
          losses: { payments: 'stripe' },
          fees: { payer: 'account' },
          stripe_dashboard: { type: 'express' },
        },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_profile: {
          name: restaurant.name,
        },
        metadata: {
          restaurant_id: restaurant.id,
          restaurant_slug: restaurant.slug,
        },
      });
      stripeAccountId = account.id;

      const { error: saveErr } = await admin
        .from('restaurants')
        .update({
          stripe_account_id: stripeAccountId,
          stripe_onboarding_complete: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', restaurant.id)
        .select('id')
        .single<Pick<Restaurant, 'id'>>();

      if (saveErr) {
        console.error('[API /admin/stripe/connect POST] Failed saving stripe_account_id:', saveErr);
        return NextResponse.json(
          { error: 'Failed to save Stripe Connect account ID.' },
          { status: 500 }
        );
      }
    }

    if (parsed.data.action === 'dashboard' && restaurant.stripe_onboarding_complete) {
      const loginLink = await stripe.accounts.createLoginLink(stripeAccountId);
      return NextResponse.json({
        url: loginLink.url,
        stripeAccountId,
        mode: 'dashboard',
      });
    }

    const accountLink = await stripe.accountLinks.create({
      account: stripeAccountId,
      type: 'account_onboarding',
      return_url: `${origin}/admin?tab=payouts&stripe_return=1`,
      refresh_url: `${origin}/admin?tab=payouts&stripe_refresh=1`,
    });

    return NextResponse.json({
      url: accountLink.url,
      stripeAccountId,
      mode: 'onboarding',
    });
  } catch (err) {
    console.error('[API /admin/stripe/connect POST] Stripe error:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Could not start Stripe Connect onboarding';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
