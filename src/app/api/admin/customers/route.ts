import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';

const idSchema = z.string().uuid('Invalid customer id');

export async function DELETE(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const rawId = request.nextUrl.searchParams.get('id')?.trim() || '';
  const parsed = idSchema.safeParse(rawId);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid customer id' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('customers')
    .delete()
    .eq('id', parsed.data)
    .eq('restaurant_id', ctx.restaurant.id);

  if (error) {
    console.error('[API /admin/customers DELETE] Supabase error:', error);
    return NextResponse.json({ error: 'Failed to delete customer' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: parsed.data });
}
