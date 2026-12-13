import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  BOOKING_SOURCE_META,
  computeBookingDeposit,
  computeSlotAvailability,
  DEFAULT_BOOKING_TIME_SLOTS,
  getRestaurantPacingConfig,
  getTodayIsoDate,
  normalizeBookingSource,
  type RestaurantPacingConfig,
  type SlotAvailabilityItem,
} from '@/lib/bookings';
import { sendSlotOpenedAlertEmail } from '@/lib/emailService';
import { env } from '@/lib/env';
import type {
  Database,
  Restaurant,
  SlotAlert,
  VenueTable,
} from '@/types/database';

export {
  BOOKING_SOURCE_META,
  computeBookingDeposit,
  computeSlotAvailability,
  DEFAULT_BOOKING_TIME_SLOTS,
  getRestaurantPacingConfig,
  normalizeBookingSource,
  type RestaurantPacingConfig,
  type SlotAvailabilityItem,
};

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
