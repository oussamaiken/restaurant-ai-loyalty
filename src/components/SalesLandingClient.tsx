'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight3,
  Gift,
  MagicStar,
  MedalStar,
  ScanBarcode,
  Sms,
  Star1,
  TickCircle,
  TicketDiscount,
  TrendUp,
} from 'iconsax-reactjs';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { LottieBadge } from '@/components/LottieBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { BrushButton } from '@/components/BrushButton';
import { ShowcaseCarousel } from '@/components/ShowcaseCarousel';
import { BillingCheckoutModal } from '@/components/BillingCheckoutModal';

interface SalesLandingClientProps {
  isAuthenticated: boolean;
  userEmail: string;
  hasRestaurant: boolean;
  hasActiveAccess: boolean;
}

const BRAND_TICKER = [
  'TRATTORIA MAESTRALE',
  'ROAST & CRUMB',
  'SMASHHAUS',
  'OSTERIA VERDE',
  'BISTRO SOLEIL',
  'NORI & SAKE',
  'CASA LIMONE',
  'COPPER KETTLE',
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    lottie: 'step-scan' as const,
    icon: ScanBarcode,
    iconColor: '#EA580C',
    title: 'Guest Scans Table QR',
    description:
      'Diners scan a sleek table card and immediately see your dish photos, allergens, and Spin-the-Wheel gift prompt—no app download required.',
  },
  {
    step: '02',
    lottie: 'step-wheel' as const,
    icon: Gift,
    iconColor: '#FBBF24',
    title: 'Spin & Ask AI Concierge',
    description:
      'Guests enter their birthday & email to unlock an instant gift while your AI server recommends dishes matched to dietary preferences.',
  },
  {
    step: '03',
    lottie: 'step-star' as const,
    icon: MedalStar,
    iconColor: '#FBBF24',
    title: '5-Star Google Reviews',
    description:
      '4–5 star ratings route straight to your Google Maps review page; low ratings trigger an instant private alert to the owner.',
  },
];

const STARTER_FEATURES = [
  '1 Full Restaurant Location & Custom /r/[slug] Hub',
  'Unlimited Table QR Codes & Printable Tent Cards',
  'Spin-the-Wheel Reward Engine & Digital Guest Pass',
  'Gemini AI Menu Concierge (Allergen & Pairing Smart)',
  'Automated SMS & Email Birthday & Expiry Reminders',
  '4-Digit Staff PIN Portal & Live Conversion Analytics',
];

const DEMO_WHEEL_PRIZES = [
  { label: 'Free Tiramisu Dessert', code: 'WIN-8X92' },
  { label: '15% OFF Next Visit', code: 'VIP-15PT' },
  { label: 'Free Espresso & Biscotti', code: 'CAFE-77A' },
  { label: 'Complimentary Appetizer', code: 'CHEF-40K' },
];

const CONFETTI_BITS = [
  { x: -46, y: -42, rot: -45, color: '#EA580C' },
  { x: -24, y: -56, rot: 35, color: '#FBBF24' },
  { x: 6, y: -60, rot: -20, color: '#10B981' },
  { x: 34, y: -52, rot: 55, color: '#3B82F6' },
  { x: 54, y: -36, rot: 25, color: '#EC4899' },
  { x: 64, y: -12, rot: 80, color: '#F59E0B' },
  { x: 56, y: 18, rot: -65, color: '#EA580C' },
  { x: 36, y: 38, rot: 40, color: '#10B981' },
  { x: 10, y: 46, rot: -35, color: '#FBBF24' },
  { x: -22, y: 42, rot: 60, color: '#EC4899' },
  { x: -48, y: 26, rot: -75, color: '#3B82F6' },
  { x: -58, y: -8, rot: 15, color: '#F59E0B' },
];

