import Link from 'next/link';
import {
  Sparkles,
  QrCode,
  Gift,
  Star,
  ArrowRight,
  UtensilsCrossed,
  HeartHandshake,
  CheckCircle2,
  Bot,
  Ticket,
} from 'lucide-react';

export default function HomePage() {
  const steps = [
    {
      step: '01',
      icon: QrCode,
      title: 'Guests Scan at the Table',
      description:
        'Place custom table tent QR codes on every table. One scan opens your branded restaurant header, digital menu, and instant VIP gift wheel.',
      accent: 'bg-orange-50 text-orange-600 border-orange-200',
    },
    {
      step: '02',
      icon: Gift,
      title: 'Spin the Wheel & Ask Your AI Server',
      description:
        'Diners enter their name, email, and birthday to spin for a welcome treat—then browse photo-rich dishes and ask your allergen-safe AI server for pairings.',
      accent: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      step: '03',
      icon: Star,
      title: 'Boost Google Reviews & Repeat Visits',
      description:
        'Happy 4–5 star guests jump straight to Google Maps, unhappy 1–3 star guests message your manager privately, and automated birthday & referral loops bring them back.',
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF8F5]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-stone-900">
                TablePulse
              </span>
              <span className="ml-1 rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                AI
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-stone-700 hover:bg-stone-200/60 transition"
            >
              Owner Login
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition"
            >
              Admin Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-20 space-y-24">
        {/* 2-Column Hero Section */}
        <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Copy & CTAs */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-bold text-orange-800 shadow-2xs">
              <HeartHandshake className="h-4 w-4 text-orange-600" />
              AI Guest Retention &amp; Loyalty Platform
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-stone-900 leading-[1.08]">
              Turn every table scan into a{' '}
              <span className="bg-gradient-to-r from-amber-600 to-orange-600 bg-clip-text text-transparent">
                lifelong regular.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-xl">
              Delight diners the moment they sit down with a branded digital menu, Spin-the-Wheel
              welcome gifts, an allergen-smart AI server, and a 5-star Google review engine built
              for modern hospitality.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 px-6 py-4 text-sm font-extrabold text-white shadow-md shadow-orange-600/20 hover:opacity-95 transition"
              >
                Launch Your Restaurant
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-2xl border border-stone-300 bg-white px-6 py-4 text-sm font-bold text-stone-800 shadow-2xs hover:bg-stone-50 transition"
              >
                Open Owner Dashboard
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-semibold text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Printable Table QR Codes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Spin-to-Win Rewards
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                4-Digit Staff PIN Portal
              </span>
            </div>
          </div>

          {/* Right Realistic Mobile Phone Frame Preview */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[340px]">
              {/* Warm Ambient Glow */}
              <div
                className="absolute -inset-4 -z-10 rounded-[52px] bg-gradient-to-tr from-amber-200/60 via-orange-200/40 to-rose-100/50 blur-2xl"
                aria-hidden="true"
              />

              {/* Phone Frame */}
              <div className="rounded-[44px] border-[10px] border-stone-900 bg-stone-50 shadow-2xl overflow-hidden">
                {/* Speaker Notch */}
                <div className="flex justify-center bg-white pt-2 pb-1">
                  <div className="h-1.5 w-20 rounded-full bg-stone-200" />
                </div>

                {/* Mini Wolt-Style Cover & Logo Header */}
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
                    <span className="rounded-full bg-black/45 px-2.5 py-0.5 backdrop-blur-xs">
                      Table 4 · VIP Menu
                    </span>
                    <span className="rounded-full bg-emerald-500/90 px-2.5 py-0.5 text-white">
                      Open Now
                    </span>
                  </div>
                </div>

                <div className="bg-white px-4 pb-3">
                  <div className="flex items-end justify-between -mt-6">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-600 text-lg font-black text-white ring-4 ring-white shadow-md">
                      T
                    </div>
                    <span className="rounded-full bg-stone-900 px-2.5 py-1 text-[10px] font-bold text-white inline-flex items-center gap-1">
                      <Ticket className="h-3 w-3 text-amber-400" />
                      150 pts
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <p className="text-sm font-extrabold text-stone-900">Trattoria Maestrale</p>
                    <p className="text-[11px] text-stone-500">
                      Artisan Italian Kitchen · Gluten-Free Friendly
                    </p>
                  </div>
                </div>

                {/* Preview Cards inside Phone */}
                <div className="space-y-3 p-3.5 bg-[#FAF8F5]">
                  {/* Card 1: Spin-the-Wheel Gift */}
                  <div className="rounded-2xl border border-amber-200 bg-white p-3 shadow-2xs flex items-center gap-3">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
                      <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
                        <circle cx="32" cy="32" r="30" fill="#1C1917" />
                        <path d="M32 32 L32 4 A28 28 0 0 1 60 32 Z" fill="#10B981" />
                        <path d="M32 32 L60 32 A28 28 0 0 1 32 60 Z" fill="#3B82F6" />
                        <path d="M32 32 L32 60 A28 28 0 0 1 4 32 Z" fill="#F59E0B" />
                        <path d="M32 32 L4 32 A28 28 0 0 1 32 4 Z" fill="#EC4899" />
                        <circle cx="32" cy="32" r="8" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-orange-600">
                        <Sparkles className="h-3 w-3" />
                        Gift Unlocked
                      </div>
                      <p className="truncate text-xs font-extrabold text-stone-900">
                        Free Tiramisu Dessert
                      </p>
                      <p className="font-mono text-[11px] font-bold text-stone-500">
                        Code: WIN-8X92
                      </p>
                    </div>
                  </div>

                  {/* Card 2: AI Menu Chat */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-2xs space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-stone-500">
                      <Bot className="h-3.5 w-3.5 text-orange-600" />
                      AI Menu Concierge
                    </div>
                    <div className="rounded-xl bg-stone-900 px-2.5 py-1.5 text-[11px] text-white ml-6">
                      Any signature seafood pasta tonight?
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-100 px-2.5 py-2 text-[11px] text-stone-800 mr-2 space-y-2">
                      <p>
                        Try our <strong>Seafood Spaghetti (Frutti di Mare)</strong> with fresh
                        mussels, calamari &amp; prawns!
                      </p>
                      <div className="flex items-center gap-2 rounded-lg bg-white/95 p-1.5 border border-amber-200/70">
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
                          <p className="text-[10px] font-bold text-orange-600">Main · Chef Pick</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Google Review Boost */}
                  <div className="rounded-2xl bg-gradient-to-r from-stone-900 to-stone-800 px-3.5 py-2.5 text-white flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-bold">Rate Your Visit</p>
                      <p className="text-[10px] text-stone-300">Earn +10 bonus VIP points</p>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star key={s} className="h-3.5 w-3.5 fill-amber-400" />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step "How It Works" Section */}
        <section className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600">
              How It Works
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-stone-900">
              Built for busy dining rooms, loved by guests.
            </h2>
            <p className="text-sm sm:text-base text-stone-600">
              No app downloads or clunky punch cards. Everything runs smoothly right in your guest&apos;s
              mobile browser.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {steps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-3xl border border-stone-200/90 bg-white p-7 shadow-xs hover:shadow-md transition space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border ${item.accent}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="font-mono text-2xl font-black text-stone-200">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900">{item.title}</h3>
                  <p className="text-sm text-stone-600 leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dark-Mode Bottom CTA Banner */}
        <section className="relative overflow-hidden rounded-[32px] bg-stone-900 px-6 py-12 sm:px-12 sm:py-16 text-white shadow-xl">
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Ready in 5 minutes
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                Turn tonight&apos;s tables into tomorrow&apos;s VIP regulars.
              </h2>
              <p className="text-sm sm:text-base text-stone-300">
                Upload your menu, customize your Spin-the-Wheel gifts, and print your table QR
                cards directly from the owner dashboard.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-4 text-sm font-extrabold text-white shadow-lg shadow-orange-600/25 hover:opacity-95 transition"
              >
                Start Free Setup
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 text-sm font-bold text-white hover:bg-white/15 transition"
              >
                Owner Dashboard
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
