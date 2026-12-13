import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import {
  buildRateLimitKey,
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  rateLimitExceededResponse,
  recordFailedAttempt,
} from '@/lib/rateLimit';
import { getStripeClient } from '@/lib/stripe';
import type { Subscription } from '@/types/database';

const checkoutSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  mode: z.enum(['signup', 'signin']).optional().default('signup'),
  billingInterval: z.enum(['monthly', 'quarterly', 'annual']).optional().default('monthly'),
  businessCategory: z.string().trim().max(40).optional().default('restaurant'),
  plan: z.enum(['starter', 'professional', 'ultimate']).optional().default('professional'),
}).strict();

export async function POST(request: NextRequest) {
  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          'Stripe billing is not configured yet. Please add STRIPE_SECRET_KEY and STRIPE_PRICE_ID_MONTHLY to your environment.',
      },
      { status: 503 }
    );
  }

  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const parsed = checkoutSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid checkout request' },
      { status: 400 }
    );
  }

  const { email, password, mode, billingInterval, businessCategory, plan } = parsed.data;
  const supabase = await createClient();
  const admin = createAdminClient();

  let {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Please enter your email and a password to continue to checkout.' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase();
    const ip = getClientIp(request);
    const limitKeys = [
      buildRateLimitKey('checkout_auth', ip, normalizedEmail),
      buildRateLimitKey('auth_ip', ip),
    ];

    const guard = checkRateLimit(limitKeys);
    if (!guard.allowed) {
      return rateLimitExceededResponse(guard.retryAfterSeconds);
    }

    if (mode === 'signin') {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (signInErr || !signInData.user) {
        const nextState = recordFailedAttempt(limitKeys);
        if (nextState.locked) {
          return rateLimitExceededResponse(nextState.retryAfterSeconds);
        }
        return NextResponse.json(
          { error: signInErr?.message || 'Invalid email or password' },
          { status: 401 }
        );
      }
      clearRateLimit(limitKeys);
      user = signInData.user;
    } else {
      const { data: createdData, error: createErr } = await admin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
      });

      if (createErr) {
        const msg = createErr.message.toLowerCase();
        if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
          // Allow seamless continuation if they entered the matching password for an existing account
          const { data: fallbackSignIn, error: fallbackErr } =
            await supabase.auth.signInWithPassword({
              email: normalizedEmail,
              password,
            });
          if (fallbackErr || !fallbackSignIn.user) {
            const nextState = recordFailedAttempt(limitKeys);
            if (nextState.locked) {
              return rateLimitExceededResponse(nextState.retryAfterSeconds);
            }
            return NextResponse.json(
              { error: 'An account with this email already exists. Please switch to Sign In.' },
              { status: 409 }
            );
          }
          clearRateLimit(limitKeys);
          user = fallbackSignIn.user;
        } else {
          console.error('[API /billing/checkout createUser] Error:', createErr);
          return NextResponse.json({ error: 'Could not create owner account' }, { status: 400 });
        }
      } else if (createdData.user) {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInErr || !signInData.user) {
          console.error('[API /billing/checkout signIn] Error:', signInErr);
          return NextResponse.json(
            { error: 'Could not initialize owner session' },
            { status: 500 }
          );
        }
        clearRateLimit(limitKeys);
        user = signInData.user;
      }
    }
  }

  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  // Check if user already has an active subscription or restaurant
  const [{ data: existingRestaurant }, { data: existingSub }] = await Promise.all([
    admin
      .from('restaurants')
      .select('id')
      .eq('owner_id', user.id)
      .limit(1)
      .maybeSingle<{ id: string }>(),
    admin
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle<Subscription>(),
  ]);

  const hasActiveSub =
    existingSub?.status === 'active' || existingSub?.status === 'trialing';

  if (existingRestaurant && (hasActiveSub || env.superAdminEmails().includes((user.email || '').toLowerCase()))) {
    return NextResponse.json({ redirectUrl: '/admin' });
  }

  if (hasActiveSub && !existingRestaurant) {
    return NextResponse.json({
      redirectUrl: `/onboarding?category=${encodeURIComponent(businessCategory)}`,
    });
  }

  const monthlyPriceId = env.stripePriceIdMonthly();
  const quarterlyPriceId = env.stripePriceIdQuarterly();

  const priceId =
    (billingInterval === 'quarterly' || billingInterval === 'annual') && quarterlyPriceId
      ? quarterlyPriceId
      : monthlyPriceId;

  if (!priceId) {
    return NextResponse.json(
      {
        error:
          'STRIPE_PRICE_ID_MONTHLY is missing. Add your Stripe Price ID to start Checkout.',
      },
      { status: 503 }
    );
  }

  const origin =
    request.headers.get('origin') || env.appUrl();

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    ...(existingSub?.stripe_customer_id
      ? { customer: existingSub.stripe_customer_id }
      : { customer_email: user.email || undefined }),
    client_reference_id: user.id,
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    allow_promotion_codes: true,
    metadata: {
      user_id: user.id,
      plan_tier: plan,
      subscription_plan: plan,
      max_branches: plan === 'ultimate' ? '3' : '1',
      billing_interval: billingInterval,
      business_category: businessCategory,
    },
    subscription_data: {
      metadata: {
        user_id: user.id,
        plan_tier: plan,
        subscription_plan: plan,
        max_branches: plan === 'ultimate' ? '3' : '1',
        business_category: businessCategory,
      },
    },
    success_url: `${origin}/onboarding?checkout=success&session_id={CHECKOUT_SESSION_ID}&category=${encodeURIComponent(businessCategory)}&plan=${encodeURIComponent(plan)}`,
    cancel_url: `${origin}/pricing?checkout=canceled`,
  });

  if (!session.url) {
    return NextResponse.json(
      { error: 'Stripe did not return a Checkout URL.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: session.url });
}
