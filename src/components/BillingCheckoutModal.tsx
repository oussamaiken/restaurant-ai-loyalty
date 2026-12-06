'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import { ArrowRight3, ShieldTick, TickCircle } from 'iconsax-reactjs';
import { VisitLoopMark } from '@/components/VisitLoopLogo';
import { BrushButton } from '@/components/BrushButton';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import type { BusinessCategory } from '@/lib/industryPresets';

interface BillingCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultInterval?: 'monthly' | 'quarterly';
  isAuthenticated?: boolean;
  userEmail?: string;
}

export function BillingCheckoutModal({
  open,
  onClose,
  defaultInterval = 'monthly',
  isAuthenticated = false,
  userEmail = '',
}: BillingCheckoutModalProps) {
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'quarterly'>(defaultInterval);
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('restaurant');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState(userEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckoutSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      try {
        window.localStorage.setItem('visitloop_selected_category', businessCategory);
      } catch {
        // Ignore storage errors
      }

      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isAuthenticated
            ? { billingInterval, businessCategory }
            : { email: email.trim(), password, mode: authMode, billingInterval, businessCategory }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not start Stripe Checkout.');
        return;
      }

      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }

      if (data.url) {
        window.location.href = data.url;
        return;
      }

      setError('Unexpected billing response. Please try again.');
    } catch {
      setError('Network error while connecting to Stripe Checkout.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-stone-200 bg-[#FAF8F5] shadow-2xl"
          >
            {/* Header */}
            <div className="bg-[#EA580C] px-6 py-5 text-white flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                  <VisitLoopMark className="h-4 w-4" />
                  VisitLoop · 1 Business Location
                </div>
                <h3 className="mt-2 text-xl font-black tracking-tight">
                  Launch Your Business
                </h3>
                <p className="text-xs text-orange-100 mt-0.5">
                  Instant access to your 3-step setup wizard right after Stripe Checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25 transition"
                aria-label="Close checkout dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
              {/* Billing Interval Switcher */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setBillingInterval('monthly')}
                  className={`rounded-xl py-2.5 px-3 text-left transition ${
                    billingInterval === 'monthly'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <p className="text-xs font-extrabold">40,000 Ft / month</p>
                  <p className="text-[10px] text-stone-500">Flexible monthly billing</p>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingInterval('quarterly')}
                  className={`rounded-xl py-2.5 px-3 text-left transition relative ${
                    billingInterval === 'quarterly'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <span className="absolute -top-2 right-2 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                    Save 20k Ft
                  </span>
                  <p className="text-xs font-extrabold">100,000 Ft / 3 mo</p>
                  <p className="text-[10px] text-stone-500">33,333 Ft/mo · Billed 3-monthly</p>
                </button>
              </div>

              <div className="rounded-2xl border border-[#18181B]/10 bg-white p-3.5">
                <IndustryCategoryPicker
                  mode="compact"
                  value={businessCategory}
                  onChange={setBusinessCategory}
                />
              </div>

              {isAuthenticated ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2.5">
                  <TickCircle size={18} variant="Bulk" color="#059669" />
                  <div>
                    <p className="font-bold">Signed in as {userEmail}</p>
                    <p className="text-emerald-700 text-[11px]">
                      We&apos;ll attach this subscription directly to your owner account.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 rounded-xl bg-stone-200/60 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setError(null);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        authMode === 'signup' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500'
                      }`}
                    >
                      New Owner Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signin');
                        setError(null);
                      }}
                      className={`rounded-lg py-1.5 text-xs font-bold transition ${
                        authMode === 'signin' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500'
                      }`}
                    >
                      Already Have Account
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Owner Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@yourbusiness.com"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <BrushButton
                type="submit"
                disabled={loading}
                variant="dark-orange"
                size="md"
                className="w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing Stripe Checkout...
                  </>
                ) : (
                  <>
                    Continue to Stripe Checkout
                    <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                  </>
                )}
              </BrushButton>

              <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
                <ShieldTick size={15} variant="Bulk" color="#059669" />
                Secured by Stripe · Cancel anytime in 1 click
              </p>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
