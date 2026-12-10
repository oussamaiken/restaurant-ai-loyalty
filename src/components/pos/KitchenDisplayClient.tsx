'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  ChefHat,
  Clock,
  ExternalLink,
  Flame,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { StaffNavBar } from '@/components/staff/StaffNavBar';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { useLanguage } from '@/lib/i18n';
import { computeElapsedMinutes, formatElapsedBadge, KITCHEN_STAGE_META } from '@/lib/pos';
import type { KitchenStage, Restaurant, TableOrderWithItems } from '@/types/database';

type KdsRestaurant = Pick<
  Restaurant,
  'id' | 'name' | 'slug' | 'business_category' | 'brand_primary_color' | 'brand_accent_color' | 'logo_url'
>;

interface KitchenDisplayClientProps {
  initialRestaurant: KdsRestaurant | null;
  initialAuthenticated: boolean;
  initialOrders: TableOrderWithItems[];
  initialPosTablesAvailable: boolean;
}

type KdsFilter = 'active' | 'received' | 'preparing' | 'ready' | 'picked_up';

function playKitchenBell() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch {
    // Audio playback blocked before user interaction
  }
}

export function KitchenDisplayClient({
  initialRestaurant,
  initialAuthenticated,
  initialOrders,
  initialPosTablesAvailable,
}: KitchenDisplayClientProps) {
  const { t } = useLanguage();
  const [restaurant, setRestaurant] = useState<KdsRestaurant | null>(initialRestaurant);
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [orders, setOrders] = useState<TableOrderWithItems[]>(initialOrders);
  const [posTablesAvailable, setPosTablesAvailable] = useState(initialPosTablesAvailable);

  const [slugInput, setSlugInput] = useState(initialRestaurant?.slug ?? '');
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [pinError, setPinError] = useState('');

  const [stageFilter, setStageFilter] = useState<KdsFilter>('active');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toLocaleTimeString());
  const [, setTick] = useState(0);
  const knownOrderIdsRef = useRef<Set<string>>(new Set(initialOrders.map((o) => o.id)));

  // Refresh elapsed timer badges every 15s
  useEffect(() => {
    const timer = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const restaurantSlug = restaurant?.slug;

  const fetchKdsOrders = useCallback(async () => {
    if (!authenticated || !restaurantSlug) return;
    try {
      const res = await fetch(
        `/api/staff/orders?restaurantSlug=${encodeURIComponent(restaurantSlug)}&kitchen=true`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as {
        orders?: TableOrderWithItems[];
        posTablesAvailable?: boolean;
      };
      if (typeof data.posTablesAvailable === 'boolean') {
        setPosTablesAvailable(data.posTablesAvailable);
      }
      if (Array.isArray(data.orders)) {
        const nextOrders = data.orders;
        const hasNewTicket = nextOrders.some(
          (o) => !knownOrderIdsRef.current.has(o.id) && o.kitchen_stage === 'received'
        );
        knownOrderIdsRef.current = new Set(nextOrders.map((o) => o.id));
        setOrders(nextOrders);
        setLastSyncedAt(new Date().toLocaleTimeString());
        if (hasNewTicket && soundEnabled) {
          playKitchenBell();
        }
      }
    } catch {
      // Ignore transient poll glitches
    }
  }, [authenticated, restaurantSlug, soundEnabled]);

  useEffect(() => {
    if (!authenticated) return;
    const interval = window.setInterval(() => {
      void fetchKdsOrders();
    }, 4000);
    return () => window.clearInterval(interval);
  }, [authenticated, fetchKdsOrders]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    const targetSlug = (restaurant?.slug || slugInput).trim();
    if (!targetSlug) {
      setPinError('Please enter your restaurant slug.');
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
        setPinError(verifyData.error || 'Invalid Staff PIN. Check your Owner Dashboard.');
        return;
      }

      const ordersRes = await fetch(
        `/api/staff/orders?restaurantSlug=${encodeURIComponent(targetSlug)}&kitchen=true`,
        { cache: 'no-store' }
      );
      const ordersData = (await ordersRes.json().catch(() => ({}))) as {
        orders?: TableOrderWithItems[];
        posTablesAvailable?: boolean;
        error?: string;
      };
      if (!ordersRes.ok) {
        setPinError(ordersData.error || 'Could not load kitchen tickets.');
        return;
      }

      if (!restaurant) {
        setRestaurant({
          id: 'verified',
          name: targetSlug,
          slug: targetSlug,
          business_category: 'restaurant',
          brand_primary_color: '#EA580C',
          brand_accent_color: '#F59E0B',
          logo_url: '',
        });
      }

      const fetched = ordersData.orders ?? [];
      knownOrderIdsRef.current = new Set(fetched.map((o) => o.id));
      setOrders(fetched);
      setPosTablesAvailable(ordersData.posTablesAvailable ?? true);
      setAuthenticated(true);
      setPin('');
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch {
      setPinError('Network error verifying Staff PIN. Please try again.');
    } finally {
      setVerifying(false);
    }
  }

  async function handleLockKds() {
    if (restaurant?.slug) {
      await fetch(`/api/staff/verify-pin?restaurantSlug=${encodeURIComponent(restaurant.slug)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    setAuthenticated(false);
    setOrders([]);
  }

  async function handleAdvanceStage(order: TableOrderWithItems, nextStage: KitchenStage) {
    if (!restaurant?.slug) return;
    setUpdatingOrderId(order.id);
    try {
      const res = await fetch('/api/staff/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderId: order.id,
          action: 'update_stage',
          kitchenStage: nextStage,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        order?: TableOrderWithItems;
      };
      if (res.ok && data.order) {
        setOrders((prev) => prev.map((o) => (o.id === order.id ? data.order! : o)));
      }
    } finally {
      setUpdatingOrderId(null);
    }
  }

  const counts = useMemo(() => {
    const received = orders.filter((o) => o.kitchen_stage === 'received').length;
    const preparing = orders.filter((o) => o.kitchen_stage === 'preparing').length;
    const ready = orders.filter((o) => o.kitchen_stage === 'ready').length;
    const activeOrders = orders.filter((o) => o.kitchen_stage !== 'picked_up');
    const avgMinutes =
      activeOrders.length > 0
        ? Math.round(
            activeOrders.reduce((acc, o) => acc + computeElapsedMinutes(o.opened_at), 0) /
              activeOrders.length
          )
        : 0;
    return {
      active: activeOrders.length,
      received,
      preparing,
      ready,
      avgMinutes,
    };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (stageFilter === 'active') return o.kitchen_stage !== 'picked_up';
      return o.kitchen_stage === stageFilter;
    });
  }, [orders, stageFilter]);

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] px-4 py-10 text-[#18181B]">
        <div className="mx-auto max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2">
              <VisitLoopLogo tone="on-light" />
            </Link>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3.5 py-1"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              KITCHEN DISPLAY
            </BrushBadge>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-7 shadow-xl shadow-stone-900/5">
            <div className="mb-5 flex items-center gap-3">
              {restaurant ? (
                <RestaurantAvatar name={restaurant.name} logoUrl={restaurant.logo_url} sizeClass="h-12 w-12" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#18181B] text-[#F59E0B]">
                  <ChefHat className="h-6 w-6" />
                </div>
              )}
              <div>
                <h1 className="text-xl font-black tracking-tight text-[#18181B]">
                  {restaurant ? restaurant.name : 'Kitchen Display System'}
                </h1>
                <p className="text-xs font-medium text-stone-500">
                  Enter your 4-digit Staff PIN to open live kitchen tickets
                </p>
              </div>
            </div>

            <div className="my-4 h-px bg-stone-100" />

            <form onSubmit={handleUnlock} className="space-y-4">
              {!restaurant?.slug && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                    Restaurant Slug
                  </label>
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="e.g. demo-bistro"
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold text-[#18181B] outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-600">
                  <KeyRound className="h-3.5 w-3.5 text-[#EA580C]" />
                  4-Digit Kitchen / Staff PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  autoFocus
                  className="w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.4em] text-[#18181B] outline-none focus:border-[#EA580C]"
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
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3.5 text-sm font-black text-white shadow-sm transition hover:bg-[#DC4A05] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {verifying ? 'Unlocking KDS...' : 'Unlock Kitchen Display'}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4 text-xs font-semibold text-stone-500">
              <Link href="/staff/bookings" className="hover:text-[#EA580C]">
                Open Host Stand
              </Link>
              <Link href="/admin" className="hover:text-[#EA580C]">
                Owner Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#FAF8F5] text-[#18181B]">
      {/* Persistent Staff Switcher Bar */}
      <StaffNavBar
        restaurant={{
          name: restaurant?.name || 'Kitchen Display',
          slug: restaurant?.slug || slugInput || 'demo',
          logo_url: restaurant?.logo_url,
          brand_primary_color: restaurant?.brand_primary_color,
        }}
        activeSection="kitchen"
        subtitle={`KDS Live • Synced ${lastSyncedAt}`}
        onLock={handleLockKds}
        extraControls={
          <>
            <ActionTooltip
              text="Toggles audible chime alerts whenever a new kitchen ticket arrives."
              placement="bottom"
            >
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playKitchenBell();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  soundEnabled
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                    : 'border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
                }`}
              >
                {soundEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                {soundEnabled ? t('kds.bellOn') : t('kds.bellOff')}
              </button>
            </ActionTooltip>

            <ActionTooltip
              text="Immediately refreshes incoming kitchen tickets without waiting for auto-sync."
              placement="bottom"
            >
              <button
                type="button"
                onClick={() => void fetchKdsOrders()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-bold text-stone-200 hover:bg-stone-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('kds.sync')}
              </button>
            </ActionTooltip>
          </>
        }
      />

      <main className="w-full max-w-full overflow-x-hidden space-y-5 px-4 py-6 sm:px-6">
        {!posTablesAvailable && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
            POS &amp; KDS database tables (`table_orders`, `table_order_items`) have not been migrated
            in Supabase yet. Run `supabase/migrations/add_pos_and_order_tracking.sql` first.
          </div>
        )}

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {t('kds.newReceived')}
            </p>
            <p className="mt-1 text-3xl font-black text-[#EA580C]">{counts.received}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {t('kds.cookingNow')}
            </p>
            <p className="mt-1 text-3xl font-black text-[#F59E0B]">{counts.preparing}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {t('kds.readyBuzzing')}
            </p>
            <p className="mt-1 text-3xl font-black text-emerald-600">{counts.ready}</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {t('kds.avgWaitTime')}
            </p>
            <p className="mt-1 text-3xl font-black text-[#18181B]">{counts.avgMinutes}m</p>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'active', label: `${t('kds.activeQueue')} (${counts.active})` },
              { id: 'received', label: `${t('kds.received')} (${counts.received})` },
              { id: 'preparing', label: `${t('kds.preparing')} (${counts.preparing})` },
              { id: 'ready', label: `${t('kds.ready')} (${counts.ready})` },
              { id: 'picked_up', label: t('kds.servedPickedUp') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStageFilter(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                stageFilter === tab.id
                  ? 'bg-[#18181B] text-white shadow-sm'
                  : 'border border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* KDS Ticket Cards Grid */}
        {visibleOrders.length === 0 ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center">
            <UtensilsCrossed className="mb-3 h-10 w-10 text-[#EA580C]/60" />
            <h2 className="text-lg font-black text-[#18181B]">{t('kds.queueClear')}</h2>
            <p className="mt-1 max-w-md text-xs text-stone-500">
              New tickets sent from any table on the Floor Plan or Takeaway POS appear here
              automatically every 4 seconds.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleOrders.map((order) => {
              const stageMeta = KITCHEN_STAGE_META[order.kitchen_stage];
              const elapsedMins = computeElapsedMinutes(order.opened_at);
              const isOverdue = elapsedMins >= 15 && (order.kitchen_stage === 'received' || order.kitchen_stage === 'preparing');
              const isBusy = updatingOrderId === order.id;

              const headerBarClass =
                order.kitchen_stage === 'received'
                  ? 'bg-[#EA580C] text-white'
                  : order.kitchen_stage === 'preparing'
                    ? 'bg-[#F59E0B] text-[#18181B]'
                    : order.kitchen_stage === 'ready'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-700 text-white';

              return (
                <article
                  key={order.id}
                  className={`flex flex-col overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
                    isOverdue
                      ? 'border-red-400 ring-2 ring-red-500/20'
                      : 'border-stone-200'
                  }`}
                >
                  {/* Ticket Header */}
                  <div className={`flex items-center justify-between gap-2 px-4 py-3 ${headerBarClass}`}>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-black/20 px-2.5 py-0.5 font-mono text-xs font-black">
                        {order.tracking_code}
                      </span>
                      <span className="text-sm font-black">
                        {order.order_type === 'dine_in'
                          ? `Table ${order.table_label || '?'}`
                          : t('pos.takeaway')}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black ${
                        isOverdue ? 'bg-red-700 text-white animate-pulse' : 'bg-black/20'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {formatElapsedBadge(order.opened_at)}
                    </span>
                  </div>

                  {/* Guest & Stage Strip */}
                  <div className="flex items-center justify-between border-b border-stone-100 bg-[#FAF8F5] px-4 py-2 text-xs">
                    <span className="font-bold text-[#18181B]">
                      {order.guest_name || (order.order_type === 'takeaway' ? 'Counter Guest' : 'Dine-In Guest')}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${stageMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${stageMeta.dotClass}`} />
                      {stageMeta.label}
                    </span>
                  </div>

                  {/* Allergy Alert */}
                  {order.allergy_notes && (
                    <div className="flex items-center gap-2 bg-red-600 px-4 py-2 text-xs font-black text-white">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-200" />
                      <span>{t('kds.allergyAlert').toUpperCase()}: {order.allergy_notes}</span>
                    </div>
                  )}

                  {/* Items List */}
                  <div className="flex-1 divide-y divide-stone-100 px-4 py-2">
                    {order.items.length === 0 ? (
                      <p className="py-4 text-xs italic text-stone-400">No items added yet.</p>
                    ) : (
                      order.items.map((item) => (
                        <div key={item.id} className="py-2.5">
                          <div className="flex items-start gap-2.5">
                            <span className="flex h-6 min-w-[26px] items-center justify-center rounded-lg bg-[#18181B] px-1.5 text-xs font-black text-[#F59E0B]">
                              {item.quantity}x
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-black leading-snug text-[#18181B]">
                                {item.name}
                              </p>
                              {item.notes && (
                                <p className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900">
                                  Note: {item.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Stage Footer Buttons */}
                  <div className="space-y-2 border-t border-stone-200 bg-[#FAF8F5] p-3.5">
                    {order.kitchen_stage === 'received' && (
                      <div className="grid grid-cols-2 gap-2">
                        <ActionTooltip
                          text="Tells the customer's phone tracker that the kitchen has started cooking their food."
                          className="w-full"
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAdvanceStage(order, 'preparing')}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-2.5 text-xs font-black text-[#F59E0B] transition hover:bg-stone-800 disabled:opacity-50"
                          >
                            <Flame className="h-4 w-4" />
                            {t('kds.startPreparing')}
                          </button>
                        </ActionTooltip>
                        <ActionTooltip
                          text="Rings and vibrates the customer's phone and marks the food ready for pickup or serving."
                          className="w-full"
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAdvanceStage(order, 'ready')}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Bell className="h-4 w-4" />
                            {t('kds.orderReady')}
                          </button>
                        </ActionTooltip>
                      </div>
                    )}

                    {order.kitchen_stage === 'preparing' && (
                      <ActionTooltip
                        text="Rings and vibrates the customer's phone and marks the food ready for pickup or serving."
                        className="w-full"
                      >
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdvanceStage(order, 'ready')}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-black text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Bell className="h-4 w-4" />
                          {isBusy ? t('kds.buzzingGuest') : t('kds.orderReadyNotify')}
                        </button>
                      </ActionTooltip>
                    )}

                    {order.kitchen_stage === 'ready' && (
                      <div className="space-y-2">
                        <ActionTooltip
                          text="Completes the ticket and clears it from the active kitchen screen."
                          className="w-full"
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAdvanceStage(order, 'picked_up')}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-4 py-3 text-xs font-black text-white transition hover:bg-stone-800 disabled:opacity-50"
                          >
                            <Check className="h-4 w-4 text-emerald-400" />
                            {t('kds.markServed')}
                          </button>
                        </ActionTooltip>
                        <a
                          href={`/order/${order.tracking_code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          Guest Order Tracker Active ({order.tracking_code})
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}

                    {order.kitchen_stage === 'picked_up' && (
                      <div className="flex items-center justify-center gap-1.5 rounded-xl bg-stone-200/70 py-2 text-xs font-bold text-stone-600">
                        <Check className="h-4 w-4 text-emerald-600" />
                        Completed &amp; Served
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
