'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Mail,
  MessageSquareText,
  Phone,
  Sparkles,
  User,
  Users,
  Utensils,
  XCircle,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { DoubleUnderline, SparkleDoodleBurst } from '@/components/HandDrawnAccents';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { VisitLoopMark } from '@/components/VisitLoopLogo';
import type {
  RestaurantPacingConfig,
  SlotAvailabilityItem,
} from '@/lib/booking-engine';
import { addDaysIsoDate, formatBookingShortDate, getTodayIsoDate } from '@/lib/bookings';
import { normalizeBusinessCategory } from '@/lib/industryPresets';
import type { PublicRestaurant } from '@/types/database';

interface PublicBookingSummary {
  id: string;
  reference_code: string;
  guest_name: string;
  booking_date: string;
  time_slot: string;
  party_size: number;
  service_or_table: string;
  notes: string;
  is_vip: boolean;
  status: string;
  booking_source?: string;
}

interface PublicBookingClientProps {
  restaurant: PublicRestaurant;
  initialSource?: string;
  initialDate?: string;
  initialTime?: string | null;
  initialPartySize?: number | null;
  initialPacing?: RestaurantPacingConfig;
  initialSlots?: SlotAvailabilityItem[];
  initialManagedBooking?: PublicBookingSummary | null;
}

const DEFAULT_TIME_SLOTS = ['12:00', '13:30', '17:30', '18:30', '19:30', '20:30', '21:15'];

function getSuggestedSeatingOptions(category?: string | null): {
  label: string;
  options: string[];
} {
  const cat = normalizeBusinessCategory(category);
  if (cat === 'barber') {
    return {
      label: 'Service Preference (Optional)',
      options: ['Skin Fade + Beard', 'Classic Haircut', 'Hot Towel Shave', 'Master Barber'],
    };
  }
  if (cat === 'salon') {
    return {
      label: 'Treatment Preference (Optional)',
      options: ['Facial Treatment', 'Cut & Blowdry', 'Color & Gloss', 'Manicure / Spa'],
    };
  }
  if (cat === 'gym') {
    return {
      label: 'Session Preference (Optional)',
      options: ['1-on-1 PT Trial', 'Small Group Class', 'Recovery / Sauna', 'Assessment'],
    };
  }
  if (cat === 'cafe') {
    return {
      label: 'Seating Preference (Optional)',
      options: ['Patio / Terrace', 'Window Counter', 'Quiet Corner', 'Lounge Sofa'],
    };
  }
  if (cat === 'clothing' || cat === 'grocery' || cat === 'other') {
    return {
      label: 'Visit Type (Optional)',
      options: ['Private Consultation', 'VIP Pickup', 'Standard Appointment'],
    };
  }
  return {
    label: 'Table & Seating Preference (Optional)',
    options: ['Main Dining Room', 'Terrace / Patio', 'Quiet Corner', 'Bar Counter'],
  };
}

