import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { env } from '@/lib/env';
import { getStripeClient } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Restaurant } from '@/types/database';

const STRIPE_V2_VERSION = '2026-12-16.preview';

const connectPostSchema = z
  .object({
    action: z.enum(['onboard', 'dashboard']).optional().default('onboard'),
  })
  .strict();

interface StripeV2AccountResponse {
  id?: string;
  configuration?: {
    merchant?: {
      capabilities?: {
        card_payments?: { status?: string };
      };
    };
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { status?: string };
        };
      };
    };
  };
  error?: { message?: string };
}

async function fetchV2AccountStatus(
  stripeSecretKey: string,
  accountId: string
): Promise<{ cardPaymentsActive: boolean; transfersActive: boolean } | null> {
  try {
    const res = await fetch(
      `https://api.stripe.com/v2/core/accounts/${encodeURIComponent(
        accountId
      )}?include[]=configuration.merchant&include[]=configuration.recipient`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Stripe-Version': STRIPE_V2_VERSION,
        },
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as StripeV2AccountResponse;
    const cardPaymentsActive =
      data.configuration?.merchant?.capabilities?.card_payments?.status === 'active';
    const transfersActive =
      data.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status ===
      'active';
    return { cardPaymentsActive, transfersActive };
  } catch {
    return null;
  }
}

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
  const stripeSecretKey = env.stripeSecretKey().trim();

  if (stripe && stripeSecretKey && stripeAccountId) {
    let v1Ok = false;
    try {
      const account = await stripe.accounts.retrieve(stripeAccountId);
      chargesEnabled = Boolean(account.charges_enabled);
      payoutsEnabled = Boolean(account.payouts_enabled);
      detailsSubmitted = Boolean(account.details_submitted);
      v1Ok = true;
    } catch (err) {
      console.warn('[API /admin/stripe/connect GET] v1 retrieve fallback to v2:', err);
    }

    if (!v1Ok || !chargesEnabled || !payoutsEnabled) {
      const v2Status = await fetchV2AccountStatus(stripeSecretKey, stripeAccountId);
      if (v2Status) {
        chargesEnabled = chargesEnabled || v2Status.cardPaymentsActive;
        payoutsEnabled = payoutsEnabled || v2Status.transfersActive;
        detailsSubmitted = detailsSubmitted || v2Status.cardPaymentsActive || v2Status.transfersActive;
      }
    }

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
  const stripeSecretKey = env.stripeSecretKey().trim();
  if (!stripe || !stripeSecretKey) {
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
  const returnUrl = `${origin}/admin?tab=payouts&stripe_return=1`;
  const refreshUrl = `${origin}/admin?tab=payouts&stripe_refresh=1`;

  let stripeAccountId = restaurant.stripe_account_id || null;

  try {
    if (!stripeAccountId) {
      const v2Res = await fetch('https://api.stripe.com/v2/core/accounts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Content-Type': 'application/json',
          'Stripe-Version': STRIPE_V2_VERSION,
        },
        body: JSON.stringify({
          display_name: restaurant.name,
          ...(restaurant.owner_email ? { contact_email: restaurant.owner_email } : {}),
          identity: { country: 'HU' },
          dashboard: 'express',
          defaults: {
            responsibilities: {
              fees_collector: 'stripe',
              losses_collector: 'stripe',
            },
          },
          configuration: {
            merchant: {
              capabilities: {
                card_payments: { requested: true },
              },
            },
            recipient: {
              capabilities: {
                stripe_balance: {
                  stripe_transfers: { requested: true },
                },
              },
            },
          },
          metadata: {
            restaurant_slug: restaurant.slug,
            restaurant_id: restaurant.id,
          },
        }),
      });

      const v2Data = (await v2Res.json().catch(() => ({}))) as StripeV2AccountResponse;
      if (!v2Res.ok || !v2Data.id) {
        throw new Error(
          v2Data.error?.message || `Stripe Accounts v2 request failed (${v2Res.status})`
        );
      }

      stripeAccountId = v2Data.id;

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

    // Generate onboarding URL (try v1 accountLinks.create first, fall back to v2 account_links)
    let onboardingUrl: string | null = null;
    try {
      const accountLink = await stripe.accountLinks.create({
        account: stripeAccountId,
        type: 'account_onboarding',
        return_url: returnUrl,
        refresh_url: refreshUrl,
      });
      onboardingUrl = accountLink.url;
    } catch (v1LinkErr) {
      console.warn(
        '[API /admin/stripe/connect POST] v1 accountLinks.create failed, trying v2 account_links:',
        v1LinkErr
      );
      const v2LinkRes = await fetch('https://api.stripe.com/v2/core/account_links', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
          'Content-Type': 'application/json',
          'Stripe-Version': STRIPE_V2_VERSION,
        },
        body: JSON.stringify({
          account: stripeAccountId,
          use_case: {
            type: 'account_onboarding',
            account_onboarding: {
              configurations: ['merchant', 'recipient'],
              refresh_url: refreshUrl,
              return_url: returnUrl,
            },
          },
        }),
      });
      const v2LinkData = (await v2LinkRes.json().catch(() => ({}))) as {
        url?: string;
        error?: { message?: string };
      };
      if (!v2LinkRes.ok || !v2LinkData.url) {
        throw new Error(
          v2LinkData.error?.message ||
            (v1LinkErr instanceof Error ? v1LinkErr.message : 'Could not create Stripe onboarding link')
        );
      }
      onboardingUrl = v2LinkData.url;
    }

    return NextResponse.json({
      url: onboardingUrl,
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
