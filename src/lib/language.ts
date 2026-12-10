import type { AppLanguage } from '@/types/database';

export const LANG_STORAGE_KEY = 'visitloop_lang';
export const LANG_COOKIE_NAME = 'visitloop_lang';

export function normalizeLang(raw?: string | null): AppLanguage | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'hu') return 'hu';
  if (clean === 'en') return 'en';
  return null;
}
