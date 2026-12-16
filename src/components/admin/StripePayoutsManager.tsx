'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { useLanguage } from '@/lib/i18n';
import type { Restaurant } from '@/types/database';

interface StripePayoutsManagerProps {
  restaurant: Restaurant;
  onRestaurantUpdated: (updated: Restaurant) => void;
}

interface ConnectStatusResponse {
  stripeConfigured?: boolean;
  stripeAccountId?: string | null;
  onboardingComplete?: boolean;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
  error?: string;
}

export function StripePayoutsManager({
  restaurant,
  onRestaurantUpdated,
}: StripePayoutsManagerProps) {
  const { tr } = useLanguage();
  const [stripeAccountId, setStripeAccountId] = useState<string | null>(
    restaurant.stripe_account_id || null
  );
  const [onboardingComplete, setOnboardingComplete] = useState<boolean>(
    Boolean(restaurant.stripe_onboarding_complete)
  );
  const [chargesEnabled, setChargesEnabled] = useState<boolean>(
    Boolean(restaurant.stripe_onboarding_complete)
  );
  const [payoutsEnabled, setPayoutsEnabled] = useState<boolean>(
    Boolean(restaurant.stripe_onboarding_complete)
  );
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');

  const syncStatus = useCallback(async () => {
    setLoadingStatus(true);
    setError('');
    try {
      const res = await fetch('/api/admin/stripe/connect', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as ConnectStatusResponse;
      if (!res.ok) {
        setError(data.error || tr('Could not load Stripe Connect status.', 'Nem sikerült betölteni a Stripe Connect állapotát.'));
        return;
      }
      const nextAccountId = data.stripeAccountId ?? null;
      const nextComplete = Boolean(data.onboardingComplete);
      setStripeAccountId(nextAccountId);
      setOnboardingComplete(nextComplete);
      setChargesEnabled(Boolean(data.chargesEnabled));
      setPayoutsEnabled(Boolean(data.payoutsEnabled));

      if (
        nextAccountId !== (restaurant.stripe_account_id || null) ||
        nextComplete !== Boolean(restaurant.stripe_onboarding_complete)
      ) {
        onRestaurantUpdated({
          ...restaurant,
          stripe_account_id: nextAccountId,
          stripe_onboarding_complete: nextComplete,
        });
      }
    } catch {
      setError(tr('Network error checking Stripe status.', 'Hálózati hiba a Stripe állapot lekérésekor.'));
    } finally {
      setLoadingStatus(false);
    }
  }, [onRestaurantUpdated, restaurant, tr]);

  useEffect(() => {
    void syncStatus();
  }, [syncStatus]);

  async function handleConnect(action: 'onboard' | 'dashboard') {
    setLaunching(true);
    setError('');
    try {
      const res = await fetch('/api/admin/stripe/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        stripeAccountId?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setError(
          data.error ||
            tr(
              'Could not open Stripe Connect onboarding.',
              'Nem sikerült megnyitni a Stripe Connect beállítást.'
            )
        );
        return;
      }
      if (data.stripeAccountId && data.stripeAccountId !== stripeAccountId) {
        setStripeAccountId(data.stripeAccountId);
        onRestaurantUpdated({
          ...restaurant,
          stripe_account_id: data.stripeAccountId,
          stripe_onboarding_complete: onboardingComplete,
        });
      }
      window.location.href = data.url;
    } catch {
      setError(tr('Network error connecting to Stripe.', 'Hálózati hiba a Stripe csatlakozásnál.'));
    } finally {
      setLaunching(false);
    }
  }

  const statusKind: 'active' | 'pending' | 'disconnected' = onboardingComplete
    ? 'active'
    : stripeAccountId
      ? 'pending'
      : 'disconnected';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl border border-stone-200/80 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-5">
          <div>
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-3 py-0.5"
              contentClassName="gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              <Landmark className="h-3 w-3" />
              {tr('STRIPE CONNECT EXPRESS', 'STRIPE CONNECT EXPRESS')}
            </BrushBadge>
            <h2 className="mt-2 font-display text-2xl font-black uppercase tracking-tight text-[#18181B]">
              {tr('Direct Bank & Stripe Payouts', 'Közvetlen banki és Stripe kifizetések')}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {tr(
                'Connect your restaurant bank account via Stripe Express so 100% of online reservation deposits route directly to your account.',
                'Csatlakoztassa étterme bankszámláját Stripe Express-en keresztül, hogy az online foglalási előlegek 100%-a közvetlenül az Ön számlájára érkezzen.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {statusKind === 'active' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {tr('Connected & Active', 'Csatlakoztatva és aktív')}
              </span>
            )}
            {statusKind === 'pending' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-black text-amber-800">
                <Clock className="h-3.5 w-3.5" />
                {tr('Pending Verification', 'Ellenőrzés folyamatban')}
              </span>
            )}
            {statusKind === 'disconnected' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-bold text-stone-600">
                {tr('Not Connected', 'Nincs csatlakoztatva')}
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-200/70 bg-[#FAF8F5] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {tr('Account ID', 'Fiók azonosító')}
            </p>
            <p className="mt-1 truncate font-mono text-xs font-black text-[#18181B]">
              {stripeAccountId || tr('Not created yet', 'Még nincs létrehozva')}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/70 bg-[#FAF8F5] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {tr('Card Payments', 'Kártyás fizetések')}
            </p>
            <p className="mt-1 text-xs font-black text-[#18181B]">
              {chargesEnabled ? tr('Enabled', 'Engedélyezve') : tr('Not Ready', 'Még nem aktív')}
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/70 bg-[#FAF8F5] p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {tr('Direct Bank Payouts', 'Közvetlen utalások')}
            </p>
            <p className="mt-1 text-xs font-black text-[#18181B]">
              {payoutsEnabled ? tr('Enabled', 'Engedélyezve') : tr('Not Ready', 'Még nem aktív')}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-[#EA580C]/20 bg-orange-50/50 p-4 text-xs text-stone-700 flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
          <p>
            {tr(
              'Once Connected & Active, any Large-Group Reservation Deposits enabled in Operations → Bookings are paid in HUF directly to your Stripe Express account (0% platform hold).',
              'Amint az állapot „Csatlakoztatva és aktív”, a Műveletek → Foglalások menüben bekapcsolt nagy létszámú előlegek HUF-ban közvetlenül az Ön Stripe Express fiókjába érkeznek.'
            )}
          </p>
        </div>

        {error && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {statusKind === 'active' ? (
            <button
              type="button"
              disabled={launching}
              onClick={() => handleConnect('dashboard')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#18181B] px-5 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-stone-800 disabled:opacity-50 transition"
            >
              {launching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ExternalLink className="h-4 w-4 text-[#F59E0B]" />
              )}
              {tr('Manage Stripe Account', 'Stripe fiók kezelése')}
            </button>
          ) : (
            <button
              type="button"
              disabled={launching}
              onClick={() => handleConnect('onboard')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition"
            >
              {launching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Landmark className="h-4 w-4" />
              )}
              {statusKind === 'pending'
                ? tr('Continue Stripe Onboarding', 'Stripe beállítás folytatása')
                : tr('Connect with Stripe', 'Csatlakozás Stripe-pal')}
            </button>
          )}

          <button
            type="button"
            disabled={loadingStatus}
            onClick={() => void syncStatus()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs font-bold text-stone-700 hover:bg-stone-50 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            {tr('Refresh Status', 'Állapot frissítése')}
          </button>
        </div>
      </div>
    </div>
  );
}
