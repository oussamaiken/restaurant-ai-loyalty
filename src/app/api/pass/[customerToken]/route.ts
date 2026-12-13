import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { parseSafeCodeParam } from '@/lib/sqlSafe';
import type { Customer, Feedback, PublicRestaurant, Reward } from '@/types/database';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ customerToken: string }> }
) {
  const { customerToken } = await context.params;
  const cleanToken = parseSafeCodeParam(customerToken, 10, 128);
  if (!cleanToken) {
    return NextResponse.json({ error: 'Invalid pass token' }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select(
      'id, restaurant_id, full_name, referral_code, access_token, loyalty_points, visit_count, visit_stamps, free_dishes_available, wallet_pass_serial, created_at'
    )
    .eq('access_token', cleanToken)
    .maybeSingle<Customer>();

  if (customerError || !customer) {
    return NextResponse.json({ error: 'Digital pass not found' }, { status: 404 });
  }

  const { data: restaurant, error: restaurantError } = await supabase
    .from('public_restaurants')
    .select(
      'id, name, slug, logo_url, brand_primary_color, brand_accent_color, welcome_offer_text, stamp_card_enabled, stamp_card_target, stamp_card_reward_title, stamp_card_bg, stamp_card_icon, stamp_card_bg_overlay, default_language'
    )
    .eq('id', customer.restaurant_id)
    .maybeSingle<PublicRestaurant>();

  if (restaurantError || !restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  // Mark expired rewards cleanly before returning
  await supabase
    .from('rewards')
    .update({ status: 'expired' })
    .eq('customer_id', customer.id)
    .eq('status', 'active')
    .lte('expires_at', new Date().toISOString());

  const [{ data: rewards }, { data: feedback }] = await Promise.all([
    supabase
      .from('rewards')
      .select('id, type, code, description, status, expires_at, redeemed_at, created_at')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('feedback')
      .select('id, rating, created_at')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  const referralUrl = `${env.appUrl()}/r/${restaurant.slug}?ref=${customer.referral_code}`;

  return NextResponse.json({
    customer,
    restaurant,
    rewards: (rewards as Reward[]) ?? [],
    feedback: (feedback as Feedback[]) ?? [],
    referralUrl,
  });
}