export function PublicBookingClient({
  restaurant,
  initialSource = 'direct',
  initialDate,
  initialTime,
  initialPartySize,
  initialPacing = {
    maxGuestsPerSlot: 24,
    minPartySize: 1,
    maxPartySize: 12,
    autoAssignTable: true,
  },
  initialSlots = [],
  initialManagedBooking = null,
}: PublicBookingClientProps) {
  const today = getTodayIsoDate();
  const tomorrow = addDaysIsoDate(1);
  const cat = normalizeBusinessCategory(restaurant.business_category);
  const isAppointmentMode = cat === 'barber' || cat === 'salon' || cat === 'gym' || cat === 'clothing';
  const seatingMeta = getSuggestedSeatingOptions(restaurant.business_category);

  const clampedInitialParty = Math.min(
    initialPacing.maxPartySize,
    Math.max(
      initialPacing.minPartySize,
      initialPartySize && Number.isFinite(initialPartySize)
        ? initialPartySize
        : isAppointmentMode
          ? 1
          : Math.max(2, initialPacing.minPartySize)
    )
  );

  const [bookingDate, setBookingDate] = useState(initialDate || today);
  const [bookingTime, setBookingTime] = useState(initialTime || '19:30');
  const [customTimeMode, setCustomTimeMode] = useState(
    Boolean(initialTime && !DEFAULT_TIME_SLOTS.includes(initialTime))
  );
  const [partySize, setPartySize] = useState(clampedInitialParty);
  const [serviceOrTable, setServiceOrTable] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  const [slots, setSlots] = useState<SlotAvailabilityItem[]>(initialSlots);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmed, setConfirmed] = useState<PublicBookingSummary | null>(initialManagedBooking);
  const [cancellingBooking, setCancellingBooking] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Notify Me state when a slot is full
  const [showNotifyForm, setShowNotifyForm] = useState(false);
  const [notifyName, setNotifyName] = useState('');
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifySubmitting, setNotifySubmitting] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState('');
  const [notifyError, setNotifyError] = useState('');

  // Refresh slot availability whenever date changes
  useEffect(() => {
    let ignore = false;
    async function loadAvailability() {
      setLoadingSlots(true);
      try {
        const res = await fetch(
          `/api/bookings/availability?restaurantSlug=${encodeURIComponent(
            restaurant.slug
          )}&date=${encodeURIComponent(bookingDate)}`
        );
        const data = (await res.json().catch(() => ({}))) as {
          slots?: SlotAvailabilityItem[];
        };
        if (!ignore && res.ok && Array.isArray(data.slots)) {
          setSlots(data.slots);
        }
      } catch {
        // Keep previously loaded slots on network hiccup
      } finally {
        if (!ignore) setLoadingSlots(false);
      }
    }
    void loadAvailability();
    return () => {
      ignore = true;
    };
  }, [bookingDate, restaurant.slug]);

  const slotMap = useMemo(() => {
    const map = new Map<string, SlotAvailabilityItem>();
    for (const item of slots) {
      map.set(item.timeSlot, item);
    }
    return map;
  }, [slots]);

  const selectedSlotInfo = slotMap.get(bookingTime);
  const isSelectedSlotFull = Boolean(
    selectedSlotInfo && (selectedSlotInfo.isFull || selectedSlotInfo.remainingSeats < partySize)
  );

  const quickPartyChoices = useMemo(() => {
    const base = [1, 2, 3, 4, 6].filter(
      (n) => n >= initialPacing.minPartySize && n <= initialPacing.maxPartySize
    );
    return base.length > 0 ? base : [initialPacing.minPartySize];
  }, [initialPacing.minPartySize, initialPacing.maxPartySize]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage('');

    if (!customerName.trim()) {
      setErrorMessage('Please enter your name so the host knows who to welcome.');
      return;
    }
    if (!customerPhone.trim() && !customerEmail.trim()) {
      setErrorMessage('Please provide either a phone number or email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          bookingDate,
          bookingTime,
          partySize,
          serviceOrTable: serviceOrTable.trim(),
          notes: notes.trim(),
          bookingSource: initialSource,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        booking?: PublicBookingSummary;
        slotFull?: boolean;
        error?: string;
      };

      if (!res.ok || !data.booking) {
        if (data.slotFull) {
          setShowNotifyForm(true);
        }
        setErrorMessage(data.error || 'Could not confirm your reservation. Please try again.');
        return;
      }

      setConfirmed(data.booking);
    } catch {
      setErrorMessage('Network error submitting reservation. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNotifySubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotifyError('');
    setNotifySuccess('');

    const cleanName = (notifyName || customerName).trim();
    const cleanEmail = (notifyEmail || customerEmail).trim();
    const cleanPhone = (notifyPhone || customerPhone).trim();

    if (!cleanName || !cleanEmail) {
      setNotifyError('Please enter your name and email address so we can notify you.');
      return;
    }

    setNotifySubmitting(true);
    try {
      const res = await fetch('/api/bookings/slot-alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          bookingDate,
          timeSlot: bookingTime,
          partySize,
          guestName: cleanName,
          guestEmail: cleanEmail,
          guestPhone: cleanPhone,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        alreadySubscribed?: boolean;
      };
      if (!res.ok) {
        setNotifyError(data.error || 'Could not save your alert request.');
        return;
      }
      setNotifySuccess(
        data.alreadySubscribed
          ? `You're already on the Notify Me list for ${formatBookingShortDate(bookingDate)} at ${bookingTime}.`
          : `Alert saved! We will email ${cleanEmail} immediately if ${bookingTime} opens up on ${formatBookingShortDate(bookingDate)}.`
      );
      setShowNotifyForm(false);
    } catch {
      setNotifyError('Network error saving your alert.');
    } finally {
      setNotifySubmitting(false);
    }
  }

  async function handleCancelManagedBooking() {
    if (!confirmed) return;
    setCancellingBooking(true);
    try {
      const res = await fetch('/api/bookings/manage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: restaurant.slug,
          ref: confirmed.reference_code,
          action: 'cancel',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        booking?: PublicBookingSummary;
      };
      if (res.ok && data.booking) {
        setConfirmed(data.booking);
      }
    } finally {
      setCancellingBooking(false);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  function handleReset() {
    setConfirmed(null);
    setErrorMessage('');
    setNotes('');
    setNotifySuccess('');
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B]">
      {/* Dark Charcoal Venue Header */}
      <header className="bg-[#18181B] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <RestaurantAvatar
              name={restaurant.name}
              logoUrl={restaurant.logo_url}
              primaryColor={restaurant.brand_primary_color || '#EA580C'}
              sizeClass="h-11 w-11"
              textClass="text-base"
              roundedClass="rounded-2xl"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#F59E0B]">
                Direct Reservations
              </p>
              <h1 className="truncate text-base sm:text-lg font-black text-white">
                {restaurant.name}
              </h1>
            </div>
          </div>

          <Link
            href={`/r/${restaurant.slug}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            <Utensils className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span className="hidden sm:inline">Menu &amp; Rewards</span>
            <span className="sm:hidden">Rewards</span>
          </Link>
        </div>
      </header>

      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip />

      <main className="mx-auto max-w-2xl px-4 pb-16 pt-2 sm:px-6">
        {confirmed ? (
          <div className="space-y-6 pt-2">
            <div className="text-center">
              <div className="mb-3 flex items-center justify-center gap-2">
                <BrushBadge
                  variant="eyebrow"
                  brushClassName={
                    confirmed.status === 'cancelled' ? 'text-red-600/15' : 'text-emerald-600/15'
                  }
                  className="shrink-0 px-5 py-1.5"
                  contentClassName={`gap-1.5 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                    confirmed.status === 'cancelled' ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {confirmed.status === 'cancelled' ? (
                    <>
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                      RESERVATION CANCELLED
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      RESERVATION CONFIRMED
                    </>
                  )}
                </BrushBadge>
                <SparkleDoodleBurst color="#F59E0B" className="h-7 w-7 shrink-0" />
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#18181B]">
                {confirmed.status === 'cancelled' ? (
                  'Booking Cancelled'
                ) : (
                  <>
                    You&apos;re{' '}
                    <DoubleUnderline color="#EA580C" className="pb-1">
                      Booked!
                    </DoubleUnderline>
                  </>
                )}
              </h2>
              <p className="mt-2 text-sm text-stone-600">
                {confirmed.status === 'cancelled'
                  ? 'This reservation has been cancelled and the spot has been released.'
                  : (
                    <>
                      Show your confirmation code at <strong className="text-[#18181B]">{restaurant.name}</strong>{' '}
                      when you arrive.
                    </>
                    )}
              </p>
            </div>

            {/* Ticket Card */}
            <div className="overflow-hidden rounded-3xl border-2 border-[#18181B] bg-white shadow-lg">
              <div className="bg-[#18181B] px-6 py-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
                      Confirmation Reference
                    </p>
                    <p className="mt-1 font-mono text-3xl font-black tracking-widest text-[#F59E0B]">
                      {confirmed.reference_code}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {confirmed.is_vip && (
                      <BrushBadge
                        variant="tag"
                        brushClassName="text-[#EA580C]"
                        className="px-4 py-1"
                        contentClassName="gap-1 text-[10px] font-black uppercase tracking-wider text-white"
                      >
                        <Crown className="h-3 w-3 text-[#FDE68A]" />
                        VIP Guest
                      </BrushBadge>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyCode(confirmed.reference_code)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Code
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 p-6 sm:grid-cols-2">
                <div className="rounded-2xl bg-[#FAF8F5] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Guest Name
                  </p>
                  <p className="mt-1 text-base font-black text-[#18181B]">{confirmed.guest_name}</p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Date &amp; Time
                  </p>
                  <p className="mt-1 text-base font-black text-[#EA580C]">
                    {formatBookingShortDate(confirmed.booking_date)} · {confirmed.time_slot}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Party &amp; Assigned Table
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#18181B]">
                    {confirmed.party_size} {confirmed.party_size === 1 ? 'Guest' : 'Guests'}
                    {confirmed.service_or_table ? ` · ${confirmed.service_or_table}` : ''}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Special Notes
                  </p>
                  <p className="mt-1 text-sm font-medium text-stone-700">
                    {confirmed.notes || 'None added'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-stone-200 bg-[#FAF8F5] px-6 py-4">
                <Link
                  href={`/r/${restaurant.slug}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] transition"
                >
                  <Sparkles className="h-4 w-4" />
                  View Menu &amp; Spin Rewards
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  {confirmed.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={cancellingBooking}
                      onClick={() => void handleCancelManagedBooking()}
                      className="rounded-xl border border-red-200 bg-white px-4 py-3 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 transition"
                    >
                      {cancellingBooking ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="rounded-xl border border-stone-300 bg-white px-4 py-3 text-xs font-bold text-stone-700 hover:bg-stone-100 transition"
                  >
                    Book Another Time
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Hero Intro */}
            <div className="text-center">
              <div className="mb-2.5 flex items-center justify-center gap-2">
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#EA580C]/15"
                  className="shrink-0 px-5 py-1.5"
                  contentClassName="gap-1.5 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#EA580C]"
                >
                  <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
                  INSTANT RESERVATION
                </BrushBadge>
                <SparkleDoodleBurst color="#F59E0B" className="h-7 w-7 shrink-0" />
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#18181B]">
                Book Your{' '}
                <DoubleUnderline color="#EA580C" className="pb-1">
                  Visit
                </DoubleUnderline>
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm text-stone-600">
                Reserve directly with <strong className="text-[#18181B]">{restaurant.name}</strong> in
                seconds — instant confirmation code, zero booking fees.
              </p>
            </div>

            {notifySuccess && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                {notifySuccess}
              </div>
            )}

            {/* Mobile-First Reservation Form */}
            <form
              onSubmit={handleSubmit}
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-7 shadow-sm space-y-6"
            >
              {/* Step 1: Date + Party Size */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-black uppercase tracking-wide text-stone-700">
                    <span>1. Select Date *</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBookingDate(today)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                          bookingDate === today
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookingDate(tomorrow)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                          bookingDate === tomorrow
                            ? 'bg-[#EA580C] text-white'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        Tomorrow
                      </button>
                    </div>
                  </label>
                  <input
                    type="date"
                    required
                    min={today}
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-black uppercase tracking-wide text-stone-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#EA580C]" />
                      2. Guests *
                    </span>
                    <span className="text-[10px] font-semibold text-stone-400">
                      {initialPacing.minPartySize}–{initialPacing.maxPartySize} guests
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    {quickPartyChoices.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPartySize(num)}
                        className={`flex-1 rounded-xl border py-2.5 text-xs font-black transition ${
                          partySize === num
                            ? 'border-[#EA580C] bg-[#EA580C] text-white shadow-xs'
                            : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-[#EA580C]/40'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={initialPacing.minPartySize}
                      max={initialPacing.maxPartySize}
                      value={partySize}
                      aria-label="Custom party size"
                      onChange={(e) =>
                        setPartySize(
                          Math.min(
                            initialPacing.maxPartySize,
                            Math.max(
                              initialPacing.minPartySize,
                              Number(e.target.value) || initialPacing.minPartySize
                            )
                          )
                        )
                      }
                      className="w-16 rounded-xl border border-stone-300 bg-[#FAF8F5] px-2 py-2.5 text-center text-sm font-bold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Step 2: Time Slot */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-stone-700">
                    <Clock className="h-3.5 w-3.5 text-[#EA580C]" />
                    <span>3. Pick a Time Slot *</span>
                    {loadingSlots && (
                      <span className="text-[10px] font-medium text-stone-400">(checking...)</span>
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomTimeMode((prev) => !prev)}
                    className="text-[11px] font-bold text-[#EA580C] hover:underline"
                  >
                    {customTimeMode ? 'Use Quick Slots' : 'Custom Time'}
                  </button>
                </div>

                {customTimeMode ? (
                  <input
                    type="time"
                    required
                    value={bookingTime}
                    onChange={(e) => {
                      setBookingTime(e.target.value);
                      setShowNotifyForm(false);
                    }}
                    className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {DEFAULT_TIME_SLOTS.map((slot) => {
                      const active = bookingTime === slot;
                      const info = slotMap.get(slot);
                      const isFull = Boolean(info && (info.isFull || info.remainingSeats < partySize));

                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            setBookingTime(slot);
                            setShowNotifyForm(isFull);
                          }}
                          className={`relative rounded-xl border py-2.5 font-mono text-xs font-black transition ${
                            active
                              ? isFull
                                ? 'border-[#18181B] bg-[#18181B] text-amber-300 shadow-xs'
                                : 'border-[#18181B] bg-[#18181B] text-[#F59E0B] shadow-xs'
                              : isFull
                                ? 'border-amber-300 bg-amber-50/70 text-stone-600 hover:border-[#EA580C]'
                                : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-[#EA580C]/40 hover:text-[#18181B]'
                          }`}
                        >
                          <span className="block">{slot}</span>
                          {isFull ? (
                            <span className="block font-sans text-[9px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                              Full
                            </span>
                          ) : info && info.remainingSeats <= 4 ? (
                            <span className="block font-sans text-[9px] font-bold text-amber-600">
                              {info.remainingSeats} left
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Slot Full — "Notify Me If It Opens" Callout */}
              {isSelectedSlotFull && (
                <div className="rounded-2xl border-2 border-[#F59E0B] bg-[#F59E0B]/10 p-4 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#92400E]">
                        <BellRing className="h-4 w-4 text-[#EA580C]" />
                        {bookingTime} Has Zero Remaining Capacity
                      </p>
                      <p className="mt-0.5 text-xs text-stone-700">
                        Join the instant waitlist to get an automatic email the moment another guest cancels.
                      </p>
                    </div>
                    {!showNotifyForm && (
                      <button
                        type="button"
                        onClick={() => setShowNotifyForm(true)}
                        className="shrink-0 rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 transition"
                      >
                        Slot Full — Notify Me If It Opens
                      </button>
                    )}
                  </div>

                  {showNotifyForm && (
                    <div className="space-y-2.5 border-t border-[#F59E0B]/30 pt-3">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={notifyName || customerName}
                          onChange={(e) => setNotifyName(e.target.value)}
                          placeholder="Your Name *"
                          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                        />
                        <input
                          type="email"
                          value={notifyEmail || customerEmail}
                          onChange={(e) => setNotifyEmail(e.target.value)}
                          placeholder="Email for Instant Alert *"
                          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                        />
                      </div>
                      <input
                        type="tel"
                        value={notifyPhone || customerPhone}
                        onChange={(e) => setNotifyPhone(e.target.value)}
                        placeholder="Phone (Optional)"
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                      />
                      {notifyError && (
                        <p className="text-xs font-semibold text-red-700">{notifyError}</p>
                      )}
                      <button
                        type="button"
                        disabled={notifySubmitting}
                        onClick={(e) => void handleNotifySubmit(e)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] py-2.5 text-xs font-black uppercase tracking-wide text-[#F59E0B] hover:bg-stone-800 disabled:opacity-50 transition"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        {notifySubmitting
                          ? 'Saving Alert...'
                          : `Notify Me If ${bookingTime} Opens`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Seating / Service Preference */}
              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wide text-stone-700">
                  {seatingMeta.label}
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {seatingMeta.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        setServiceOrTable((prev) => (prev === option ? '' : option))
                      }
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                        serviceOrTable === option
                          ? 'border-[#EA580C] bg-[#EA580C]/10 text-[#EA580C]'
                          : 'border-stone-200 bg-[#FAF8F5] text-stone-600 hover:border-stone-300'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={serviceOrTable}
                  onChange={(e) => setServiceOrTable(e.target.value)}
                  placeholder="Or type a table / service preference..."
                  className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-medium text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Step 4: Guest Details */}
              <div className="space-y-3 border-t border-stone-100 pt-4">
                <p className="text-xs font-black uppercase tracking-wide text-stone-700">
                  4. Your Contact Details
                </p>

                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-stone-700">
                    <User className="h-3.5 w-3.5 text-stone-400" />
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Marco Rossi"
                    className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-stone-700">
                      <Phone className="h-3.5 w-3.5 text-stone-400" />
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required={!customerEmail.trim()}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+36 30 123 4567"
                      className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-stone-700">
                      <Mail className="h-3.5 w-3.5 text-stone-400" />
                      Email (Confirmation &amp; VIP)
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="guest@example.com"
                      className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-stone-700">
                    <MessageSquareText className="h-3.5 w-3.5 text-stone-400" />
                    Special Requests / Allergies / Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Birthday dinner, nut allergy, baby highchair..."
                    className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {errorMessage && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || isSelectedSlotFull}
                className="w-full rounded-2xl bg-[#EA580C] py-3.5 text-sm font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition"
              >
                {submitting
                  ? 'Confirming Reservation...'
                  : isSelectedSlotFull
                    ? 'Slot Full — Pick Another Time or Join Notify Me'
                    : 'Confirm Booking'}
              </button>
            </form>
          </div>
        )}

        {/* Footer Attribution */}
        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-stone-500">
          <VisitLoopMark className="h-5 w-5" />
          <span>
            Powered by <strong className="text-[#18181B]">VisitLoop</strong>
          </span>
        </div>
      </main>
    </div>
  );
}
