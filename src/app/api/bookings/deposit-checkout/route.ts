import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { computeBookingDeposit, getRestaurantPacingConfig } from '@/lib/booking-engine';
import { env } from '@/lib/env';
import { getStripeClient } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Booking, Restaurant } from '@/types/database';

const createDepositCheckoutSchema = z
  .object({
    bookingId: z.string().uuid(),
    restaurantSlug: z.string().trim().min(1).max(120),
  })
  .strict();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = createDepositCheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid deposit checkout request' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: restaurant, error: restErr } = await admin
    .from('restaurants')
    .select(
      'id, name, slug, currency, booking_max_guests_per_slot, booking_min_party_size, booking_max_party_size, booking_auto_assign_table, booking_deposit_enabled, booking_deposit_min_guests, booking_deposit_amount, booking_deposit_per_guest, booking_deposit_cutoff_hours, stripe_account_id, stripe_onboarding_complete'
    )
    .eq('slug', parsed.data.restaurantSlug)
    .maybeSingle<Restaurant>();

  let resolvedRestaurant = restaurant;
  if (restErr && (restErr.code === '42703' || restErr.code === 'PGRST204')) {
    const fallback = await admin
      .from('restaurants')
      .select(
        'id, name, slug, currency, booking_max_guests_per_slot, booking_min_party_size, booking_max_party_size, booking_auto_assign_table, booking_deposit_enabled, booking_deposit_min_guests, booking_deposit_amount, booking_deposit_per_guest'
      )
      .eq('slug', parsed.data.restaurantSlug)
      .maybeSingle<Restaurant>();
    resolvedRestaurant = fallback.data;
  }

  if (!resolvedRestaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const { data: booking } = await admin
    .from('bookings')
    .select('*')
    .eq('id', parsed.data.bookingId)
    .eq('restaurant_id', resolvedRestaurant.id)
    .maybeSingle<Booking>();

  if (!booking) {
    return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
  }

  const pacing = getRestaurantPacingConfig(resolvedRestaurant);
  const { depositRequired, depositAmount } = computeBookingDeposit(pacing, booking.party_size);

  if (!depositRequired || depositAmount <= 0) {
    return NextResponse.json({ noDepositRequired: true });
  }

  if (booking.deposit_status === 'paid') {
    return NextResponse.json({ alreadyPaid: true });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      { error: 'Online card payments are not configured yet for this venue.' },
      { status: 503 }
    );
  }

  if (!resolvedRestaurant.stripe_account_id || !resolvedRestaurant.stripe_onboarding_complete) {
    return NextResponse.json(
      {
        error:
          'This restaurant has not completed Stripe Payouts onboarding yet. Please contact the venue directly.',
      },
      { status: 503 }
    );
  }

  const currency = (resolvedRestaurant.currency || 'HUF').toLowerCase();
  const origin = (request.nextUrl.origin || env.appUrl() || 'https://ourtablo.com').replace(
    /\/+$/,
    ''
  );
  // Stripe expects HUF (and USD/EUR) in minor units (* 100)
  const unitAmount = Math.round(depositAmount * 100);

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: booking.guest_email || undefined,
      payment_intent_data: {
        transfer_data: {
          destination: resolvedRestaurant.stripe_account_id,
        },
      },
      line_items: [
        {
          price_data: {
            currency,
            unit_amount: unitAmount,
            product_data: {
              name: `${resolvedRestaurant.name} — Reservation Deposit (${booking.party_size} guests)`,
              description: `Ref ${booking.reference_code} · ${booking.booking_date} at ${booking.time_slot}. 100% credited to your final bill upon arrival.`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        checkout_kind: 'booking_deposit',
        booking_id: booking.id,
        restaurant_id: resolvedRestaurant.id,
        reference_code: booking.reference_code,
        deposit_amount: String(depositAmount),
      },
      success_url: `${origin}/book/${encodeURIComponent(
        resolvedRestaurant.slug
      )}?deposit_success=1&ref=${encodeURIComponent(
        booking.reference_code
      )}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/book/${encodeURIComponent(
        resolvedRestaurant.slug
      )}?deposit_canceled=1&ref=${encodeURIComponent(booking.reference_code)}`,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('[API /bookings/deposit-checkout POST] Stripe error:', err);
    return NextResponse.json(
      { error: 'Could not start Stripe deposit checkout. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get('session_id')?.trim();
  const ref = request.nextUrl.searchParams.get('ref')?.trim().toUpperCase();

  if (!sessionId || !ref) {
    return NextResponse.json({ error: 'Missing session_id or ref' }, { status: 400 });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (
      session.payment_status !== 'paid' ||
      session.metadata?.checkout_kind !== 'booking_deposit' ||
      !session.metadata?.booking_id
    ) {
      return NextResponse.json({ paid: false }, { status: 200 });
    }

    const admin = createAdminClient();
    const { data: booking, error } = await admin
      .from('bookings')
      .update({
        status: 'confirmed',
        deposit_status: 'paid',
        deposit_payment_ref: session.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.metadata.booking_id)
      .eq('reference_code', ref)
      .select(
        'id, reference_code, guest_name, booking_date, time_slot, party_size, service_or_table, notes, is_vip, status, booking_source, deposit_required, deposit_amount, deposit_status'
      )
      .maybeSingle();

    if (error || !booking) {
      return NextResponse.json({ error: 'Reservation not found' }, { status: 404 });
    }

    return NextResponse.json({ paid: true, booking });
  } catch (err) {
    console.error('[API /bookings/deposit-checkout GET] Stripe error:', err);
    return NextResponse.json({ error: 'Could not verify deposit payment' }, { status: 500 });
  }
}
