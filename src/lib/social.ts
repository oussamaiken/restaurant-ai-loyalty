export type SocialPlatform = 'instagram' | 'facebook' | 'tiktok';

/**
 * Normalizes a full social URL or @handle into a safe https:// URL, or returns '' if blank.
 */
export function normalizeSocialUrl(rawValue: string | null | undefined, platform: SocialPlatform): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (/^(www\.)?(instagram\.com|facebook\.com|fb\.com|tiktok\.com)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  const cleanHandle = trimmed.replace(/^@+/, '');
  if (!cleanHandle) return '';

  switch (platform) {
    case 'instagram':
      return `https://instagram.com/${cleanHandle}`;
    case 'facebook':
      return `https://facebook.com/${cleanHandle}`;
    case 'tiktok':
      return `https://tiktok.com/@${cleanHandle}`;
  }
}
