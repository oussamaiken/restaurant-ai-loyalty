import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import { RestaurantExperienceClient } from '@/components/customer/RestaurantExperienceClient';
import { VenueLanguageScope } from '@/lib/i18n';
import type { MenuItem, PublicRestaurant, WheelPrize } from '@/types/database';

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

  const [{ data: menuItems }, allPrizes] = await Promise.all([
    supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('is_available', true)
      .order('category', { ascending: true })
      .order('name', { ascending: true }),
    restaurant.gamification_enabled
      ? ensureDefaultWheelPrizes(supabase, restaurant.id)
      : Promise.resolve([] as WheelPrize[]),
  ]);

  const activeWheelPrizes = allPrizes.filter((p) => p.is_active);

  return (
    <VenueLanguageScope defaultLanguage={restaurant.default_language}>
      <RestaurantExperienceClient
        restaurant={restaurant}
        menuItems={(menuItems as MenuItem[]) ?? []}
        wheelPrizes={activeWheelPrizes}
        tableNumber={query.table?.trim() || null}
        referralCode={query.ref?.trim().toUpperCase() || null}
      />
    </VenueLanguageScope>
  );
}
