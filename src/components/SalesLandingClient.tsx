'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight3,
  Gift,
  MagicStar,
  Star1,
  TickCircle,
  TicketDiscount,
  TrendUp,
} from 'iconsax-reactjs';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { BrushButton } from '@/components/BrushButton';
import { ShowcaseCarousel } from '@/components/ShowcaseCarousel';
import { BillingCheckoutModal } from '@/components/BillingCheckoutModal';
import {
  CurvedHandArrow,
  DoubleUnderline,
  MarkerCircle,
  SparkleDoodleBurst,
  StepConnectorArrow,
  StepQrScanIcon,
  StepReviewShieldIcon,
  StepWheelAiIcon,
  TiltedSticker,
} from '@/components/HandDrawnAccents';

interface SalesLandingClientProps {
  isAuthenticated: boolean;
  userEmail: string;
  hasRestaurant: boolean;
  hasActiveAccess: boolean;
}

const BRAND_TICKER = [
  'TRATTORIA MAESTRALE',
  'ROAST & CRUMB CAFÉ',
  'OSTERIA DEL PORTO',
  'CASA LIMONE BISTRO',
  'BELLA BRIOCHE BAKERY',
  'LA VERANDA TERRACE',
  'VERDE KITCHEN & CAFÉ',
  'PANINO LAB',
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    iconType: 'qr' as const,
    tag: '24/7 Bookings',
    title: 'Guests Book & Scan QR',
    description:
      'Diners reserve a table 24/7 via your shareable link or scan your table QR card for your interactive digital menu—zero booking commissions.',
  },
  {
    step: '02',
    iconType: 'wheel' as const,
    tag: 'Floor Plan + AI',
    title: 'Seat, Spin & Ask AI Server',
    description:
      'Smart floor plans auto-assign 2-top, 4-top, and 6-top tables while diners ask AI about allergens and spin for a free coffee or dessert.',
  },
  {
    step: '03',
    iconType: 'shield' as const,
    tag: 'Reputation Loop',
    title: '5-Star Google Reviews',
    description:
      '4–5 star ratings route straight to Google Maps; lower scores trigger an instant private alert directly to the restaurant or café owner.',
  },
];

const STARTER_FEATURES = [
  '24/7 Online Table Reservations & /book/[slug] Link',
  'Interactive Dining Floor Plan & Walk-In Waitlist Alerts',
  'Unlimited Printable Table & Counter QR Digital Menus',
  'VIP Spin-the-Wheel Loyalty & Digital Pass',
  'Gemini AI Menu Server (Dish Pairings & Allergen Safe)',
  'Host Stand PIN Check-In & Pre-Shift Briefing Report',
];

