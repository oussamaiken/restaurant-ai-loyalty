'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  enTranslations,
  tooltipEnToHu,
  type TranslationKey,
} from '@/lib/translations/en';
import { huTranslations } from '@/lib/translations/hu';
import {
  LANG_COOKIE_NAME,
  LANG_STORAGE_KEY,
  normalizeLang,
} from '@/lib/language';
import type { AppLanguage } from '@/types/database';

export { LANG_COOKIE_NAME, LANG_STORAGE_KEY, normalizeLang };

interface LanguageContextValue {
  lang: AppLanguage;
  hasExplicitChoice: boolean;
  setLang: (next: AppLanguage) => void;
  t: (key: TranslationKey, fallback?: string) => string;
  tr: (enText: string, huText: string) => string;
  translateTooltip: (englishText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function persistLangChoice(next: AppLanguage) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, next);
  } catch {
    // Ignore storage quota / privacy errors
  }
  try {
    document.cookie = `${LANG_COOKIE_NAME}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    document.documentElement.lang = next;
  } catch {
    // Ignore cookie errors
  }
}

export function LanguageProvider({
  initialLang = 'en',
  hasExplicitCookie = false,
  children,
}: {
  initialLang?: AppLanguage;
  hasExplicitCookie?: boolean;
  children: ReactNode;
}) {
  const [lang, setLangState] = useState<AppLanguage>(initialLang);
  const [hasExplicitChoice, setHasExplicitChoice] = useState(hasExplicitCookie);

  const setLang = useCallback((next: AppLanguage) => {
    setHasExplicitChoice(true);
    setLangState(next);
    persistLangChoice(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, fallback?: string): string => {
      if (lang === 'hu') {
        return huTranslations[key] ?? enTranslations[key] ?? fallback ?? key;
      }
      return enTranslations[key] ?? fallback ?? key;
    },
    [lang]
  );

  const translateTooltip = useCallback(
    (englishText: string): string => {
      if (lang !== 'hu') return englishText;
      return tooltipEnToHu[englishText] ?? englishText;
    },
    [lang]
  );

  const tr = useCallback(
    (enText: string, huText: string): string => (lang === 'hu' ? huText : enText),
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      hasExplicitChoice,
      setLang,
      t,
      tr,
      translateTooltip,
    }),
    [lang, hasExplicitChoice, setLang, t, tr, translateTooltip]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/**
 * Sets a venue-specific default language (e.g. restaurant.default_language)
 * on public guest pages when the visitor has not explicitly selected EN/HU yet.
 */
export function VenueLanguageScope({
  defaultLanguage,
  children,
}: {
  defaultLanguage?: string | null;
  children: ReactNode;
}) {
  const parent = useContext(LanguageContext);
  const venueDefault = normalizeLang(defaultLanguage);

  const value = useMemo<LanguageContextValue>(() => {
    if (!parent) {
      const effective: AppLanguage = venueDefault ?? 'en';
      return {
        lang: effective,
        hasExplicitChoice: false,
        setLang: () => undefined,
        t: (key, fallback) =>
          effective === 'hu'
            ? huTranslations[key] ?? enTranslations[key] ?? fallback ?? key
            : enTranslations[key] ?? fallback ?? key,
        tr: (enText, huText) => (effective === 'hu' ? huText : enText),
        translateTooltip: (txt) => (effective === 'hu' ? tooltipEnToHu[txt] ?? txt : txt),
      };
    }

    const effectiveLang: AppLanguage =
      parent.hasExplicitChoice || !venueDefault ? parent.lang : venueDefault;

    return {
      lang: effectiveLang,
      hasExplicitChoice: parent.hasExplicitChoice,
      setLang: parent.setLang,
      t: (key, fallback) =>
        effectiveLang === 'hu'
          ? huTranslations[key] ?? enTranslations[key] ?? fallback ?? key
          : enTranslations[key] ?? fallback ?? key,
      tr: (enText, huText) => (effectiveLang === 'hu' ? huText : enText),
      translateTooltip: (txt) =>
        effectiveLang === 'hu' ? tooltipEnToHu[txt] ?? txt : txt,
    };
  }, [parent, venueDefault]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      hasExplicitChoice: false,
      setLang: () => undefined,
      t: (key, fallback) => enTranslations[key] ?? fallback ?? key,
      tr: (enText) => enText,
      translateTooltip: (txt) => txt,
    };
  }
  return ctx;
}
