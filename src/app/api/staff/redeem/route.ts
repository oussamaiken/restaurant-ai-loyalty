import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { parseSafeCodeParam, parseSlugParam } from '@/lib/sqlSafe';
import {
  sendPostRedemptionReferralNotifications,
  sendReferrerThankYouNotifications,
} from '@/lib/notifications';
import type { Customer, Restaurant, Reward } from '@/types/database';

const redeemSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  code: z
    .string()
    .trim()
    .min(4, 'Enter a valid reward code')
    .max(24)
    .transform((v) => v.toUpperCase()),
}).strict();

/**
 * Preview/validate a reward code before clicking "Redeem Reward".
 */
export async function GET(request: NextRequest) {
  const restaurantSlug = parseSlugParam(request.nextUrl.searchParams.get('restaurantSlug'));
  const code = parseSafeCodeParam(request.nextUrl.searchParams.get('code'), 3, 24)?.toUpperCase();

  if (!restaurantSlug || !code) {
    return NextResponse.json({ error: 'Invalid or missing restaurantSlug or code' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, slug, name')
    .eq('slug', restaurantSlug)
    .maybeSingle();

  if (!restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
  if (!verifyStaffSession(cookieToken, restaurant.id)) {
    return NextResponse.json({ error: 'Staff PIN authentication required' }, { status: 401 });
  }

  const { data: reward } = await supabase
    .from('rewards')
    .select('*, customers(*)')
    .eq('restaurant_id', restaurant.id)
    .eq('code', code)
    .maybeSingle();

  if (!reward) {
    return NextResponse.json({ valid: false, error: 'Reward code not found for this restaurant.' }, { status: 404 });
  }

  const isExpired = reward.status === 'expired' || new Date(reward.expires_at).getTime() <= Date.now();
  if (reward.status === 'active' && isExpired) {
    await supabase.from('rewards').update({ status: 'expired' }).eq('id', reward.id);
    reward.status = 'expired';
  }

  const valid = reward.status === 'active' && !isExpired;
  return NextResponse.json({
    valid,
    reward: {
      id: reward.id,
      code: reward.code,
      type: reward.type,
      description: reward.description,
      status: reward.status,
      expires_at: reward.expires_at,
      redeemed_at: reward.redeemed_at,
    },
    customer: reward.customers,
    error: valid
      ? null
      : reward.status === 'redeemed'
        ? 'This reward code has already been redeemed.'
        : 'This reward code has expired.',
  });
}

/**
 * Atomically redeems an active reward, awards +50 points & +1 visit,
 * credits referrer (+100 pts + thank-you alert), and sends the viral referral offer.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = redeemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid redemption request' },
        { status: 400 }
      );
    }

    const { restaurantSlug, code } = parsed.data;
    const supabase = createAdminClient();

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('*')
      .eq('slug', restaurantSlug.trim())
      .maybeSingle<Restaurant>();

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
    if (!verifyStaffSession(cookieToken, restaurant.id)) {
      return NextResponse.json({ error: 'Staff PIN authentication required' }, { status: 401 });
    }

    const { data: rpcResult, error: rpcError } = await supabase.rpc('redeem_reward_atomic', {
      p_restaurant_id: restaurant.id,
      p_code: code,
    });

    if (rpcError || !rpcResult) {
      console.error('[API /staff/redeem] RPC error:', rpcError);
      return NextResponse.json({ error: 'Failed to process reward redemption' }, { status: 500 });
    }

    const result = rpcResult as {
      ok: boolean;
      error?: string;
      reward?: Reward;
      customer?: Customer;
      referrer?: Customer | null;
    };

    if (!result.ok || !result.reward || !result.customer) {
      return NextResponse.json({ error: result.error || 'Reward cannot be redeemed' }, { status: 409 });
    }

    const { reward, customer, referrer } = result;
    const referralUrl = `${env.appUrl()}/r/${restaurant.slug}?ref=${customer.referral_code}`;

    // Dispatch post-redemption notifications in parallel
    const notificationPromises: Promise<unknown>[] = [
      sendPostRedemptionReferralNotifications({
        restaurant,
        customer,
        referralUrl,
      }),
    ];

    if (referrer) {
      const referrerPassUrl = `${env.appUrl()}/pass/${referrer.access_token}`;
      notificationPromises.push(
        sendReferrerThankYouNotifications({
          restaurant,
          referrer,
          referredCustomer: customer,
          passUrl: referrerPassUrl,
        })
      );
    }

    await Promise.allSettled(notificationPromises);

    return NextResponse.json({
      ok: true,
      reward,
      customer,
      referrerCredited: Boolean(referrer),
      referralUrl,
    });
  } catch (err) {
    console.error('[API /staff/redeem] Unexpected error:', err);
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}
