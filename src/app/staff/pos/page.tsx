import { cookies } from 'next/headers';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { fetchRestaurantBookings, fetchRestaurantVenueTables } from '@/lib/bookings';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import { StaffPosClient } from '@/components/staff/StaffPosClient';
import type { Booking, PaymentTiming, Restaurant, VenueTable } from '@/types/database';

export const dynamic = 'force-dynamic';

type StaffPosRestaurant = Pick<
  Restaurant,
  | 'id'
  | 'name'
  | 'slug'
  | 'business_category'
  | 'brand_primary_color'
  | 'brand_accent_color'
  | 'logo_url'
  | 'currency'
> & { payment_timing?: PaymentTiming };

export default async function StaffPosPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string; takeaway?: string }>;
}) {
  const { slug: rawSlug, takeaway } = await searchParams;
  const requestedSlug = rawSlug?.trim() || '';
  const initialTakeawayOpen = takeaway === '1' || takeaway === 'true';
  const admin = createAdminClient();
  const cookieStore = await cookies();
  const ownerCtx = await getAuthenticatedOwnerContext();

  let restaurant: Restaurant | null = null;

  if (requestedSlug) {
    const { data } = await admin
      .from('restaurants')
      .select('*')
      .eq('slug', requestedSlug)
      .maybeSingle();
    restaurant = (data as Restaurant | null) ?? null;
  }

  if (!restaurant && ownerCtx?.restaurant) {
    restaurant = ownerCtx.restaurant;
  }

  if (!restaurant) {
    const staffCookies = cookieStore
      .getAll()
      .filter((c) => c.name.startsWith('vl_staff_session_'));

    if (staffCookies.length > 0) {
      const slugs = staffCookies.map((c) => c.name.slice('vl_staff_session_'.length));
      const { data: candidates } = await admin
        .from('restaurants')
        .select('*')
        .in('slug', slugs);

      for (const candidate of (candidates as Restaurant[] | null) ?? []) {
        const token = cookieStore.get(getStaffCookieName(candidate.slug))?.value;
        if (verifyStaffSession(token, candidate.id)) {
          restaurant = candidate;
          break;
        }
      }
    }
  }

  if (!restaurant) {
    const { data: firstVenue } = await admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    restaurant = (firstVenue as Restaurant | null) ?? null;
  }

  let initialAuthenticated = false;
  let initialVenueTables: VenueTable[] = [];
  let initialFloorTableAvailable = true;
  let initialBookings: Booking[] = [];

  if (restaurant) {
    const token = cookieStore.get(getStaffCookieName(restaurant.slug))?.value;
    const staffAuthed = verifyStaffSession(token, restaurant.id);
    const ownerAuthed = ownerCtx?.restaurant?.id === restaurant.id;
    initialAuthenticated = staffAuthed || ownerAuthed;

    if (initialAuthenticated) {
      const [floorRes, bookingsRes] = await Promise.all([
        fetchRestaurantVenueTables(admin, restaurant.id),
        fetchRestaurantBookings(admin, restaurant.id),
      ]);
      initialVenueTables = floorRes.tables;
      initialFloorTableAvailable = floorRes.floorTableAvailable;
      initialBookings = bookingsRes.bookings;
    }
  }

  const safeRestaurant: StaffPosRestaurant | null = restaurant
    ? {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        business_category: restaurant.business_category,
        brand_primary_color: restaurant.brand_primary_color,
        brand_accent_color: restaurant.brand_accent_color,
        logo_url: restaurant.logo_url,
        currency: restaurant.currency,
        payment_timing: restaurant.payment_timing,
      }
    : null;

  return (
    <StaffPosClient
      initialRestaurant={safeRestaurant}
      initialAuthenticated={initialAuthenticated}
      initialVenueTables={initialVenueTables}
      initialFloorTableAvailable={initialFloorTableAvailable}
      initialBookings={initialBookings}
      initialTakeawayOpen={initialTakeawayOpen}
    />
  );
}
