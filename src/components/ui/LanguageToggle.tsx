'use client';

import { useLanguage } from '@/lib/i18n';
import { ActionTooltip } from '@/components/ui/ActionTooltip';

interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className = '' }: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  return (
    <ActionTooltip
      text="Switch app language between English (EN) and Hungarian (HU)"
      placement="bottom"
    >
      <div
        role="group"
        aria-label="Language switcher"
        className={`inline-flex items-center rounded-full border border-white/15 bg-[#18181B] p-0.5 text-[11px] font-black shadow-xs ${className}`}
      >
        <button
          type="button"
          onClick={() => setLang('en')}
          className={`rounded-full px-2.5 py-1 tracking-wide transition cursor-pointer ${
            lang === 'en'
              ? 'bg-[#EA580C] text-white shadow-xs'
              : 'text-stone-300 hover:text-white'
          }`}
          aria-pressed={lang === 'en'}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => setLang('hu')}
          className={`rounded-full px-2.5 py-1 tracking-wide transition cursor-pointer ${
            lang === 'hu'
              ? 'bg-[#EA580C] text-white shadow-xs'
              : 'text-stone-300 hover:text-white'
          }`}
          aria-pressed={lang === 'hu'}
        >
          HU
        </button>
      </div>
    </ActionTooltip>
  );
}
