'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { ArrowRight3, Flash } from 'iconsax-reactjs';
import { createClient } from '@/lib/supabase/client';

export default function OwnerLoginPage() {
  const router = useRouter();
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
          setMessage('Account created! Check your email inbox to confirm, then sign in.');
          setMode('signin');
        }
      }
    } catch {
      setError('Authentication failed. Please check your Supabase configuration.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border-2 border-[#18181B] bg-white p-7 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-xs font-black text-[#EA580C]"
          >
            <Flash size={14} variant="Bulk" color="#EA580C" />
            TablePulse AI
          </Link>
          <h1 className="text-2xl font-black text-[#18181B]">
            {mode === 'signin' ? 'Restaurant Owner Login' : 'Create Owner Account'}
          </h1>
          <p className="text-xs text-stone-500">
            Manage your AI menu, printable table QR codes, CRM, and loyalty analytics.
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
            Sign In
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
            Create Account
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
            <label className="block text-xs font-semibold text-stone-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@restaurant.com"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Password</label>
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

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] py-3 text-sm font-black text-white hover:bg-[#EA580C] transition disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Authenticating...
              </>
            ) : (
              <>
                {mode === 'signin' ? 'Sign In to Dashboard' : 'Create Owner Account'}
                <ArrowRight3 size={17} variant="Bulk" color="currentColor" />
              </>
            )}
          </button>
        </form>

        <div className="border-t border-stone-100 pt-4 text-center">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#EA580C] hover:underline"
          >
            New to TablePulse AI? Start your 1-restaurant plan (40,000 Ft/mo)
            <ArrowRight3 size={14} variant="Bulk" color="#EA580C" />
          </Link>
        </div>
      </div>
    </div>
  );
}
