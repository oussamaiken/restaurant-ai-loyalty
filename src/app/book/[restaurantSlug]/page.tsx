import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  computeSlotAvailability,
  DEFAULT_BOOKING_TIME_SLOTS,
  getRestaurantPacingConfig,
  normalizeBookingSource,
} from '@/lib/booking-engine';
import { getTodayIsoDate } from '@/lib/bookings';
import { createAdminClient } from '@/lib/supabase/admin';
import { PublicBookingClient } from '@/components/bookings/PublicBookingClient';
import { VenueLanguageScope } from '@/lib/i18n';
import type { Booking, PublicRestaurant } from '@/types/database';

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
    return { title: 'Reservation Not Found | OurTablo' };
  }

  return {
    title: `Book a Visit at ${restaurant.name} | OurTablo`,
    description: `Reserve your table or appointment directly with ${restaurant.name} and receive an instant VL confirmation code.`,
  };
}

export default async function PublicRestaurantBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ restaurantSlug: string }>;
  searchParams: Promise<{
    src?: string;
    date?: string;
    time?: string;
    party?: string;
    ref?: string;
  }>;
}) {
  const { restaurantSlug } = await params;
  const query = await searchParams;
  const supabase = createAdminClient();

  const { data: restaurantBase } = await supabase
    .from('public_restaurants')
    .select('*')
    .eq('slug', restaurantSlug)
    .maybeSingle<PublicRestaurant>();

  if (!restaurantBase) {
    notFound();
  }

  const { data: bgRow } = await supabase
    .from('restaurants')
    .select('reservation_bg_url')
    .eq('id', restaurantBase.id)
    .maybeSingle<{ reservation_bg_url?: string | null }>();

  const restaurant: PublicRestaurant = {
    ...restaurantBase,
    reservation_bg_url: bgRow?.reservation_bg_url ?? restaurantBase.reservation_bg_url ?? null,
  };

  const today = getTodayIsoDate();
  const initialDate =
    query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) && query.date >= today
      ? query.date
      : today;
  const pacing = getRestaurantPacingConfig(restaurant);

  const { data: initialDayBookings } = await supabase
    .from('bookings')
    .select('booking_date, time_slot, party_size, status')
    .eq('restaurant_id', restaurant.id)
    .eq('booking_date', initialDate);

  const initialSlots = computeSlotAvailability({
    bookings:
      (initialDayBookings as Pick<
        Booking,
        'booking_date' | 'time_slot' | 'party_size' | 'status'
      >[]) ?? [],
    bookingDate: initialDate,
    timeSlots: [...DEFAULT_BOOKING_TIME_SLOTS],
    maxGuestsPerSlot: pacing.maxGuestsPerSlot,
  });

  // Load existing reservation if ?ref=VL-XXXX came from confirmation/reminder email
  type ManagedBookingSummary = Pick<
    Booking,
    | 'id'
    | 'reference_code'
    | 'guest_name'
    | 'booking_date'
    | 'time_slot'
    | 'party_size'
    | 'service_or_table'
    | 'notes'
    | 'is_vip'
    | 'status'
  >;
  let initialManagedBooking: ManagedBookingSummary | null = null;

  if (query.ref?.trim()) {
    const { data: managed } = await supabase
      .from('bookings')
      .select(
        'id, reference_code, guest_name, booking_date, time_slot, party_size, service_or_table, notes, is_vip, status'
      )
      .eq('restaurant_id', restaurant.id)
      .eq('reference_code', query.ref.trim().toUpperCase())
      .maybeSingle<ManagedBookingSummary>();

    if (managed) {
      initialManagedBooking = managed;
    }
  }

  return (
    <VenueLanguageScope defaultLanguage={restaurant.default_language}>
      <PublicBookingClient
        restaurant={restaurant}
        initialSource={normalizeBookingSource(query.src)}
        initialDate={initialDate}
        initialTime={query.time?.trim() || null}
        initialPartySize={query.party ? Number(query.party) : null}
        initialPacing={pacing}
        initialSlots={initialSlots}
        initialManagedBooking={initialManagedBooking}
      />
    </VenueLanguageScope>
  );
}
