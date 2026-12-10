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
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { BrushButton } from '@/components/BrushButton';
import { BillingCheckoutModal } from '@/components/BillingCheckoutModal';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import {
  CurvedHandArrow,
  DoubleUnderline,
  SparkleDoodleBurst,
  TiltedSticker,
} from '@/components/HandDrawnAccents';

interface PricingPageClientProps {
  isAuthenticated: boolean;
  userEmail: string;
  hasRestaurant: boolean;
  hasActiveAccess: boolean;
  checkoutCanceled: boolean;
}

const FEATURES = [
  {
    en: '24/7 Table Reservations & Direct /book/[slug] Link',
    hu: '0–24 asztalfoglalás és közvetlen /book/[slug] link',
  },
  {
    en: 'Interactive Dining Floor Plan & Walk-In Waitlist Alerts',
    hu: 'Interaktív éttermi asztaltérkép és várólista-értesítések',
  },
  {
    en: 'Unlimited Printable Table & Counter QR Digital Menus',
    hu: 'Korlátlan nyomtatható asztali és pultos QR digitális étlap',
  },
  {
    en: 'Spin-the-Wheel Gift Engine & Digital VIP Pass',
    hu: 'Szerencsekerék ajándékmotor és digitális VIP bérlet',
  },
  {
    en: 'Smart Gemini AI Menu & Allergen Server',
    hu: 'Okos Gemini AI étlap- és allergén-asszisztens',
  },
  {
    en: 'Automated Pre-Visit Email Reminders & Birthday Club',
    hu: 'Automatikus látogatás előtti e-mail emlékeztetők és születésnapi klub',
  },
  {
    en: 'Google 4–5★ Review Funnel + Host Stand PIN Portal',
    hu: 'Google 4–5★ értékelési tölcsér + Hostpult PIN portál',
  },
];

