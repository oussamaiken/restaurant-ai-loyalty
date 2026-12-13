'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  ChefHat,
  LayoutGrid,
  Lock,
  Maximize2,
  Minimize2,
  ShoppingBag,
} from 'lucide-react';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { OurTabloLogo } from '@/components/Logo';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { AppBackButton } from '@/components/ui/AppBackButton';
import { useLanguage } from '@/lib/i18n';

interface StaffNavBarProps {
  restaurant: {
    name: string;
    slug: string;
    logo_url?: string | null;
    brand_primary_color?: string | null;
  };
  activeSection: 'pos' | 'bookings' | 'kitchen';
  subtitle: string;
  onNewTakeaway?: () => void;
  onLock?: () => void;
  extraControls?: ReactNode;
}

export function StaffNavBar({
  restaurant,
  activeSection,
  subtitle,
  onNewTakeaway,
  onLock,
  extraControls,
}: StaffNavBarProps) {
  const { t } = useLanguage();
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  async function toggleBrowserFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen request denied or unsupported in current frame
    }
  }

  const slugQuery = `?slug=${encodeURIComponent(restaurant.slug)}`;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-stone-800 bg-[#18181B] text-white shadow-md">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left Brand + Venue */}
        <div className="flex min-w-0 items-center gap-3">
          <AppBackButton fallbackHref="/admin" />
          <Link href="/admin" className="shrink-0" aria-label="OurTablo home">
            <OurTabloLogo tone="on-dark" subtitle={subtitle} />
          </Link>
          <span className="hidden h-7 w-px bg-white/15 md:block" aria-hidden="true" />
          <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
            <RestaurantAvatar
              name={restaurant.name}
              logoUrl={restaurant.logo_url || ''}
              primaryColor={restaurant.brand_primary_color || '#EA580C'}
              sizeClass="h-9 w-9"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-black leading-tight text-white">
                {restaurant.name}
              </p>
              <p className="truncate text-[11px] font-medium text-stone-400">
                /{restaurant.slug}
              </p>
            </div>
          </div>
        </div>

        {/* Center / Primary 3-Button Switcher Bar */}
        <nav className="flex flex-wrap items-center gap-2" aria-label="Cashier and kitchen switcher">
          <Link
            href={`/staff/pos${slugQuery}`}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black uppercase tracking-wide transition ${
              activeSection === 'pos'
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'border border-white/15 bg-white/10 text-stone-200 hover:bg-white/20'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            {t('staff.floorTables')}
          </Link>

          {onNewTakeaway ? (
            <button
              type="button"
              onClick={onNewTakeaway}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#F59E0B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#18181B] shadow-sm transition hover:bg-amber-400"
            >
              <ShoppingBag className="h-4 w-4" />
              {t('staff.newTakeawayPos')}
            </button>
          ) : (
            <Link
              href={`/staff/pos${slugQuery}&takeaway=1`}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#F59E0B] px-4 py-2.5 text-xs font-black uppercase tracking-wide text-[#18181B] shadow-sm transition hover:bg-amber-400"
            >
              <ShoppingBag className="h-4 w-4" />
              {t('staff.newTakeawayPos')}
            </Link>
          )}

          <Link
            href={`/staff/kitchen${slugQuery}`}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black uppercase tracking-wide transition ${
              activeSection === 'kitchen'
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'border border-white/15 bg-white/10 text-[#F59E0B] hover:bg-white/20'
            }`}
          >
            <ChefHat className="h-4 w-4" />
            {t('staff.kdsShort')}
          </Link>

          <Link
            href={`/staff/bookings${slugQuery}`}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2.5 text-xs font-bold transition ${
              activeSection === 'bookings'
                ? 'bg-white text-[#18181B] shadow-sm'
                : 'border border-white/15 bg-white/5 text-stone-300 hover:bg-white/15'
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            {t('nav.bookings')}
          </Link>
        </nav>

        {/* Right Utility Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle />
          {extraControls}

          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-bold text-stone-200 transition hover:bg-stone-700"
            title="Toggle Browser Full Screen"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-[#F59E0B]" />
                {t('staff.exitFullScreen')}
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-[#F59E0B]" />
                {t('staff.fullScreen')}
              </>
            )}
          </button>

          {onLock && (
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-300 transition hover:bg-stone-800"
            >
              <Lock className="h-3.5 w-3.5" />
              {t('staff.lock')}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
