'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Crown, ExternalLink, Gift, Smartphone, Sparkles } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { useLanguage } from '@/lib/i18n';
import {
  clampBgOverlay,
  resolveCardBackgroundUrl,
  resolveStampIconUrl,
} from '@/lib/loyalty-cards';

interface DigitalWalletCardProps {
  restaurantName: string;
  restaurantLogoUrl?: string;
  brandPrimaryColor?: string;
  customerName: string;
  walletSerial: string;
  customerToken?: string;
  visitStamps: number;
  stampTarget: number;
  freeDishesAvailable: number;
  rewardTitle?: string;
  cardBg?: string | null;
  stampIcon?: string | null;
  bgOverlay?: number | null;
  compact?: boolean;
  hideWalletButton?: boolean;
}

export function DigitalWalletCard({
  restaurantName,
  restaurantLogoUrl = '',
  brandPrimaryColor = '#EA580C',
  customerName,
  walletSerial,
  customerToken,
  visitStamps,
  stampTarget,
  freeDishesAvailable,
  rewardTitle = 'Free Main Dish on Your Next Visit',
  cardBg = 'abstract-timekeeper.svg',
  stampIcon = 'coffee.svg',
  bgOverlay = 0.35,
  compact = false,
  hideWalletButton = false,
}: DigitalWalletCardProps) {
  const { lang, t } = useLanguage();
  const [probingPkpass, setProbingPkpass] = useState(false);
  const [walletHint, setWalletHint] = useState<string | null>(null);

  const safeTarget = Math.max(1, Math.min(12, stampTarget || 4));
  const clampedStamps = Math.max(0, Math.min(safeTarget, visitStamps || 0));
  const remainingVisits = Math.max(0, safeTarget - clampedStamps);
  const walletHref = `/wallet/${encodeURIComponent(walletSerial)}`;

  const resolvedBg = resolveCardBackgroundUrl(cardBg);
  const resolvedIcon = resolveStampIconUrl(stampIcon);
  const safeOverlay = clampBgOverlay(bgOverlay);
  const deepOverlay = Math.min(0.88, Math.round((safeOverlay + 0.25) * 100) / 100);

  async function handleAddToWalletClick() {
    if (!customerToken) return;
    setProbingPkpass(true);
    setWalletHint(null);
    try {
      const res = await fetch(`/api/pass/${encodeURIComponent(customerToken)}/pkpass`);
      const data = (await res.json().catch(() => ({}))) as {
        appleWalletConfigured?: boolean;
        walletUrl?: string;
      };
      if (data.appleWalletConfigured) {
        setWalletHint('Apple Wallet pass metadata prepared — opening mobile Wallet Pass.');
      }
    } catch {
      // Fallback straight to interactive wallet pass view
    } finally {
      setProbingPkpass(false);
      window.open(walletHref, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-stone-800/80 bg-[#18181B] p-5 sm:p-6 text-white shadow-xl">
      {/* Full-bleed Vector / Custom Background Layer */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolvedBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Dark Readability Tint Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(155deg, rgba(24, 24, 27, ${safeOverlay}) 0%, rgba(24, 24, 27, ${deepOverlay}) 100%)`,
        }}
      />

      {/* Foreground Content */}
      <div className="relative z-10">
        {/* Top Row: Venue + VIP Member */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <RestaurantAvatar
              name={restaurantName}
              logoUrl={restaurantLogoUrl}
              primaryColor={brandPrimaryColor}
              sizeClass={compact ? 'h-10 w-10' : 'h-12 w-12'}
              roundedClass="rounded-2xl"
            />
            <div className="min-w-0">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#EA580C]"
                className="px-2.5 py-0.5"
                contentClassName="text-[9px] font-black uppercase tracking-wider text-white"
              >
                {t('guest.vipStampCard').toUpperCase()}
              </BrushBadge>
              <h3 className="mt-1 truncate text-base sm:text-lg font-black text-white drop-shadow-xs">
                {restaurantName}
              </h3>
              <p className="truncate text-xs font-semibold text-stone-200">{customerName}</p>
            </div>
          </div>

          {/* Scannable Member QR */}
          <div className="shrink-0 rounded-2xl bg-white p-2 text-center shadow-md">
            <QRCodeSVG value={walletSerial} size={compact ? 58 : 70} level="M" />
            <p className="mt-1 font-mono text-[9px] font-black tracking-wider text-[#18181B]">
              {walletSerial}
            </p>
          </div>
        </div>

        {/* Unlocked Free Dish Banner */}
        {freeDishesAvailable > 0 && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#F59E0B]/70 bg-[#18181B]/75 px-3.5 py-2.5 text-xs backdrop-blur-xs">
            <div className="flex items-center gap-2 font-black text-[#FDE68A]">
              <Gift className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>
                {freeDishesAvailable} × {t('guest.freeDishUnlocked')} ({rewardTitle})
              </span>
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          </div>
        )}

        {/* Visual Stamp Grid: Vector Stamp Icons + Final Crown/Gift Reward Badge */}
        <div className="mt-4 rounded-2xl border border-white/15 bg-black/45 p-3.5 backdrop-blur-xs">
          <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold uppercase tracking-wider text-stone-200">
              {lang === 'hu'
                ? `${safeTarget} látogatás után · a ${safeTarget + 1}. ajándék`
                : `Eat ${safeTarget} Times · #${safeTarget + 1} Free`}
            </span>
            <span className="font-mono font-black text-[#F59E0B]">
              {clampedStamps} / {safeTarget} {t('guest.stamps')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {Array.from({ length: safeTarget }, (_, i) => {
              const filled = i < clampedStamps;
              return (
                <div
                  key={i}
                  className={`relative flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 transition ${
                    filled
                      ? 'border-[#F59E0B] bg-[#EA580C] shadow-[0_0_14px_rgba(234,88,12,0.55)]'
                      : 'border-white/25 bg-white/10'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolvedIcon}
                    alt=""
                    aria-hidden="true"
                    className={`h-5 w-5 brightness-0 invert transition ${
                      filled ? 'opacity-100 scale-105' : 'opacity-40'
                    }`}
                  />
                  {filled ? (
                    <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#18181B] bg-[#F59E0B] text-[#18181B]">
                      <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                    </span>
                  ) : (
                    <span className="absolute -bottom-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white/20 bg-[#18181B]/90 px-1 text-[9px] font-black text-stone-300">
                      {i + 1}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Final Golden Crown / Gift Reward Slot */}
            <div
              className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider ${
                freeDishesAvailable > 0
                  ? 'border-[#F59E0B] bg-[#F59E0B] text-[#18181B] shadow-[0_0_18px_rgba(245,158,11,0.65)]'
                  : 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FDE68A]'
              }`}
            >
              {freeDishesAvailable > 0 ? (
                <Gift className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Crown className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="max-w-[160px] truncate">{rewardTitle}</span>
            </div>
          </div>

          <p className="mt-2.5 text-xs font-medium text-stone-200">
            {freeDishesAvailable > 0
              ? 'Show your card QR or phone number to staff at checkout to redeem your free dish!'
              : `${clampedStamps} of ${safeTarget} visits completed — ${remainingVisits} more until your ${rewardTitle.toLowerCase()}!`}
          </p>
        </div>

        {/* Add to Wallet / Save Pass CTA */}
        {!hideWalletButton && (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {customerToken ? (
                <button
                  type="button"
                  disabled={probingPkpass}
                  onClick={() => void handleAddToWalletClick()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-sm hover:bg-[#FAF8F5] disabled:opacity-60 transition"
                >
                  <Smartphone className="h-4 w-4 text-[#EA580C]" />
                  {probingPkpass ? t('guest.preparingWallet') : t('guest.addToWallet')}
                  <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
                </button>
              ) : (
                <Link
                  href={walletHref}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-sm hover:bg-[#FAF8F5] transition"
                >
                  <Smartphone className="h-4 w-4 text-[#EA580C]" />
                  {t('guest.openMobileWallet')}
                  <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
                </Link>
              )}
            </div>
            {walletHint && <p className="text-[11px] text-amber-300">{walletHint}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
