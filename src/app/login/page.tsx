'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { ArrowRight3 } from 'iconsax-reactjs';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { BrushButton } from '@/components/BrushButton';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/client';

export default function OwnerLoginPage() {
  const router = useRouter();
  const { tr } = useLanguage();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push('/admin');
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          router.push('/admin');
          router.refresh();
        } else {
          setMessage(
            tr(
              'Account created! Check your email inbox to confirm, then sign in.',
              'A fiók létrejött! Ellenőrizd az e-mail fiókodat a megerősítéshez, majd jelentkezz be.'
            )
          );
          setMode('signin');
        }
      }
    } catch {
      setError(
        tr(
          'Authentication failed. Please check your Supabase configuration.',
          'Sikertelen hitelesítés. Kérjük, ellenőrizd a Supabase beállításokat.'
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border-2 border-[#18181B] bg-white p-7 shadow-xl space-y-6">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>
        <div className="text-center space-y-3">
          <Link href="/" className="inline-flex justify-center">
            <VisitLoopLogo tone="on-light" />
          </Link>
          <h1 className="text-2xl font-black text-[#18181B]">
            {mode === 'signin'
              ? tr('Restaurant Owner Login', 'Tulajdonosi belépés')
              : tr('Create Owner Account', 'Tulajdonosi fiók létrehozása')}
          </h1>
          <p className="text-xs text-stone-500">
            {tr(
              'Manage your AI catalog or menu, printable counter/chair/table QR codes, CRM, and loyalty analytics.',
              'Kezeld az AI étlapodat vagy katalógusodat, a nyomtatható pultos, székes és asztali QR-kódokat, a CRM-et és a hűségprogram analitikáját.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'signin' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500'
            }`}
          >
            {tr('Sign In', 'Belépés')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'signup' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500'
            }`}
          >
            {tr('Create Account', 'Fiók létrehozása')}
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('Email', 'E-mail cím')}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr('owner@restaurant.com', 'tulajdonos@etterem.hu')}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {tr('Password', 'Jelszó')}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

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
                {tr('Authenticating...', 'Hitelesítés...')}
              </>
            ) : (
              <>
                {mode === 'signin'
                  ? tr('Sign In to Dashboard', 'Belépés a vezérlőpultra')
                  : tr('Create Owner Account', 'Tulajdonosi fiók létrehozása')}
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </>
            )}
          </BrushButton>
        </form>

        <div className="border-t border-stone-100 pt-4 text-center">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#EA580C] hover:underline"
          >
            {tr(
              'New to VisitLoop? Start your 1-restaurant plan (40,000 Ft/mo)',
              'Új vagy a VisitLoopnál? Indítsd el 1 üzletes csomagodat (40 000 Ft/hó)'
            )}
            <ArrowRight3 size={14} variant="Bulk" color="#EA580C" />
          </Link>
        </div>
      </div>
    </div>
  );
}
