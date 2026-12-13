import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { authorizeRole } from '@/lib/authGuard';
import { getRestaurantAnalytics } from '@/lib/analytics';

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const data = await getRestaurantAnalytics(admin, guard.restaurantId);
  return NextResponse.json(data);
}
