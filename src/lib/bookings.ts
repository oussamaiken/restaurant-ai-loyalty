import { randomBytes } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeBusinessCategory } from '@/lib/industryPresets';
import type {
  Booking,
  BookingStatus,
  Database,
  PublicRestaurant,
  Restaurant,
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
  depositEnabled: boolean;
  depositMinGuests: number;
  depositAmount: number;
  depositPerGuest: boolean;
  depositCutoffHours: number;
}

export function getRestaurantPacingConfig(
  restaurant?: Partial<Pick<
    Restaurant | PublicRestaurant,
    | 'booking_max_guests_per_slot'
    | 'booking_min_party_size'
    | 'booking_max_party_size'
    | 'booking_auto_assign_table'
    | 'booking_deposit_enabled'
    | 'booking_deposit_min_guests'
    | 'booking_deposit_amount'
    | 'booking_deposit_per_guest'
    | 'booking_deposit_cutoff_hours'
  >> | null
): RestaurantPacingConfig {
  const maxGuests = Number(restaurant?.booking_max_guests_per_slot);
  const minParty = Number(restaurant?.booking_min_party_size);
  const maxParty = Number(restaurant?.booking_max_party_size);
  const depMinGuests = Number(restaurant?.booking_deposit_min_guests);
  const depAmount = Number(restaurant?.booking_deposit_amount);
  const depCutoff = Number(restaurant?.booking_deposit_cutoff_hours);

  return {
    maxGuestsPerSlot: Number.isFinite(maxGuests) && maxGuests > 0 ? maxGuests : 24,
    minPartySize: Number.isFinite(minParty) && minParty >= 1 ? minParty : 1,
    maxPartySize: Number.isFinite(maxParty) && maxParty >= 1 ? maxParty : 12,
    autoAssignTable: restaurant?.booking_auto_assign_table !== false,
    depositEnabled: Boolean(restaurant?.booking_deposit_enabled),
    depositMinGuests: Number.isFinite(depMinGuests) && depMinGuests >= 1 ? depMinGuests : 4,
    depositAmount: Number.isFinite(depAmount) && depAmount >= 0 ? depAmount : 0,
    depositPerGuest:
      restaurant?.booking_deposit_per_guest === undefined
        ? true
        : Boolean(restaurant.booking_deposit_per_guest),
    depositCutoffHours: Number.isFinite(depCutoff) && depCutoff >= 0 ? depCutoff : 24,
  };
}

