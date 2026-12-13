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
import { OurTabloLogo } from '@/components/Logo';
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { BrushButton } from '@/components/BrushButton';
import { ShowcaseCarousel } from '@/components/ShowcaseCarousel';
import { BillingCheckoutModal } from '@/components/BillingCheckoutModal';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { SubscriptionPlan } from '@/lib/plans';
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
    tagEn: '24/7 Bookings',
    tagHu: '0–24 foglalás',
    titleEn: 'Guests Book & Scan QR',
    titleHu: 'Vendégfoglalás és QR-beolvasás',
    descriptionEn:
      'Diners reserve a table 24/7 via your shareable link or scan your table QR card for your interactive digital menu—zero booking commissions.',
    descriptionHu:
      'A vendégek éjjel-nappal asztalt foglalhatnak a megosztható linkeden, vagy beolvashatják az asztali QR-kártyát az interaktív digitális étlapért — foglalási jutalék nélkül.',
  },
  {
    step: '02',
    iconType: 'wheel' as const,
    tagEn: 'Floor Plan + AI',
    tagHu: 'Asztaltérkép + AI',
    titleEn: 'Seat, Spin & Ask AI Server',
    titleHu: 'Ültetés, pörgetés és AI pincér',
    descriptionEn:
      'Smart floor plans auto-assign 2-top, 4-top, and 6-top tables while diners ask AI about allergens and spin for a free coffee or dessert.',
    descriptionHu:
      'Az intelligens asztaltérkép automatikusan kiosztja a 2, 4 és 6 fős asztalokat, miközben a vendégek az AI-tól kérdeznek az allergénekről, és ingyen kávéért vagy desszertért pörgetnek.',
  },
  {
    step: '03',
    iconType: 'shield' as const,
    tagEn: 'Reputation Loop',
    tagHu: 'Értékelési kör',
    titleEn: '5-Star Google Reviews',
    titleHu: '5 csillagos Google-értékelések',
    descriptionEn:
      '4–5 star ratings route straight to Google Maps; lower scores trigger an instant private alert directly to the restaurant or café owner.',
    descriptionHu:
      'A 4–5 csillagos értékelések közvetlenül a Google Térképre mennek; az alacsonyabb pontszámok azonnali privát értesítést küldenek az étterem vagy kávézó tulajdonosának.',
  },
];

