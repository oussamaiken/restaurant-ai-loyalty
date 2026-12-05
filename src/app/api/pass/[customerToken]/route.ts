import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import type { Customer, Feedback, PublicRestaurant, Reward } from '@/types/database';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ customerToken: string }> }
) {
  const { customerToken } = await context.params;
  if (!customerToken || customerToken.length < 10) {
    return NextResponse.json({ error: 'Invalid pass token' }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select('*')
    .eq('access_token', customerToken)
    .maybeSingle<Customer>();

  if (customerError || !customer) {
    return NextResponse.json({ error: 'Digital pass not found' }, { status: 404 });
  }

  const { data: restaurant, error: restaurantError } = await supabase
    .from('public_restaurants')
    .select('*')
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
      .select('*')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('feedback')
      .select('*')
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
