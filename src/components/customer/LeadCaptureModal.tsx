'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Gift, Sparkles, X, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import type { Customer, PublicRestaurant, Reward } from '@/types/database';

const COUNTRY_CODES = [
  { code: '+1', label: 'US / CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+33', label: 'FR (+33)' },
  { code: '+212', label: 'MA (+212)' },
  { code: '+34', label: 'ES (+34)' },
  { code: '+39', label: 'IT (+39)' },
  { code: '+49', label: 'DE (+49)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+61', label: 'AU (+61)' },
];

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

interface LeadSuccessState {
  isExisting: boolean;
  customer: Customer;
  rewards: Reward[];
  passUrl: string;
}

interface LeadCaptureModalProps {
  restaurant: PublicRestaurant;
  tableNumber: string | null;
  referralCode: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (customerToken: string, customerName: string) => void;
}

export function LeadCaptureModal({
  restaurant,
  tableNumber,
  referralCode,
  isOpen,
  onClose,
  onSuccess,
}: LeadCaptureModalProps) {
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthMonth, setBirthMonth] = useState('1');
  const [birthDay, setBirthDay] = useState('1');
  const [birthYear, setBirthYear] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LeadSuccessState | null>(null);

  if (!isOpen) return null;

  const primaryColor = restaurant.brand_primary_color || '#D97706';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          fullName,
          countryCode,
          phone,
          email,
          birthMonth: Number(birthMonth),
          birthDay: Number(birthDay),
          birthYear: birthYear.trim() ? Number(birthYear) : null,
          tableNumber,
          ref: referralCode,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not claim your offer. Please check your details.');
        return;
      }

      setResult({
        isExisting: Boolean(data.isExisting),
        customer: data.customer,
        rewards: data.rewards || [],
        passUrl: data.passUrl,
      });

      onSuccess(data.customer.access_token, data.customer.full_name);
    } catch {
      setError('Network error while submitting. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeRewards = result?.rewards.filter((r) => r.status === 'active') ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto animate-in fade-in slide-in-from-bottom-4 duration-200">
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

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tracking-wide uppercase mb-3">
            <Gift className="h-3.5 w-3.5" />
            {tableNumber ? `Table ${tableNumber} VIP Offer` : 'VIP Table Offer'}
          </div>

          <h2 id="lead-modal-title" className="text-2xl font-extrabold leading-tight">
            {restaurant.welcome_offer_text || 'Get a FREE Appetizer on your next visit!'}
          </h2>
          <p className="mt-1.5 text-sm text-white/90">
            Join {restaurant.name} Rewards to unlock your instant digital pass &amp; birthday treats.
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
          {result ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>

              <div>
                <h3 className="text-xl font-bold text-stone-900">
                  {result.isExisting
                    ? `Welcome back, ${result.customer.full_name.split(' ')[0]}!`
                    : `You're in, ${result.customer.full_name.split(' ')[0]}!`}
                </h3>
                <p className="mt-1 text-sm text-stone-600">
                  {result.isExisting
                    ? 'We found your existing VIP profile and loaded your rewards.'
                    : 'We just sent your reward code and digital pass link via SMS & Email.'}
                </p>
              </div>

              {activeRewards.length > 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                    Active Reward Code
                  </div>
                  <div className="mt-1 font-mono text-3xl font-black tracking-widest text-stone-900">
                    {activeRewards[0].code}
                  </div>
                  <p className="mt-1 text-xs text-stone-600">{activeRewards[0].description}</p>
                  <p className="mt-1 text-[11px] text-stone-500">
                    Expires {new Date(activeRewards[0].expires_at).toLocaleDateString()}
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-sm text-stone-600">
                  Loyalty balance: <strong className="text-stone-900">{result.customer.loyalty_points} pts</strong> ({result.customer.visit_count} visits)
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
                  Browse Menu &amp; Ask AI Server
                </button>
              </div>
            </div>
          ) : (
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
                  Phone Number (for SMS/WhatsApp pass)
                </label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="w-32 shrink-0 rounded-xl border border-stone-300 bg-white px-2.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="555 234 5678"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Email Address</label>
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
                  Birthday (for your annual birthday gift!)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(e.target.value)}
                    aria-label="Birth Month"
                    className="rounded-xl border border-stone-300 bg-white px-2.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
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
                    className="rounded-xl border border-stone-300 bg-white px-2.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={day}>
                        Day {day}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1900}
                    max={new Date().getFullYear()}
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    placeholder="Year (opt)"
                    aria-label="Birth Year (optional)"
                    className="rounded-xl border border-stone-300 bg-white px-2.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none"
                  />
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
                    Unlocking Your Offer...
                  </>
                ) : (
                  <>
                    Claim My Free Offer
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
          )}
        </div>
      </div>
    </div>
  );
}
