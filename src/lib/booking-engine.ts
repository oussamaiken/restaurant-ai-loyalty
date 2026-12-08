import type { SupabaseClient } from '@supabase/supabase-js';
import { getTodayIsoDate } from '@/lib/bookings';
import { sendSlotOpenedAlertEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import type {
  Booking,
  Database,
  PublicRestaurant,
  Restaurant,
  SlotAlert,
  VenueTable,
} from '@/types/database';

export const DEFAULT_BOOKING_TIME_SLOTS = [
  '12:00',
  '13:30',
  '17:30',
  '18:30',
  '19:30',
  '20:30',
  '21:15',
] as const;

export interface RestaurantPacingConfig {
  maxGuestsPerSlot: number;
  minPartySize: number;
  maxPartySize: number;
  autoAssignTable: boolean;
}

export function getRestaurantPacingConfig(
  restaurant?: Partial<Pick<
    Restaurant | PublicRestaurant,
    | 'booking_max_guests_per_slot'
    | 'booking_min_party_size'
    | 'booking_max_party_size'
    | 'booking_auto_assign_table'
  >> | null
): RestaurantPacingConfig {
  const maxGuests = Number(restaurant?.booking_max_guests_per_slot);
  const minParty = Number(restaurant?.booking_min_party_size);
  const maxParty = Number(restaurant?.booking_max_party_size);

  return {
    maxGuestsPerSlot: Number.isFinite(maxGuests) && maxGuests > 0 ? maxGuests : 24,
    minPartySize: Number.isFinite(minParty) && minParty >= 1 ? minParty : 1,
    maxPartySize: Number.isFinite(maxParty) && maxParty >= 1 ? maxParty : 12,
    autoAssignTable: restaurant?.booking_auto_assign_table !== false,
  };
}

export const BOOKING_SOURCE_META: Record<string, { label: string; badgeClass: string }> = {
  'google-maps': {
    label: 'Google Maps',
    badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
  instagram: {
    label: 'Instagram',
    badgeClass: 'bg-pink-50 text-pink-700 border border-pink-200',
  },
  website: {
    label: 'Website',
    badgeClass: 'bg-stone-100 text-stone-800 border border-stone-300',
  },
  qr: {
    label: 'QR Stand',
    badgeClass: 'bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/30',
  },
  ads: {
    label: 'Ad Campaign',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  'slot-alert': {
    label: 'Notify Me Alert',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  'walk-in': {
    label: 'Walk-In',
    badgeClass: 'bg-stone-800 text-white border border-stone-900',
  },
  direct: {
    label: 'Direct Link',
    badgeClass: 'bg-stone-100 text-stone-600 border border-stone-200',
  },
};

export function normalizeBookingSource(raw?: string | null): string {
  const clean = (raw ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return 'direct';
  if (clean === 'gmaps' || clean === 'google' || clean === 'google_maps') return 'google-maps';
  if (clean === 'ig' || clean === 'insta') return 'instagram';
  if (clean === 'web' || clean === 'site') return 'website';
  if (clean === 'ad' || clean === 'paid' || clean === 'campaign' || clean === 'meta') return 'ads';
  return clean.slice(0, 40);
}

export interface SlotAvailabilityItem {
  timeSlot: string;
  bookedGuests: number;
  remainingSeats: number;
  isFull: boolean;
}

export function computeSlotAvailability({
  bookings,
  bookingDate,
  timeSlots = [...DEFAULT_BOOKING_TIME_SLOTS],
  maxGuestsPerSlot,
}: {
  bookings: Pick<Booking, 'booking_date' | 'time_slot' | 'party_size' | 'status'>[];
  bookingDate: string;
  timeSlots?: string[];
  maxGuestsPerSlot: number;
}): SlotAvailabilityItem[] {
  const activeDayBookings = bookings.filter(
    (b) =>
      b.booking_date === bookingDate &&
      (b.status === 'confirmed' || b.status === 'checked_in')
  );

  const slotSet = new Set(timeSlots);
  for (const b of activeDayBookings) {
    if (b.time_slot) slotSet.add(b.time_slot);
  }

  return Array.from(slotSet)
    .sort()
    .map((slot) => {
      const bookedGuests = activeDayBookings
        .filter((b) => b.time_slot === slot)
        .reduce((sum, b) => sum + (Number(b.party_size) || 1), 0);
      const remainingSeats = Math.max(0, maxGuestsPerSlot - bookedGuests);
      return {
        timeSlot: slot,
        bookedGuests,
        remainingSeats,
        isFull: remainingSeats <= 0,
      };
    });
}

export async function findSmallestAvailableTableForBooking({
  admin,
  restaurantId,
  bookingDate,
  timeSlot,
  partySize,
}: {
  admin: SupabaseClient<Database>;
  restaurantId: string;
  bookingDate: string;
  timeSlot: string;
  partySize: number;
}): Promise<VenueTable | null> {
  const [{ data: tables, error: tableErr }, { data: slotBookings }] = await Promise.all([
    admin
      .from('venue_tables')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .gte('capacity', partySize)
      .order('capacity', { ascending: true }),
    admin
      .from('bookings')
      .select('id, service_or_table')
      .eq('restaurant_id', restaurantId)
      .eq('booking_date', bookingDate)
      .eq('time_slot', timeSlot)
      .in('status', ['confirmed', 'checked_in']),
  ]);

  if (tableErr || !tables || tables.length === 0) {
    return null;
  }

  const today = getTodayIsoDate();
  const occupiedLabels = new Set(
    ((slotBookings as { id: string; service_or_table: string }[] | null) ?? [])
      .map((b) => b.service_or_table?.trim().toLowerCase())
      .filter(Boolean)
  );
  const occupiedBookingIds = new Set(
    ((slotBookings as { id: string }[] | null) ?? []).map((b) => b.id)
  );

  const candidate = (tables as VenueTable[]).find((t) => {
    if (occupiedLabels.has(t.label.trim().toLowerCase())) return false;
    if (t.booking_id && occupiedBookingIds.has(t.booking_id)) return false;
    if (bookingDate === today && t.status === 'occupied') return false;
    return true;
  });

  if (!candidate) return null;
  return {
    ...candidate,
    x_pct: Number(candidate.x_pct),
    y_pct: Number(candidate.y_pct),
  };
}

export async function releaseTableForBooking({
  admin,
  restaurantId,
  bookingId,
}: {
  admin: SupabaseClient<Database>;
  restaurantId: string;
  bookingId: string;
}) {
  await admin
    .from('venue_tables')
    .update({
      status: 'available',
      active_guest_name: null,
      booking_id: null,
      reserved_time: null,
      updated_at: new Date().toISOString(),
    })
    .eq('restaurant_id', restaurantId)
    .eq('booking_id', bookingId);
}

export async function triggerSlotAlertsForFreedSlot({
  admin,
  restaurant,
  bookingDate,
  timeSlot,
  baseUrl,
}: {
  admin: SupabaseClient<Database>;
  restaurant: Pick<Restaurant, 'id' | 'name' | 'slug' | 'owner_email'>;
  bookingDate: string;
  timeSlot: string;
  baseUrl?: string;
}): Promise<{ notifiedCount: number }> {
  const { data: waitingAlerts, error } = await admin
    .from('slot_alerts')
    .select('*')
    .eq('restaurant_id', restaurant.id)
    .eq('booking_date', bookingDate)
    .eq('time_slot', timeSlot)
    .eq('status', 'waiting')
    .order('created_at', { ascending: true });

  if (error || !waitingAlerts || waitingAlerts.length === 0) {
    return { notifiedCount: 0 };
  }

  const origin = (baseUrl || env.appUrl() || 'https://madamemonsieurbp.com').replace(/\/+$/, '');
  const nowIso = new Date().toISOString();
  let notifiedCount = 0;

  for (const alert of waitingAlerts as SlotAlert[]) {
    const claimUrl = `${origin}/book/${restaurant.slug}?date=${encodeURIComponent(
      alert.booking_date
    )}&time=${encodeURIComponent(alert.time_slot)}&party=${alert.party_size}&src=slot-alert`;

    await sendSlotOpenedAlertEmail({
      restaurant,
      alert,
      claimUrl,
      reason: 'slot_opened',
    });

    await admin
      .from('slot_alerts')
      .update({
        status: 'notified',
        notified_at: nowIso,
      })
      .eq('id', alert.id);

    notifiedCount++;
  }

  return { notifiedCount };
}

export async function fetchRestaurantSlotAlerts(
  admin: SupabaseClient<Database>,
  restaurantId: string
): Promise<{ alerts: SlotAlert[]; alertsTableAvailable: boolean }> {
  const { data, error } = await admin
    .from('slot_alerts')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('booking_date', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.includes('slot_alerts')) {
      return { alerts: [], alertsTableAvailable: false };
    }
    console.error('[SlotAlerts] Failed to query slot_alerts:', error);
    return { alerts: [], alertsTableAvailable: true };
  }

  return {
    alerts: (data as SlotAlert[]) ?? [],
    alertsTableAvailable: true,
  };
}
