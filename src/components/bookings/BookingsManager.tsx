'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  LayoutGrid,
  Mail,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { DoubleUnderline, SparkleDoodleBurst } from '@/components/HandDrawnAccents';
import { PacingSettingsModal, WaitlistQueueModal } from '@/components/bookings/PacingAndWaitlistModals';
import { PreShiftReportModal } from '@/components/bookings/PreShiftReportModal';
import { ReservationTimelineGrid } from '@/components/ReservationTimelineGrid';
import {
  BOOKING_SOURCE_META,
  BOOKING_STATUS_META,
  formatBookingShortDate,
  getRestaurantPacingConfig,
  getSampleBookingsForCategory,
  getTodayIsoDate,
  type RestaurantPacingConfig,
} from '@/lib/bookings';
import { formatPrice } from '@/lib/currency';
import { useLanguage } from '@/lib/i18n';
import type {
  Booking,
  BookingStatus,
  Customer,
  PaymentTiming,
  Restaurant,
  SlotAlert,
  VenueTable,
} from '@/types/database';

type FilterTab = 'today' | 'upcoming' | 'all' | 'seated' | 'completed' | 'no_show';

interface BookingsManagerProps {
  restaurant: Pick<
    Restaurant,
    | 'id'
    | 'name'
    | 'slug'
    | 'business_category'
    | 'brand_primary_color'
    | 'brand_accent_color'
    | 'logo_url'
    | 'booking_max_guests_per_slot'
    | 'booking_min_party_size'
    | 'booking_max_party_size'
    | 'booking_auto_assign_table'
    | 'booking_deposit_enabled'
    | 'booking_deposit_min_guests'
    | 'booking_deposit_amount'
    | 'booking_deposit_per_guest'
  > & { currency?: string; payment_timing?: PaymentTiming };
  initialBookings: Booking[];
  tableAvailable?: boolean;
  initialVenueTables?: VenueTable[];
  floorTableAvailable?: boolean;
  initialSlotAlerts?: SlotAlert[];
  customers?: Pick<Customer, 'full_name' | 'email' | 'phone' | 'birth_month' | 'birth_day'>[];
  appUrl?: string;
  mode: 'admin' | 'staff';
  onBookingsChange?: (bookings: Booking[]) => void;
  onStatusChanged?: () => void;
  onOpenFloorPlan?: () => void;
}

const FILTER_OPTIONS: { id: FilterTab; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'all', label: 'All Bookings' },
  { id: 'seated', label: 'Seated' },
  { id: 'completed', label: 'Completed' },
  { id: 'no_show', label: 'No-Show' },
];

