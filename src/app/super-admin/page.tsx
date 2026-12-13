import { redirect } from 'next/navigation';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { SuperAdminDashboardClient } from '@/components/admin/SuperAdminDashboardClient';
import type { Restaurant, Subscription } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function SuperAdminPage() {
  const ctx = await getAuthenticatedOwnerContext();

  if (!ctx) {
    redirect('/login?next=/super-admin');
  }

  if (!ctx.isSuperAdmin) {
    redirect('/admin');
  }

  const admin = createAdminClient();
  const [restaurantsRes, subsRes, ordersRes, tablesRes, broadcastRes] = await Promise.all([
    admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: false })
      .returns<Restaurant[]>(),
    admin.from('subscriptions').select('*').returns<Subscription[]>(),
    admin.from('table_orders').select('restaurant_id'),
    admin.from('venue_tables').select('restaurant_id'),
    admin
      .from('platform_settings')
      .select('value')
      .eq('key', 'broadcast_message')
      .maybeSingle<{ value: string }>(),
  ]);

  const restaurants = restaurantsRes.data ?? [];
  const subscriptions = subsRes.error ? [] : (subsRes.data ?? []);

  const usageByRestaurant: Record<string, { ordersCount: number; tablesCount: number }> = {};
  for (const r of restaurants) {
    usageByRestaurant[r.id] = { ordersCount: 0, tablesCount: 0 };
  }
  for (const row of (ordersRes.data as Array<{ restaurant_id: string }> | null) ?? []) {
    if (usageByRestaurant[row.restaurant_id]) {
      usageByRestaurant[row.restaurant_id].ordersCount += 1;
    }
  }
  for (const row of (tablesRes.data as Array<{ restaurant_id: string }> | null) ?? []) {
    if (usageByRestaurant[row.restaurant_id]) {
      usageByRestaurant[row.restaurant_id].tablesCount += 1;
    }
  }

  const initialBroadcastMessage = broadcastRes.error ? '' : (broadcastRes.data?.value ?? '');

  return (
    <SuperAdminDashboardClient
      adminEmail={ctx.userEmail}
      initialRestaurants={restaurants}
      initialSubscriptions={subscriptions}
      initialUsageByRestaurant={usageByRestaurant}
      initialBroadcastMessage={initialBroadcastMessage}
    />
  );
}
