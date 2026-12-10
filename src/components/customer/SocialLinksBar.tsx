'use client';

import { normalizeSocialUrl } from '@/lib/social';
import { useLanguage } from '@/lib/i18n';
import type { PublicRestaurant } from '@/types/database';

interface SocialLinksBarProps {
  restaurant: Pick<
    PublicRestaurant,
    'name' | 'instagram_url' | 'facebook_url' | 'tiktok_url'
  >;
  compact?: boolean;
}

export function SocialLinksBar({ restaurant, compact = false }: SocialLinksBarProps) {
  const { tr } = useLanguage();
  const igUrl = normalizeSocialUrl(restaurant.instagram_url, 'instagram');
  const fbUrl = normalizeSocialUrl(restaurant.facebook_url, 'facebook');
  const ttUrl = normalizeSocialUrl(restaurant.tiktok_url, 'tiktok');

  if (!igUrl && !fbUrl && !ttUrl) return null;

  const links = [
    igUrl && {
      key: 'instagram',
      label: 'Instagram',
      href: igUrl,
      className:
        'bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 text-white hover:opacity-95',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      ),
    },
    fbUrl && {
      key: 'facebook',
      label: 'Facebook',
      href: fbUrl,
      className: 'bg-[#1877F2] text-white hover:opacity-95',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H16.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.3v3H10v8h3.5z" />
        </svg>
      ),
    },
    ttUrl && {
      key: 'tiktok',
      label: 'TikTok',
      href: ttUrl,
      className: 'bg-stone-900 text-white hover:bg-stone-800',
      icon: (
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.16z" />
        </svg>
      ),
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    href: string;
    className: string;
    icon: React.ReactNode;
  }[];

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
          {tr('Follow us:', 'Kövess minket:')}
        </span>
        {links.map((item) => (
          <a
            key={item.key}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-2xs transition ${item.className}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-3">
      <div>
        <h3 className="text-base font-extrabold text-stone-900">
          {tr(`Follow ${restaurant.name}`, `Kövess minket: ${restaurant.name}`)}
        </h3>
        <p className="text-xs text-stone-500">
          {tr(
            'Stay updated on daily specials, events & VIP giveaways.',
            'Értesülj a napi ajánlatokról, eseményekről és VIP nyereményekről.'
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {links.map((item) => (
          <a
            key={item.key}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition ${item.className}`}
          >
            {item.icon}
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
