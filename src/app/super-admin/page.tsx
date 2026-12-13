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
  const [restaurantsRes, subsRes] = await Promise.all([
    admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: false })
      .returns<Restaurant[]>(),
    admin.from('subscriptions').select('*').returns<Subscription[]>(),
  ]);

  const restaurants = restaurantsRes.data ?? [];
  const subscriptions = subsRes.error ? [] : (subsRes.data ?? []);

  return (
    <SuperAdminDashboardClient
      adminEmail={ctx.userEmail}
      initialRestaurants={restaurants}
      initialSubscriptions={subscriptions}
    />
  );
}
