'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Gift, Sparkles, X, CheckCircle2, ArrowRight, Loader2, Trophy } from 'lucide-react';
import { formatDateUtc } from '@/lib/date';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { ConfettiBurst, SpinWheel } from './SpinWheel';
import type { Customer, PublicRestaurant, Reward, WheelPrize } from '@/types/database';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

interface LeadResultState {
  alreadyClaimed: boolean;
  customer: Customer;
  rewards: Reward[];
  passUrl: string;
  wonPrizeLabel?: string | null;
  promoCode?: string | null;
  expiresAt?: string | null;
  emailError?: string | null;
}

interface LeadCaptureModalProps {
  restaurant: PublicRestaurant;
  wheelPrizes: WheelPrize[];
  tableNumber: string | null;
  referralCode: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (customerToken: string, customerName: string) => void;
}

export function LeadCaptureModal({
  restaurant,
  wheelPrizes,
  tableNumber,
  referralCode,
  isOpen,
  onClose,
  onSuccess,
}: LeadCaptureModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [birthMonth, setBirthMonth] = useState('1');
  const [birthDay, setBirthDay] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<'form' | 'spinning' | 'result'>('form');
  const [winningIndex, setWinningIndex] = useState<number | null>(null);
  const [result, setResult] = useState<LeadResultState | null>(null);

  const useWheel = Boolean(restaurant.gamification_enabled && wheelPrizes.length > 0);
  const primaryColor = restaurant.brand_primary_color || '#D97706';

  const handleSpinComplete = useCallback(() => {
    setStep('result');
  }, []);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = useWheel ? '/api/leads/spin' : '/api/leads';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          fullName,
          email,
          birthMonth: Number(birthMonth),
          birthDay: Number(birthDay),
          tableNumber,
          ref: referralCode,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not claim your offer. Please check your details.');
        return;
      }

      const emailError =
        data.notifications?.email && !data.notifications.email.sent
          ? data.notifications.email.error || 'Email delivery skipped'
          : null;

      if (useWheel) {
        const alreadyClaimed = Boolean(data.alreadyClaimed);
        const nextResult: LeadResultState = {
          alreadyClaimed,
          customer: data.customer,
          rewards: data.rewards || [],
          passUrl: data.passUrl,
          wonPrizeLabel: data.prize?.label ?? data.activeReward?.description ?? null,
          promoCode: data.promoCode ?? data.activeReward?.code ?? null,
          expiresAt: data.expiresAt ?? data.activeReward?.expires_at ?? null,
          emailError,
        };
        setResult(nextResult);
        onSuccess(data.customer.access_token, data.customer.full_name);

        if (alreadyClaimed || data.gamificationDisabled) {
          setStep('result');
        } else {
          setWinningIndex(typeof data.winningPrizeIndex === 'number' ? data.winningPrizeIndex : 0);
          setStep('spinning');
        }
      } else {
        setResult({
          alreadyClaimed: Boolean(data.isExisting),
          customer: data.customer,
          rewards: data.rewards || [],
          passUrl: data.passUrl,
          emailError,
        });
        onSuccess(data.customer.access_token, data.customer.full_name);
        setStep('result');
      }
    } catch {
      setError('Network error while submitting. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeRewards = result?.rewards.filter((r) => r.status === 'active') ?? [];
  const displayReward = activeRewards[0] ?? null;
  const displayCode = result?.promoCode || displayReward?.code || null;
  const displayLabel = result?.wonPrizeLabel || displayReward?.description || null;
  const displayExpiry = result?.expiresAt || displayReward?.expires_at || null;

  const showConfetti = Boolean(step === 'result' && result && !result.alreadyClaimed && useWheel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[94dvh] overflow-y-auto animate-in fade-in slide-in-from-bottom-4 duration-200">
        <ConfettiBurst active={showConfetti} />

        {/* Header */}
        <div
          className="relative px-6 pt-6 pb-5 text-white"
          style={{ backgroundColor: primaryColor }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer modal"
            className="absolute right-4 top-4 rounded-full bg-black/20 p-2 text-white hover:bg-black/30 transition"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2.5 mb-3">
            {restaurant.logo_url && (
              <RestaurantAvatar
                name={restaurant.name}
                logoUrl={restaurant.logo_url}
                primaryColor={primaryColor}
                sizeClass="h-10 w-10"
              />
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tracking-wide uppercase">
              <Gift className="h-3.5 w-3.5" />
              {tableNumber ? `Table ${tableNumber} VIP Offer` : 'VIP Table Offer'}
            </div>
          </div>

          <h2 id="lead-modal-title" className="text-2xl font-extrabold leading-tight">
            {useWheel
              ? 'Spin the Wheel to Win an Instant Gift for Your Next Visit!'
              : restaurant.welcome_offer_text || 'Get a FREE Appetizer on your next visit!'}
          </h2>
          <p className="mt-1.5 text-sm text-white/90">
            Join {restaurant.name} Rewards to unlock your digital pass &amp; birthday treats.
          </p>
          {referralCode && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-black/20 px-2.5 py-1 text-xs font-medium">
              <Sparkles className="h-3.5 w-3.5" />
              Friend referral applied: <span className="font-mono font-bold">{referralCode}</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6">
          {step === 'spinning' && (
            <div className="space-y-4 py-2 text-center">
              <SpinWheel
                prizes={wheelPrizes}
                restaurantName={restaurant.name}
                logoUrl={restaurant.logo_url}
                primaryColor={primaryColor}
                mode="spinning"
                winningPrizeIndex={winningIndex}
                size={270}
                onSpinComplete={handleSpinComplete}
              />
              <div className="space-y-1">
                <p className="text-base font-extrabold text-stone-900">Good luck!</p>
                <p className="text-xs text-stone-500">Spinning your VIP prize wheel...</p>
              </div>
            </div>
          )}

          {step === 'result' && result && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                {useWheel && !result.alreadyClaimed ? (
                  <Trophy className="h-7 w-7" />
                ) : (
                  <CheckCircle2 className="h-7 w-7" />
                )}
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-stone-900">
                  {result.alreadyClaimed
                    ? `Welcome back, ${result.customer.full_name.split(' ')[0]}!`
                    : useWheel && displayLabel
                      ? `Congratulations! You won: ${displayLabel}`
                      : `You're in, ${result.customer.full_name.split(' ')[0]}!`}
                </h3>
                <p className="mt-1 text-sm text-stone-600">
                  {result.alreadyClaimed
                    ? 'You already claimed your welcome reward — we loaded your existing VIP pass below.'
                    : result.emailError
                      ? 'Your reward code and digital pass are ready below!'
                      : 'Your reward code and digital pass are ready — we also emailed a copy to you.'}
                </p>
                {result.emailError && !result.alreadyClaimed && (
                  <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Email not delivered: {result.emailError}
                  </p>
                )}
              </div>

              {displayCode ? (
                <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                    Active Reward Code
                  </div>
                  <div className="mt-1 font-mono text-3xl font-black tracking-widest text-stone-900">
                    {displayCode}
                  </div>
                  {displayLabel && <p className="mt-1 text-xs font-semibold text-stone-700">{displayLabel}</p>}
                  {displayExpiry && (
                    <p className="mt-1 text-[11px] text-stone-500">
                      Expires {formatDateUtc(displayExpiry)}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  Loyalty balance:{' '}
                  <strong className="text-stone-900">{result.customer.loyalty_points} pts</strong> (
                  {result.customer.visit_count} visits)
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <Link
                  href={`/pass/${result.customer.access_token}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                  style={{ backgroundColor: primaryColor }}
                >
                  Open My Digital Pass
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 transition"
                >
                  Browse AI Menu
                </button>
              </div>
            </div>
          )}

          {step === 'form' && (
            <div className="space-y-4">
              {useWheel && (
                <div className="rounded-2xl bg-stone-50 border border-stone-200 py-3 px-2">
                  <SpinWheel
                    prizes={wheelPrizes}
                    restaurantName={restaurant.name}
                    logoUrl={restaurant.logo_url}
                    primaryColor={primaryColor}
                    mode="preview"
                    size={164}
                  />
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Birthday (Month &amp; Day for your birthday treat!)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={birthMonth}
                      onChange={(e) => setBirthMonth(e.target.value)}
                      aria-label="Birth Month"
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                    >
                      {MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={birthDay}
                      onChange={(e) => setBirthDay(e.target.value)}
                      aria-label="Birth Day"
                      className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                    >
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                        <option key={day} value={day}>
                          Day {day}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
                  style={{ backgroundColor: primaryColor }}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {useWheel ? 'Preparing Your Spin...' : 'Unlocking Your Offer...'}
                    </>
                  ) : (
                    <>
                      {useWheel ? 'Unlock My Spin' : 'Claim My Free Offer'}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-1.5 text-center text-xs font-medium text-stone-500 hover:text-stone-700"
                >
                  No thanks, just show me the menu
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
