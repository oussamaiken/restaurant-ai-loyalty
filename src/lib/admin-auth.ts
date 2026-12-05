import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Restaurant } from '@/types/database';

export async function getAuthenticatedOwnerContext(): Promise<{
  userId: string;
  userEmail: string;
  restaurant: Restaurant | null;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const admin = createAdminClient();
  const { data: restaurant } = await admin
    .from('restaurants')
    .select('*')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle<Restaurant>();

  return {
    userId: user.id,
    userEmail: user.email || '',
    restaurant: restaurant ?? null,
  };
}
