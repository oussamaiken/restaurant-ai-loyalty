'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Mail,
  Phone,
  Plus,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { getTodayIsoDate } from '@/lib/bookings';
import { useLanguage } from '@/lib/i18n';
import type { Booking, BookingStatus, VenueTable } from '@/types/database';

const TIMELINE_START_HOUR = 11; // 11:00
const TIMELINE_END_HOUR = 23; // 23:00
const SLOT_MINUTES = 30;
const TOTAL_SLOTS = ((TIMELINE_END_HOUR - TIMELINE_START_HOUR) * 60) / SLOT_MINUTES; // 24 slots
const DEFAULT_DURATION_MINS = 90; // 1.5h = 3 slots

function buildTimeSlots(): string[] {
  const slots: string[] = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const mins = TIMELINE_START_HOUR * 60 + i * SLOT_MINUTES;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return slots;
}

const TIME_SLOTS = buildTimeSlots();

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec((timeStr || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function bookingMatchesTable(booking: Booking, table: VenueTable): boolean {
  const target = (booking.service_or_table || '').trim().toLowerCase();
  const label = table.label.trim().toLowerCase();
  if (!target || !label) return false;
  if (target === label) return true;
  if (target.startsWith(`${label} ·`) || target.startsWith(`${label} (`) || target.startsWith(`${label} -`)) {
    return true;
  }
  const tokens = target.split(/[·,|/]+/).map((s) => s.trim());
  return tokens.includes(label);
}

function isBlockingStatus(status: BookingStatus | string): boolean {
  return status !== 'cancelled' && status !== 'no_show' && status !== 'completed';
}

function getBookingCardStyle(status: BookingStatus | string, hasConflict: boolean) {
  if (hasConflict) {
    return {
      container: 'border-red-500 bg-red-500/15 text-red-950 ring-2 ring-red-500/70',
      dot: 'bg-red-500',
      badge: 'bg-red-600 text-white',
      label: 'Conflict',
    };
  }
  if (status === 'checked_in') {
    return {
      container: 'border-blue-500 bg-blue-500/15 text-blue-950 hover:bg-blue-500/25',
      dot: 'bg-blue-500',
      badge: 'bg-blue-600 text-white',
      label: 'Seated',
    };
  }
  if (status === 'confirmed') {
    return {
      container: 'border-emerald-500 bg-emerald-500/15 text-emerald-950 hover:bg-emerald-500/25',
      dot: 'bg-emerald-500',
      badge: 'bg-emerald-600 text-white',
      label: 'Confirmed',
    };
  }
  if (status === 'completed') {
    return {
      container: 'border-stone-400 bg-stone-200/70 text-stone-700 hover:bg-stone-200',
      dot: 'bg-stone-500',
      badge: 'bg-stone-600 text-white',
      label: 'Completed',
    };
  }
  if (status === 'cancelled' || status === 'no_show') {
    return {
      container: 'border-stone-300 bg-stone-100 text-stone-400 line-through opacity-60',
      dot: 'bg-stone-400',
      badge: 'bg-stone-500 text-white',
      label: status === 'no_show' ? 'No-Show' : 'Cancelled',
    };
  }
  // Pending or any non-confirmed active booking
  return {
    container: 'border-amber-500 bg-amber-500/20 text-amber-950 hover:bg-amber-500/30',
    dot: 'bg-amber-500',
    badge: 'bg-amber-500 text-white',
    label: 'Pending',
  };
}

interface PlacedBooking {
  booking: Booking;
  startMins: number;
  endMins: number;
  leftPct: number;
  widthPct: number;
  hasConflict: boolean;
}

export interface ReservationTimelineGridProps {
  restaurant: { id: string; slug: string; name: string };
  tables: VenueTable[];
  bookings: Booking[];
  selectedDate: string;
  onDateChange: (nextDate: string) => void;
  mode: 'admin' | 'staff';
  showDateHeader?: boolean;
  onBookingCreated?: (booking: Booking) => void;
  onBookingUpdated?: (booking: Booking) => void;
  onSeatGuestOnFloor?: (table: VenueTable, booking: Booking) => void;
}

export function ReservationTimelineGrid({
  restaurant,
  tables,
  bookings,
  selectedDate,
  onDateChange,
  mode,
  showDateHeader = true,
  onBookingCreated,
  onBookingUpdated,
  onSeatGuestOnFloor,
}: ReservationTimelineGridProps) {
  const { tr } = useLanguage();
  const todayIso = getTodayIsoDate();

  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 60000);
    return () => clearInterval(id);
  }, []);

  // Quick "New Reservation" modal state (prefilled from empty slot click)
  const [newBookingTarget, setNewBookingTarget] = useState<{
    table: VenueTable | null;
    timeSlot: string;
  } | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [formTimeSlot, setFormTimeSlot] = useState('19:00');
  const [formTableLabel, setFormTableLabel] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [savingNew, setSavingNew] = useState(false);
  const [modalError, setModalError] = useState('');

  // Existing booking details / quick action modal
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [updatingBooking, setUpdatingBooking] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const sortedTables = useMemo(() => {
    return [...tables].sort((a, b) => {
      if (a.zone !== b.zone) return a.zone.localeCompare(b.zone);
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    });
  }, [tables]);

  const dayBookings = useMemo(
    () => bookings.filter((b) => b.booking_date === selectedDate),
    [bookings, selectedDate]
  );

  // Build placed bookings per table row + unassigned row, detecting overlaps
  const { tablePlacements, unassignedPlacements, conflictCount } = useMemo(() => {
    const startBound = TIMELINE_START_HOUR * 60;
    const endBound = TIMELINE_END_HOUR * 60;
    const totalWindow = endBound - startBound; // 720 mins

    const placementsByTable = new Map<string, PlacedBooking[]>();
    for (const t of sortedTables) {
      placementsByTable.set(t.id, []);
    }
    const unassigned: PlacedBooking[] = [];

    const rawPlaced = dayBookings
      .map((booking): PlacedBooking | null => {
        const parsedMins = parseTimeToMinutes(booking.time_slot);
        if (parsedMins === null) return null;
        const clampedStart = Math.max(startBound, Math.min(parsedMins, endBound - SLOT_MINUTES));
        const clampedEnd = Math.min(endBound, parsedMins + DEFAULT_DURATION_MINS);
        const visibleDuration = Math.max(SLOT_MINUTES, clampedEnd - clampedStart);
        const leftPct = ((clampedStart - startBound) / totalWindow) * 100;
        const widthPct = (visibleDuration / totalWindow) * 100;

        return {
          booking,
          startMins: parsedMins,
          endMins: parsedMins + DEFAULT_DURATION_MINS,
          leftPct,
          widthPct,
          hasConflict: false,
        };
      })
      .filter((x): x is PlacedBooking => x !== null);

    for (const item of rawPlaced) {
      const matchedTable = sortedTables.find((t) => bookingMatchesTable(item.booking, t));
      if (matchedTable) {
        placementsByTable.get(matchedTable.id)!.push(item);
      } else {
        unassigned.push(item);
      }
    }

    let conflicts = 0;
    for (const list of placementsByTable.values()) {
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!isBlockingStatus(a.booking.status)) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (!isBlockingStatus(b.booking.status)) continue;
          if (a.startMins < b.endMins && b.startMins < a.endMins) {
            if (!a.hasConflict) conflicts++;
            if (!b.hasConflict) conflicts++;
            a.hasConflict = true;
            b.hasConflict = true;
          }
        }
      }
    }

    return {
      tablePlacements: placementsByTable,
      unassignedPlacements: unassigned,
      conflictCount: conflicts,
    };
  }, [dayBookings, sortedTables]);

  // Conflict checker for modal / empty slot prevention
  const conflictingBookingInModal = useMemo(() => {
    if (!newBookingTarget) return null;
    const candidateStart = parseTimeToMinutes(formTimeSlot);
    if (candidateStart === null) return null;
    const candidateEnd = candidateStart + DEFAULT_DURATION_MINS;
    const matchedTable = sortedTables.find(
      (t) => t.label.trim().toLowerCase() === formTableLabel.trim().toLowerCase()
    );
    if (!matchedTable) return null;

    const existingList = tablePlacements.get(matchedTable.id) ?? [];
    return (
      existingList.find(
        (p) =>
          isBlockingStatus(p.booking.status) &&
          candidateStart < p.endMins &&
          p.startMins < candidateEnd
      )?.booking ?? null
    );
  }, [formTableLabel, formTimeSlot, newBookingTarget, sortedTables, tablePlacements]);

  function openNewReservationModal(table: VenueTable | null, slot: string) {
    setNewBookingTarget({ table, timeSlot: slot });
    setFormTimeSlot(slot);
    setFormTableLabel(table?.label ?? '');
    setPartySize(table ? Math.min(2, Math.max(1, table.capacity)) : 2);
    setGuestName('');
    setGuestPhone('');
    setGuestEmail('');
    setFormNotes('');
    setModalError('');
  }

  async function handleCreateReservation(e: React.FormEvent) {
    e.preventDefault();
    if (!guestName.trim()) return;
    if (conflictingBookingInModal) {
      setModalError(
        tr(
          `Time conflict with ${conflictingBookingInModal.guest_name} (${conflictingBookingInModal.time_slot}) on ${formTableLabel}. Please choose another slot or table.`,
          `Időpont-ütközés: ${conflictingBookingInModal.guest_name} (${conflictingBookingInModal.time_slot}) foglalásával a(z) ${formTableLabel} asztalon.`
        )
      );
      return;
    }

    setSavingNew(true);
    setModalError('');

    const endpoint =
      mode === 'admin'
        ? '/api/admin/bookings'
        : `/api/staff/bookings?restaurantSlug=${encodeURIComponent(restaurant.slug)}`;

    try {
      const payload: Record<string, unknown> = {
        guest_name: guestName.trim(),
        guest_phone: guestPhone.trim(),
        guest_email: guestEmail.trim(),
        booking_date: selectedDate,
        time_slot: formTimeSlot,
        party_size: partySize,
        service_or_table: formTableLabel.trim(),
        notes: formNotes.trim(),
        status: 'confirmed',
      };
      if (mode === 'staff') {
        payload.restaurantSlug = restaurant.slug;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        booking?: Booking;
        error?: string;
      };
      if (!res.ok || !json.booking) {
        setModalError(
          json.error || tr('Could not save reservation.', 'Nem sikerült menteni a foglalást.')
        );
        return;
      }

      onBookingCreated?.(json.booking);
      setNewBookingTarget(null);
      setActionFeedback({
        type: 'success',
        text: tr(
          `Booked ${json.booking.guest_name} at ${json.booking.time_slot} (${json.booking.service_or_table || 'Unassigned'}).`,
          `${json.booking.guest_name} foglalása rögzítve: ${json.booking.time_slot}.`
        ),
      });
    } catch {
      setModalError(tr('Network error saving reservation.', 'Hálózati hiba a mentéskor.'));
    } finally {
      setSavingNew(false);
    }
  }

  async function handleUpdateBookingStatus(
    booking: Booking,
    nextStatus: Extract<BookingStatus, 'checked_in' | 'completed' | 'cancelled'>
  ) {
    setUpdatingBooking(true);
    setActionFeedback(null);

    const endpoint =
      mode === 'admin'
        ? '/api/admin/bookings'
        : `/api/staff/bookings?restaurantSlug=${encodeURIComponent(restaurant.slug)}`;

    try {
      const payload: Record<string, unknown> = {
        id: booking.id,
        status: nextStatus,
      };
      if (mode === 'staff') {
        payload.restaurantSlug = restaurant.slug;
      }

      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        booking?: Booking;
        error?: string;
      };
      if (!res.ok || !json.booking) {
        setActionFeedback({
          type: 'error',
          text:
            json.error ||
            tr('Could not update reservation status.', 'Nem sikerült frissíteni a foglalást.'),
        });
        return;
      }

      onBookingUpdated?.(json.booking);
      if (nextStatus === 'checked_in') {
        const matchedTable = sortedTables.find((t) => bookingMatchesTable(json.booking!, t));
        if (matchedTable) {
          onSeatGuestOnFloor?.(matchedTable, json.booking);
        }
      }
      setSelectedBooking(null);
      setActionFeedback({
        type: 'success',
        text: tr(
          `${json.booking.guest_name} updated (${nextStatus.replace('_', ' ')}).`,
          `${json.booking.guest_name} állapota frissítve.`
        ),
      });
    } catch {
      setActionFeedback({
        type: 'error',
        text: tr('Network error updating reservation.', 'Hálózati hiba a frissítéskor.'),
      });
    } finally {
      setUpdatingBooking(false);
    }
  }

  const startMinsTotal = TIMELINE_START_HOUR * 60;
  const endMinsTotal = TIMELINE_END_HOUR * 60;
  const showCurrentTimeLine =
    selectedDate === todayIso && nowMinutes >= startMinsTotal && nowMinutes <= endMinsTotal;
  const currentTimePct = ((nowMinutes - startMinsTotal) / (endMinsTotal - startMinsTotal)) * 100;

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3 rounded-3xl border border-stone-200/90 bg-white p-3.5 sm:p-4 shadow-xs">
      {/* Timeline Toolbar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-stone-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {showDateHeader && (
            <div className="inline-flex items-center gap-1 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-1">
              <button
                type="button"
                onClick={() => onDateChange(addDaysIso(selectedDate, -1))}
                className="rounded-xl p-1.5 text-stone-600 hover:bg-white hover:text-[#18181B] transition"
                aria-label={tr('Previous day', 'Előző nap')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDateChange(todayIso)}
                className={`rounded-xl px-2.5 py-1 text-xs font-black transition ${
                  selectedDate === todayIso
                    ? 'bg-[#18181B] text-white'
                    : 'text-stone-700 hover:bg-white'
                }`}
              >
                {tr('Today', 'Ma')}
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onDateChange(e.target.value)}
                className="rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onDateChange(addDaysIso(selectedDate, 1))}
                className="rounded-xl p-1.5 text-stone-600 hover:bg-white hover:text-[#18181B] transition"
                aria-label={tr('Next day', 'Következő nap')}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => openNewReservationModal(sortedTables[0] ?? null, '19:00')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-1.5 text-xs font-black text-white shadow-xs hover:bg-[#C2410C] transition"
          >
            <Plus className="h-3.5 w-3.5" />
            {tr('New Reservation', 'Új foglalás')}
          </button>
        </div>

        {/* Status Color Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            {tr('Confirmed', 'Visszaigazolt')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
            {tr('Seated', 'Asztalnál')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            {tr('Pending', 'Függőben')}
          </span>
          {conflictCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-black text-red-700">
              <AlertTriangle className="h-3 w-3" />
              {conflictCount} {tr('Conflict(s)', 'Ütközés')}
            </span>
          )}
        </div>
      </div>

      {actionFeedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            actionFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Timeline Grid */}
      <div className="relative flex-1 min-h-[360px] overflow-auto rounded-2xl border border-stone-200 bg-[#FAF8F5]">
        <div className="min-w-[1160px]">
          {/* Time Column Header */}
          <div className="sticky top-0 z-20 flex border-b border-stone-200 bg-[#18181B] text-white">
            <div className="sticky left-0 z-30 flex w-44 shrink-0 items-center justify-between border-r border-white/15 bg-[#18181B] px-3.5 py-2.5 text-[11px] font-black uppercase tracking-wider text-[#F59E0B]">
              <span>{tr('Table / Seats', 'Asztal / Fő')}</span>
              <span>{sortedTables.length}</span>
            </div>
            <div className="relative grid flex-1 grid-cols-24">
              {TIME_SLOTS.map((slot, idx) => {
                const isHour = idx % 2 === 0;
                return (
                  <div
                    key={slot}
                    className={`border-r py-2.5 text-center text-[11px] ${
                      isHour
                        ? 'border-white/20 font-black text-white'
                        : 'border-white/10 font-medium text-stone-400'
                    }`}
                  >
                    {slot}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Table Rows */}
          <div className="relative divide-y divide-stone-200/80">
            {sortedTables.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                {tr(
                  'No tables configured yet. Switch to 2D Floor Plan and add tables or load a template.',
                  'Még nincsenek asztalok beállítva. Válts 2D alaprajzra és adj hozzá asztalokat.'
                )}
              </div>
            ) : (
              sortedTables.map((table) => {
                const rowBookings = tablePlacements.get(table.id) ?? [];
                return (
                  <div
                    key={table.id}
                    className="group relative flex min-h-[60px] items-stretch bg-white hover:bg-stone-50/70 transition-colors"
                  >
                    {/* Sticky Table Label Cell */}
                    <div className="sticky left-0 z-10 flex w-44 shrink-0 items-center justify-between border-r border-stone-200 bg-white px-3.5 py-2 group-hover:bg-stone-50">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#18181B]">{table.label}</p>
                        <p className="truncate text-[10px] font-medium text-stone-400">
                          {table.zone}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-extrabold text-stone-700">
                        <Users className="h-3 w-3 text-[#EA580C]" />
                        {table.capacity}
                      </span>
                    </div>

                    {/* Interactive Slot Grid + Placed Reservation Cards */}
                    <div className="relative grid flex-1 grid-cols-24">
                      {TIME_SLOTS.map((slot, idx) => {
                        const slotMins = TIMELINE_START_HOUR * 60 + idx * SLOT_MINUTES;
                        const slotEnd = slotMins + DEFAULT_DURATION_MINS;
                        const hasOverlap = rowBookings.some(
                          (b) =>
                            isBlockingStatus(b.booking.status) &&
                            slotMins < b.endMins &&
                            b.startMins < slotEnd
                        );
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => openNewReservationModal(table, slot)}
                            title={
                              hasOverlap
                                ? `${table.label} @ ${slot} (overlaps existing reservation)`
                                : `Book ${table.label} at ${slot}`
                            }
                            className={`h-full min-h-[60px] border-r transition ${
                              idx % 2 === 0 ? 'border-stone-200/80' : 'border-stone-100'
                            } ${
                              hasOverlap
                                ? 'bg-stone-50/40 hover:bg-amber-50/70'
                                : 'hover:bg-[#EA580C]/10'
                            }`}
                          />
                        );
                      })}

                      {/* Live Red Current-Time Vertical Indicator */}
                      {showCurrentTimeLine && (
                        <div
                          aria-hidden="true"
                          style={{ left: `${currentTimePct}%` }}
                          className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.65)]"
                        />
                      )}

                      {/* Color-Coded Reservation Blocks */}
                      {rowBookings.map((placed) => {
                        const style = getBookingCardStyle(
                          placed.booking.status,
                          placed.hasConflict
                        );
                        return (
                          <button
                            key={placed.booking.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBooking(placed.booking);
                            }}
                            style={{
                              left: `calc(${placed.leftPct}% + 2px)`,
                              width: `calc(${placed.widthPct}% - 4px)`,
                            }}
                            className={`absolute top-1.5 bottom-1.5 z-10 flex flex-col justify-center overflow-hidden rounded-xl border-l-4 px-2 py-1 text-left shadow-xs transition ${style.container}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-black leading-tight">
                                {placed.booking.is_vip && (
                                  <Crown className="h-3 w-3 shrink-0 text-[#F59E0B]" />
                                )}
                                <span className="truncate">{placed.booking.guest_name}</span>
                              </span>
                              <span className="shrink-0 rounded bg-black/10 px-1 py-0.2 text-[9px] font-extrabold">
                                {placed.booking.party_size} pax
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-semibold opacity-85">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5" />
                                {placed.booking.time_slot}
                              </span>
                              {placed.hasConflict ? (
                                <span className="rounded bg-red-600 px-1 text-[9px] font-black text-white">
                                  {tr('Overlap', 'Ütközés')}
                                </span>
                              ) : (
                                <span className="truncate text-[9px] uppercase tracking-wide">
                                  {style.label}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}

            {/* Unassigned Bookings Row (bookings without a matching floor table) */}
            {unassignedPlacements.length > 0 && (
              <div className="relative flex min-h-[60px] items-stretch bg-amber-50/40">
                <div className="sticky left-0 z-10 flex w-44 shrink-0 items-center justify-between border-r border-stone-200 bg-amber-50 px-3.5 py-2">
                  <div>
                    <p className="text-xs font-black text-amber-900">
                      {tr('Unassigned', 'Nincs asztal')}
                    </p>
                    <p className="text-[10px] text-amber-700">
                      {unassignedPlacements.length} {tr('booking(s)', 'foglalás')}
                    </p>
                  </div>
                </div>
                <div className="relative grid flex-1 grid-cols-24">
                  {TIME_SLOTS.map((slot, idx) => (
                    <div
                      key={slot}
                      className={`min-h-[60px] border-r ${
                        idx % 2 === 0 ? 'border-stone-200/80' : 'border-stone-100'
                      }`}
                    />
                  ))}
                  {showCurrentTimeLine && (
                    <div
                      aria-hidden="true"
                      style={{ left: `${currentTimePct}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-red-500"
                    />
                  )}
                  {unassignedPlacements.map((placed) => {
                    const style = getBookingCardStyle(placed.booking.status, false);
                    return (
                      <button
                        key={placed.booking.id}
                        type="button"
                        onClick={() => setSelectedBooking(placed.booking)}
                        style={{
                          left: `calc(${placed.leftPct}% + 2px)`,
                          width: `calc(${placed.widthPct}% - 4px)`,
                        }}
                        className={`absolute top-1.5 bottom-1.5 z-10 flex flex-col justify-center overflow-hidden rounded-xl border-l-4 px-2 py-1 text-left shadow-xs ${style.container}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-black">
                            {placed.booking.guest_name}
                          </span>
                          <span className="shrink-0 rounded bg-black/10 px-1 text-[9px] font-extrabold">
                            {placed.booking.party_size} pax
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold opacity-80">
                          {placed.booking.time_slot} · {placed.booking.service_or_table || 'Waitlist'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick New Reservation Modal (Prefilled Table & Time + Conflict Guard) */}
      {newBookingTarget && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[#EA580C]">
                  {selectedDate} · {formTimeSlot}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-black uppercase text-[#18181B]">
                  {tr('Quick New Reservation', 'Gyors új foglalás')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNewBookingTarget(null)}
                className="rounded-xl p-1 text-stone-500 hover:bg-stone-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {conflictingBookingInModal && (
              <div className="mt-3 flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>
                  {tr(
                    `Conflict detected: ${conflictingBookingInModal.guest_name} (${conflictingBookingInModal.party_size} pax) is already booked on ${formTableLabel} at ${conflictingBookingInModal.time_slot}. Overlapping slots are blocked.`,
                    `Ütközés: ${conflictingBookingInModal.guest_name} már lefoglalta a(z) ${formTableLabel} asztalt ekkor: ${conflictingBookingInModal.time_slot}.`
                  )}
                </span>
              </div>
            )}

            {modalError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleCreateReservation} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                  {tr('Guest Name *', 'Vendég neve *')}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Marco Rossi"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                    {tr('Table', 'Asztal')}
                  </label>
                  <select
                    value={formTableLabel}
                    onChange={(e) => setFormTableLabel(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  >
                    <option value="">{tr('Unassigned', 'Nincs')}</option>
                    {sortedTables.map((t) => (
                      <option key={t.id} value={t.label}>
                        {t.label} ({t.capacity}p)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                    {tr('Time *', 'Időpont *')}
                  </label>
                  <select
                    value={formTimeSlot}
                    onChange={(e) => setFormTimeSlot(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  >
                    {TIME_SLOTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                    {tr('Guests', 'Fő')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs font-bold text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                    {tr('Phone', 'Telefon')}
                  </label>
                  <input
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="+36 30 123 4567"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                    {tr('Email', 'E-mail')}
                  </label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-stone-700">
                  {tr('Notes / Allergies', 'Megjegyzés')}
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Window seat, birthday..."
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewBookingTarget(null)}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={savingNew || !guestName.trim() || Boolean(conflictingBookingInModal)}
                  className="rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-black uppercase text-white shadow-xs hover:bg-[#C2410C] disabled:opacity-40 transition"
                >
                  {savingNew
                    ? tr('Saving...', 'Mentés...')
                    : tr('Save Reservation', 'Foglalás mentése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Existing Reservation Details & Actions Modal */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-[#FAF8F5] p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#F59E0B]">
                    {selectedBooking.reference_code}
                  </span>
                  {selectedBooking.is_vip && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/20 px-2 py-0.5 text-[10px] font-black text-[#B45309]">
                      <Crown className="h-3 w-3" />
                      VIP
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 font-display text-xl font-black text-[#18181B]">
                  {selectedBooking.guest_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="rounded-xl p-1 text-stone-500 hover:bg-stone-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-stone-700">
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-bold border border-stone-200">
                  <CalendarDays className="h-3.5 w-3.5 text-[#EA580C]" />
                  {selectedBooking.booking_date} · {selectedBooking.time_slot}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-bold border border-stone-200">
                  <Users className="h-3.5 w-3.5 text-[#EA580C]" />
                  {selectedBooking.party_size} pax
                </span>
                {selectedBooking.service_or_table && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-bold border border-stone-200">
                    {selectedBooking.service_or_table}
                  </span>
                )}
              </div>

              {selectedBooking.guest_phone && (
                <p className="inline-flex items-center gap-1.5 mr-4">
                  <Phone className="h-3.5 w-3.5 text-stone-400" />
                  {selectedBooking.guest_phone}
                </p>
              )}
              {selectedBooking.guest_email && (
                <p className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-stone-400" />
                  {selectedBooking.guest_email}
                </p>
              )}

              {selectedBooking.notes && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                  {selectedBooking.notes}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 pt-4">
              {selectedBooking.status !== 'checked_in' &&
                selectedBooking.status !== 'completed' &&
                selectedBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={updatingBooking}
                    onClick={() => void handleUpdateBookingStatus(selectedBooking, 'checked_in')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-black text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {tr('Seat Guest', 'Vendég ültetése')}
                  </button>
                )}

              {selectedBooking.status !== 'completed' &&
                selectedBooking.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={updatingBooking}
                    onClick={() => void handleUpdateBookingStatus(selectedBooking, 'completed')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {tr('Complete', 'Befejezés')}
                  </button>
                )}

              {selectedBooking.status !== 'cancelled' &&
                selectedBooking.status !== 'completed' && (
                  <button
                    type="button"
                    disabled={updatingBooking}
                    onClick={() => void handleUpdateBookingStatus(selectedBooking, 'cancelled')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 transition"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {tr('Cancel', 'Törlés')}
                  </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
