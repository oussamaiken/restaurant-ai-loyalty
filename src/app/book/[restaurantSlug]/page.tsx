import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { PublicBookingClient } from '@/components/bookings/PublicBookingClient';
import type { PublicRestaurant } from '@/types/database';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ restaurantSlug: string }>;
}): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('public_restaurants')
    .select('name')
    .eq('slug', restaurantSlug)
    .maybeSingle<{ name: string }>();

  if (!restaurant) {
    return { title: 'Reservation Not Found | VisitLoop' };
  }

  return {
    title: `Book a Visit at ${restaurant.name} | VisitLoop`,
    description: `Reserve your table or appointment directly with ${restaurant.name} and receive an instant VL confirmation code.`,
  };
}

export default async function PublicRestaurantBookingPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string }>;
}) {
  const { restaurantSlug } = await params;
  const supabase = createAdminClient();

  const { data: restaurant } = await supabase
    .from('public_restaurants')
    .select('*')
    .eq('slug', restaurantSlug)
    .maybeSingle<PublicRestaurant>();

  if (!restaurant) {
    notFound();
  }

  return <PublicBookingClient restaurant={restaurant} />;
}
