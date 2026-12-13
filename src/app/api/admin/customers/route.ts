import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { authorizeRole } from '@/lib/authGuard';

const deleteCustomerQuerySchema = z
  .object({
    id: z.string().trim().uuid('Invalid customer id'),
  })
  .strict();

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsed = deleteCustomerQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid customer id' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('customers')
    .delete()
    .eq('id', parsed.data.id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    console.error('[API /admin/customers DELETE] Supabase error:', error);
    return NextResponse.json({ error: 'Failed to delete customer' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: parsed.data.id });
}
