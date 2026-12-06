import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getRestaurantAnalytics } from '@/lib/analytics';

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'No restaurant found' }, { status: 404 });
  }

  const admin = createAdminClient();
  const data = await getRestaurantAnalytics(admin, ctx.restaurant.id);
  return NextResponse.json(data);
}
