import 'server-only';

import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import type { Restaurant, Subscription } from '@/types/database';

export const ACTIVE_BRANCH_COOKIE = 'ourtablo_active_branch_id';

export interface AuthenticatedOwnerContext {
  userId: string;
  userEmail: string;
  restaurant: Restaurant | null;
  restaurants: Restaurant[];
  restaurantCount: number;
  subscription: Subscription | null;
  isSuperAdmin: boolean;
  hasActiveAccess: boolean;
  canCreateRestaurant: boolean;
}

export async function getAuthenticatedOwnerContext(): Promise<AuthenticatedOwnerContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const userEmail = user.email || '';
  const admin = createAdminClient();
  const cookieStore = await cookies();
  const requestedBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value?.trim() || '';

  const [{ data: restaurants }, subscriptionRes] = await Promise.all([
    admin
      .from('restaurants')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true })
      .returns<Restaurant[]>(),
    admin
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle<Subscription>(),
  ]);

  const ownedRestaurants = [...(restaurants ?? [])].sort((a, b) => {
    const aPrim = a.is_primary ? 1 : 0;
    const bPrim = b.is_primary ? 1 : 0;
    if (aPrim !== bPrim) return bPrim - aPrim;
    return a.created_at.localeCompare(b.created_at);
  });

  // Handle pre-migration state cleanly if subscriptions table isn't created yet
  const subscriptionTableMissing =
    subscriptionRes.error?.code === '42P01' || subscriptionRes.error?.code === 'PGRST205';
  const subscription = subscriptionTableMissing ? null : (subscriptionRes.data ?? null);

  const appMetaSuperAdmin =
    typeof user.app_metadata?.role === 'string' && user.app_metadata.role === 'super_admin';
  const envSuperAdmin =
    userEmail.length > 0 && env.superAdminEmails().includes(userEmail.toLowerCase());
  const isSuperAdmin = Boolean(
    appMetaSuperAdmin || envSuperAdmin || subscription?.is_super_admin
  );

  let matchedBranch = requestedBranchId
    ? ownedRestaurants.find((r) => r.id === requestedBranchId) ?? null
    : null;
  if (!matchedBranch && isSuperAdmin && requestedBranchId) {
    const { data: superTarget } = await admin
      .from('restaurants')
      .select('*')
      .eq('id', requestedBranchId)
      .maybeSingle<Restaurant>();
    if (superTarget) {
      matchedBranch = superTarget;
    }
  }
  const restaurant = matchedBranch ?? ownedRestaurants[0] ?? null;
  const restaurantCount = ownedRestaurants.length;

  const hasPaidSubscription =
    subscription?.status === 'active' || subscription?.status === 'trialing';

  // Existing seed / grandfathered restaurant owners keep full admin access without interruption
  const isGrandfatheredSeedOwner = restaurant !== null;

  const hasActiveAccess = isSuperAdmin || hasPaidSubscription || isGrandfatheredSeedOwner;
  const canCreateRestaurant = isSuperAdmin || hasActiveAccess;

  return {
    userId: user.id,
    userEmail,
    restaurant,
    restaurants: ownedRestaurants,
    restaurantCount,
    subscription,
    isSuperAdmin,
    hasActiveAccess,
    canCreateRestaurant,
  };
}