export function computeBookingDeposit(
  pacing: RestaurantPacingConfig,
  partySize: number
): { depositRequired: boolean; depositAmount: number } {
  if (!pacing.depositEnabled || pacing.depositAmount <= 0) {
    return { depositRequired: false, depositAmount: 0 };
  }
  if (partySize < pacing.depositMinGuests) {
    return { depositRequired: false, depositAmount: 0 };
  }
  const total = pacing.depositPerGuest
    ? Math.round(pacing.depositAmount * partySize * 100) / 100
    : Math.round(pacing.depositAmount * 100) / 100;
  return {
    depositRequired: total > 0,
    depositAmount: total,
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

export function generateBookingRefCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(4);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `VL-${suffix}`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIsoDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatBookingShortDate(dateIso: string): string {
  const parsed = new Date(`${dateIso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return SHORT_DATE_FMT.format(parsed);
}

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-[#F59E0B]/15 text-[#92400E] border border-[#F59E0B]/40',
    dotClass: 'bg-[#F59E0B]',
  },
  checked_in: {
    label: 'Checked-In',
    badgeClass: 'bg-[#EA580C] text-white border border-[#EA580C]',
    dotClass: 'bg-white',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-stone-200 text-stone-700 border border-stone-300',
    dotClass: 'bg-stone-500',
  },
  no_show: {
    label: 'No-Show',
    badgeClass: 'bg-red-100 text-red-700 border border-red-200',
    dotClass: 'bg-red-600',
  },
};

export function getSampleBookingsForCategory(
  restaurantId: string,
  businessCategory?: string | null
): Booking[] {
  const cat = normalizeBusinessCategory(businessCategory);
  const today = getTodayIsoDate();
  const tomorrow = addDaysIsoDate(1);
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'sample-booking-1',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-842K',
      guest_name: 'Elena Rostova',
      guest_phone: '+36 30 412 8891',
      guest_email: 'elena.rostova@example.com',
      booking_date: today,
      time_slot: '18:30',
      party_size: 4,
      service_or_table: cat === 'cafe' ? 'P2 · Outdoor Terrace' : 'T2 · Outdoor Terrace',
      notes: 'Birthday dinner · Food Allergy: Nuts',
      is_vip: true,
      status: 'confirmed',
      checked_in_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'sample-booking-2',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-519M',
      guest_name: 'Marco Bellini',
      guest_phone: '+36 20 918 3340',
      guest_email: 'marco.b@example.com',
      booking_date: today,
      time_slot: '19:00',
      party_size: 2,
      service_or_table: 'B2 · Window Booth',
      notes: 'Spin-the-Wheel winner (15% Off)',
      is_vip: true,
      status: 'checked_in',
      checked_in_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'sample-booking-3',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-307P',
      guest_name: 'Zsofia Nagy',
      guest_phone: '+36 70 554 1029',
      guest_email: 'zsofia.nagy@example.com',
      booking_date: today,
      time_slot: '19:30',
      party_size: 6,
      service_or_table: cat === 'cafe' ? 'C5 · Main Dining Room' : 'T3 · Main Dining Room',
      notes: 'Anniversary table · Gluten-free guest + Baby High Chair',
      is_vip: false,
      status: 'confirmed',
      checked_in_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'sample-booking-4',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-194R',
      guest_name: 'David Kovács',
      guest_phone: '+36 30 778 9210',
      guest_email: 'dkovacs@example.com',
      booking_date: today,
      time_slot: '17:00',
      party_size: 3,
      service_or_table: cat === 'cafe' ? 'C3 · Main Dining Room' : 'T1 · Main Dining Room',
      notes: 'Redeemed Free Dessert reward',
      is_vip: true,
      status: 'completed',
      checked_in_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'sample-booking-5',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-663W',
      guest_name: 'Lukas Weber',
      guest_phone: '+36 20 331 0477',
      guest_email: 'lukas.w@example.com',
      booking_date: tomorrow,
      time_slot: '20:00',
      party_size: 4,
      service_or_table: 'VIP-1 · Private Dining',
      notes: 'Dairy-free menu request',
      is_vip: false,
      status: 'confirmed',
      checked_in_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'sample-booking-6',
      restaurant_id: restaurantId,
      customer_id: null,
      reference_code: 'VL-028T',
      guest_name: 'Hanna Horváth',
      guest_phone: '+36 70 882 1190',
      guest_email: 'hanna.h@example.com',
      booking_date: today,
      time_slot: '16:15',
      party_size: 2,
      service_or_table: 'B1 · Window Booth',
      notes: 'Running 20+ min late',
      is_vip: false,
      status: 'no_show',
      checked_in_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
}

export async function fetchRestaurantBookings(
  admin: SupabaseClient<Database>,
  restaurantId: string
): Promise<{ bookings: Booking[]; tableAvailable: boolean }> {
  const { data, error } = await admin
    .from('bookings')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('booking_date', { ascending: true })
    .order('time_slot', { ascending: true });

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.includes('bookings')) {
      return { bookings: [], tableAvailable: false };
    }
    console.error('[Bookings] Failed to query bookings:', error);
    return { bookings: [], tableAvailable: true };
  }

  return {
    bookings: (data as Booking[]) ?? [],
    tableAvailable: true,
  };
}

export async function fetchRestaurantVenueTables(
  admin: SupabaseClient<Database>,
  restaurantId: string
): Promise<{ tables: VenueTable[]; floorTableAvailable: boolean }> {
  const { data, error } = await admin
    .from('venue_tables')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('zone', { ascending: true })
    .order('label', { ascending: true });

  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.includes('venue_tables')) {
      return { tables: [], floorTableAvailable: false };
    }
    console.error('[FloorPlan] Failed to query venue_tables:', error);
    return { tables: [], floorTableAvailable: true };
  }

  return {
    tables: ((data as VenueTable[]) ?? []).map((t) => ({
      ...t,
      x_pct: Number(t.x_pct),
      y_pct: Number(t.y_pct),
    })),
    floorTableAvailable: true,
  };
}
