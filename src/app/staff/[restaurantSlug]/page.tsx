import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { StaffPortalClient } from '@/components/staff/StaffPortalClient';
import type { Restaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function StaffPortalPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string }>;
}) {
  const { restaurantSlug } = await params;
  const supabase = createAdminClient();

  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, name, slug, brand_primary_color, brand_accent_color, logo_url')
    .eq('slug', restaurantSlug)
    .maybeSingle<
      Pick<
        Restaurant,
        'id' | 'name' | 'slug' | 'brand_primary_color' | 'brand_accent_color' | 'logo_url'
      >
    >();

  if (!restaurant) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(getStaffCookieName(restaurant.slug))?.value;
  const initialAuthenticated = verifyStaffSession(token, restaurant.id);

  return (
    <StaffPortalClient
      restaurant={restaurant}
      initialAuthenticated={initialAuthenticated}
    />
  );
}