const PRICING_TIERS = [
  {
    id: 'starter',
    popular: false,
    nameEn: 'Starter Package',
    nameHu: 'Starter csomag',
    taglineEn: 'For cafés, bistros & single-location venues',
    taglineHu: 'Kávézóknak, bisztróknak és 1 üzlethelyiségnek',
    priceHuf: '12 900',
    periodEn: 'HUF / month + VAT',
    periodHu: 'Ft / hó + ÁFA',
    headerClass: 'bg-gradient-to-br from-sky-100 via-cyan-50 to-teal-100 text-[#18181B]',
    subtitleClass: 'text-teal-900/75',
    priceClass: 'text-[#18181B]',
    periodClass: 'text-teal-900/70',
    ctaClass: 'bg-[#18181B] text-white hover:bg-stone-800',
    mailtoSubject: 'OurTablo%20Starter%20Package%20(12%20900%20HUF%2Fmo)',
    features: [
      {
        en: '1 Branch included (Main Branch)',
        hu: '1 üzlethelyiség benne van (Fő üzlet)',
      },
      {
        en: '24/7 Online Table Reservations, Waitlist & Reservation Timeline Grid',
        hu: '0–24 online asztalfoglalás, várólista és idővonalas foglalási nézet',
      },
      {
        en: 'Bilingual QR Digital Menu (EN / HU) with dietary & allergen filters',
        hu: 'Kétnyelvű QR digitális étlap (EN / HU) diéta- és allergénszűrőkkel',
      },
      {
        en: 'Interactive 2D Floor Plan & Room/Table management (per-chair status)',
        hu: 'Interaktív 2D asztaltérkép és terem/asztalkezelés (székszintű foglaltság)',
      },
      {
        en: 'Guest CRM Database, VIP Phone Lookup & Dietary/Allergy notes',
        hu: 'Vendég CRM adatbázis, VIP telefonszám-keresés és allergia-megjegyzések',
      },
      {
        en: 'VIP Spin-the-Wheel Loyalty, Digital Wallet Stamp Card & Google Review Booster',
        hu: 'VIP szerencsekerék, digitális pecsétkártya (Wallet) és Google értékelésnövelő',
      },
      {
        en: 'Basic Daily Sales Summary & EN / HU email support (hello@ourtablo.com)',
        hu: 'Alap napi forgalmi összesítő és magyar/angol e-mail támogatás (hello@ourtablo.com)',
      },
    ],
  },
  {
    id: 'professional',
    popular: true,
    nameEn: 'Professional Package',
    nameHu: 'Professional csomag',
    taglineEn: 'Full POS, Kitchen Display & Hungarian NAV / NTAK compliance',
    taglineHu: 'Teljes POS, konyhai kijelző és magyar NAV / NTAK megfelelés',
    priceHuf: '24 900',
    periodEn: 'HUF / month + VAT',
    periodHu: 'Ft / hó + ÁFA',
    headerClass: 'bg-gradient-to-br from-cyan-500 via-teal-500 to-emerald-600 text-white',
    subtitleClass: 'text-cyan-50/90',
    priceClass: 'text-white',
    periodClass: 'text-cyan-50/90',
    ctaClass: 'bg-[#EA580C] text-white hover:bg-[#DC4A05]',
    mailtoSubject: 'OurTablo%20Professional%20Package%20(24%20900%20HUF%2Fmo)',
    features: [
      {
        en: 'Everything in the Starter Package',
        hu: 'Minden, ami a Starter csomagban benne van',
      },
      {
        en: 'Built-in Touch POS, Slide-Over Orders Drawer, Split Bill & 80mm Receipts',
        hu: 'Beépített érintőképernyős POS, Rendelések fiók, számlafelosztás és 80 mm-es blokk',
      },
      {
        en: 'Live Kitchen Display System (KDS) with bright red allergy guardrails & Order QR Buzzer',
        hu: 'Élő konyhai kijelző (KDS) piros allergia-figyelmeztetéssel és vendég QR hívóval',
      },
      {
        en: 'Hungarian Tax & E-Invoicing (Számlázz.hu / NAV Online — Nyugta & Áfás Számla with Adószám, 5% / 27% / AAM)',
        hu: 'Magyar NAV / Számlázz.hu e-számlázás (Nyugta és Áfás Számla adószámmal, 5% / 27% / AAM)',
      },
      {
        en: 'Legal NTAK Hospitality Reporting & 1-Click End-of-Day Close & Auto-Reconcile (Z-Report / Zárás)',
        hu: 'Jogszabályi NTAK jelentés és 1-kattintásos napi zárás / automata kasszaegyeztetés (Zárás)',
      },
      {
        en: 'No-Show Booking Deposits (auto-credited on POS) & Installable Desktop App (PWA)',
        hu: 'Foglalási előleg (automatikusan jóváírva a POS-on) és telepíthető Desktop App (PWA)',
      },
      {
        en: 'Add extra branches anytime (+ 14 900 HUF/month per branch) & priority EN / HU phone + email support',
        hu: 'Extra üzletek bármikor hozzáadhatók (+14 900 Ft/hó/üzlet) és kiemelt EN / HU telefonos + e-mail támogatás',
      },
    ],
  },
  {
    id: 'ultimate',
    popular: false,
    nameEn: 'Ultimate Package',
    nameHu: 'Ultimate csomag',
    taglineEn: 'For restaurant groups, chains & data-driven operators',
    taglineHu: 'Étteremláncoknak, több üzletnek és adatvezérelt üzemeltetőknek',
    priceHuf: '49 900',
    periodEn: 'HUF / month + VAT',
    periodHu: 'Ft / hó + ÁFA',
    headerClass: 'bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 text-white',
    subtitleClass: 'text-amber-50/95',
    priceClass: 'text-white',
    periodClass: 'text-amber-50/90',
    ctaClass: 'bg-[#18181B] text-white hover:bg-stone-800',
    mailtoSubject: 'OurTablo%20Ultimate%20Package%20(49%20900%20HUF%2Fmo)',
    features: [
      {
        en: 'Everything in the Professional Package',
        hu: 'Minden, ami a Professional csomagban benne van',
      },
      {
        en: 'Multi-Branch Management: Up to 3 Branches Included + All Branches (Chain Summary) combined sales, profit & stock alerts',
        hu: 'Több üzlet kezelése: akár 3 üzlet az árban + Összes üzlet (lánc-összesítő) forgalom, profit és készletriasztások',
      },
      {
        en: 'Staff Shifts, Schedule Builder & Automated Monthly HUF Payroll (advances, bonuses, CSV)',
        hu: 'Személyzeti műszakbeosztás, munkaidő-követés és automatizált havi HUF bérszámfejtés',
      },
      {
        en: 'Inventory & Recipe Food-Costing (auto-stock deduction, auto-sold-out, Supplier Invoices & Net Profit / Accountant VAT Export)',
        hu: 'Készlet- és receptúra-költségszámítás (automata készletlevonás, kifogyás-kezelés, beszállítói számlák, nettó profit és könyvelői ÁFA export)',
      },
      {
        en: 'Deep POS & Consumption Analytics (top dishes, peak hours, dine-in vs. takeaway, per-guest spending profile)',
        hu: 'Mély POS és fogyasztási analitika (top ételek, csúcsórák, helyben vs. elvitel, vendégenkénti költés)',
      },
      {
        en: 'AI Review Manager (centralized reviews with AI reply suggestions) & 24/7 AI Guest Menu/Allergy Assistant',
        hu: 'AI értékeléskezelő (központi vélemények AI válaszjavaslatokkal) és 0–24 AI étlap/allergia asszisztens',
      },
      {
        en: 'Unlimited POS/KDS terminals & dedicated Budapest onboarding',
        hu: 'Korlátlan POS/KDS terminál és dedikált budapesti bevezetés',
      },
    ],
  },
] as const;

