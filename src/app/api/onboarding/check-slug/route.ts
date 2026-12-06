import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';

export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawSlug = request.nextUrl.searchParams.get('slug') || '';
  const normalizedSlug = rawSlug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  if (normalizedSlug.length < 2) {
    return NextResponse.json({
      normalizedSlug,
      available: false,
      reason: 'Slug must be at least 2 characters.',
    });
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('restaurants')
    .select('id, owner_id')
    .eq('slug', normalizedSlug)
    .maybeSingle<{ id: string; owner_id: string }>();

  const available = !existing || existing.owner_id === ctx.userId;

  return NextResponse.json({
    normalizedSlug,
    available,
    reason: available ? null : 'This URL slug is already claimed by another restaurant.',
  });
}
