import 'server-only';

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { ACTIVE_BRANCH_COOKIE } from '@/lib/admin-auth';
import { env } from '@/lib/env';
import { parseUuidParam } from '@/lib/sqlSafe';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { Restaurant, Subscription } from '@/types/database';

export type AppRole = 'owner' | 'manager' | 'staff';

export class RoleAuthorizationError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = 'RoleAuthorizationError';
    this.status = status;
  }

  toResponse(): NextResponse {
    return NextResponse.json({ error: this.message }, { status: this.status });
  }
}

export interface RoleGuardContext {
  userId: string;
  userEmail: string;
  role: AppRole;
  restaurant: Restaurant;
  restaurantId: string;
}

/**
 * Verifies the Supabase session server-side, resolves the target restaurant,
 * queries the user's authoritative role in Supabase (never trusting client-supplied
 * role/isAdmin flags), and throws RoleAuthorizationError (401/403) if unauthorized.
 */
export async function requireRole(
  req: NextRequest | Request | null,
  restaurantId: string | null | undefined,
  allowedRoles: readonly AppRole[]
): Promise<RoleGuardContext> {
  void req;

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new RoleAuthorizationError(401, 'Unauthorized');
  }

  const userEmail = (user.email || '').toLowerCase();
  const admin = createAdminClient();
  const cookieStore = await cookies();

  const explicitId = parseUuidParam(restaurantId);
  const cookieBranchId = parseUuidParam(cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value);
  let targetRestaurant: Restaurant | null = null;

  if (explicitId) {
    const { data } = await admin
      .from('restaurants')
      .select('*')
      .eq('id', explicitId)
      .maybeSingle<Restaurant>();
    targetRestaurant = data ?? null;
  } else {
    const { data: ownedRestaurants } = await admin
      .from('restaurants')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true })
      .returns<Restaurant[]>();

    const sortedOwned = [...(ownedRestaurants ?? [])].sort((a, b) => {
      const aPrim = a.is_primary ? 1 : 0;
      const bPrim = b.is_primary ? 1 : 0;
      if (aPrim !== bPrim) return bPrim - aPrim;
      return a.created_at.localeCompare(b.created_at);
    });

    const cookieMatch = cookieBranchId
      ? sortedOwned.find((r) => r.id === cookieBranchId) ?? null
      : null;

    if (cookieMatch) {
      targetRestaurant = cookieMatch;
    } else if (sortedOwned.length > 0) {
      targetRestaurant = sortedOwned[0];
    } else if (cookieBranchId) {
      const { data } = await admin
        .from('restaurants')
        .select('*')
        .eq('id', cookieBranchId)
        .maybeSingle<Restaurant>();
      targetRestaurant = data ?? null;
    }
  }

  if (!targetRestaurant) {
    throw new RoleAuthorizationError(403, 'Forbidden: no accessible restaurant found for user');
  }

  // Determine authoritative role purely from Supabase / server credentials
  let resolvedRole: AppRole | null = null;

  if (targetRestaurant.owner_id === user.id) {
    resolvedRole = 'owner';
  } else {
    const appMetaSuperAdmin =
      typeof user.app_metadata?.role === 'string' && user.app_metadata.role === 'super_admin';
    const envSuperAdmin =
      userEmail.length > 0 && env.superAdminEmails().includes(userEmail);

    let dbSuperAdmin = false;
    if (!appMetaSuperAdmin && !envSuperAdmin) {
      const { data: sub } = await admin
        .from('subscriptions')
        .select('is_super_admin')
        .eq('user_id', user.id)
        .maybeSingle<Pick<Subscription, 'is_super_admin'>>();
      dbSuperAdmin = Boolean(sub?.is_super_admin);
    }

    if (appMetaSuperAdmin || envSuperAdmin || dbSuperAdmin) {
      resolvedRole = 'owner';
    }
  }

  if (!resolvedRole || !allowedRoles.includes(resolvedRole)) {
    throw new RoleAuthorizationError(403, 'Forbidden: insufficient role permissions');
  }

  return {
    userId: user.id,
    userEmail: user.email || '',
    role: resolvedRole,
    restaurant: targetRestaurant,
    restaurantId: targetRestaurant.id,
  };
}

/**
 * Route-friendly wrapper around `requireRole` returning HTTP 401/403 responses on denial.
 */
export async function authorizeRole(
  req: NextRequest | Request | null,
  restaurantId: string | null | undefined,
  allowedRoles: readonly AppRole[]
): Promise<RoleGuardContext | { error: NextResponse }> {
  try {
    return await requireRole(req, restaurantId, allowedRoles);
  } catch (err) {
    if (err instanceof RoleAuthorizationError) {
      return { error: err.toResponse() };
    }
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
}
