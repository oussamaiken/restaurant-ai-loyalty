'use client';

import { useState } from 'react';
import Link from 'next/link';
import { KeyRound, Receipt, ShieldCheck } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { FloorPlanWorkspace } from '@/components/floor/FloorPlanWorkspace';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { StaffNavBar } from '@/components/staff/StaffNavBar';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { Booking, PaymentTiming, Restaurant, VenueTable } from '@/types/database';

type StaffPosRestaurant = Pick<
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

interface StaffPosClientProps {
  initialRestaurant: StaffPosRestaurant | null;
  initialAuthenticated: boolean;
  initialVenueTables: VenueTable[];
  initialFloorTableAvailable: boolean;
  initialBookings: Booking[];
  initialTakeawayOpen?: boolean;
}

export function StaffPosClient({
  initialRestaurant,
  initialAuthenticated,
  initialVenueTables,
  initialFloorTableAvailable,
  initialBookings,
  initialTakeawayOpen = false,
}: StaffPosClientProps) {
  const { tr } = useLanguage();
  const [restaurant, setRestaurant] = useState<StaffPosRestaurant | null>(initialRestaurant);
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [venueTables, setVenueTables] = useState<VenueTable[]>(initialVenueTables);
  const [floorTableAvailable, setFloorTableAvailable] = useState(initialFloorTableAvailable);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
  const [takeawaySignal, setTakeawaySignal] = useState(initialTakeawayOpen ? 1 : 0);

  const [slugInput, setSlugInput] = useState(initialRestaurant?.slug ?? '');
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [pinError, setPinError] = useState('');

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    const targetSlug = (restaurant?.slug || slugInput).trim();
    if (!targetSlug) {
      setPinError(tr('Please enter your restaurant slug.', 'Kérjük, add meg az étterem azonosítóját (slug).'));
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

      const [floorRes, bookingsRes] = await Promise.all([
        fetch(`/api/staff/floor-plan?restaurantSlug=${encodeURIComponent(targetSlug)}`),
        fetch(`/api/staff/bookings?restaurantSlug=${encodeURIComponent(targetSlug)}`),
      ]);
      const floorData = (await floorRes.json().catch(() => ({}))) as {
        tables?: VenueTable[];
        floorTableAvailable?: boolean;
      };
      const bookingsData = (await bookingsRes.json().catch(() => ({}))) as {
        restaurant?: StaffPosRestaurant;
        bookings?: Booking[];
        error?: string;
      };

      if (!bookingsRes.ok) {
        setPinError(
          bookingsData.error ||
            tr('Could not load restaurant POS.', 'Nem sikerült betölteni az éttermi POS rendszert.')
        );
        return;
      }

      if (bookingsData.restaurant) {
        setRestaurant(bookingsData.restaurant);
        setSlugInput(bookingsData.restaurant.slug);
      }
      if (floorRes.ok && floorData.tables) {
        setVenueTables(floorData.tables);
        setFloorTableAvailable(floorData.floorTableAvailable ?? true);
      }
      setBookings(bookingsData.bookings ?? []);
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

  async function handleLockPos() {
    if (restaurant?.slug) {
      await fetch(`/api/staff/verify-pin?restaurantSlug=${encodeURIComponent(restaurant.slug)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    setAuthenticated(false);
    setBookings([]);
    setVenueTables([]);
  }

  if (!authenticated || !restaurant) {
    return (
      <div className="min-h-screen w-full bg-[#FAF8F5] px-4 py-10 text-[#18181B]">
        <div className="mx-auto max-w-md">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <VisitLoopLogo tone="on-light" />
            </Link>
            <div className="flex items-center gap-2">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#EA580C]/15"
                className="px-3.5 py-1"
                contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {tr('CASHIER POS TERMINAL', 'KASSZA POS TERMINÁL')}
              </BrushBadge>
              <LanguageToggle />
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-7 shadow-xl shadow-stone-900/5">
            <div className="mb-5 flex items-center gap-3">
              {restaurant ? (
                <RestaurantAvatar
                  name={restaurant.name}
                  logoUrl={restaurant.logo_url}
                  primaryColor={restaurant.brand_primary_color}
                  sizeClass="h-12 w-12"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#18181B] text-[#F59E0B]">
                  <Receipt className="h-6 w-6" />
                </div>
              )}
              <div>
                <h1 className="text-xl font-black tracking-tight text-[#18181B]">
                  {restaurant ? `${restaurant.name} POS` : tr('Staff Cashier POS', 'Személyzeti Kassza POS')}
                </h1>
                <p className="text-xs font-medium text-stone-500">
                  {tr(
                    'Enter your 4-digit Staff PIN to open tables, ring orders, and settle checks',
                    'Add meg a 4 jegyű személyzeti PIN-kódot az asztalok megnyitásához, rendelésfelvételhez és fizettetéshez'
                  )}
                </p>
              </div>
            </div>

            <div className="my-4 h-px bg-stone-100" />

            <form onSubmit={handleUnlock} className="space-y-4">
              {!restaurant?.slug && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                    {tr('Restaurant Slug', 'Étterem azonosító (Slug)')}
                  </label>
                  <input
                    type="text"
                    required
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder={tr('e.g. trattoriamaestrale', 'pl. trattoriamaestrale')}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold text-[#18181B] outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
                  <KeyRound className="h-3.5 w-3.5 text-[#EA580C]" />
                  {tr('4-Digit Staff / Cashier PIN', '4 jegyű személyzeti / pénztáros PIN')}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  autoFocus
                  className="w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.45em] text-[#18181B] outline-none focus:border-[#EA580C]"
                />
              </div>

              {pinError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {pinError}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying || pin.trim().length < 4}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-4 text-sm font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {verifying
                  ? tr('Unlocking POS...', 'POS feloldása...')
                  : tr('Unlock Full-Screen Floor & POS', 'Teljes képernyős Asztaltérkép és POS feloldása')}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4 text-xs font-semibold text-stone-500">
              <Link href="/staff/kitchen" className="hover:text-[#EA580C]">
                {tr('Kitchen Display (KDS)', 'Konyhai Kijelző (KDS)')}
              </Link>
              <Link href="/staff/bookings" className="hover:text-[#EA580C]">
                {tr('Host Check-In', 'Vendégfogadás')}
              </Link>
              <Link href="/admin" className="hover:text-[#EA580C]">
                {tr('Owner Login', 'Tulajdonosi belépés')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#FAF8F5] text-[#18181B]">
      <StaffNavBar
        restaurant={restaurant}
        activeSection="pos"
        subtitle={tr('Cashier Floor & POS', 'Pénztár és Asztaltérkép')}
        onNewTakeaway={() => setTakeawaySignal((s) => s + 1)}
        onLock={() => void handleLockPos()}
      />

      <main className="w-full max-w-full overflow-x-hidden px-3 py-4 sm:px-6">
        <FloorPlanWorkspace
          restaurant={restaurant}
          initialTables={venueTables}
          floorTableAvailable={floorTableAvailable}
          bookings={bookings}
          mode="staff"
          openTakeawaySignal={takeawaySignal}
        />
      </main>
    </div>
  );
}
