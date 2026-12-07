import { randomBytes } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeBusinessCategory } from '@/lib/industryPresets';
import type { Booking, BookingStatus, Database, VenueTable } from '@/types/database';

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

  const isServiceChair = cat === 'barber' || cat === 'salon' || cat === 'gym' || cat === 'clothing';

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
      party_size: isServiceChair ? 1 : 4,
      service_or_table:
        cat === 'barber'
          ? 'Skin Fade + Beard Sculpt'
          : cat === 'salon'
            ? 'Hydra-Barrier Calm Facial'
            : cat === 'gym'
              ? '1-on-1 PT Session'
              : cat === 'clothing'
                ? 'Private Styling Slot'
                : 'Table 4 · Terrace',
      notes: cat === 'restaurant' || cat === 'cafe' ? 'Birthday dinner · Allergy: Nuts' : 'Prefers quiet corner chair',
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
      party_size: isServiceChair ? 1 : 2,
      service_or_table:
        cat === 'barber'
          ? 'Haircut + Hot Towel'
          : cat === 'salon'
            ? 'Signature Gloss & Blowout'
            : cat === 'gym'
              ? 'HIIT + Recovery Lounge'
              : cat === 'clothing'
                ? 'VIP Fitting Suite'
                : 'Table 2 · Window',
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
      party_size: isServiceChair ? 2 : 6,
      service_or_table:
        cat === 'barber'
          ? 'Cut & Shave Duo'
          : cat === 'salon'
            ? 'Scalp Massage + Trim'
            : cat === 'gym'
              ? 'Buddy Day Pass'
              : cat === 'clothing'
                ? 'Express Hemming Pickup'
                : 'Table 8 · Patio Booth',
      notes: cat === 'restaurant' || cat === 'cafe' ? 'Anniversary table · Gluten-free guest' : 'First-time VisitLoop guest',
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
      party_size: isServiceChair ? 1 : 3,
      service_or_table:
        cat === 'barber'
          ? 'Classic Scissor Cut'
          : cat === 'salon'
            ? 'Express Brow Tint'
            : 'Table 5 · Main Room',
      notes: 'Redeemed Welcome Gift',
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
      party_size: isServiceChair ? 1 : 4,
      service_or_table:
        cat === 'barber'
          ? 'Haircut + Beard'
          : cat === 'salon'
            ? 'Full Balayage Consult'
            : 'Table 1 · Corner',
      notes: cat === 'restaurant' || cat === 'cafe' ? 'Dairy-free menu request' : 'Requested late slot reminder',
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
      party_size: isServiceChair ? 1 : 2,
      service_or_table: isServiceChair ? 'Chair 2' : 'Table 3',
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
