'use client';

import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import { ArrowRight3, ShieldTick, TickCircle } from 'iconsax-reactjs';
import { OurTabloMark } from '@/components/Logo';
import { BrushButton } from '@/components/BrushButton';
import { IndustryCategoryPicker } from '@/components/IndustryCategoryPicker';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { BusinessCategory } from '@/lib/industryPresets';
import type { SubscriptionPlan } from '@/lib/plans';

interface BillingCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultInterval?: 'monthly' | 'quarterly';
  defaultPlan?: SubscriptionPlan;
  isAuthenticated?: boolean;
  userEmail?: string;
}

const MODAL_PLANS: Array<{
  id: SubscriptionPlan;
  nameEn: string;
  nameHu: string;
  monthlyHuf: number;
  badge?: string;
  branchesEn: string;
  branchesHu: string;
}> = [
  {
    id: 'starter',
    nameEn: 'Starter',
    nameHu: 'Starter',
    monthlyHuf: 12900,
    branchesEn: '1 Branch',
    branchesHu: '1 üzlet',
  },
  {
    id: 'professional',
    nameEn: 'Professional',
    nameHu: 'Professional',
    monthlyHuf: 24900,
    badge: 'POPULAR',
    branchesEn: 'POS + NAV/NTAK',
    branchesHu: 'POS + NAV/NTAK',
  },
  {
    id: 'ultimate',
    nameEn: 'Ultimate',
    nameHu: 'Ultimate',
    monthlyHuf: 49900,
    branchesEn: '3 Branches + Payroll',
    branchesHu: '3 üzlet + Bérezés',
  },
];

function formatHufSpace(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function BillingCheckoutModal({
  open,
  onClose,
  defaultInterval = 'monthly',
  defaultPlan = 'professional',
  isAuthenticated = false,
  userEmail = '',
}: BillingCheckoutModalProps) {
  const { tr } = useLanguage();
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(defaultPlan);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'quarterly'>(defaultInterval);
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>('restaurant');
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState(userEmail);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activePlan = MODAL_PLANS.find((p) => p.id === selectedPlan) ?? MODAL_PLANS[1];
  const quarterlyTotalHuf = Math.round(activePlan.monthlyHuf * 3 * 0.85);
  const quarterlyMonthlyEqHuf = Math.round(quarterlyTotalHuf / 3);

  async function handleCheckoutSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      try {
        window.localStorage.setItem('ourtablo_selected_category', businessCategory);
        window.localStorage.setItem('ourtablo_selected_plan', selectedPlan);
      } catch {
        // Ignore storage errors
      }

      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isAuthenticated
            ? { billingInterval, businessCategory, plan: selectedPlan }
            : {
                email: email.trim(),
                password,
                mode: authMode,
                billingInterval,
                businessCategory,
                plan: selectedPlan,
              }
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
                  <OurTabloMark className="h-4 w-4" />
                  {tr(
                    `OurTablo · ${activePlan.nameEn} (${activePlan.branchesEn})`,
                    `OurTablo · ${activePlan.nameHu} (${activePlan.branchesHu})`
                  )}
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
              {/* 3-Tier Plan Selector */}
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-stone-500">
                  {tr('1. Choose Your Package', '1. Válassz csomagot')}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {MODAL_PLANS.map((plan) => {
                    const active = selectedPlan === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan.id)}
                        className={`relative rounded-2xl border p-2.5 text-left transition ${
                          active
                            ? 'border-[#EA580C] bg-white shadow-sm ring-2 ring-[#EA580C]/20'
                            : 'border-stone-200 bg-white/70 text-stone-600 hover:border-stone-300 hover:bg-white'
                        }`}
                      >
                        {plan.badge && (
                          <span className="absolute -top-2 right-1.5 rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[8px] font-black uppercase text-[#18181B]">
                            {plan.badge}
                          </span>
                        )}
                        <p className="text-xs font-black text-[#18181B]">
                          {tr(plan.nameEn, plan.nameHu)}
                        </p>
                        <p className="mt-0.5 text-[11px] font-extrabold text-[#EA580C]">
                          {formatHufSpace(plan.monthlyHuf)} Ft
                        </p>
                        <p className="text-[9px] font-semibold text-stone-500">
                          {tr(plan.branchesEn, plan.branchesHu)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Billing Interval Switcher (Monthly vs. Quarterly Save 15%) */}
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
                  <p className="text-xs font-extrabold">
                    {formatHufSpace(activePlan.monthlyHuf)} {tr('Ft / month', 'Ft / hó')}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {tr('+ VAT · Flexible monthly', '+ ÁFA · Havi számlázás')}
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
                    {tr('Save 15%', '15% kedvezmény')}
                  </span>
                  <p className="text-xs font-extrabold">
                    {formatHufSpace(quarterlyTotalHuf)} {tr('Ft / 3 mo', 'Ft / 3 hó')}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {formatHufSpace(quarterlyMonthlyEqHuf)} {tr('Ft/mo + VAT · Quarterly', 'Ft/hó + ÁFA · Negyedéves')}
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
