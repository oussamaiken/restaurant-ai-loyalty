'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Gift,
  RefreshCw,
  Sparkles,
  Star,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import { KITCHEN_STAGE_META } from '@/lib/pos';
import type {
  KitchenStage,
  OrderItemKitchenStatus,
  OrderType,
  TableOrderStatus,
} from '@/types/database';

export interface TrackedOrderData {
  tracking_code: string;
  restaurant_name: string;
  restaurant_slug: string;
  google_review_url: string | null;
  logo_url: string | null;
  brand_primary_color: string | null;
  table_label: string | null;
  order_type: OrderType;
  kitchen_stage: KitchenStage;
  status: TableOrderStatus;
  opened_at: string;
  ready_at: string | null;
  items: Array<{
    name: string;
    quantity: number;
    kitchen_status: OrderItemKitchenStatus;
  }>;
}

function playBuzzerFanfare(audioCtxRef: React.MutableRefObject<AudioContext | null>, softTest = false) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const notes = softTest ? [587.33, 880] : [587.33, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.14;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(softTest ? 0.08 : 0.16, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.37);
    });
  } catch {
    // Ignore blocked audio context
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(softTest ? [120, 80, 120] : [300, 150, 300, 150, 500]);
  }
}

export function OrderTrackerClient({ initialOrder }: { initialOrder: TrackedOrderData }) {
  const { t } = useLanguage();
  const [order, setOrder] = useState<TrackedOrderData>(initialOrder);
  const [alertArmed, setAlertArmed] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => new Date().toLocaleTimeString());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const prevStageRef = useRef<KitchenStage>(initialOrder.kitchen_stage);

  useEffect(() => {
    if (order.kitchen_stage === 'picked_up' || order.status === 'void') return;

    let active = true;
    async function pollStatus() {
      try {
        const res = await fetch(
          `/api/orders/track/${encodeURIComponent(order.tracking_code)}`,
          { cache: 'no-store' }
        );
        if (!res.ok || !active) return;
        const fresh = (await res.json()) as TrackedOrderData;
        if (!active) return;

        const wasReady = prevStageRef.current === 'ready';
        if (fresh.kitchen_stage === 'ready' && !wasReady) {
          playBuzzerFanfare(audioCtxRef, false);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification(`Order ${fresh.tracking_code} is READY!`, {
              body:
                fresh.order_type === 'takeaway'
                  ? `Head to the pickup counter at ${fresh.restaurant_name}.`
                  : `Your dishes at ${fresh.restaurant_name} are coming right out!`,
            });
          }
        }
        prevStageRef.current = fresh.kitchen_stage;
        setOrder(fresh);
        setLastSyncedAt(new Date().toLocaleTimeString());
      } catch {
        // Ignore transient network glitches while polling
      }
    }

    const timer = window.setInterval(() => {
      void pollStatus();
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [order.tracking_code, order.kitchen_stage, order.status]);

  async function handleArmBuzzer() {
    setAlertArmed(true);
    playBuzzerFanfare(audioCtxRef, true);
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      await Notification.requestPermission().catch(() => undefined);
    }
  }

  const stageMeta = KITCHEN_STAGE_META[order.kitchen_stage];
  const currentStep = stageMeta.stepIndex; // 1 = received, 2 = preparing, 3 = ready/picked_up
  const isReadyNow = order.kitchen_stage === 'ready';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B]">
      {/* Dark Charcoal Header */}
      <header className="border-b border-stone-800 bg-[#18181B] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <RestaurantAvatar
              name={order.restaurant_name}
              logoUrl={order.logo_url}
              primaryColor={order.brand_primary_color || '#EA580C'}
              sizeClass="h-10 w-10"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight">{order.restaurant_name}</p>
              <p className="text-[11px] text-stone-400">
                {order.order_type === 'dine_in' && order.table_label
                  ? `Table ${order.table_label} • Live Kitchen Tracker`
                  : 'Takeaway Order Buzzer'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <span className="rounded-xl bg-[#EA580C] px-3 py-1 font-mono text-xs font-black text-white shadow">
              {order.tracking_code}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-5 px-4 py-6">
        {/* Flashing Ready Banner */}
        {isReadyNow && (
          <div className="animate-pulse rounded-3xl border-2 border-emerald-500 bg-gradient-to-br from-emerald-600 to-emerald-700 p-6 text-center text-white shadow-xl">
            <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
              <BellRing className="h-8 w-8 text-amber-200" />
            </div>
            <p className="text-xs font-black uppercase tracking-widest text-emerald-100">
              Order {order.tracking_code} Ready
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">
              {order.order_type === 'takeaway'
                ? t('guest.orderReadyPickup')
                : t('guest.orderReadyTable')}
            </h1>
            <p className="mt-1.5 text-xs text-emerald-100">
              {order.order_type === 'takeaway'
                ? 'Show this screen at the pickup counter.'
                : `Headed straight to Table ${order.table_label || 'your table'}.`}
            </p>
          </div>
        )}

        {/* Main Status Card */}
        <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BrushBadge
              variant="tag"
              brushClassName={isReadyNow ? 'text-[#F59E0B]/25' : 'text-[#EA580C]/15'}
              className="px-3.5 py-1"
              contentClassName={`text-[10px] font-black uppercase tracking-wider ${
                isReadyNow ? 'text-[#B45309]' : 'text-[#EA580C]'
              }`}
            >
              {stageMeta.label.toUpperCase()}
            </BrushBadge>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-500">
              <RefreshCw className="h-3 w-3 text-[#EA580C]" />
              Live 4s sync ({lastSyncedAt})
            </span>
          </div>

          <h2 className="mt-3 text-2xl font-black tracking-tight text-[#18181B]">
            {order.kitchen_stage === 'received' && t('guest.orderReceived')}
            {order.kitchen_stage === 'preparing' && t('guest.cookingInKitchen')}
            {order.kitchen_stage === 'ready' && t('guest.orderReadyBanner')}
            {order.kitchen_stage === 'picked_up' && t('kds.servedPickedUp')}
          </h2>

          {/* 3-Step Visual Progress Bar */}
          <div className="mt-6 grid grid-cols-3 gap-2">
            {(
              [
                { step: 1, label: t('guest.stepReceived'), icon: Clock },
                { step: 2, label: t('guest.stepCooking'), icon: Flame },
                { step: 3, label: t('guest.stepReady'), icon: CheckCircle2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const reached = currentStep >= item.step;
              const current = currentStep === item.step;
              return (
                <div
                  key={item.step}
                  className={`rounded-2xl border p-3 text-center transition ${
                    current && item.step === 3
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : reached
                        ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                        : 'border-stone-200 bg-[#FAF8F5] text-stone-400'
                  }`}
                >
                  <Icon className="mx-auto mb-1 h-5 w-5" />
                  <p className="text-[11px] font-black">{item.label}</p>
                </div>
              );
            })}
          </div>

          {/* Sound & Vibration Buzzer Button */}
          {order.kitchen_stage !== 'picked_up' && (
            <div className="mt-5">
              {!alertArmed ? (
                <button
                  type="button"
                  onClick={() => void handleArmBuzzer()}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#18181B] px-4 py-3.5 text-sm font-black text-[#F59E0B] shadow transition hover:bg-stone-800"
                >
                  <Bell className="h-4 w-4 text-[#EA580C]" />
                  {t('guest.enableSoundAlert')}
                </button>
              ) : (
                <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                  <span className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 text-emerald-600" />
                    {t('guest.buzzerArmed')}
                  </span>
                  <button
                    type="button"
                    onClick={() => playBuzzerFanfare(audioCtxRef, true)}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-black text-[#18181B] border border-emerald-200"
                  >
                    {t('guest.test')}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Itemized Order Ticket */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#18181B]">
              <ChefHat className="h-4 w-4 text-[#EA580C]" />
              {t('guest.yourDishes')}
            </h3>
            <span className="text-xs font-semibold text-stone-500">
              {order.items.reduce((acc, it) => acc + it.quantity, 0)} {t('guest.items')}
            </span>
          </div>

          <div className="divide-y divide-stone-100">
            {order.items.length === 0 ? (
              <div className="flex items-center gap-2 py-4 text-xs text-stone-500">
                <UtensilsCrossed className="h-4 w-4 text-[#EA580C]" />
                Waiting for items to be added to your ticket...
              </div>
            ) : (
              order.items.map((item, index) => (
                <div key={`${item.name}-${index}`} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 min-w-[26px] items-center justify-center rounded-lg bg-[#FAF8F5] border border-stone-200 px-1.5 text-xs font-black text-[#EA580C]">
                      {item.quantity}x
                    </span>
                    <span className="text-sm font-bold text-[#18181B]">{item.name}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      item.kitchen_status === 'served'
                        ? 'bg-emerald-100 text-emerald-700'
                        : item.kitchen_status === 'preparing'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {item.kitchen_status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Loyalty Spin & Google Review CTA */}
        <section className="rounded-3xl border border-amber-200 bg-gradient-to-br from-[#18181B] to-stone-900 p-6 text-white shadow-lg">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EA580C] text-white">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                <span className="text-[11px] font-black uppercase tracking-wider text-[#F59E0B]">
                  VIP Guest Rewards
                </span>
              </div>
              <h3 className="mt-1 text-lg font-black leading-snug">
                While you wait, spin to win rewards &amp; earn VIP points
              </h3>
              <p className="mt-1 text-xs text-stone-300">
                Enjoy complimentary treats on your next visit or share your experience with{' '}
                {order.restaurant_name}.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href={`/r/${order.restaurant_slug}`}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-4 py-3 text-xs font-black text-white transition hover:bg-[#DC4A05]"
            >
              <Gift className="h-4 w-4" />
              Claim Loyalty Points &amp; Spin Wheel
            </Link>
            {order.google_review_url && (
              <a
                href={order.google_review_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-400/50 bg-white/10 px-4 py-3 text-xs font-black text-[#F59E0B] transition hover:bg-white/20"
              >
                <Star className="h-4 w-4 fill-current" />
                Google Review
              </a>
            )}
          </div>
        </section>

        <footer className="flex items-center justify-center pt-2">
          <Link href="/" className="opacity-70 transition hover:opacity-100">
            <VisitLoopLogo tone="on-light" />
          </Link>
        </footer>
      </main>
    </div>
  );
}