export function BookingsManager({
  restaurant,
  initialBookings,
  tableAvailable = true,
  initialVenueTables = [],
  floorTableAvailable = true,
  initialSlotAlerts = [],
  customers = [],
  appUrl,
  mode,
  onBookingsChange,
  onStatusChanged,
  onOpenFloorPlan,
}: BookingsManagerProps) {
  const { tr } = useLanguage();
  const [liveBookings, setLiveBookings] = useState<Booking[]>(initialBookings);
  const [slotAlerts, setSlotAlerts] = useState<SlotAlert[]>(initialSlotAlerts);
  const [pacing, setPacing] = useState<RestaurantPacingConfig>(() =>
    getRestaurantPacingConfig(restaurant)
  );
  const [showPreShiftModal, setShowPreShiftModal] = useState(false);
  const [showPacingModal, setShowPacingModal] = useState(false);
  const [showWaitlistModal, setShowWaitlistModal] = useState(false);
  const [dataSource, setDataSource] = useState<'live' | 'sample'>(
    initialBookings.length > 0 ? 'live' : 'sample'
  );
  const [sampleBookings, setSampleBookings] = useState<Booking[]>(() =>
    getSampleBookingsForCategory(restaurant.id, restaurant.business_category)
  );
  const [copiedBookingUrl, setCopiedBookingUrl] = useState<string | null>(null);

  const shareOrigin = (
    appUrl && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(appUrl)
      ? appUrl
      : (process.env.NEXT_PUBLIC_APP_URL || 'https://ourtablo.com')
  ).replace(/\/+$/, '');
  const shareableBookingUrl = `${shareOrigin}/book/${restaurant.slug}`;

  async function handleCopyChannelLink(channelKey: string, urlToCopy: string) {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedBookingUrl(channelKey);
      setTimeout(() => setCopiedBookingUrl(null), 2000);
    } catch {
      // Clipboard API may be restricted in non-HTTPS contexts
    }
  }

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>('list');
  const [timelineDate, setTimelineDate] = useState<string>(() => getTodayIsoDate());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formGuestName, setFormGuestName] = useState('');
  const [formGuestPhone, setFormGuestPhone] = useState('');
  const [formGuestEmail, setFormGuestEmail] = useState('');
  const [formDate, setFormDate] = useState(() => getTodayIsoDate());
  const [formTimeSlot, setFormTimeSlot] = useState('19:30');
  const [formPartySize, setFormPartySize] = useState(2);
  const [formServiceOrTable, setFormServiceOrTable] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formStatus, setFormStatus] = useState<'confirmed' | 'checked_in'>('confirmed');

  const todayIso = getTodayIsoDate();
  const activeList = dataSource === 'sample' ? sampleBookings : liveBookings;

  function getStatusLabel(status: BookingStatus): string {
    switch (status) {
      case 'confirmed':
        return tr('Confirmed', 'Visszaigazolva');
      case 'checked_in':
        return tr('Checked-In', 'Bejelentkezve');
      case 'completed':
        return tr('Completed', 'Teljesítve');
      case 'cancelled':
        return tr('Cancelled', 'Törölve');
      case 'no_show':
        return tr('No-Show', 'Nem jelent meg');
      default:
        return String(status);
    }
  }

  function getSourceLabel(srcKey: string, fallback: string): string {
    switch (srcKey) {
      case 'google-maps':
        return 'Google Maps';
      case 'instagram':
        return 'Instagram';
      case 'website':
        return tr('Website', 'Weboldal');
      case 'qr':
        return tr('QR Stand', 'QR-állvány');
      case 'ads':
        return tr('Ad Campaign', 'Hirdetési kampány');
      case 'slot-alert':
        return tr('Notify Me Alert', 'Értesítési várólista');
      case 'walk-in':
        return tr('Walk-In', 'Betérő vendég');
      case 'direct':
        return tr('Direct Link', 'Közvetlen link');
      default:
        return fallback;
    }
  }

  function getFilterLabel(id: FilterTab): string {
    switch (id) {
      case 'today':
        return tr('Today', 'Ma');
      case 'upcoming':
        return tr('Upcoming', 'Közelgő');
      case 'all':
        return tr('All Bookings', 'Összes foglalás');
      case 'seated':
        return tr('Seated', 'Asztalnál');
      case 'completed':
        return tr('Completed', 'Teljesítve');
      case 'no_show':
        return tr('No-Show', 'Nem jelent meg');
    }
  }

  const kpis = useMemo(() => {
    const todaysRows = activeList.filter((b) => b.booking_date === todayIso && b.status !== 'cancelled');
    const expectedCovers = todaysRows
      .filter((b) => b.status === 'confirmed' || b.status === 'checked_in')
      .reduce((acc, b) => acc + (b.party_size || 1), 0);
    const checkedInCount = todaysRows.filter((b) => b.status === 'checked_in').length;
    const pendingArrivals = todaysRows.filter((b) => b.status === 'confirmed').length;

    return {
      todaysCount: todaysRows.length,
      expectedCovers,
      checkedInCount,
      pendingArrivals,
    };
  }, [activeList, todayIso]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return activeList.filter((booking) => {
      if (selectedDate && booking.booking_date !== selectedDate) {
        return false;
      }

      if (filterTab === 'today' && booking.booking_date !== todayIso) {
        return false;
      }
      if (filterTab === 'upcoming') {
        if (booking.booking_date < todayIso) return false;
        if (booking.status !== 'confirmed' && booking.status !== 'checked_in') return false;
      }
      if (filterTab === 'seated' && booking.status !== 'checked_in') {
        return false;
      }
      if (filterTab === 'completed' && booking.status !== 'completed') {
        return false;
      }
      if (filterTab === 'no_show' && booking.status !== 'no_show') {
        return false;
      }

      if (q) {
        const haystack = [
          booking.guest_name,
          booking.guest_email,
          booking.guest_phone,
          booking.reference_code,
          booking.service_or_table,
          booking.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [activeList, filterTab, selectedDate, searchQuery, todayIso]);

  const apiEndpoint =
    mode === 'admin'
      ? '/api/admin/bookings'
      : `/api/staff/bookings?restaurantSlug=${encodeURIComponent(restaurant.slug)}`;

  async function handleStatusUpdate(booking: Booking, nextStatus: BookingStatus) {
    setFeedbackBanner(null);

    if (dataSource === 'sample') {
      setSampleBookings((prev) =>
        prev.map((row) =>
          row.id === booking.id
            ? {
                ...row,
                status: nextStatus,
                checked_in_at: nextStatus === 'checked_in' ? new Date().toISOString() : row.checked_in_at,
                updated_at: new Date().toISOString(),
              }
            : row
        )
      );
      setFeedbackBanner({
        type: 'success',
        text: tr(
          `${booking.guest_name} updated to ${getStatusLabel(nextStatus)} (Sample Preview).`,
          `${booking.guest_name} állapota frissítve: ${getStatusLabel(nextStatus)} (Minta előnézet).`
        ),
      });
      return;
    }

    setBusyBookingId(booking.id);
    try {
      const res = await fetch(apiEndpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          id: booking.id,
          status: nextStatus,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        booking?: Booking;
        error?: string;
      };
      if (!res.ok || !json.booking) {
        setFeedbackBanner({
          type: 'error',
          text: json.error || tr('Could not update reservation status.', 'Nem sikerült frissíteni a foglalás állapotát.'),
        });
        return;
      }

      setLiveBookings((prev) => {
        const next = prev.map((row) => (row.id === booking.id ? json.booking! : row));
        onBookingsChange?.(next);
        return next;
      });
      setFeedbackBanner({
        type: 'success',
        text: tr(
          `${booking.guest_name} marked as ${getStatusLabel(nextStatus)}.`,
          `${booking.guest_name} megjelölve: ${getStatusLabel(nextStatus)}.`
        ),
      });
      onStatusChanged?.();
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: tr('Network error while updating booking status.', 'Hálózati hiba a foglalás állapotának frissítésekor.'),
      });
    } finally {
      setBusyBookingId(null);
    }
  }

  async function handleDeleteBooking(booking: Booking) {
    if (dataSource === 'sample') {
      setSampleBookings((prev) => prev.filter((b) => b.id !== booking.id));
      return;
    }

    setBusyBookingId(booking.id);
    try {
      const res = await fetch(`/api/admin/bookings?id=${encodeURIComponent(booking.id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedbackBanner({
          type: 'error',
          text: json.error || tr('Could not remove booking.', 'Nem sikerült törölni a foglalást.'),
        });
        return;
      }
      setLiveBookings((prev) => {
        const next = prev.filter((b) => b.id !== booking.id);
        onBookingsChange?.(next);
        return next;
      });
      setFeedbackBanner({
        type: 'success',
        text: tr(
          `Removed booking ${booking.reference_code}.`,
          `${booking.reference_code} foglalás törölve.`
        ),
      });
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: tr('Network error removing booking.', 'Hálózati hiba a foglalás törlésekor.'),
      });
    } finally {
      setBusyBookingId(null);
    }
  }

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!formGuestName.trim()) return;

    setCreating(true);
    setFeedbackBanner(null);

    try {
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          guest_name: formGuestName.trim(),
          guest_phone: formGuestPhone.trim(),
          guest_email: formGuestEmail.trim(),
          booking_date: formDate,
          time_slot: formTimeSlot,
          party_size: Number(formPartySize) || 1,
          service_or_table: formServiceOrTable.trim(),
          notes: formNotes.trim(),
          status: formStatus,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        booking?: Booking;
        error?: string;
      };

      if (!res.ok || !json.booking) {
        setFeedbackBanner({
          type: 'error',
          text: json.error || tr('Failed to save reservation.', 'Nem sikerült menteni a foglalást.'),
        });
        return;
      }

      setLiveBookings((prev) => {
        const next = [json.booking!, ...prev];
        onBookingsChange?.(next);
        return next;
      });
      setDataSource('live');
      setShowAddModal(false);
      setFormGuestName('');
      setFormGuestPhone('');
      setFormGuestEmail('');
      setFormServiceOrTable('');
      setFormNotes('');
      setFormStatus('confirmed');
      setFeedbackBanner({
        type: 'success',
        text: tr(
          `Reservation ${json.booking.reference_code} added for ${json.booking.guest_name}.`,
          `${json.booking.reference_code} foglalás hozzáadva: ${json.booking.guest_name}.`
        ),
      });
      onStatusChanged?.();
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: tr('Network error creating booking.', 'Hálózati hiba a foglalás létrehozásakor.'),
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row with Sample / Live Toggle & Primary Brush CTA */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#EA580C]/15"
              className="shrink-0 px-5 py-1.5"
              contentClassName="gap-1.5 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#EA580C]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              {mode === 'staff'
                ? tr('HOST STAND CHECK-IN', 'RECEPCIÓS BEJELENTKEZTETÉS')
                : tr('BOOKED GUESTS & ARRIVALS', 'FOGLALT VENDÉGEK ÉS ÉRKEZÉSEK')}
            </BrushBadge>
            <SparkleDoodleBurst color="#F59E0B" className="hidden sm:inline-block h-7 w-7 shrink-0" />
          </div>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#18181B]">
            {tr('Guests &', 'Vendégek és')}{' '}
            <DoubleUnderline color="#EA580C" className="pb-1">
              {tr('Reservations', 'Foglalások')}
            </DoubleUnderline>
          </h2>
          <p className="mt-1.5 text-sm text-stone-600">
            {tr(
              'Track scheduled tables, appointments, VIP regulars, and 1-click arrivals for',
              'Kövesse az előjegyzett asztalokat, időpontokat, VIP törzsvendégeket és az egykattintásos érkezéseket:'
            )}{' '}
            <span className="font-bold text-[#18181B]">{restaurant.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Live vs Sample Preview Toggle */}
          <div
            role="group"
            aria-label={tr('Bookings data source', 'Foglalások adatforrása')}
            className="inline-flex items-center rounded-full border border-stone-300/80 bg-white p-1 shadow-xs"
          >
            <button
              type="button"
              onClick={() => setDataSource('live')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                dataSource === 'live'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              {tr('Live Data', 'Élő adatok')} ({liveBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setDataSource('sample')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                dataSource === 'sample'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              {tr('Sample Preview', 'Minta előnézet')}
            </button>
          </div>

          {/* Primary Brush CTA */}
          <button
            type="button"
            onClick={() => {
              setFormDate(selectedDate || todayIso);
              setShowAddModal(true);
            }}
            className="group transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#EA580C] group-hover:text-[#C2410C] transition-colors"
              className="px-5 py-2.5"
              contentClassName="gap-1.5 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {mode === 'staff'
                ? tr('Add Walk-In / Booking', 'Betérő / Foglalás hozzáadása')
                : tr('Add Manual Booking', 'Kézi foglalás hozzáadása')}
            </BrushBadge>
          </button>
        </div>
      </div>

      {/* Owner Shareable Customer Booking Link Card */}
      {mode === 'admin' && (
        <div className="rounded-3xl border-2 border-[#18181B] bg-[#18181B] p-5 sm:p-6 text-white shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <BrushBadge
                  variant="tag"
                  brushClassName="text-[#EA580C]"
                  className="px-4 py-1"
                  contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-white"
                >
                  <Globe className="h-3 w-3 text-[#FDE68A]" />
                  {tr('YOUR SHAREABLE BOOKING LINK', 'MEGOSZTHATÓ FOGLALÁSI LINK')}
                </BrushBadge>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">
                  {tr('Google Maps · Website · Social Bio', 'Google Térkép · Weboldal · Közösségi bio')}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-300 max-w-2xl">
                {tr('Add this link to your', 'Adja hozzá ezt a linket a')}{' '}
                <strong className="text-white">{tr('Google Maps profile', 'Google Térkép profiljához')}</strong>,{' '}
                {tr('website', 'weboldala')}{' '}
                <strong className="text-white">&ldquo;{tr('Book Now', 'Foglalás most')}&rdquo;</strong>{' '}
                {tr(
                  'button, and Instagram bio. Guest reservations appear here and on your Host Check-In stand automatically.',
                  'gombjához és Instagram biójába. A vendégfoglalások automatikusan megjelennek itt és a recepciós pultnál.'
                )}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center rounded-xl border border-white/15 bg-black/35 px-3.5 py-2.5 font-mono text-xs text-[#FDE68A] select-all">
                {shareableBookingUrl}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyChannelLink('direct', shareableBookingUrl)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] transition whitespace-nowrap"
                >
                  {copiedBookingUrl === 'direct' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      {tr('Copied!', 'Másolva!')}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {tr('Copy Link', 'Link másolása')}
                    </>
                  )}
                </button>
                <Link
                  href={`/book/${restaurant.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition whitespace-nowrap"
                >
                  {tr('Open', 'Megnyitás')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Quick Channel Source Links */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 mr-1">
              {tr('Tracked Channel Links:', 'Követett csatornalinkek:')}
            </span>
            {[
              { id: 'google-maps', label: tr('Google Maps Link', 'Google Térkép link'), query: '?src=google-maps' },
              { id: 'instagram', label: tr('Instagram Bio Link', 'Instagram bio link'), query: '?src=instagram' },
              { id: 'website', label: tr('Website Link', 'Weboldal link'), query: '?src=website' },
              { id: 'ads', label: tr('Ad Campaign Link', 'Hirdetési kampány link'), query: '?src=ads' },
            ].map((ch) => {
              const isCopied = copiedBookingUrl === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    void handleCopyChannelLink(ch.id, `${shareableBookingUrl}${ch.query}`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-stone-200 hover:border-[#F59E0B] hover:bg-white/10 hover:text-white transition"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-300">{tr(`Copied ${ch.label}!`, `${ch.label} másolva!`)}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-[#F59E0B]" />
                      {ch.label}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Notices */}
      {dataSource === 'sample' && (
        <div className="flex flex-col gap-2 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-stone-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#EA580C]" />
            <span>
              <strong>{tr('Sample Preview active:', 'Minta előnézet aktív:')}</strong>{' '}
              {tr('Showing tailored sample reservations for', 'Testreszabott minta foglalások megjelenítése:')}{' '}
              <span className="font-semibold">{restaurant.name}</span>. {tr('Click', 'Kattintson a')}{' '}
              <strong>
                {mode === 'staff'
                  ? tr('Add Walk-In', 'Betérő hozzáadása')
                  : tr('Add Manual Booking', 'Kézi foglalás hozzáadása')}
              </strong>{' '}
              {tr('to create real live bookings in Supabase.', 'gombra valós élő foglalások létrehozásához.')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDataSource('live')}
            className="self-start rounded-full border border-stone-300 bg-white px-3 py-1 font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition sm:self-auto"
          >
            {tr('Switch to Live', 'Váltás élőre')} ({liveBookings.length})
          </button>
        </div>
      )}

      {!tableAvailable && dataSource === 'live' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          {tr('The', 'A')} <code className="font-mono font-bold">bookings</code>{' '}
          {tr('table has not been migrated in Supabase yet. Run', 'tábla még nincs migrálva a Supabase-ben. Futtassa a')}{' '}
          <code className="font-mono font-bold">supabase/migrations/add_bookings.sql</code>{' '}
          {tr('in your Supabase SQL Editor to store live reservations.', 'fájlt a Supabase SQL szerkesztőben az élő foglalások tárolásához.')}
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedbackBanner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="rounded-md p-1 hover:bg-black/5"
            aria-label={tr('Dismiss notification', 'Értesítés bezárása')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-[#EA580C]/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr("Today's Bookings", 'Mai foglalások')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EA580C]/10 text-[#EA580C]">
              <CalendarCheck className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">{kpis.todaysCount}</p>
          <p className="mt-1 text-xs text-stone-500">
            {tr('Scheduled for', 'Időpont:')} {formatBookingShortDate(todayIso)}
          </p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-[#EA580C]/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Expected Covers', 'Várható vendégszám')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F59E0B]/15 text-[#B45309]">
              <Users className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">{kpis.expectedCovers}</p>
          <p className="mt-1 text-xs text-stone-500">{tr('Active guests today', 'Aktív vendégek ma')}</p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-[#EA580C]/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Checked-In / Seated', 'Bejelentkezve / Asztalnál')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#18181B] text-[#F59E0B]">
              <UserCheck className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#EA580C]">
            <DoubleUnderline color="#F59E0B" className="pb-1">
              {kpis.checkedInCount}
            </DoubleUnderline>
          </p>
          <p className="mt-1 text-xs text-stone-500">{tr('Currently in venue', 'Jelenleg az üzletben')}</p>
        </div>

        <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-xs transition hover:border-[#EA580C]/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              {tr('Pending Arrivals', 'Várható érkezések')}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-[#18181B]">
              <Clock className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-3xl font-black text-[#18181B]">{kpis.pendingArrivals}</p>
          <p className="mt-1 text-xs text-stone-500">
            {tr('Confirmed awaiting check-in', 'Visszaigazolt, érkezésre vár')}
          </p>
        </div>
      </div>

      {/* Reservations View Toggle (2D Floor | Timeline | List) & Tools */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={tr('Reservations view mode', 'Foglalási nézet')}
            className="inline-flex items-center rounded-2xl border border-stone-300/80 bg-white p-1 shadow-xs"
          >
            {onOpenFloorPlan ? (
              <button
                type="button"
                onClick={onOpenFloorPlan}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black text-stone-700 hover:bg-[#EA580C]/10 hover:text-[#EA580C] transition"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#EA580C]" />
                {tr('2D Floor Plan', '2D Alaprajz')}
              </button>
            ) : (
              <Link
                href={`/staff/pos?slug=${encodeURIComponent(restaurant.slug)}`}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black text-stone-700 hover:bg-[#EA580C]/10 hover:text-[#EA580C] transition"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#EA580C]" />
                {tr('2D Floor Plan', '2D Alaprajz')}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                viewMode === 'timeline'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              {tr('Timeline Grid', 'Idővonal')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                viewMode === 'list'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              {tr('List', 'Lista')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionTooltip
            text={tr(
              "Shows tonight's guest summary, VIPs, dietary alerts, and large parties for pre-shift briefing.",
              'Megjeleníti a mai vendégösszesítőt, VIP vendégeket, allergiajelzéseket és nagyobb társaságokat a műszak előtti eligazításhoz.'
            )}
          >
            <button
              type="button"
              onClick={() => setShowPreShiftModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#18181B]/15 bg-white px-3.5 py-2 text-xs font-black uppercase tracking-wide text-[#18181B] shadow-xs hover:border-[#EA580C] hover:text-[#EA580C] transition"
            >
              <FileText className="h-3.5 w-3.5 text-[#EA580C]" />
              {tr('Pre-Shift Report', 'Műszak előtti jelentés')}
            </button>
          </ActionTooltip>

          <ActionTooltip
            text={tr(
              'Displays guests waiting for an SMS/email notification if a full time slot opens up.',
              'Megjeleníti azokat a vendégeket, akik SMS/e-mail értesítésre várnak, ha egy betelt idősáv felszabadul.'
            )}
          >
            <button
              type="button"
              onClick={() => setShowWaitlistModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2 text-xs font-black uppercase tracking-wide text-[#92400E] shadow-xs hover:bg-[#F59E0B]/20 transition"
            >
              <BellRing className="h-3.5 w-3.5 text-[#EA580C]" />
              {tr('Notify Me Queue', 'Várólista')} ({slotAlerts.filter((a) => a.status === 'waiting').length})
            </button>
          </ActionTooltip>

          {mode === 'admin' && (
            <ActionTooltip
              text={tr(
                'Requires guests to pay an advance deposit (credited to their bill) when booking large tables, plus slot pacing caps.',
                'Előleg fizetését kéri nagyobb asztalok foglalásakor (amelyet levonunk a számlából), valamint idősáv-korlátokat állít be.'
              )}
            >
              <button
                type="button"
                onClick={() => setShowPacingModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 shadow-xs hover:border-[#EA580C] hover:text-[#18181B] transition"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#EA580C]" />
                {tr('Pacing & Rules', 'Ütemezés és szabályok')}
              </button>
            </ActionTooltip>
          )}
        </div>
      </div>

      {viewMode === 'timeline' ? (
        <ReservationTimelineGrid
          restaurant={restaurant}
          tables={initialVenueTables}
          bookings={activeList}
          selectedDate={timelineDate}
          onDateChange={setTimelineDate}
          mode={mode}
          onBookingCreated={(created) => {
            if (dataSource === 'sample') {
              setSampleBookings((prev) => [created, ...prev]);
            } else {
              setLiveBookings((prev) => {
                const next = [created, ...prev];
                onBookingsChange?.(next);
                return next;
              });
            }
          }}
          onBookingUpdated={(updated) => {
            if (dataSource === 'sample') {
              setSampleBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            } else {
              setLiveBookings((prev) => {
                const next = prev.map((b) => (b.id === updated.id ? updated : b));
                onBookingsChange?.(next);
                return next;
              });
              onStatusChanged?.();
            }
          }}
        />
      ) : (
        <>
      {/* Smart Filter Bar & Search */}
      <div className="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-xs space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Status / View Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filterTab === opt.id;
              return active ? (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterTab(opt.id)}
                  className="focus:outline-none"
                >
                  <BrushBadge
                    variant="tag"
                    brushClassName="text-[#18181B]"
                    className="px-4 py-1.5"
                    contentClassName="text-xs font-black uppercase tracking-wide text-white"
                  >
                    {getFilterLabel(opt.id)}
                  </BrushBadge>
                </button>
              ) : (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterTab(opt.id)}
                  className="rounded-full border border-stone-200 bg-[#FAF8F5] px-3.5 py-1.5 text-xs font-bold text-stone-600 hover:border-[#EA580C]/40 hover:text-[#18181B] transition"
                >
                  {getFilterLabel(opt.id)}
                </button>
              );
            })}
          </div>

          {/* Date Picker + Instant Search */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex items-center">
              <CalendarDays className="pointer-events-none absolute left-3 h-4 w-4 text-stone-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label={tr('Filter by booking date', 'Szűrés foglalási dátumra')}
                className="rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 pl-9 pr-3 text-xs font-semibold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="ml-1.5 rounded-lg border border-stone-200 px-2 py-1.5 text-[11px] font-bold text-stone-600 hover:bg-stone-100"
                >
                  {tr('Clear', 'Törlés')}
                </button>
              )}
            </div>

            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr(
                  'Search guest, phone, email or VL-code...',
                  'Vendég, telefon, e-mail vagy VL-kód keresése...'
                )}
                className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] py-2 pl-9 pr-8 text-xs font-medium text-[#18181B] placeholder:text-stone-400 focus:border-[#EA580C] focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                  aria-label={tr('Clear search', 'Keresés törlése')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Booked Guests List */}
      {filteredBookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <CalendarCheck className="mx-auto h-10 w-10 text-stone-300" />
          <h3 className="mt-3 font-display text-lg font-black uppercase text-[#18181B]">
            {tr('No Matching Bookings', 'Nincs találat')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
            {dataSource === 'live' && liveBookings.length === 0
              ? tr(
                  'No live bookings yet. Add a manual booking above or toggle "Sample Preview" to explore the host stand experience.',
                  'Még nincs élő foglalás. Adjon hozzá egy kézi foglalást fent, vagy kapcsolja be a „Minta előnézet” módot a kipróbáláshoz.'
                )
              : tr(
                  'Try adjusting your filter pill, date selection, or search query.',
                  'Próbálja módosítani a szűrőt, a dátumot vagy a keresési kifejezést.'
                )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((booking) => {
            const statusMeta = BOOKING_STATUS_META[booking.status] ?? BOOKING_STATUS_META.confirmed;
            const isBusy = busyBookingId === booking.id;

            return (
              <div
                key={booking.id}
                className="group rounded-3xl border border-stone-200/80 bg-white p-4 sm:p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#EA580C]/40"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Time Slot Badge + Guest Identity */}
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                    {/* Time + Date Block */}
                    <div className="flex shrink-0 items-center justify-between rounded-2xl bg-[#18181B] px-4 py-3 text-white sm:w-28 sm:flex-col sm:items-center sm:justify-center sm:text-center">
                      <span className="font-display text-xl font-black tracking-tight text-[#F59E0B]">
                        {booking.time_slot}
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300 sm:mt-0.5">
                        {formatBookingShortDate(booking.booking_date)}
                      </span>
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-black text-[#18181B]">{booking.guest_name}</h3>
                        <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-bold text-stone-600">
                          {booking.reference_code}
                        </span>
                        {booking.is_vip && (
                          <BrushBadge
                            variant="tag"
                            brushClassName="text-[#F59E0B]/25"
                            className="px-3 py-0.5"
                            contentClassName="gap-1 text-[10px] font-black uppercase tracking-wider text-[#B45309]"
                          >
                            <Crown className="h-3 w-3 text-[#EA580C]" />
                            {tr('VIP Repeat', 'VIP törzsvendég')}
                          </BrushBadge>
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {getStatusLabel(booking.status)}
                        </span>
                        {(() => {
                          const srcKey = booking.booking_source || 'direct';
                          const srcMeta = BOOKING_SOURCE_META[srcKey] ?? {
                            label: srcKey,
                            badgeClass: 'bg-stone-100 text-stone-600 border border-stone-200',
                          };
                          return (
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${srcMeta.badgeClass}`}
                            >
                              {getSourceLabel(srcKey, srcMeta.label)}
                            </span>
                          );
                        })()}
                        {booking.deposit_required && booking.deposit_status === 'paid' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                            <CreditCard className="h-3 w-3" />
                            {tr(
                              `Deposit Paid (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`,
                              `Előleg fizetve (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`
                            )}
                          </span>
                        )}
                        {booking.deposit_required && booking.deposit_status === 'forfeited' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10px] font-black text-red-700">
                            <CreditCard className="h-3 w-3" />
                            {tr(
                              `Deposit Retained (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`,
                              `Előleg megtartva (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`
                            )}
                          </span>
                        )}
                        {booking.deposit_required && booking.deposit_status === 'pending' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <CreditCard className="h-3 w-3" />
                            {tr(
                              `Deposit Pending (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`,
                              `Előleg függőben (${formatPrice(Number(booking.deposit_amount || 0), restaurant.currency || 'HUF')})`
                            )}
                          </span>
                        )}
                      </div>

                      {/* Contact & Party / Service */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#18181B]">
                          <Users className="h-3.5 w-3.5 text-[#EA580C]" />
                          {booking.party_size}{' '}
                          {booking.party_size === 1
                            ? tr('Guest', 'vendég')
                            : tr('Guests', 'vendég')}
                          {booking.service_or_table ? ` · ${booking.service_or_table}` : ''}
                        </span>
                        {booking.guest_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 text-stone-400" />
                            {booking.guest_phone}
                          </span>
                        )}
                        {booking.guest_email && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="h-3 w-3 text-stone-400" />
                            {booking.guest_email}
                          </span>
                        )}
                      </div>

                      {/* Highlighted Special Note */}
                      {booking.notes && (
                        <div className="inline-flex items-start gap-1.5 rounded-xl border border-[#EA580C]/20 bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-stone-800">
                          <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                          <span>{booking.notes}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: 1-Click Host / Owner Status Actions */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 lg:border-t-0 lg:pt-0">
                    {(booking.status === 'confirmed' || booking.status === 'no_show') && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusUpdate(booking, 'checked_in')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-black text-white shadow-xs hover:bg-[#C2410C] disabled:opacity-50 transition"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {tr('Check-In / Seat', 'Bejelentkeztetés / Ültetés')}
                        </button>
                        {onOpenFloorPlan ? (
                          <button
                            type="button"
                            onClick={onOpenFloorPlan}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition"
                          >
                            <LayoutGrid className="h-3.5 w-3.5 text-[#EA580C]" />
                            {tr('Assign Table', 'Asztal kiosztása')}
                          </button>
                        ) : (
                          <Link
                            href={`/staff/pos?slug=${encodeURIComponent(restaurant.slug)}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition"
                          >
                            <LayoutGrid className="h-3.5 w-3.5 text-[#EA580C]" />
                            {tr('Assign Table', 'Asztal kiosztása')}
                          </Link>
                        )}
                      </>
                    )}

                    {(booking.status === 'checked_in' || booking.status === 'confirmed') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusUpdate(booking, 'completed')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {tr('Complete', 'Teljesítve')}
                      </button>
                    )}

                    {booking.status === 'confirmed' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusUpdate(booking, 'no_show')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {booking.deposit_required && booking.deposit_status === 'paid'
                            ? tr('Mark No-Show (Retain Deposit)', 'Nem jelent meg (Előleg megtartása)')
                            : tr('No-Show', 'Nem jelent meg')}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusUpdate(booking, 'cancelled')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-500 hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition"
                        >
                          {tr('Cancel', 'Törlés')}
                        </button>
                      </>
                    )}

                    {mode === 'admin' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteBooking(booking)}
                        title={tr('Remove booking', 'Foglalás törlése')}
                        aria-label={tr(
                          `Remove booking for ${booking.guest_name}`,
                          `${booking.guest_name} foglalásának törlése`
                        )}
                        className="inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-stone-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Add Manual Booking / Walk-In Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-booking-title"
        >
          <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-[#FAF8F5] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <BrushBadge
                  variant="tag"
                  brushClassName="text-[#EA580C]/15"
                  className="px-3 py-0.5"
                  contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
                >
                  {mode === 'staff' ? tr('HOST STAND', 'RECEPCIÓ') : tr('NEW RESERVATION', 'ÚJ FOGLALÁS')}
                </BrushBadge>
                <h3
                  id="add-booking-title"
                  className="mt-2 font-display text-xl font-black uppercase text-[#18181B]"
                >
                  {mode === 'staff'
                    ? tr('Add Walk-In or Booking', 'Betérő vagy foglalás hozzáadása')
                    : tr('Add Manual Booking', 'Kézi foglalás hozzáadása')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-[#18181B]"
                aria-label={tr('Close modal', 'Ablak bezárása')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                  {tr('Guest Full Name *', 'Vendég teljes neve *')}
                </label>
                <input
                  type="text"
                  required
                  value={formGuestName}
                  onChange={(e) => setFormGuestName(e.target.value)}
                  placeholder={tr('e.g. Marco Rossi', 'pl. Kovács János')}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Phone Number', 'Telefonszám')}
                  </label>
                  <input
                    type="tel"
                    value={formGuestPhone}
                    onChange={(e) => setFormGuestPhone(e.target.value)}
                    placeholder="+36 30 123 4567"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Email (VIP Auto-Match)', 'E-mail (VIP automatikus egyezés)')}
                  </label>
                  <input
                    type="email"
                    value={formGuestEmail}
                    onChange={(e) => setFormGuestEmail(e.target.value)}
                    placeholder={tr('guest@example.com', 'vendeg@pelda.hu')}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Date *', 'Dátum *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Time Slot *', 'Idősáv *')}
                  </label>
                  <input
                    type="time"
                    required
                    value={formTimeSlot}
                    onChange={(e) => setFormTimeSlot(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Party / Guests *', 'Létszám (fő) *')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={formPartySize}
                    onChange={(e) => setFormPartySize(Number(e.target.value))}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Table or Service', 'Asztal vagy szolgáltatás')}
                  </label>
                  <input
                    type="text"
                    value={formServiceOrTable}
                    onChange={(e) => setFormServiceOrTable(e.target.value)}
                    placeholder={tr(
                      'e.g. Table 4 · Terrace or Haircut + Beard',
                      'pl. 4-es asztal · Terasz vagy Hajvágás'
                    )}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                    {tr('Initial Status', 'Kezdő állapot')}
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as 'confirmed' | 'checked_in')}
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                  >
                    <option value="confirmed">{tr('Confirmed (Upcoming)', 'Visszaigazolva (Közelgő)')}</option>
                    <option value="checked_in">{tr('Checked-In / Seated Now', 'Bejelentkezve / Azonnal asztalnál')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-700">
                  {tr('Special Requests / Dietary / Notes', 'Különleges kérések / Allergia / Megjegyzés')}
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={tr(
                    'e.g. Birthday dinner · Nut allergy · Window seat',
                    'pl. Születésnapi vacsora · Mogyoróallergia · Ablak melletti asztal'
                  )}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-[#18181B] focus:border-[#EA580C] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-100"
                >
                  {tr('Cancel', 'Mégse')}
                </button>
                <button
                  type="submit"
                  disabled={creating || !formGuestName.trim()}
                  className="rounded-xl bg-[#EA580C] px-5 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition"
                >
                  {creating ? tr('Saving...', 'Mentés...') : tr('Save Reservation', 'Foglalás mentése')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPreShiftModal && (
        <PreShiftReportModal
          restaurant={restaurant}
          bookings={activeList}
          customers={customers}
          onClose={() => setShowPreShiftModal(false)}
        />
      )}

      {showPacingModal && mode === 'admin' && (
        <PacingSettingsModal
          initialPacing={pacing}
          currency={restaurant.currency || 'HUF'}
          onSaved={(nextPacing) => {
            setPacing(nextPacing);
            setFeedbackBanner({
              type: 'success',
              text: tr(
                `Updated pacing (${nextPacing.maxGuestsPerSlot} guests/slot, ${nextPacing.minPartySize}–${nextPacing.maxPartySize} party, auto-assign ${nextPacing.autoAssignTable ? 'ON' : 'OFF'}).`,
                `Ütemezés frissítve (${nextPacing.maxGuestsPerSlot} vendég/idősáv, ${nextPacing.minPartySize}–${nextPacing.maxPartySize} fő, automatikus kiosztás ${nextPacing.autoAssignTable ? 'BE' : 'KI'}).`
              ),
            });
          }}
          onClose={() => setShowPacingModal(false)}
        />
      )}

      {showWaitlistModal && (
        <WaitlistQueueModal
          alerts={slotAlerts}
          restaurantSlug={restaurant.slug}
          mode={mode}
          onAlertUpdated={(updated) =>
            setSlotAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
          }
          onClose={() => setShowWaitlistModal(false)}
        />
      )}
    </div>
  );
}
