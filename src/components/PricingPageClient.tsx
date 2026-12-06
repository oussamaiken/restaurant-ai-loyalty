'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight3,
  InfoCircle,
  ShieldTick,
  TickCircle,
} from 'iconsax-reactjs';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { BrushDivider } from '@/components/BrushDivider';
import { BillingCheckoutModal } from '@/components/BillingCheckoutModal';

interface PricingPageClientProps {
  isAuthenticated: boolean;
  userEmail: string;
  hasRestaurant: boolean;
  hasActiveAccess: boolean;
  checkoutCanceled: boolean;
}

const FEATURES = [
  '1 Dedicated Restaurant Hub (/r/your-restaurant)',
  'Unlimited Printable Table QR Codes',
  'Spin-the-Wheel Gift Engine & Digital Guest Pass',
  'Allergen-Aware Gemini AI Menu Concierge',
  'Automated SMS & Email Birthday & Promo Reminders',
  'Google 4–5★ Review Funnel + Private Manager Alerts',
  '4-Digit Staff PIN Portal & Live Analytics Dashboard',
];

export function PricingPageClient({
  isAuthenticated,
  userEmail,
  hasRestaurant,
  hasActiveAccess,
  checkoutCanceled,
}: PricingPageClientProps) {
  const [interval, setInterval] = useState<'monthly' | 'quarterly'>('monthly');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900">
      <header className="bg-[#EA580C] text-white border-b border-white/15">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
          <Link href="/" className="transition hover:opacity-95">
            <VisitLoopLogo tone="on-orange" />
          </Link>
          <div className="flex items-center gap-4 text-xs font-extrabold">
            <Link href="/" className="inline-flex items-center gap-1 hover:text-amber-200 transition">
              <ArrowLeft size={14} variant="Bold" color="currentColor" />
              Back to Home
            </Link>
            <Link
              href={isAuthenticated ? '/admin' : '/login'}
              className="rounded-full bg-[#18181B] px-4 py-2 text-white hover:bg-white hover:text-[#18181B] transition"
            >
              {isAuthenticated ? 'Dashboard' : 'Owner Login'}
            </Link>
          </div>
        </div>
      </header>
      <BrushDivider fillColor="#EA580C" bgClass="bg-[#FAF8F5]" flip />

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-8 pb-16 space-y-10">
        {checkoutCanceled && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs font-bold text-amber-900 flex items-center gap-2.5">
            <InfoCircle size={18} variant="Bulk" color="#B45309" />
            Checkout was canceled — no charge was made. Pick a billing cycle below whenever you&apos;re ready.
          </div>
        )}

        <div className="text-center space-y-4">
          <span className="inline-flex rounded-full bg-orange-100 px-3.5 py-1 text-[11px] font-black uppercase tracking-widest text-[#EA580C]">
            Transparent Single-Location SaaS
          </span>
          <h1 className="text-4xl sm:text-5xl font-black uppercase tracking-tight text-[#18181B] leading-none">
            One Plan.{' '}
            <span className="text-stroke-orange">Zero Commissions.</span>
          </h1>
          <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto">
            Launch 1 full restaurant loyalty &amp; AI menu system with predictable flat pricing.
            Checkout takes 60 seconds and opens your guided setup wizard immediately.
          </p>

          <div className="inline-flex items-center rounded-full bg-stone-200/80 p-1.5">
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={`rounded-full px-5 py-2 text-xs font-black transition ${
                interval === 'monthly'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-700 hover:text-stone-900'
              }`}
            >
              Monthly (40,000 Ft/mo)
            </button>
            <button
              type="button"
              onClick={() => setInterval('quarterly')}
              className={`rounded-full px-5 py-2 text-xs font-black transition inline-flex items-center gap-1.5 ${
                interval === 'quarterly'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-700 hover:text-stone-900'
              }`}
            >
              3 Months (100,000 Ft)
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
                Save 20,000 Ft
              </span>
            </button>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[32px] border-2 border-[#18181B] bg-white p-8 sm:p-10 shadow-xl grid grid-cols-1 gap-8 md:grid-cols-12 items-center"
        >
          <div className="md:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#18181B] px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
              Starter Plan · 1 / 1 Restaurant
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-4xl sm:text-5xl font-black tracking-tight text-stone-900">
                {interval === 'monthly' ? '40,000 Ft' : '100,000 Ft'}
              </span>
              <span className="text-sm font-bold text-stone-500">
                {interval === 'monthly' ? '/ month' : '/ 3 months'}
              </span>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              Includes full Stripe-managed subscription billing, custom restaurant branding, menu
              imagery hosting, and unlimited guest interactions.
            </p>

            {hasRestaurant || hasActiveAccess ? (
              <Link
                href={hasRestaurant ? '/admin' : '/onboarding'}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-6 py-4 text-sm font-black text-white shadow-lg hover:bg-[#18181B] transition"
              >
                {hasRestaurant ? 'Open Owner Dashboard' : 'Continue to Setup Wizard'}
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </Link>
            ) : (
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setCheckoutOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#EA580C] px-6 py-4 text-sm font-black text-white shadow-lg hover:bg-[#18181B] transition-colors"
              >
                Start My Restaurant
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </motion.button>
            )}

            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
              <ShieldTick size={17} variant="Bulk" color="#059669" />
              Instant access after Stripe Checkout · Cancel anytime
            </p>
          </div>

          <div className="md:col-span-6 rounded-2xl bg-[#FAF8F5] border border-stone-200 p-6 space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-stone-500">
              What&apos;s Included
            </p>
            <ul className="space-y-2.5">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm font-bold text-stone-800">
                  <span className="mt-0.5 shrink-0">
                    <TickCircle size={18} variant="Bulk" color="#059669" />
                  </span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      </main>

      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" />
      <footer className="bg-[#18181B] text-stone-400">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <VisitLoopLogo tone="on-dark" />
          <div className="flex items-center gap-6 font-semibold">
            <Link href="/" className="hover:text-white transition">
              Home
            </Link>
            <Link href="/login" className="hover:text-white transition">
              Owner Login
            </Link>
            <Link href="/onboarding" className="hover:text-white transition">
              Setup Wizard
            </Link>
          </div>
          <p className="text-[11px] text-stone-500">1-Restaurant Hospitality SaaS</p>
        </div>
      </footer>

      <BillingCheckoutModal
        key={interval}
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultInterval={interval}
        isAuthenticated={isAuthenticated}
        userEmail={userEmail}
      />
    </div>
  );
}
