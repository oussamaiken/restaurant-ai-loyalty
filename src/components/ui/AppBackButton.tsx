'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

interface AppBackButtonProps {
  /** Optional custom back handler (e.g. in-page tab history). */
  onBack?: () => void;
  /** Where to go when there is no previous history entry. */
  fallbackHref?: string;
  tone?: 'on-dark' | 'on-light';
  className?: string;
}

export function AppBackButton({
  onBack,
  fallbackHref = '/admin',
  tone = 'on-dark',
  className = '',
}: AppBackButtonProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const label = lang === 'hu' ? 'Vissza' : 'Back';

  function handleClick() {
    if (onBack) {
      onBack();
      return;
    }
    const hasInternalHistory =
      typeof window !== 'undefined' &&
      window.history.length > 1 &&
      (!document.referrer || document.referrer.startsWith(window.location.origin));
    if (hasInternalHistory) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  }

  const toneClass =
    tone === 'on-dark'
      ? 'border-white/15 bg-white/10 text-white hover:bg-white/20'
      : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50';

  return (
    <button
      type="button"
      onClick={handleClick}
      title={label}
      aria-label={label}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-black uppercase tracking-wide transition ${toneClass} ${className}`}
    >
      <ArrowLeft className="h-4 w-4" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
