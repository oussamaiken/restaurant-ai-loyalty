import os from 'os';
import { redirect } from 'next/navigation';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import { getRestaurantAnalytics } from '@/lib/analytics';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import type { MenuItem } from '@/types/database';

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
        initialDailyChart={[]}
        initialRecentActivity={[]}
        initialCustomers={[]}
        initialNegativeAlerts={[]}
        appUrl={env.appUrl()}
      />
    );
  }

  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  const [{ data: menuItems }, wheelPrizes, analytics] = await Promise.all([
    admin
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('category', { ascending: true })
      .order('name', { ascending: true }),
    ensureDefaultWheelPrizes(admin, restaurantId),
    getRestaurantAnalytics(admin, restaurantId),
  ]);

  return (
    <AdminDashboardClient
      userEmail={ctx.userEmail}
      initialRestaurant={ctx.restaurant}
      initialMenuItems={(menuItems as MenuItem[]) ?? []}
      initialWheelPrizes={wheelPrizes}
      initialMetrics={analytics.metrics}
      initialDailyChart={analytics.dailyChart}
      initialRecentActivity={analytics.recentActivity}
      initialCustomers={analytics.customers}
      initialNegativeAlerts={analytics.negativeFeedbackAlerts}
      appUrl={env.appUrl()}
      suggestedNetworkUrl={getLanNetworkUrl()}
    />
  );
}
