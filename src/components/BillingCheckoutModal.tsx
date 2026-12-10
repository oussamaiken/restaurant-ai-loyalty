'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import { ArrowRight3, ShieldTick, TickCircle } from 'iconsax-reactjs';
import { VisitLoopMark } from '@/components/VisitLoopLogo';
import { BrushButton } from '@/components/BrushButton';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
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
  const { tr } = useLanguage();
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
        setError(data.error || tr('Could not start Stripe Checkout.', 'Nem sikerült elindítani a Stripe fizetést.'));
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

      setError(tr('Unexpected billing response. Please try again.', 'Váratlan számlázási válasz. Kérjük, próbáld újra.'));
    } catch {
      setError(
        tr(
          'Network error while connecting to Stripe Checkout.',
          'Hálózati hiba a Stripe fizetéshez való kapcsolódás közben.'
        )
      );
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
                  {tr('VisitLoop · 1 Business Location', 'VisitLoop · 1 üzlethelyiség')}
                </div>
                <h3 className="mt-2 text-xl font-black tracking-tight">
                  {tr('Launch Your Business', 'Indítsd el a vállalkozásod')}
                </h3>
                <p className="text-xs text-orange-100 mt-0.5">
                  {tr(
                    'Instant access to your 3-step setup wizard right after Stripe Checkout.',
                    'Azonnali hozzáférés a 3 lépéses beállító varázslóhoz közvetlenül a Stripe fizetés után.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <LanguageToggle />
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25 transition"
                  aria-label={tr('Close checkout dialog', 'Fizetési ablak bezárása')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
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
                  <p className="text-xs font-extrabold">{tr('40,000 Ft / month', '40 000 Ft / hó')}</p>
                  <p className="text-[10px] text-stone-500">
                    {tr('Flexible monthly billing', 'Rugalmas havi számlázás')}
                  </p>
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
                    {tr('Save 20k Ft', '20 ezer Ft megtakarítás')}
                  </span>
                  <p className="text-xs font-extrabold">{tr('100,000 Ft / 3 mo', '100 000 Ft / 3 hó')}</p>
                  <p className="text-[10px] text-stone-500">
                    {tr('33,333 Ft/mo · Billed 3-monthly', '33 333 Ft/hó · Negyedéves számlázás')}
                  </p>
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
                    <p className="font-bold">
                      {tr('Signed in as', 'Bejelentkezve mint')} {userEmail}
                    </p>
                    <p className="text-emerald-700 text-[11px]">
                      {tr(
                        "We'll attach this subscription directly to your owner account.",
                        'Az előfizetést közvetlenül a tulajdonosi fiókodhoz kapcsoljuk.'
                      )}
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
                      {tr('New Owner Account', 'Új tulajdonosi fiók')}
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
                      {tr('Already Have Account', 'Már van fiókom')}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Owner Work Email', 'Tulajdonosi munkahelyi e-mail')}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={tr('owner@yourbusiness.com', 'tulajdonos@uzleted.hu')}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('Password', 'Jelszó')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tr('Minimum 6 characters', 'Legalább 6 karakter')}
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
                    {tr('Preparing Stripe Checkout...', 'Stripe fizetés előkészítése...')}
                  </>
                ) : (
                  <>
                    {tr('Continue to Stripe Checkout', 'Tovább a Stripe fizetéshez')}
                    <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                  </>
                )}
              </BrushButton>

              <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500">
                <ShieldTick size={15} variant="Bulk" color="#059669" />
                {tr(
                  'Secured by Stripe · Cancel anytime in 1 click',
                  'Stripe által védett fizetés · Bármikor 1 kattintással lemondható'
                )}
              </p>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
