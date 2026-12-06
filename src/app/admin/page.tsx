import os from 'os';
import { redirect } from 'next/navigation';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import type { Customer, Feedback, MenuItem, Reward } from '@/types/database';

export const dynamic = 'force-dynamic';

function getLanNetworkUrl(): string | null {
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] ?? []) {
        if (net.family === 'IPv4' && !net.internal) {
          return `http://${net.address}:3000`;
        }
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

export default async function AdminPage() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    redirect('/login');
  }

  if (!ctx.restaurant) {
    return (
      <AdminDashboardClient
        userEmail={ctx.userEmail}
        initialRestaurant={null}
        initialMenuItems={[]}
        initialWheelPrizes={[]}
        initialMetrics={{
          totalScans: 0,
          leadsCaptured: 0,
          totalRewards: 0,
          redeemedRewards: 0,
          redemptionRate: 0,
          reviewsGenerated: 0,
          totalFeedback: 0,
          referralLeads: 0,
          referralConversions: 0,
        }}
        initialCustomers={[]}
        initialNegativeAlerts={[]}
        appUrl={env.appUrl()}
      />
    );
  }

  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  const [
    { data: menuItems },
    wheelPrizes,
    { count: totalScans },
    { data: customers },
    { data: rewards },
    { data: feedbackList },
  ] = await Promise.all([
    admin
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('category', { ascending: true })
      .order('name', { ascending: true }),
    ensureDefaultWheelPrizes(admin, restaurantId),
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

  return (
    <AdminDashboardClient
      userEmail={ctx.userEmail}
      initialRestaurant={ctx.restaurant}
      initialMenuItems={(menuItems as MenuItem[]) ?? []}
      initialWheelPrizes={wheelPrizes}
      initialMetrics={{
        totalScans: totalScans ?? 0,
        leadsCaptured: customerRows.length,
        totalRewards,
        redeemedRewards,
        redemptionRate,
        reviewsGenerated,
        totalFeedback: feedbackRows.length,
        referralLeads: referredLeads.length,
        referralConversions,
      }}
      initialCustomers={crmCustomers}
      initialNegativeAlerts={negativeFeedbackAlerts}
      appUrl={env.appUrl()}
      suggestedNetworkUrl={getLanNetworkUrl()}
    />
  );
}
