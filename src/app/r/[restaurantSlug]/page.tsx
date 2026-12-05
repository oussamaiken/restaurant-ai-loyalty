import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { RestaurantExperienceClient } from '@/components/customer/RestaurantExperienceClient';
import type { MenuItem, PublicRestaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function RestaurantEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ restaurantSlug: string }>;
  searchParams: Promise<{ table?: string; ref?: string }>;
}) {
  const { restaurantSlug } = await params;
  const query = await searchParams;
  const supabase = createAdminClient();

  const { data: restaurant } = await supabase
    .from('public_restaurants')
    .select('*')
    .eq('slug', restaurantSlug)
    .maybeSingle<PublicRestaurant>();

  if (!restaurant) {
    notFound();
  }

  const { data: menuItems } = await supabase
    .from('menu_items')
    .select('*')
    .eq('restaurant_id', restaurant.id)
    .eq('is_available', true)
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  return (
    <RestaurantExperienceClient
      restaurant={restaurant}
      menuItems={(menuItems as MenuItem[]) ?? []}
      tableNumber={query.table?.trim() || null}
      referralCode={query.ref?.trim().toUpperCase() || null}
    />
  );
}
