import { cookies } from 'next/headers';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { fetchRestaurantSlotAlerts } from '@/lib/booking-engine';
import { fetchRestaurantBookings, fetchRestaurantVenueTables } from '@/lib/bookings';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import { StaffBookingsClient } from '@/components/staff/StaffBookingsClient';
import type { Booking, PaymentTiming, Restaurant, SlotAlert, VenueTable } from '@/types/database';

export const dynamic = 'force-dynamic';

type StaffBookingRestaurant = Pick<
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

export default async function StaffBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const { slug: rawSlug } = await searchParams;
  const requestedSlug = rawSlug?.trim() || '';
  const admin = createAdminClient();
  const cookieStore = await cookies();

  let restaurant: Restaurant | null = null;

  if (requestedSlug) {
    const { data } = await admin
      .from('restaurants')
      .select('*')
      .eq('slug', requestedSlug)
      .maybeSingle();
    restaurant = (data as Restaurant | null) ?? null;
  }

  if (!restaurant) {
    const ownerCtx = await getAuthenticatedOwnerContext();
    if (ownerCtx?.restaurant) {
      restaurant = ownerCtx.restaurant;
    }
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
  let initialBookings: Booking[] = [];
  let initialTableAvailable = true;
  let initialVenueTables: VenueTable[] = [];
  let initialFloorTableAvailable = true;
  let initialSlotAlerts: SlotAlert[] = [];

  if (restaurant) {
    const token = cookieStore.get(getStaffCookieName(restaurant.slug))?.value;
    initialAuthenticated = verifyStaffSession(token, restaurant.id);

    if (initialAuthenticated) {
      const [bookingsRes, floorRes, alertsRes] = await Promise.all([
        fetchRestaurantBookings(admin, restaurant.id),
        fetchRestaurantVenueTables(admin, restaurant.id),
        fetchRestaurantSlotAlerts(admin, restaurant.id),
      ]);
      initialBookings = bookingsRes.bookings;
      initialTableAvailable = bookingsRes.tableAvailable;
      initialVenueTables = floorRes.tables;
      initialFloorTableAvailable = floorRes.floorTableAvailable;
      initialSlotAlerts = alertsRes.alerts;
    }
  }

  const safeRestaurant: StaffBookingRestaurant | null = restaurant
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
    <StaffBookingsClient
      initialRestaurant={safeRestaurant}
      initialAuthenticated={initialAuthenticated}
      initialBookings={initialBookings}
      initialTableAvailable={initialTableAvailable}
      initialVenueTables={initialVenueTables}
      initialFloorTableAvailable={initialFloorTableAvailable}
      initialSlotAlerts={initialSlotAlerts}
    />
  );
}
