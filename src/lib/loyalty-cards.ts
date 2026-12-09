export interface LoyaltyAssetOption {
  file: string;
  label: string;
}

export const DEFAULT_CARD_BACKGROUNDS: LoyaltyAssetOption[] = [
  { file: 'abstract-timekeeper.svg', label: 'Abstract Timekeeper' },
  { file: 'flat-mountains.svg', label: 'Warm Sunset Peaks' },
  { file: 'sun-tornado.svg', label: 'Sun Tornado' },
  { file: 'confetti-doodles.svg', label: 'Festive Confetti' },
  { file: 'spectrum-gradient.svg', label: 'Spectrum Gradient' },
  { file: 'endless-constellation.svg', label: 'Starry Constellation' },
  { file: 'bullseye-gradient.svg', label: 'Royal Bullseye' },
];

export const DEFAULT_STAMP_ICONS: LoyaltyAssetOption[] = [
  { file: 'coffee.svg', label: 'Specialty Coffee' },
  { file: 'cookie.svg', label: 'Cookie & Pastry' },
  { file: 'cheers.svg', label: 'Cheers & Drinks' },
];

export function formatAssetLabel(fileName: string): string {
  const base = fileName.replace(/\.[^/.]+$/, '');
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function resolveCardBackgroundUrl(bg?: string | null): string {
  const clean = (bg || '').trim();
  if (!clean) return '/card-backgrounds/abstract-timekeeper.svg';
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('/')
  ) {
    return clean;
  }
  return `/card-backgrounds/${clean}`;
}

export function resolveStampIconUrl(icon?: string | null): string {
  const clean = (icon || '').trim();
  if (!clean) return '/stamp-icons/coffee.svg';
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('/')
  ) {
    return clean;
  }
  return `/stamp-icons/${clean}`;
}

export function clampBgOverlay(val?: number | null): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0.35;
  return Math.min(0.65, Math.max(0.15, Math.round(n * 100) / 100));
}