export function PricingPageClient({
  isAuthenticated,
  userEmail,
  hasRestaurant,
  hasActiveAccess,
  checkoutCanceled,
}: PricingPageClientProps) {
  const { tr } = useLanguage();
  const [interval, setInterval] = useState<'monthly' | 'quarterly'>('monthly');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 overflow-x-clip">
      <header className="bg-[#EA580C] text-white border-b border-white/15">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
          <Link href="/" className="transition hover:opacity-95">
            <VisitLoopLogo tone="on-orange" />
          </Link>
          <div className="flex items-center gap-3 sm:gap-4 text-xs font-extrabold">
            <LanguageToggle />
            <Link href="/" className="inline-flex items-center gap-1 hover:text-amber-200 transition">
              <ArrowLeft size={14} variant="Bold" color="currentColor" />
              {tr('Back to Home', 'Vissza a főoldalra')}
            </Link>
            <Link
              href={isAuthenticated ? '/admin' : '/login'}
              className="rounded-full bg-[#18181B] px-4 py-2 text-white hover:bg-white hover:text-[#18181B] transition"
            >
              {isAuthenticated
                ? tr('Dashboard', 'Vezérlőpult')
                : tr('Owner Login', 'Tulajdonosi belépés')}
            </Link>
          </div>
        </div>
      </header>
      <BrushDivider fillColor="#EA580C" bgClass="bg-[#FAF8F5]" flip />

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-8 pb-16 space-y-10">
        {checkoutCanceled && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs font-bold text-amber-900 flex items-center gap-2.5">
            <InfoCircle size={18} variant="Bulk" color="#B45309" />
            {tr(
              "Checkout was canceled — no charge was made. Pick a billing cycle below whenever you're ready.",
              'A fizetés megszakadt — nem történt terhelés. Válassz számlázási ciklust alább, amikor készen állsz.'
            )}
          </div>
        )}

        <div className="text-center space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <TiltedSticker tilt={-2} hoverTilt={2} bgClass="bg-amber-200" textClass="text-[#18181B]">
              {tr('ALL LOCAL BUSINESSES', 'MINDEN HELYI VÁLLALKOZÁSNAK')}
            </TiltedSticker>
            <TiltedSticker
              tilt={2}
              hoverTilt={-2}
              useBrushFrame
              bgClass="bg-[#18181B]"
              textClass="text-amber-300"
            >
              {tr('5-MIN SETUP', '5 PERCES BEÁLLÍTÁS')}
            </TiltedSticker>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black uppercase tracking-tight text-[#18181B] leading-none">
            {tr('One Plan.', 'Egy csomag.')}{' '}
            <DoubleUnderline color="#EA580C">
              <span className="text-stroke-orange">
                {tr('Zero Commissions.', 'Nulla jutalék.')}
              </span>
            </DoubleUnderline>
          </h1>
          <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto">
            {tr(
              'Launch 1 complete VisitLoop loyalty, VIP pass & QR growth engine for your business with predictable flat pricing. Checkout takes 60 seconds and opens your guided setup wizard immediately.',
              'Indíts el 1 komplett VisitLoop hűség-, VIP bérlet- és QR-növekedési rendszert kiszámítható fix áron. A fizetés 60 másodperc, és azonnal megnyitja az irányított beállító varázslót.'
            )}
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
              {tr('Monthly (40,000 Ft/mo)', 'Havi (40 000 Ft/hó)')}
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
              {tr('3 Months (100,000 Ft)', '3 hónap (100 000 Ft)')}
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
                {tr('Save 20,000 Ft', '20 000 Ft megtakarítás')}
              </span>
            </button>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-[32px] border-2 border-[#18181B] bg-white p-8 sm:p-10 shadow-xl grid grid-cols-1 gap-8 md:grid-cols-12 items-center"
        >
          <SparkleDoodleBurst color="#EA580C" className="hidden md:block absolute -top-10 -right-8 h-20 w-20 z-10" />
          <div className="md:col-span-6 space-y-5">
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#18181B]"
              className="px-7 py-2.5"
              contentClassName="text-[11px] font-black uppercase tracking-wider text-amber-300"
            >
              {tr('Starter Plan · 1 Business Location', 'Starter csomag · 1 üzlethelyiség')}
            </BrushBadge>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-4xl sm:text-5xl font-black tracking-tight text-stone-900">
                {interval === 'monthly'
                  ? tr('40,000 Ft', '40 000 Ft')
                  : tr('100,000 Ft', '100 000 Ft')}
              </span>
              <span className="text-sm font-bold text-stone-500">
                {interval === 'monthly' ? tr('/ month', '/ hó') : tr('/ 3 months', '/ 3 hó')}
              </span>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              {tr(
                'Includes full Stripe-managed subscription billing, custom business branding, catalog & menu imagery hosting, and unlimited guest interactions.',
                'Tartalmazza a teljes Stripe-alapú előfizetés-kezelést, az egyedi arculatot, az étlap- és termékképek tárolását, valamint a korlátlan vendéginterakciót.'
              )}
            </p>

            <CurvedHandArrow
              color="#EA580C"
              direction="down-right"
              label={tr('GO LIVE IN 5 MINS', '5 PERC ALATT ÉLES')}
              className="pl-2 -mb-2"
            />

            {hasRestaurant || hasActiveAccess ? (
              <BrushButton
                href={hasRestaurant ? '/admin' : '/onboarding'}
                variant="orange-dark"
                brushStyle="alt"
                size="lg"
                className="w-full"
              >
                {hasRestaurant
                  ? tr('Open Owner Dashboard', 'Tulajdonosi vezérlőpult')
                  : tr('Continue to Setup Wizard', 'Tovább a beállító varázslóhoz')}
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </BrushButton>
            ) : (
              <BrushButton
                onClick={() => setCheckoutOpen(true)}
                variant="orange-dark"
                brushStyle="alt"
                size="lg"
                className="w-full"
              >
                {tr('Start My Business', 'Vállalkozás indítása')}
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </BrushButton>
            )}

            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
              <ShieldTick size={17} variant="Bulk" color="#059669" />
              {tr(
                'Instant access after Stripe Checkout · Cancel anytime',
                'Azonnali hozzáférés a Stripe fizetés után · Bármikor lemondható'
              )}
            </p>
          </div>

          <div className="md:col-span-6 rounded-2xl bg-[#FAF8F5] border border-stone-200 p-6 space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-stone-500">
              {tr("What's Included", 'Mit tartalmaz a csomag')}
            </p>
            <ul className="space-y-2.5">
              {FEATURES.map((f) => (
                <li key={f.en} className="flex items-start gap-2.5 text-sm font-bold text-stone-800">
                  <span className="mt-0.5 shrink-0">
                    <TickCircle size={18} variant="Bulk" color="#059669" />
                  </span>
                  <span>{tr(f.en, f.hu)}</span>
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
              {tr('Home', 'Főoldal')}
            </Link>
            <Link href="/login" className="hover:text-white transition">
              {tr('Owner Login', 'Tulajdonosi belépés')}
            </Link>
            <Link href="/onboarding" className="hover:text-white transition">
              {tr('Setup Wizard', 'Beállító varázsló')}
            </Link>
          </div>
          <p className="text-[11px] text-stone-500">
            {tr('VisitLoop · Local Business Loyalty SaaS', 'VisitLoop · Helyi vendéglátói hűségprogram SaaS')}
          </p>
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