const DEMO_WHEEL_PRIZES = [
  { label: 'Free Dessert', code: 'WIN-8X92' },
  { label: '15% Off Next Visit', code: 'VIP-15PT' },
  { label: 'Free Specialty Coffee', code: 'CAFE-77A' },
  { label: 'Complimentary Fresh Drink', code: 'CHEF-40K' },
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
      : 'Start My Business';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 overflow-x-clip">
      {/* 1. Vibrant Burnt Orange Sticky Header & Editorial Hero */}
      <div className="bg-[#EA580C] text-white relative">
        <header className="sticky top-0 z-40 bg-[#EA580C]/95 backdrop-blur-md border-b border-white/15">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <Link href="/" className="group transition hover:opacity-95">
              <VisitLoopLogo tone="on-orange" subtitle="Local Business Growth Loop" />
            </Link>

            <nav className="hidden lg:flex items-center gap-6 whitespace-nowrap text-xs font-extrabold uppercase tracking-wider text-orange-50">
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

        {/* Hero Section + Seamless Brush Divider over Autoplaying Video */}
        <div className="relative overflow-hidden">
          <video
            autoPlay
            loop
            muted
            playsInline
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none"
            src="/brand/hero-bg.mp4"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 pointer-events-none bg-gradient-to-r from-[#EA580C]/90 via-[#EA580C]/75 to-[#EA580C]/65"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 pointer-events-none bg-[#EA580C]/40 mix-blend-multiply"
          />

          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Bold Copy */}
            <motion.div
              className="lg:col-span-6 space-y-6"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Top Hero Pill + Tilted Hand-Crafted Sticker Badges */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-3 rounded-2xl border border-white/25 bg-black/20 px-3.5 py-2 backdrop-blur-xs">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/scan-barcode.svg" alt="QR Loyalty Scan" className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      Built for Local Businesses
                    </p>
                    <p className="text-xs font-bold text-white">
                      AI Concierge + Spin-to-Win Loyalty
                    </p>
                  </div>
                </div>

                <TiltedSticker
                  tilt={-4}
                  hoverTilt={3}
                  bgClass="bg-[#FAF8F5]"
                  textClass="text-[#18181B]"
                >
                  NO APP NEEDED
                </TiltedSticker>

                <TiltedSticker
                  tilt={3}
                  hoverTilt={-3}
                  useBrushFrame
                  bgClass="bg-[#FDE68A]"
                  textClass="text-[#18181B]"
                >
                  5-MIN SETUP
                </TiltedSticker>

                <TiltedSticker
                  tilt={-2}
                  hoverTilt={2}
                  bgClass="bg-[#18181B]"
                  textClass="text-amber-300"
                >
                  RESTAURANTS &amp; CAFÉS
                </TiltedSticker>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-black uppercase tracking-tight leading-[1.04]">
                <span className="block text-white">First-Time Visitors</span>
                <span className="block text-stroke-white mt-1.5">
                  Become{' '}
                  <MarkerCircle color="#FDE68A">
                    <span className="text-stroke-white">LOYAL</span>
                  </MarkerCircle>{' '}
                  <DoubleUnderline color="#FDE68A">
                    <span className="text-stroke-white">Regulars.</span>
                  </DoubleUnderline>
                </span>
              </h1>

              <p className="text-base sm:text-lg font-medium text-orange-50/95 leading-relaxed max-w-xl">
                Fill more dining rooms and morning terraces. VisitLoop combines{' '}
                <strong>24/7 Table Reservations</strong>, an{' '}
                <strong>Interactive Dining Floor Plan</strong>,{' '}
                <strong>Walk-In Waitlists</strong>,{' '}
                <strong>Table QR Digital Menus</strong>, and{' '}
                <DoubleUnderline color="#FDE68A" className="font-extrabold text-white">
                  VIP SPIN LOYALTY
                </DoubleUnderline>
                .
              </p>

              {/* Curved Hand-Drawn Arrow + Primary Brush CTAs */}
              <div className="relative pt-2 space-y-2">
                <CurvedHandArrow
                  color="#FDE68A"
                  direction="down-right"
                  label="Launch in 5 mins!"
                  className="hidden sm:inline-flex pl-3"
                />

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
                      Start My Business — 40,000 Ft/mo
                      <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                    </BrushButton>
                  )}

                  <a
                    href="#showcase"
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-6 py-3.5 text-sm font-extrabold text-white hover:bg-white hover:text-[#EA580C] transition"
                  >
                    Explore Dining Playbooks
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-bold text-orange-100">
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  24/7 Table Reservations
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  Table QR Digital Menus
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
              {/* Floating Painted Stat Badge Left */}
              <motion.div
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden sm:block absolute -left-8 lg:-left-10 top-12 z-20"
              >
                <BrushBadge
                  variant="metric"
                  brushClassName="text-white drop-shadow-xl"
                  className="px-9 py-5 text-stone-900"
                  contentClassName="gap-2.5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100">
                    <TrendUp size={19} variant="Bulk" color="#047857" />
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs font-black whitespace-nowrap">+38% Repeat Visits</p>
                    <p className="text-[10px] font-semibold text-stone-500 whitespace-nowrap">
                      SMS &amp; Birthday Club
                    </p>
                  </div>
                </BrushBadge>
              </motion.div>

              {/* Floating Painted Review Badge Bottom Right */}
              <motion.div
                animate={{ y: [0, 7, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                className="hidden sm:block absolute -right-6 bottom-14 z-20"
              >
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#18181B] drop-shadow-xl"
                  className="px-8 py-4 text-white"
                  contentClassName="gap-2"
                >
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star1 key={s} size={14} variant="Bold" color="#FBBF24" />
                    ))}
                  </div>
                  <span className="text-xs font-extrabold whitespace-nowrap">2.4x Google Reviews</span>
                </BrushBadge>
              </motion.div>

              {/* Phone Mockup + Hand-Drawn Sparkle Doodles */}
              <div className="relative w-full max-w-[340px]">
                <SparkleDoodleBurst
                  color="#FDE68A"
                  className="hidden sm:block absolute -top-9 -right-8 h-20 w-20 z-10"
                />
                <SparkleDoodleBurst
                  color="#FAF8F5"
                  className="hidden sm:block absolute -bottom-7 -left-8 h-16 w-16 z-10"
                />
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
                              ? 'Choosing your instant prize...'
                              : wonPrize
                                ? wonPrize.label
                                : 'Win a Free Reward or 15% Off!'}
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
          <BrushDivider fillColor="#FAF8F5" bgClass="bg-transparent" className="relative z-10" />
        </div>
      </div>

      {/* 3. Hand-Drawn Cream Band: Local Brand Logo Ticker Strip */}
      <section className="bg-[#FAF8F5] py-10 space-y-6">
        <div className="mx-auto max-w-7xl px-4 text-center">
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-stone-900">
            Trusted By Growing{' '}
            <MarkerCircle color="#EA580C">
              <span className="text-stroke-orange">Local Businesses</span>
            </MarkerCircle>
          </h2>
        </div>

        <div className="relative overflow-hidden py-3">
          <div className="animate-marquee flex items-center gap-3">
            {[...BRAND_TICKER, ...BRAND_TICKER].map((brand, idx) => (
              <div
                key={`${brand}-${idx}`}
                className="relative inline-flex shrink-0 items-center justify-center gap-2.5 pl-16 pr-28 sm:pl-20 sm:pr-32 py-4"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#18181B]"
                  style={{
                    maskImage: 'url(/brand/marquee-brush.svg)',
                    WebkitMaskImage: 'url(/brand/marquee-brush.svg)',
                    maskSize: '100% 100%',
                    WebkitMaskSize: '100% 100%',
                    maskRepeat: 'no-repeat',
                    WebkitMaskRepeat: 'no-repeat',
                  }}
                />
                <span className="relative z-10 h-2 w-2 shrink-0 rounded-full bg-[#EA580C]" />
                <span className="relative z-10 uppercase text-white font-bold tracking-wider text-xs md:text-sm whitespace-nowrap">
                  {brand}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hand-Drawn Brush Transition into Deep Espresso Painted Section */}
      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" />

      {/* 4. Deep Espresso Section: Cohesive Vector "How It Works" Loop */}
      <section id="how-it-works" className="bg-[#18181B] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45 }}
              className="max-w-3xl space-y-3"
            >
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#EA580C]/20"
                className="px-7 py-2.5"
                contentClassName="text-[11px] font-black uppercase tracking-widest text-orange-400"
              >
                How It Works
              </BrushBadge>
              <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none">
                Three Steps From QR Scan{' '}
                <span className="block mt-2">
                  <span className="text-stroke-white">To Loyal </span>
                  <DoubleUnderline color="#EA580C">
                    <span className="text-stroke-white">VIP REGULAR</span>
                  </DoubleUnderline>
                </span>
              </h2>
            </motion.div>

            {/* Open-space Top-Right Hand-Crafted Sticker & Sparkle Stars */}
            <div className="relative hidden sm:inline-flex items-center self-start md:self-end pr-4 pt-2">
              <SparkleDoodleBurst
                color="#F59E0B"
                className="h-14 w-14 -mr-3 -mt-6 opacity-90"
              />
              <TiltedSticker
                tilt={4}
                hoverTilt={-3}
                useBrushFrame
                bgClass="bg-[#FDE68A]"
                textClass="text-[#18181B]"
                className="text-[11px] shadow-lg"
              >
                ZERO APP FRICTION
              </TiltedSticker>
              <svg
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="h-6 w-6 -ml-1.5 mt-7 text-[#EA580C]"
              >
                <path
                  d="M14 2 L16.2 11.2 L25.5 13.5 L16.2 15.8 L14 25 L11.8 15.8 L2.5 13.5 L11.8 11.2 Z"
                  fill="currentColor"
                />
              </svg>
            </div>
          </div>

          <div className="relative grid grid-cols-1 gap-7 md:grid-cols-3 md:gap-9">
            {/* Desktop Hand-Drawn Curved Connectors Between Cards */}
            <StepConnectorArrow className="hidden md:block absolute left-[33.333%] top-12 -translate-x-1/2 w-12 h-6 z-20" />
            <StepConnectorArrow className="hidden md:block absolute left-[66.666%] top-12 -translate-x-1/2 w-12 h-6 z-20" />

            {HOW_IT_WORKS_STEPS.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={{ y: -5 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.1 }}
                className="group relative rounded-3xl border border-white/10 bg-white/[0.04] p-7 space-y-5 hover:border-[#EA580C]/40 hover:shadow-[0_18px_42px_-12px_rgba(234,88,12,0.4)] hover:bg-white/[0.07] transition-all duration-300"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#111113] p-2 border border-[#EA580C]/30 shadow-[0_0_24px_-6px_rgba(234,88,12,0.35)] group-hover:border-[#F59E0B]/60 transition-colors">
                    {item.iconType === 'qr' && <StepQrScanIcon className="h-12 w-12" />}
                    {item.iconType === 'wheel' && <StepWheelAiIcon className="h-12 w-12" />}
                    {item.iconType === 'shield' && <StepReviewShieldIcon className="h-12 w-12" />}
                  </div>

                  <div className="flex items-center gap-2">
                    <BrushBadge
                      variant="tag"
                      brushClassName="text-[#EA580C]/25"
                      className="px-6 py-2"
                      contentClassName="text-[10px] font-black uppercase tracking-wider text-[#F59E0B] whitespace-nowrap"
                    >
                      {item.tag}
                    </BrushBadge>
                    <span className="text-3xl font-black text-stroke-white opacity-75">
                      {item.step}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black tracking-tight text-white">{item.title}</h3>
                  <p className="text-sm text-stone-300 leading-relaxed">{item.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <BrushDivider fillColor="#18181B" bgClass="bg-[#EA580C]" flip />

      {/* 5. Full-Bleed #EA580C Orange Brain Bakery Showcase */}
      <section id="showcase">
        <ShowcaseCarousel />
      </section>

      <BrushDivider fillColor="#FAF8F5" bgClass="bg-[#EA580C]" />

      {/* 6. Transparent SaaS Pricing Section (#pricing) */}
      <section id="pricing" className="bg-[#FAF8F5] text-stone-900 py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-10">
          <div className="text-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#18181B]"
                className="px-8 py-2.5"
                contentClassName="text-[11px] font-black uppercase tracking-widest text-amber-300"
              >
                Simple Self-Serve SaaS Pricing
              </BrushBadge>
              <TiltedSticker
                tilt={3}
                hoverTilt={-3}
                useBrushFrame
                bgClass="bg-[#EA580C]"
                textClass="text-white"
              >
                ZERO COMMISSIONS
              </TiltedSticker>
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-[#18181B]">
              One Flat Plan.{' '}
              <DoubleUnderline color="#EA580C">
                <span className="text-stroke-orange">Every Growth Tool Included.</span>
              </DoubleUnderline>
            </h2>
            <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto">
              Launch via Stripe Checkout, pick your Restaurant or Café floor template, and publish
              table reservations and QR digital menus in minutes.
            </p>

            {/* Billing Interval Pill Toggle + Hand-Drawn Arrow Accent */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex items-center rounded-full bg-stone-200/80 p-1.5 border border-stone-300">
                <button
                  type="button"
                  onClick={() => setPricingInterval('monthly')}
                  className={`rounded-full px-5 py-2 text-xs font-black transition ${
                    pricingInterval === 'monthly'
                      ? 'bg-[#18181B] text-white shadow-sm'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setPricingInterval('quarterly')}
                  className={`rounded-full px-5 py-2 text-xs font-black transition inline-flex items-center gap-1.5 ${
                    pricingInterval === 'quarterly'
                      ? 'bg-[#18181B] text-white shadow-sm'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  3 Months
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
                    Save 20,000 Ft
                  </span>
                </button>
              </div>
              <CurvedHandArrow
                color="#EA580C"
                direction="down-left"
                className="hidden sm:inline-flex"
              />
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            className="relative rounded-[36px] bg-white text-stone-900 p-8 sm:p-10 shadow-2xl border-4 border-[#18181B] grid grid-cols-1 gap-8 lg:grid-cols-12 items-center"
          >
            <SparkleDoodleBurst
              color="#EA580C"
              className="hidden lg:block absolute -top-10 -right-8 h-20 w-20 z-10"
            />
            <div className="lg:col-span-6 space-y-5">
              <BrushBadge
                variant="stroke3"
                brushClassName="text-[#FDE68A]"
                className="px-7 py-2.5"
                contentClassName="text-xs font-black text-[#18181B] uppercase tracking-wider"
              >
                Starter Plan · 1 Business Location
              </BrushBadge>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-black tracking-tight text-[#18181B]">
                  {pricingInterval === 'monthly' ? '40,000 Ft' : '100,000 Ft'}
                </span>
                <span className="text-sm font-bold text-stone-500">
                  {pricingInterval === 'monthly' ? '/ month' : '/ 3 months (33,333 Ft/mo)'}
                </span>
              </div>
              <p className="text-sm text-stone-600 leading-relaxed">
                Everything needed for one restaurant or café—24/7 table reservations, drag-and-drop
                dining floor plans, walk-in waitlists, Table QR digital menus, and VIP Spin-the-Wheel
                loyalty—zero per-cover commissions.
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
                  Start My Business
                  <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                </BrushButton>
              )}
            </div>

            <div className="lg:col-span-6 rounded-3xl bg-[#FAF8F5] border border-stone-200 p-6 space-y-3.5">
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

      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" />

      {/* Footer */}
      <footer className="bg-[#18181B] text-stone-400">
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
            All-in-One Local Business Loyalty &amp; AI Concierge SaaS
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