const DEMO_WHEEL_PRIZES = [
  { labelEn: 'Free Dessert', labelHu: 'Ingyen desszert', code: 'WIN-8X92' },
  { labelEn: '15% Off Next Visit', labelHu: '15% kedvezmény legközelebb', code: 'VIP-15PT' },
  { labelEn: 'Free Specialty Coffee', labelHu: 'Ingyen specialty kávé', code: 'CAFE-77A' },
  { labelEn: 'Complimentary Fresh Drink', labelHu: 'Ajándék frissítő ital', code: 'CHEF-40K' },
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
  const { tr, lang } = useLanguage();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pricingInterval, setPricingInterval] = useState<'monthly' | 'quarterly'>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>('starter');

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

  function openCheckout(
    interval: 'monthly' | 'quarterly' = pricingInterval,
    plan: SubscriptionPlan = 'starter'
  ) {
    setPricingInterval(interval);
    setSelectedPlan(plan);
    setCheckoutOpen(true);
  }

  const primaryCtaLabel = hasRestaurant
    ? tr('Open Owner Dashboard', 'Tulajdonosi vezérlőpult')
    : hasActiveAccess
      ? tr('Finish Setup Wizard', 'Beállítás befejezése')
      : tr('Start My Business', 'Vállalkozás indítása');

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 overflow-x-clip">
      {/* 1. Vibrant Burnt Orange Sticky Header & Editorial Hero */}
      <div className="bg-[#EA580C] text-white relative">
        <header className="sticky top-0 z-40 bg-[#EA580C]/95 backdrop-blur-md border-b border-white/15">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <Link href="/" className="group transition hover:opacity-95">
              <OurTabloLogo
                tone="on-orange"
                subtitle={tr('Local Business Growth Loop', 'Helyi vállalkozások növekedési köre')}
              />
            </Link>

            <nav className="hidden lg:flex items-center gap-6 whitespace-nowrap text-xs font-extrabold uppercase tracking-wider text-orange-50">
              <a href="#how-it-works" className="hover:text-white transition">
                {tr('How It Works', 'Hogyan működik')}
              </a>
              <a href="#showcase" className="hover:text-white transition">
                {tr('Use Cases', 'Példák')}
              </a>
              <Link href="/pricing" className="hover:text-white transition">
                {tr('Pricing', 'Árazás')}
              </Link>
              <Link href="/login" className="hover:text-white transition">
                {tr('Owner Login', 'Tulajdonosi belépés')}
              </Link>
            </nav>

            <div className="flex items-center gap-2.5">
              <LanguageToggle />
              {hasRestaurant ? (
                <BrushButton href="/admin" variant="white-dark" size="sm">
                  {tr('Owner Dashboard', 'Vezérlőpult')}
                  <ArrowRight3 size={15} variant="Bulk" color="currentColor" />
                </BrushButton>
              ) : (
                <BrushButton onClick={() => openCheckout('monthly')} variant="white-dark" size="sm">
                  {tr('Get Started', 'Kezdés')}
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
                    <img
                      src="/brand/scan-barcode.svg"
                      alt={tr('QR Loyalty Scan', 'QR hűségkód beolvasása')}
                      className="h-6 w-6"
                    />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      {tr('Built for Local Businesses', 'Helyi vendéglátóhelyekre szabva')}
                    </p>
                    <p className="text-xs font-bold text-white">
                      {tr('AI Concierge + Spin-to-Win Loyalty', 'AI étlap-asszisztens + Szerencsekerék')}
                    </p>
                  </div>
                </div>

                <TiltedSticker
                  tilt={-4}
                  hoverTilt={3}
                  bgClass="bg-[#FAF8F5]"
                  textClass="text-[#18181B]"
                >
                  {tr('NO APP NEEDED', 'NEM KELL APPLIKÁCIÓ')}
                </TiltedSticker>

                <TiltedSticker
                  tilt={3}
                  hoverTilt={-3}
                  useBrushFrame
                  bgClass="bg-[#FDE68A]"
                  textClass="text-[#18181B]"
                >
                  {tr('5-MIN SETUP', '5 PERCES BEÁLLÍTÁS')}
                </TiltedSticker>

                <TiltedSticker
                  tilt={-2}
                  hoverTilt={2}
                  bgClass="bg-[#18181B]"
                  textClass="text-amber-300"
                >
                  {tr('RESTAURANTS & CAFÉS', 'ÉTTERMEK ÉS KÁVÉZÓK')}
                </TiltedSticker>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-black uppercase tracking-tight leading-[1.04]">
                <span className="block text-white">
                  {tr('First-Time Visitors', 'Az első betérőkből')}
                </span>
                <span className="block text-stroke-white mt-1.5">
                  {tr('Become', 'Legyenek')}{' '}
                  <MarkerCircle color="#FDE68A">
                    <span className="text-stroke-white">{tr('LOYAL', 'HŰSÉGES')}</span>
                  </MarkerCircle>{' '}
                  <DoubleUnderline color="#FDE68A">
                    <span className="text-stroke-white">{tr('Regulars.', 'Törzsvendégek.')}</span>
                  </DoubleUnderline>
                </span>
              </h1>

              <p className="text-base sm:text-lg font-medium text-orange-50/95 leading-relaxed max-w-xl">
                {tr(
                  'Fill more dining rooms and morning terraces. OurTablo combines ',
                  'Töltsd meg az éttermet és a reggeli teraszt. A OurTablo egyesíti a '
                )}
                <strong>{tr('24/7 Table Reservations', '0–24 asztalfoglalást')}</strong>
                {tr(', an ', ', az ')}
                <strong>{tr('Interactive Dining Floor Plan', 'interaktív asztaltérképet')}</strong>
                {', '}
                <strong>{tr('Walk-In Waitlists', 'helyszíni várólistát')}</strong>
                {', '}
                <strong>{tr('Table QR Digital Menus', 'asztali QR digitális étlapokat')}</strong>
                {tr(', and ', ' és a ')}
                <DoubleUnderline color="#FDE68A" className="font-extrabold text-white">
                  {tr('VIP SPIN LOYALTY', 'VIP SZERENCSEKERÉK-HŰSÉGPROGRAMOT')}
                </DoubleUnderline>
                .
              </p>

              {/* Curved Hand-Drawn Arrow + Primary Brush CTAs */}
              <div className="relative pt-2 space-y-2">
                <CurvedHandArrow
                  color="#FDE68A"
                  direction="down-right"
                  label={tr('Launch in 5 mins!', 'Indítás 5 perc alatt!')}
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
                      {tr('Start From 12,900 Ft/mo', 'Indulás 12 900 Ft/hó-tól')}
                      <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
                    </BrushButton>
                  )}

                  <a
                    href="#showcase"
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-6 py-3.5 text-sm font-extrabold text-white hover:bg-white hover:text-[#EA580C] transition"
                  >
                    {tr('Explore Dining Playbooks', 'Vendéglátós példák')}
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-bold text-orange-100">
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  {tr('24/7 Table Reservations', '0–24 asztalfoglalás')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  {tr('Table QR Digital Menus', 'Asztali QR digitális étlapok')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <TickCircle size={16} variant="Bulk" color="#FDE68A" />
                  {tr('Live in 5 Minutes', '5 perc alatt élesíthető')}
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
                    <p className="text-xs font-black whitespace-nowrap">
                      {tr('+38% Repeat Visits', '+38% visszatérő vendég')}
                    </p>
                    <p className="text-[10px] font-semibold text-stone-500 whitespace-nowrap">
                      {tr('SMS & Birthday Club', 'SMS és születésnapi klub')}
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
                  <span className="text-xs font-extrabold whitespace-nowrap">
                    {tr('2.4x Google Reviews', '2,4x több Google-értékelés')}
                  </span>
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
                      alt={tr('Trattoria Maestrale dining terrace', 'Trattoria Maestrale éttermi terasz')}
                      className="absolute inset-0 h-full w-full object-cover opacity-85"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/45"
                      aria-hidden="true"
                    />
                    <div className="relative flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className="rounded-full bg-black/45 px-2.5 py-0.5">
                        {tr('Table 4 · VIP Menu', '4-es asztal · VIP étlap')}
                      </span>
                      <span className="rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-white">
                        {tr('Open Now', 'Nyitva')}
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
                        {tr('150 pts', '150 pont')}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <p className="text-sm font-extrabold text-stone-900">Trattoria Maestrale</p>
                      <p className="text-[11px] text-stone-500">
                        {tr('Artisan Italian Kitchen · AI Digital Menu', 'Kézműves olasz konyha · AI digitális étlap')}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 p-3.5 bg-[#FAF8F5]">
                    {/* Interactive Clickable Spin-the-Wheel with Mini Confetti */}
                    <button
                      type="button"
                      onClick={handleTestSpin}
                      disabled={isSpinning}
                      aria-label={tr('Tap to test Spin-the-Wheel reward', 'Koppints a szerencsekerék teszteléséhez')}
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
                                ? tr('Spinning Wheel...', 'Pörög a kerék...')
                                : wonPrize
                                  ? tr('Gift Unlocked!', 'Ajándék megnyerve!')
                                  : tr('Interactive Demo', 'Interaktív demó')}
                            </span>
                            <span className="rounded-full bg-[#18181B] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#FDE68A] group-hover:bg-[#EA580C] group-hover:text-white transition">
                              {isSpinning
                                ? '...'
                                : wonPrize
                                  ? tr('Spin Again', 'Újra pörgetek')
                                  : tr('Tap to Test Spin', 'Tesztpörgetés')}
                            </span>
                          </div>

                          <p className="truncate text-xs font-extrabold text-stone-900 mt-0.5">
                            {isSpinning
                              ? tr('Choosing your instant prize...', 'Azonnali nyeremény sorsolása...')
                              : wonPrize
                                ? tr(wonPrize.labelEn, wonPrize.labelHu)
                                : tr('Win a Free Reward or 15% Off!', 'Nyerj ajándékot vagy 15% kedvezményt!')}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-stone-500">
                            {isSpinning
                              ? tr('Good luck!', 'Sok sikert!')
                              : wonPrize
                                ? `${tr('Code', 'Kód')}: ${wonPrize.code}`
                                : tr('Tap wheel to test live', 'Koppints a kerékre a kipróbáláshoz')}
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* AI Menu Concierge */}
                    <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-2xs space-y-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-stone-500">
                        <MagicStar size={14} variant="Bulk" color="#EA580C" />
                        {tr('AI Menu Concierge', 'AI Étlap-asszisztens')}
                      </div>
                      <div className="rounded-xl bg-[#18181B] px-2.5 py-1.5 text-[11px] text-white ml-6">
                        {tr('Any signature seafood pasta tonight?', 'Van ma este tenger gyümölcsei tészta?')}
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-100 px-2.5 py-2 text-[11px] text-stone-800 mr-2 space-y-2">
                        <p>
                          {tr('Try our ', 'Ajánljuk a ')}
                          <strong>
                            {tr('Seafood Spaghetti (Frutti di Mare)', 'Tenger gyümölcsei spagettit (Frutti di Mare)')}
                          </strong>
                          {tr(' with fresh mussels, calamari & prawns!', ' friss kagylóval, tintahallal és garnélával!')}
                        </p>
                        <div className="flex items-center gap-2 rounded-lg bg-white p-1.5 border border-amber-200/70">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/hero-seafood-pasta.jpg"
                            alt={tr('Seafood Spaghetti (Frutti di Mare)', 'Tenger gyümölcsei spagetti (Frutti di Mare)')}
                            className="h-10 w-10 rounded-md object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[10px] font-extrabold text-stone-900">
                              {tr('Seafood Spaghetti', 'Tenger gyümölcsei spagetti')}
                            </p>
                            <p className="text-[10px] font-bold text-[#EA580C]">
                              {tr('Main · Chef Pick', 'Főétel · Séf ajánlata')}
                            </p>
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
            {tr('Trusted By Growing', 'Növekvő')}{' '}
            <MarkerCircle color="#EA580C">
              <span className="text-stroke-orange">
                {tr('Local Businesses', 'Helyi vállalkozások')}
              </span>
            </MarkerCircle>
            {lang === 'hu' ? ' bizalmával' : ''}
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
                {tr('How It Works', 'Hogyan működik')}
              </BrushBadge>
              <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none">
                {tr('Three Steps From QR Scan', 'Három lépés a QR-kódtól')}{' '}
                <span className="block mt-2">
                  <span className="text-stroke-white">{tr('To Loyal ', 'A hűséges ')}</span>
                  <DoubleUnderline color="#EA580C">
                    <span className="text-stroke-white">{tr('VIP REGULAR', 'VIP TÖRZSVENDÉGIG')}</span>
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
                {tr('ZERO APP FRICTION', 'APP NÉLKÜL MŰKÖDIK')}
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
                      {tr(item.tagEn, item.tagHu)}
                    </BrushBadge>
                    <span className="text-3xl font-black text-stroke-white opacity-75">
                      {item.step}
                    </span>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black tracking-tight text-white">
                    {tr(item.titleEn, item.titleHu)}
                  </h3>
                  <p className="text-sm text-stone-300 leading-relaxed">
                    {tr(item.descriptionEn, item.descriptionHu)}
                  </p>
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

      {/* 6. Transparent 3-Tier HUF SaaS Pricing Section (#pricing) */}
      <section id="pricing" className="bg-[#FAF8F5] text-stone-900 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
          <div className="text-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#18181B]"
                className="px-8 py-2.5"
                contentClassName="text-[11px] font-black uppercase tracking-widest text-amber-300"
              >
                {tr('Transparent HUF SaaS Pricing', 'Átlátható havi HUF csomagok')}
              </BrushBadge>
              <TiltedSticker
                tilt={3}
                hoverTilt={-3}
                useBrushFrame
                bgClass="bg-[#EA580C]"
                textClass="text-white"
              >
                {tr('ZERO COMMISSIONS', '0% JUTALÉK')}
              </TiltedSticker>
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-[#18181B]">
              {tr('Choose Your', 'Válaszd ki a')}{' '}
              <DoubleUnderline color="#EA580C">
                <span className="text-stroke-orange">
                  {tr('OurTablo Package.', 'hozzád illő csomagot.')}
                </span>
              </DoubleUnderline>
            </h2>
            <p className="text-sm sm:text-base text-stone-600 max-w-2xl mx-auto">
              {tr(
                'Built for Hungarian & European restaurants, cafés, and multi-branch chains — zero per-cover fees, built-in Touch POS, Számlázz.hu NAV e-invoicing, and NTAK daily closing.',
                'Magyar és európai éttermeknek, kávézóknak és étteremláncoknak tervezve — vendégenkénti jutalék nélkül, beépített POS-szal, Számlázz.hu NAV e-számlázással és NTAK napi zárással.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-7 lg:grid-cols-3 lg:items-stretch pt-2">
            {PRICING_TIERS.map((tier) => (
              <motion.div
                key={tier.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                className={`relative flex flex-col overflow-hidden rounded-[32px] bg-white text-stone-900 transition-transform ${
                  tier.popular
                    ? 'lg:-translate-y-4 border-2 border-teal-500 shadow-[0_24px_60px_-15px_rgba(13,148,136,0.28)] ring-4 ring-teal-500/15'
                    : 'border border-stone-200/90 shadow-xl hover:-translate-y-1'
                }`}
              >
                {/* Colored Header Block with Subtle Decorative Shapes */}
                <div className={`relative overflow-hidden px-7 pt-7 pb-8 ${tier.headerClass}`}>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-10 right-10 h-24 w-24 rounded-full bg-white/10"
                  />

                  <div className="relative flex items-center justify-between gap-2">
                    <h3 className="text-xl font-black tracking-tight">
                      {tr(tier.nameEn, tier.nameHu)}
                    </h3>
                    {tier.popular && (
                      <span className="inline-flex items-center rounded-full bg-[#F59E0B] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#18181B] shadow-sm">
                        {tr('Most Popular', 'Legnépszerűbb')}
                      </span>
                    )}
                  </div>
                  <p className={`relative mt-1.5 text-xs font-semibold ${tier.subtitleClass}`}>
                    {tr(tier.taglineEn, tier.taglineHu)}
                  </p>

                  <div className="relative mt-5 flex flex-wrap items-baseline gap-1.5">
                    <span className={`text-4xl font-black tracking-tight ${tier.priceClass}`}>
                      {tier.priceHuf}
                    </span>
                    <span className={`text-xs font-extrabold uppercase tracking-wide ${tier.periodClass}`}>
                      {tr(tier.periodEn, tier.periodHu)}
                    </span>
                  </div>
                </div>

                {/* Feature Checklist */}
                <div className="flex flex-1 flex-col justify-between p-7 space-y-6">
                  <ul className="space-y-3">
                    {tier.features.map((feature) => (
                      <li
                        key={feature.en}
                        className="flex items-start gap-2.5 text-[13px] font-semibold leading-snug text-stone-700"
                      >
                        <span className="mt-0.5 shrink-0">
                          <TickCircle size={18} variant="Bulk" color="#F59E0B" />
                        </span>
                        <span>{tr(feature.en, feature.hu)}</span>
                      </li>
                    ))}
                  </ul>

                  {/* CTA Buttons */}
                  <div className="space-y-2.5 pt-2 border-t border-stone-100">
                    {hasRestaurant || hasActiveAccess ? (
                      <Link
                        href={hasRestaurant ? '/admin' : '/onboarding'}
                        className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-black uppercase tracking-wide shadow-sm transition ${tier.ctaClass}`}
                      >
                        {primaryCtaLabel}
                        <ArrowRight3 size={16} variant="Bulk" color="currentColor" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCheckout('monthly', tier.id)}
                        className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-black uppercase tracking-wide shadow-sm transition cursor-pointer ${tier.ctaClass}`}
                      >
                        {tr('Get Started', 'Indulás most')}
                        <ArrowRight3 size={16} variant="Bulk" color="currentColor" />
                      </button>
                    )}

                    <a
                      href={`mailto:hello@ourtablo.com?subject=${tier.mailtoSubject}`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:border-[#EA580C] hover:text-[#EA580C]"
                    >
                      {tr('Contact Sales (hello@ourtablo.com)', 'Kapcsolatfelvétel (hello@ourtablo.com)')}
                    </a>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" />

      {/* Footer */}
      <footer className="bg-[#18181B] text-stone-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <OurTabloLogo tone="on-dark" />
          <div className="flex flex-wrap items-center gap-6 font-semibold">
            <Link href="/pricing" className="hover:text-white transition">
              {tr('Pricing', 'Árazás')}
            </Link>
            <Link href="/login" className="hover:text-white transition">
              {tr('Owner Login', 'Tulajdonosi belépés')}
            </Link>
            <Link href="/onboarding" className="hover:text-white transition">
              {tr('Setup Wizard', 'Beállító varázsló')}
            </Link>
            <Link href="/admin" className="hover:text-white transition">
              {tr('Admin Dashboard', 'Admin vezérlőpult')}
            </Link>
            <a href="mailto:hello@ourtablo.com" className="text-[#FF6B00] hover:text-orange-300 transition">
              hello@ourtablo.com
            </a>
          </div>
          <p className="text-[11px] text-stone-500">
            {tr(
              'All-in-One Local Business Loyalty & AI Concierge SaaS',
              'Komplett vendéglátói hűségprogram és AI asszisztens SaaS'
            )}
          </p>
        </div>
      </footer>

      <BillingCheckoutModal
        key={`${pricingInterval}-${selectedPlan}`}
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultInterval={pricingInterval}
        defaultPlan={selectedPlan}
        isAuthenticated={isAuthenticated}
        userEmail={userEmail}
      />
    </div>
  );
}