export function SalesLandingClient({
  isAuthenticated,
  userEmail,
  hasRestaurant,
  hasActiveAccess,
}: SalesLandingClientProps) {
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pricingInterval, setPricingInterval] = useState<'monthly' | 'quarterly'>('monthly');

  // Interactive Hero Phone Spin-the-Wheel state
  const [wheelAngle, setWheelAngle] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinCount, setSpinCount] = useState(0);
  const [wonPrize, setWonPrize] = useState<(typeof DEMO_WHEEL_PRIZES)[number] | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const spinTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
    };
  }, []);

  function handleTestSpin() {
    if (isSpinning) return;
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);

    const nextIndex = spinCount % DEMO_WHEEL_PRIZES.length;
    const prize = DEMO_WHEEL_PRIZES[nextIndex];

    setShowConfetti(false);
    setIsSpinning(true);
    setSpinCount((c) => c + 1);
    setWheelAngle((prev) => prev + 1080 + nextIndex * 90 + 45);

    spinTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      setWonPrize(prize);
      setShowConfetti(true);
      confettiTimerRef.current = window.setTimeout(() => {
        setShowConfetti(false);
      }, 1500);
    }, 1850);
  }

  function openCheckout(interval: 'monthly' | 'quarterly' = pricingInterval) {
    setPricingInterval(interval);
    setCheckoutOpen(true);
  }

  const primaryCtaLabel = hasRestaurant
    ? 'Open Owner Dashboard'
    : hasActiveAccess
      ? 'Finish Setup Wizard'
      : 'Start My Restaurant';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 overflow-x-clip">
      {/* 1. Top Dark Espresso Social-Proof Bar */}
      <div className="bg-[#18181B] text-stone-200 border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2 text-[11px] font-semibold">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-0.5 text-amber-400" aria-label="4.9 out of 5 stars">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star1 key={s} size={13} variant="Bold" color="#FBBF24" />
              ))}
            </span>
            <span className="font-bold text-white">4.9/5 Rated by Restaurant Owners</span>
            <span className="hidden md:inline text-stone-400">·</span>
            <span className="hidden md:inline text-stone-300">
              Self-Serve 1-Restaurant SaaS · Setup in 5 Minutes
            </span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="mailto:hello@visitloop.io"
              className="hidden sm:inline-flex items-center gap-1.5 text-stone-300 hover:text-white transition"
            >
              <Sms size={14} variant="Bulk" color="#EA580C" />
              hello@visitloop.io
            </a>
            <Link
              href={isAuthenticated ? '/admin' : '/login'}
              className="text-amber-300 hover:text-white font-bold transition"
            >
              {isAuthenticated ? 'Dashboard' : 'Owner Login'}
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Vibrant Burnt Orange Sticky Header & Editorial Hero */}
      <div className="bg-[#EA580C] text-white relative">
        <header className="sticky top-0 z-40 bg-[#EA580C]/95 backdrop-blur-md border-b border-white/15">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <Link href="/" className="group transition hover:opacity-95">
              <VisitLoopLogo tone="on-orange" subtitle="Hospitality Growth Loop" />
            </Link>

            <nav className="hidden md:flex items-center gap-7 text-xs font-extrabold uppercase tracking-wider text-orange-50">
              <a href="#how-it-works" className="hover:text-white transition">
                How It Works
              </a>
              <a href="#showcase" className="hover:text-white transition">
                Use Cases
              </a>
              <Link href="/pricing" className="hover:text-white transition">
                Pricing
              </Link>
              <Link href="/login" className="hover:text-white transition">
                Owner Login
              </Link>
            </nav>

            <div className="flex items-center gap-2.5">
              {hasRestaurant ? (
                <BrushButton href="/admin" variant="white-dark" size="sm">
                  Owner Dashboard
                  <ArrowRight3 size={15} variant="Bulk" color="currentColor" />
                </BrushButton>
              ) : (
                <BrushButton onClick={() => openCheckout('monthly')} variant="white-dark" size="sm">
                  Get Started
                  <ArrowRight3 size={15} variant="Bulk" color="currentColor" />
                </BrushButton>
              )}
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Bold Copy */}
            <motion.div
              className="lg:col-span-6 space-y-6"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Top Hero Pill + Tilted Sticker Badges */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-3 rounded-2xl border border-white/25 bg-black/20 px-3.5 py-2 backdrop-blur-xs">
                  <LottieBadge name="qr-spark" className="h-9 w-9" />
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      Built for Restaurants
                    </p>
                    <p className="text-xs font-bold text-white">
                      AI Menu Concierge + Spin-to-Win Loyalty
                    </p>
                  </div>
                </div>

                <motion.span
                  initial={{ rotate: -4 }}
                  whileHover={{ rotate: 3, scale: 1.07, y: -2 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                  className="inline-flex cursor-default items-center rounded-xl border-2 border-[#18181B] bg-[#FAF8F5] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#18181B] shadow-[3px_3px_0px_#18181B]"
                >
                  No App Download
                </motion.span>

                <motion.span
                  initial={{ rotate: 3 }}
                  whileHover={{ rotate: -4, scale: 1.07, y: -2 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                  className="inline-flex cursor-default items-center rounded-xl border-2 border-[#18181B] bg-[#FDE68A] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#18181B] shadow-[3px_3px_0px_#18181B]"
                >
                  5-Min Setup
                </motion.span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-black uppercase tracking-tight leading-[1.02]">
                <span className="block text-white">Boring Menus</span>
                <span className="block text-stroke-white mt-1">
                  Cost You{' '}
                  <span className="relative inline-block pb-2">
                    <span className="text-stroke-white">Repeat Guests.</span>
                    {/* Hand-drawn marker underline accent */}
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: 0, opacity: 0.7 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{ duration: 0.65, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        transformOrigin: 'left center',
                        backgroundColor: '#FDE68A',
                        maskImage: 'url(/brand/scribble-underline.svg)',
                        WebkitMaskImage: 'url(/brand/scribble-underline.svg)',
                        maskSize: '100% 100%',
                        WebkitMaskSize: '100% 100%',
                        maskRepeat: 'no-repeat',
                        WebkitMaskRepeat: 'no-repeat',
                      }}
                      className="pointer-events-none absolute -bottom-1 left-0 right-0 h-4 sm:h-5"
                    />
                  </span>
                </span>
              </h1>

              <p className="text-base sm:text-lg font-medium text-orange-50/95 leading-relaxed max-w-xl">
                Static PDF QR menus waste every table visit. VisitLoop turns each scan into an
                instant spin-the-wheel welcome reward, an allergen-smart AI waiter, and verified
                5-star Google reviews.
              </p>

              {/* Curved Hand-Drawn Arrow + Primary Brush CTAs */}
              <div className="relative pt-2 space-y-2">
                <div className="hidden sm:flex items-center gap-2 pl-3 text-[11px] font-black uppercase tracking-wider text-[#FDE68A]">
                  <svg
                    viewBox="0 0 92 44"
                    fill="none"
                    className="h-9 w-20 shrink-0 text-[#FDE68A]"
                    aria-hidden="true"
                  >
                    <path
                      d="M8 7 C28 3, 52 10, 62 34"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M50 28 L63 36 L69 22"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="-rotate-2 rounded-lg bg-black/25 px-2.5 py-0.5 border border-[#FDE68A]/40">
                    Launch in 5 mins!
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {hasRestaurant || hasActiveAccess ? (
                    <BrushButton
                      href={hasRestaurant ? '/admin' : '/onboarding'}
                      variant="dark-white"
                      size="lg"
                    >
                      {primaryCtaLabel}
                      <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                    </BrushButton>
                  ) : (
                    <BrushButton
                      onClick={() => openCheckout('monthly')}
                      variant="dark-white"
                      size="lg"
                    >
                      Launch Your Restaurant — 40,000 Ft/mo
                      <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                    </BrushButton>
                  )}

                  <a
                    href="#showcase"
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-6 py-3.5 text-sm font-extrabold text-white hover:bg-white hover:text-[#EA580C] transition"
                  >
                    Explore Live Preview
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-bold text-orange-100">
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  1 Restaurant Per Plan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  Guided 3-Step Setup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  Live in 5 Minutes
                </span>
              </div>
            </motion.div>

            {/* Right Interactive Phone Preview + Floating Micro-Badges */}
            <motion.div
              className="lg:col-span-6 flex justify-center lg:justify-end relative"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Floating Stat Badge Left */}
              <motion.div
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden sm:flex absolute -left-2 top-14 z-20 items-center gap-2.5 rounded-2xl bg-white px-4 py-3 text-stone-900 shadow-2xl border border-stone-100"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100">
                  <TrendUp size={19} variant="Bulk" color="#047857" />
                </div>
                <div>
                  <p className="text-xs font-black">+38% Repeat Visits</p>
                  <p className="text-[10px] font-semibold text-stone-500">SMS &amp; Birthday Club</p>
                </div>
              </motion.div>

              {/* Floating Review Badge Bottom Right */}
              <motion.div
                animate={{ y: [0, 7, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden sm:flex absolute -right-2 bottom-16 z-20 items-center gap-2 rounded-2xl bg-[#18181B] px-4 py-3 text-white shadow-2xl border border-white/15"
              >
                <div className="flex items-center gap-0.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star1 key={s} size={14} variant="Bold" color="#FBBF24" />
                  ))}
                </div>
                <span className="text-xs font-extrabold">2.4x Google Reviews</span>
              </motion.div>

              {/* Phone Mockup */}
              <div className="relative w-full max-w-[340px]">
                <div className="rounded-[44px] border-[10px] border-[#18181B] bg-stone-50 shadow-2xl overflow-hidden text-stone-900">
                  <div className="flex justify-center bg-white pt-2 pb-1">
                    <div className="h-1.5 w-20 rounded-full bg-stone-200" />
                  </div>

                  {/* Cover Header */}
                  <div className="relative h-28 overflow-hidden bg-stone-900 px-4 pt-3 text-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/hero-cover.jpg"
                      alt="Trattoria Maestrale dining terrace"
                      className="absolute inset-0 h-full w-full object-cover opacity-85"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/45"
                      aria-hidden="true"
                    />
                    <div className="relative flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className="rounded-full bg-black/45 px-2.5 py-0.5">
                        Table 4 · VIP Menu
                      </span>
                      <span className="rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-white">
                        Open Now
                      </span>
                    </div>
                  </div>

                  <div className="bg-white px-4 pb-3">
                    <div className="flex items-end justify-between -mt-6 relative z-10">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EA580C] text-lg font-black text-white ring-4 ring-white shadow-md">
                        T
                      </div>
                      <span className="rounded-full bg-[#18181B] px-2.5 py-1 text-[10px] font-bold text-white inline-flex items-center gap-1">
                        <TicketDiscount size={13} variant="Bulk" color="#FBBF24" />
                        150 pts
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <p className="text-sm font-extrabold text-stone-900">Trattoria Maestrale</p>
                      <p className="text-[11px] text-stone-500">
                        Artisan Italian Kitchen · AI Digital Menu
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 p-3.5 bg-[#FAF8F5]">
                    {/* Interactive Clickable Spin-the-Wheel with Mini Confetti */}
                    <button
                      type="button"
                      onClick={handleTestSpin}
                      disabled={isSpinning}
                      aria-label="Tap to test Spin-the-Wheel reward"
                      className="group relative w-full overflow-visible rounded-2xl border-2 border-amber-300 bg-white p-3 text-left shadow-xs hover:border-[#EA580C] hover:shadow-md transition cursor-pointer disabled:cursor-wait"
                    >
                      {/* Mini Confetti Celebration Burst */}
                      <AnimatePresence>
                        {showConfetti && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute left-9 top-8 z-30"
                          >
                            {CONFETTI_BITS.map((bit, idx) => (
                              <motion.span
                                key={`conf-${spinCount}-${idx}`}
                                initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
                                animate={{
                                  x: bit.x,
                                  y: bit.y,
                                  scale: [0.6, 1.15, 0.8],
                                  opacity: [1, 1, 0],
                                  rotate: bit.rot * 2.5,
                                }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
                                style={{ backgroundColor: bit.color }}
                                className="absolute block h-2 w-2.5 rounded-xs"
                              />
                            ))}
                          </div>
                        )}
                      </AnimatePresence>

                      <div className="flex items-center gap-3">
                        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                          {/* Top Wheel Pointer */}
                          <span
                            aria-hidden="true"
                            className="absolute -top-1.5 left-1/2 z-20 -translate-x-1/2 h-0 w-0 border-x-[5px] border-x-transparent border-t-[7px] border-t-[#18181B]"
                          />
                          <motion.svg
                            viewBox="0 0 64 64"
                            className="h-12 w-12"
                            aria-hidden="true"
                            animate={{ rotate: wheelAngle }}
                            transition={{ duration: 1.85, ease: [0.16, 1, 0.3, 1] }}
                          >
                            <circle cx="32" cy="32" r="30" fill="#18181B" />
                            <path d="M32 32 L32 4 A28 28 0 0 1 60 32 Z" fill="#10B981" />
                            <path d="M32 32 L60 32 A28 28 0 0 1 32 60 Z" fill="#3B82F6" />
                            <path d="M32 32 L32 60 A28 28 0 0 1 4 32 Z" fill="#F59E0B" />
                            <path d="M32 32 L4 32 A28 28 0 0 1 32 4 Z" fill="#EC4899" />
                            <circle cx="32" cy="32" r="8" fill="#FFFFFF" />
                            <circle cx="32" cy="32" r="3.5" fill="#EA580C" />
                          </motion.svg>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                              <Gift size={13} variant="Bulk" color="#EA580C" />
                              {isSpinning
                                ? 'Spinning Wheel...'
                                : wonPrize
                                  ? 'Gift Unlocked!'
                                  : 'Interactive Demo'}
                            </span>
                            <span className="rounded-full bg-[#18181B] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FDE68A] group-hover:bg-[#EA580C] group-hover:text-white transition">
                              {isSpinning ? '...' : wonPrize ? 'Spin Again' : 'Tap to Test Spin'}
                            </span>
                          </div>

                          <p className="truncate text-xs font-extrabold text-stone-900 mt-0.5">
                            {isSpinning
                              ? 'Choosing your table prize...'
                              : wonPrize
                                ? wonPrize.label
                                : 'Win a Free Dessert or 15% Off!'}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-stone-500">
                            {isSpinning
                              ? 'Good luck!'
                              : wonPrize
                                ? `Code: ${wonPrize.code}`
                                : 'Tap wheel to test live'}
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* AI Menu Concierge */}
                    <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-2xs space-y-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-stone-500">
                        <MagicStar size={14} variant="Bulk" color="#EA580C" />
                        AI Menu Concierge
                      </div>
                      <div className="rounded-xl bg-[#18181B] px-2.5 py-1.5 text-[11px] text-white ml-6">
                        Any signature seafood pasta tonight?
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-100 px-2.5 py-2 text-[11px] text-stone-800 mr-2 space-y-2">
                        <p>
                          Try our <strong>Seafood Spaghetti (Frutti di Mare)</strong> with fresh
                          mussels, calamari &amp; prawns!
                        </p>
                        <div className="flex items-center gap-2 rounded-lg bg-white p-1.5 border border-amber-200/70">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/hero-seafood-pasta.jpg"
                            alt="Seafood Spaghetti (Frutti di Mare)"
                            className="h-10 w-10 rounded-md object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[10px] font-extrabold text-stone-900">
                              Seafood Spaghetti
                            </p>
                            <p className="text-[10px] font-bold text-[#EA580C]">Main · Chef Pick</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Hand-Drawn Brush Transition to Cream Marquee Band */}
        <BrushDivider fillColor="#FAF8F5" bgClass="bg-[#EA580C]" />
      </div>

      {/* 3. Hand-Drawn Cream Band: Restaurant Logo Ticker Strip */}
      <section className="bg-[#FAF8F5] py-10 space-y-6">
        <div className="mx-auto max-w-7xl px-4 text-center">
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-stone-900">
            Trusted By Modern{' '}
            <span className="relative inline-block px-4 py-1.5">
              <span className="text-stroke-orange">Hospitality Teams</span>
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: '#EA580C',
                  maskImage: 'url(/brand/scribble-oval.svg)',
                  WebkitMaskImage: 'url(/brand/scribble-oval.svg)',
                  maskSize: '100% 100%',
                  WebkitMaskSize: '100% 100%',
                  maskRepeat: 'no-repeat',
                  WebkitMaskRepeat: 'no-repeat',
                }}
                className="pointer-events-none absolute -inset-1 opacity-75"
              />
            </span>
          </h2>
        </div>

        <div className="relative overflow-hidden py-2">
          <div className="animate-marquee flex items-center gap-6">
            {[...BRAND_TICKER, ...BRAND_TICKER].map((brand, idx) => (
              <div
                key={`${brand}-${idx}`}
                className="inline-flex shrink-0 items-center gap-2.5 rounded-2xl border border-stone-200 bg-white px-6 py-3 shadow-2xs"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
                <span className="text-sm font-black tracking-wide text-stone-900">{brand}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hand-Drawn Brush Transition into Deep Espresso Painted Section */}
      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" />

      {/* 4. Deep Espresso Section: Animated Lottie "How It Works" */}
      <section id="how-it-works" className="bg-[#18181B] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl space-y-3"
          >
            <span className="inline-flex rounded-full bg-[#EA580C]/20 border border-[#EA580C]/40 px-3.5 py-1 text-[11px] font-black uppercase tracking-widest text-orange-400">
              How It Works
            </span>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none">
              Three Steps From Table Scan{' '}
              <span className="block text-stroke-white mt-1">To Loyal VIP Regular</span>
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((item, idx) => {
              const StepIcon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: idx * 0.1 }}
                  className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 space-y-5 hover:border-[#EA580C]/60 hover:bg-white/[0.07] transition"
                >
                  <div className="flex items-center justify-between">
                    <div className="rounded-2xl bg-black/50 p-2 border border-white/10">
                      <LottieBadge name={item.lottie} className="h-14 w-14" />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                        <StepIcon size={20} variant="Bulk" color={item.iconColor} />
                      </div>
                      <span className="text-3xl font-black text-stroke-white opacity-70">
                        {item.step}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-black tracking-tight text-white">{item.title}</h3>
                    <p className="text-sm text-stone-300 leading-relaxed">{item.description}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip />

      {/* 5. Warm Cream Section: Interactive Swiper Use Case Carousel */}
      <section id="showcase" className="bg-[#FAF8F5] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl space-y-2"
          >
            <span className="text-xs font-black uppercase tracking-widest text-[#EA580C]">
              Interactive Showcase
            </span>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-stone-900 leading-none">
              Built For Every{' '}
              <span className="text-stroke-ink">Dining Concept</span>
            </h2>
            <p className="text-sm sm:text-base text-stone-600 pt-1">
              Swipe through live hospitality playbooks and toggle between Spin-the-Wheel gifts, AI
              concierge pairing, and Google Review conversion.
            </p>
          </motion.div>

          <ShowcaseCarousel />
        </div>
      </section>

      <BrushDivider fillColor="#EA580C" bgClass="bg-[#FAF8F5]" />

      {/* 6. Transparent SaaS Pricing Section (#pricing) */}
      <section id="pricing" className="bg-[#EA580C] text-white py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
          <div className="text-center space-y-4">
            <span className="inline-flex rounded-full bg-[#18181B] px-4 py-1.5 text-[11px] font-black uppercase tracking-widest text-amber-300">
              Simple Self-Serve SaaS Pricing
            </span>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none">
              One Flat Plan.{' '}
              <span className="text-stroke-white">Every Growth Tool Included.</span>
            </h2>
            <p className="text-sm sm:text-base text-orange-100 max-w-xl mx-auto">
              Start immediately via Stripe Checkout, unlock your 3-step setup wizard, and publish
              table QR codes for your restaurant in minutes.
            </p>

            {/* Billing Interval Pill Toggle + Hand-Drawn Arrow Accent */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex items-center rounded-full bg-[#18181B]/30 p-1.5 border border-white/20">
                <button
                  type="button"
                  onClick={() => setPricingInterval('monthly')}
                  className={`rounded-full px-5 py-2 text-xs font-black transition ${
                    pricingInterval === 'monthly'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-white hover:text-amber-200'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setPricingInterval('quarterly')}
                  className={`rounded-full px-5 py-2 text-xs font-black transition inline-flex items-center gap-1.5 ${
                    pricingInterval === 'quarterly'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-white hover:text-amber-200'
                  }`}
                >
                  3 Months
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] text-white">
                    Save 20,000 Ft
                  </span>
                </button>
              </div>
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: '#FDE68A',
                  maskImage: 'url(/brand/scribble-arrow.svg)',
                  WebkitMaskImage: 'url(/brand/scribble-arrow.svg)',
                  maskSize: '100% 100%',
                  WebkitMaskSize: '100% 100%',
                  maskRepeat: 'no-repeat',
                  WebkitMaskRepeat: 'no-repeat',
                }}
                className="hidden sm:inline-block h-5 w-16 rotate-180 opacity-90"
              />
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            className="rounded-[36px] bg-[#FAF8F5] text-stone-900 p-8 sm:p-10 shadow-2xl border-4 border-[#18181B] grid grid-cols-1 gap-8 lg:grid-cols-12 items-center"
          >
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-orange-100 px-3.5 py-1 text-xs font-black text-[#EA580C] uppercase tracking-wider">
                Starter Plan · 1 Restaurant Location
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-black tracking-tight text-[#18181B]">
                  {pricingInterval === 'monthly' ? '40,000 Ft' : '100,000 Ft'}
                </span>
                <span className="text-sm font-bold text-stone-500">
                  {pricingInterval === 'monthly' ? '/ month' : '/ 3 months (33,333 Ft/mo)'}
                </span>
              </div>
              <p className="text-sm text-stone-600 leading-relaxed">
                Everything needed for one independent restaurant, café, or bistro to capture table
                guests, answer dietary questions automatically, and bring diners back.
              </p>

              {hasRestaurant || hasActiveAccess ? (
                <BrushButton
                  href={hasRestaurant ? '/admin' : '/onboarding'}
                  variant="dark-orange"
                  brushStyle="alt"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  {primaryCtaLabel}
                  <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                </BrushButton>
              ) : (
                <BrushButton
                  onClick={() => openCheckout(pricingInterval)}
                  variant="dark-orange"
                  brushStyle="alt"
                  size="lg"
                  className="w-full sm:w-auto"
                >
                  Start My Restaurant
                  <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                </BrushButton>
              )}
            </div>

            <div className="lg:col-span-6 rounded-3xl bg-white border border-stone-200 p-6 space-y-3.5">
              <p className="text-xs font-black uppercase tracking-widest text-stone-400">
                Included With Your Account
              </p>
              <ul className="space-y-3">
                {STARTER_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm font-bold text-stone-800">
                    <span className="mt-0.5 shrink-0">
                      <TickCircle size={19} variant="Bulk" color="#059669" />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#18181B] text-stone-400 border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <VisitLoopLogo tone="on-dark" />
          <div className="flex flex-wrap items-center gap-6 font-semibold">
            <Link href="/pricing" className="hover:text-white transition">
              Pricing
            </Link>
            <Link href="/login" className="hover:text-white transition">
              Owner Login
            </Link>
            <Link href="/onboarding" className="hover:text-white transition">
              Setup Wizard
            </Link>
            <Link href="/admin" className="hover:text-white transition">
              Admin Dashboard
            </Link>
          </div>
          <p className="text-[11px] text-stone-500">
            1-Restaurant Hospitality Loyalty &amp; AI Concierge SaaS
          </p>
        </div>
      </footer>

      <BillingCheckoutModal
        key={pricingInterval}
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultInterval={pricingInterval}
        isAuthenticated={isAuthenticated}
        userEmail={userEmail}
      />
    </div>
  );
}
