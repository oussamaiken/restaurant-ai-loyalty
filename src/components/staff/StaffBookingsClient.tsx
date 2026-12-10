'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, Gift, KeyRound, ShieldCheck } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { CurvedHandArrow, SparkleDoodleBurst } from '@/components/HandDrawnAccents';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { StaffNavBar } from '@/components/staff/StaffNavBar';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { BookingsManager } from '@/components/bookings/BookingsManager';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { Booking, PaymentTiming, Restaurant, SlotAlert, VenueTable } from '@/types/database';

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

interface StaffBookingsClientProps {
  initialRestaurant: StaffBookingRestaurant | null;
  initialAuthenticated: boolean;
  initialBookings: Booking[];
  initialTableAvailable: boolean;
  initialVenueTables?: VenueTable[];
  initialFloorTableAvailable?: boolean;
  initialSlotAlerts?: SlotAlert[];
}

export function StaffBookingsClient({
  initialRestaurant,
  initialAuthenticated,
  initialBookings,
  initialTableAvailable,
  initialVenueTables = [],
  initialFloorTableAvailable = true,
  initialSlotAlerts = [],
}: StaffBookingsClientProps) {
  const { tr } = useLanguage();
  const [restaurant, setRestaurant] = useState<StaffBookingRestaurant | null>(initialRestaurant);
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
  const [tableAvailable, setTableAvailable] = useState(initialTableAvailable);
  const [venueTables, setVenueTables] = useState<VenueTable[]>(initialVenueTables);
  const [floorTableAvailable, setFloorTableAvailable] = useState(initialFloorTableAvailable);
  const [slotAlerts, setSlotAlerts] = useState<SlotAlert[]>(initialSlotAlerts);

  const [slugInput, setSlugInput] = useState(initialRestaurant?.slug ?? '');
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [pinError, setPinError] = useState('');

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    const targetSlug = (restaurant?.slug || slugInput).trim();
    if (!targetSlug) {
      setPinError(
        tr('Please enter your business venue slug.', 'Kérjük, add meg az üzlethelyiség azonosítóját (slug).')
      );
      return;
    }

    setVerifying(true);
    setPinError('');

    try {
      const verifyRes = await fetch('/api/staff/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: targetSlug,
          pin: pin.trim(),
        }),
      });
      const verifyData = (await verifyRes.json().catch(() => ({}))) as { error?: string };

      if (!verifyRes.ok) {
        setPinError(
          verifyData.error ||
            tr(
              'Invalid Staff PIN. Check your Owner Dashboard.',
              'Érvénytelen személyzeti PIN. Ellenőrizd a Tulajdonosi Vezérlőpulton.'
            )
        );
        return;
      }

      const [bookingsRes, floorRes, alertsRes] = await Promise.all([
        fetch(`/api/staff/bookings?restaurantSlug=${encodeURIComponent(targetSlug)}`),
        fetch(`/api/staff/floor-plan?restaurantSlug=${encodeURIComponent(targetSlug)}`),
        fetch(`/api/staff/slot-alerts?restaurantSlug=${encodeURIComponent(targetSlug)}`),
      ]);
      const bookingsData = (await bookingsRes.json().catch(() => ({}))) as {
        restaurant?: StaffBookingRestaurant;
        bookings?: Booking[];
        tableAvailable?: boolean;
        error?: string;
      };
      const floorData = (await floorRes.json().catch(() => ({}))) as {
        tables?: VenueTable[];
        floorTableAvailable?: boolean;
      };
      const alertsData = (await alertsRes.json().catch(() => ({}))) as {
        alerts?: SlotAlert[];
      };

      if (!bookingsRes.ok) {
        setPinError(
          bookingsData.error ||
            tr('Could not load host stand bookings.', 'Nem sikerült betölteni a foglalásokat.')
        );
        return;
      }

      if (bookingsData.restaurant) {
        setRestaurant(bookingsData.restaurant);
        setSlugInput(bookingsData.restaurant.slug);
      }
      setBookings(bookingsData.bookings ?? []);
      setTableAvailable(bookingsData.tableAvailable ?? true);
      if (floorRes.ok && floorData.tables) {
        setVenueTables(floorData.tables);
        setFloorTableAvailable(floorData.floorTableAvailable ?? true);
      }
      if (alertsRes.ok && alertsData.alerts) {
        setSlotAlerts(alertsData.alerts);
      }
      setAuthenticated(true);
      setPin('');
    } catch {
      setPinError(
        tr(
          'Network error verifying Staff PIN. Please try again.',
          'Hálózati hiba a személyzeti PIN ellenőrzésekor. Kérjük, próbáld újra.'
        )
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleLockStand() {
    if (restaurant?.slug) {
      await fetch(`/api/staff/verify-pin?restaurantSlug=${encodeURIComponent(restaurant.slug)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    setAuthenticated(false);
    setPin('');
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#FAF8F5] text-[#18181B]">
      {authenticated && restaurant ? (
        <StaffNavBar
          restaurant={restaurant}
          activeSection="bookings"
          subtitle={tr('Host Stand & Bookings', 'Recepció és Foglalások')}
          onLock={() => void handleLockStand()}
          extraControls={
            <Link
              href={`/staff/${restaurant.slug}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <Gift className="h-3.5 w-3.5 text-[#F59E0B]" />
              {tr('Redemption', 'Beváltás')}
            </Link>
          }
        />
      ) : (
        <>
          <header className="bg-[#18181B] text-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3.5">
                <Link href="/" className="shrink-0">
                  <VisitLoopLogo tone="on-dark" subtitle={tr('Host Check-In', 'Vendégfogadás')} />
                </Link>

                {restaurant && (
                  <>
                    <span className="hidden h-7 w-px bg-white/15 sm:block" aria-hidden="true" />
                    <div className="flex items-center gap-2.5">
                      <RestaurantAvatar
                        name={restaurant.name}
                        logoUrl={restaurant.logo_url}
                        primaryColor={restaurant.brand_primary_color}
                        sizeClass="h-9 w-9"
                      />
                      <div>
                        <p className="text-sm font-black leading-tight text-white">{restaurant.name}</p>
                        <p className="text-[11px] font-medium text-stone-400">
                          /{restaurant.slug} · {tr('Host Stand', 'Recepció')}
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <LanguageToggle />
                {restaurant && (
                  <Link
                    href={`/staff/${restaurant.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
                  >
                    <Gift className="h-3.5 w-3.5 text-[#F59E0B]" />
                    {tr('Redemption Terminal', 'Beváltó terminál')}
                  </Link>
                )}
              </div>
            </div>
          </header>
          <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip />
        </>
      )}

      <main
        className={
          authenticated && restaurant
            ? 'w-full max-w-full overflow-x-hidden px-3 pb-14 pt-4 sm:px-6'
            : 'mx-auto max-w-6xl px-4 pb-16 pt-2 sm:px-6'
        }
      >
        {!authenticated || !restaurant ? (
          <div className="mx-auto max-w-md pt-2">
            <div className="mb-4 flex items-center justify-center gap-2">
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#EA580C]/15"
                className="shrink-0 px-5 py-1.5"
                contentClassName="gap-1.5 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#EA580C]"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                {tr('HOST STAND CHECK-IN', 'RECEPCIÓS ÉRKEZTETÉS')}
              </BrushBadge>
              <SparkleDoodleBurst color="#F59E0B" className="h-8 w-8 shrink-0" />
            </div>

            <div className="relative rounded-3xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm">
              <CurvedHandArrow
                color="#EA580C"
                direction="down-right"
                className="hidden sm:inline-flex absolute -left-14 top-8 scale-90"
              />

              <div className="text-center">
                {restaurant ? (
                  <div className="mx-auto mb-3 flex justify-center">
                    <RestaurantAvatar
                      name={restaurant.name}
                      logoUrl={restaurant.logo_url}
                      primaryColor={restaurant.brand_primary_color}
                      sizeClass="h-14 w-14"
                      textClass="text-xl"
                      roundedClass="rounded-2xl"
                    />
                  </div>
                ) : (
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#18181B] text-[#F59E0B]">
                    <CalendarCheck className="h-7 w-7" />
                  </div>
                )}

                <h1 className="font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
                  {restaurant
                    ? `${restaurant.name} ${tr('Host Stand', 'Recepció')}`
                    : tr('Host & Staff Check-In', 'Recepciós és Személyzeti Belépés')}
                </h1>
                <p className="mt-1.5 text-xs text-stone-500">
                  {tr(
                    "Enter your 4-digit Staff PIN to view today's booked guests, check in arrivals, and manage walk-ins.",
                    'Add meg a 4 jegyű személyzeti PIN-kódot a mai foglalások megtekintéséhez, az érkező vendégek beléptetéséhez és a betérő vendégek kezeléséhez.'
                  )}
                </p>
              </div>

              <form onSubmit={handleUnlock} className="mt-6 space-y-4">
                {!restaurant && (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-stone-700">
                      {tr('Venue Slug', 'Helyszín azonosító (Slug)')}
                    </label>
                    <input
                      type="text"
                      required
                      value={slugInput}
                      onChange={(e) => setSlugInput(e.target.value)}
                      placeholder={tr('e.g. madame', 'pl. madame')}
                      className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-stone-700">
                    <span>{tr('4-Digit Staff PIN', '4 jegyű személyzeti PIN')}</span>
                    <KeyRound className="h-3.5 w-3.5 text-[#EA580C]" />
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••"
                    className="w-full rounded-2xl border border-stone-300 bg-[#FAF8F5] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.5em] text-[#18181B] focus:border-[#EA580C] focus:bg-white focus:outline-none"
                  />
                </div>

                {pinError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-700">
                    {pinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full rounded-2xl bg-[#EA580C] py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition"
                >
                  {verifying
                    ? tr('Verifying PIN...', 'PIN ellenőrzése...')
                    : tr('Unlock Host Check-In View', 'Recepciós nézet feloldása')}
                </button>
              </form>

              <p className="mt-5 text-center text-[11px] text-stone-500">
                {tr(
                  'Owners can view or change the 4-digit Staff PIN inside',
                  'A tulajdonosok itt tekinthetik meg vagy módosíthatják a 4 jegyű személyzeti PIN-kódot:'
                )}{' '}
                <Link href="/admin" className="font-bold text-[#EA580C] hover:underline">
                  {tr('Owner Dashboard', 'Tulajdonosi Vezérlőpult')}
                </Link>
                .
              </p>
            </div>
          </div>
        ) : (
          <BookingsManager
            restaurant={restaurant}
            initialBookings={bookings}
            tableAvailable={tableAvailable}
            initialVenueTables={venueTables}
            floorTableAvailable={floorTableAvailable}
            initialSlotAlerts={slotAlerts}
            mode="staff"
          />
        )}
      </main>
    </div>
  );
}
