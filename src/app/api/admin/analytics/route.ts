import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import type { Customer, Feedback, Reward } from '@/types/database';

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'No restaurant found' }, { status: 404 });
  }

  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  const [
    { count: totalScans },
    { data: customers },
    { data: rewards },
    { data: feedbackList },
  ] = await Promise.all([
    admin
      .from('qr_scans')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurantId),
    admin
      .from('customers')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    admin
      .from('rewards')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    admin
      .from('feedback')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
  ]);

  const customerRows = (customers as Customer[]) ?? [];
  const rewardRows = (rewards as Reward[]) ?? [];
  const feedbackRows = (feedbackList as Feedback[]) ?? [];

  const customerMap = new Map<string, Customer>();
  customerRows.forEach((c) => customerMap.set(c.id, c));

  const redeemedRewards = rewardRows.filter((r) => r.status === 'redeemed').length;
  const totalRewards = rewardRows.length;
  const redemptionRate =
    totalRewards > 0 ? Math.round((redeemedRewards / totalRewards) * 1000) / 10 : 0;

  const reviewsGenerated = feedbackRows.filter(
    (f) => f.rating >= 4 || f.redirected_to_google
  ).length;
  const negativeFeedbackAlerts = feedbackRows
    .filter((f) => f.rating <= 3)
    .map((f) => ({
      ...f,
      customer: f.customer_id ? customerMap.get(f.customer_id) ?? null : null,
    }));

  const referredLeads = customerRows.filter((c) => Boolean(c.referred_by_customer_id));
  const referralConversions = referredLeads.filter((c) => c.visit_count > 0).length;

  const rewardsByCustomer = new Map<string, Reward[]>();
  rewardRows.forEach((r) => {
    const list = rewardsByCustomer.get(r.customer_id) ?? [];
    list.push(r);
    rewardsByCustomer.set(r.customer_id, list);
  });

  const crmCustomers = customerRows.map((c) => ({
    ...c,
    rewards: rewardsByCustomer.get(c.id) ?? [],
  }));

  return NextResponse.json({
    metrics: {
      totalScans: totalScans ?? 0,
      leadsCaptured: customerRows.length,
      totalRewards,
      redeemedRewards,
      redemptionRate,
      reviewsGenerated,
      totalFeedback: feedbackRows.length,
      referralLeads: referredLeads.length,
      referralConversions,
    },
    customers: crmCustomers,
    negativeFeedbackAlerts,
  });
}
