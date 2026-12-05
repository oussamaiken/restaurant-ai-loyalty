import Link from 'next/link';
import {
  Sparkles,
  QrCode,
  Bot,
  Star,
  Gift,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';

export default function HomePage() {
  const features = [
    {
      icon: QrCode,
      title: 'Table QR Lead Capture',
      description:
        'Guests scan at the table to claim a welcome appetizer via SMS & Email with an instant digital pass.',
    },
    {
      icon: Bot,
      title: 'Gemini AI Menu Server',
      description:
        'Strictly grounded in your live menu JSON—proactively checks allergens, dietary tags, and suggests pairings.',
    },
    {
      icon: Star,
      title: 'Smart Review Funnel',
      description:
        '4–5 star guests are routed to Google Reviews (+10 bonus points); 1–3 star feedback alerts the manager privately.',
    },
    {
      icon: Gift,
      title: 'Staff PIN & Viral Referrals',
      description:
        '4-digit PIN terminal validates promo codes, awards points, and triggers automated SMS/Email referral loops.',
    },
  ];

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight">TablePulse AI</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
            >
              Owner Login
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              Admin Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 space-y-14">
        <section className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
            <ShieldCheck className="h-3.5 w-3.5" />
            Next.js + Supabase + Google Gemini + Twilio + Resend
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-stone-900 leading-tight">
            Turn every table scan into a repeat VIP guest.
          </h1>
          <p className="text-base sm:text-lg text-stone-600 leading-relaxed">
            A complete restaurant marketing, allergen-safe AI menu concierge, staff reward
            validation, and automated SMS/Email lifecycle engine.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-amber-700 transition"
            >
              Launch Your Restaurant
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3.5 text-sm font-bold text-stone-800 hover:bg-stone-50 transition"
            >
              Open Owner Dashboard
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-3"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-extrabold text-stone-900">{f.title}</h2>
                <p className="text-xs text-stone-600 leading-relaxed">{f.description}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
