'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { Check, ExternalLink, Gift, Smartphone, Sparkles, Star } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';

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
  compact = false,
  hideWalletButton = false,
}: DigitalWalletCardProps) {
  const [probingPkpass, setProbingPkpass] = useState(false);
  const [walletHint, setWalletHint] = useState<string | null>(null);

  const safeTarget = Math.max(1, Math.min(12, stampTarget || 4));
  const clampedStamps = Math.max(0, Math.min(safeTarget, visitStamps || 0));
  const remainingVisits = Math.max(0, safeTarget - clampedStamps);
  const walletHref = `/wallet/${encodeURIComponent(walletSerial)}`;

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
    <div className="overflow-hidden rounded-3xl border border-stone-800 bg-gradient-to-br from-[#18181B] via-[#1E1E22] to-[#2A1810] p-5 sm:p-6 text-white shadow-xl">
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
              VIP STAMP CARD
            </BrushBadge>
            <h3 className="mt-1 truncate text-base sm:text-lg font-black text-white">
              {restaurantName}
            </h3>
            <p className="truncate text-xs font-semibold text-stone-300">{customerName}</p>
          </div>
        </div>

        {/* Scannable Member QR */}
        <div className="shrink-0 rounded-2xl bg-white p-2 text-center shadow-md">
          <QRCodeSVG value={walletSerial} size={compact ? 60 : 72} level="M" />
          <p className="mt-1 font-mono text-[9px] font-black tracking-wider text-[#18181B]">
            {walletSerial}
          </p>
        </div>
      </div>

      {/* Unlocked Free Dish Banner */}
      {freeDishesAvailable > 0 && (
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-black text-[#FDE68A]">
            <Gift className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              {freeDishesAvailable} Free Dish{freeDishesAvailable > 1 ? 'es' : ''} Unlocked! (
              {rewardTitle})
            </span>
          </div>
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
        </div>
      )}

      {/* Visual Stamp Grid: 1..N + Golden FREE DISH Star */}
      <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-bold uppercase tracking-wider text-stone-300">
            Eat {safeTarget} Times · #{safeTarget + 1} Free
          </span>
          <span className="font-mono font-black text-[#F59E0B]">
            {clampedStamps} / {safeTarget} stamps
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: safeTarget }, (_, i) => {
            const filled = i < clampedStamps;
            return (
              <div
                key={i}
                className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-2 text-xs font-black transition ${
                  filled
                    ? 'border-[#EA580C] bg-[#EA580C] text-white shadow-[0_0_12px_rgba(234,88,12,0.5)]'
                    : 'border-white/20 bg-white/5 text-stone-400'
                }`}
              >
                {filled ? <Check className="h-4 w-4 stroke-[3]" /> : i + 1}
              </div>
            );
          })}

          {/* Final Golden Star Reward Slot */}
          <div
            className={`flex items-center gap-1 rounded-full border-2 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider ${
              freeDishesAvailable > 0
                ? 'border-[#F59E0B] bg-[#F59E0B] text-[#18181B] shadow-[0_0_16px_rgba(245,158,11,0.55)]'
                : 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]'
            }`}
          >
            <Star className="h-3.5 w-3.5 fill-current" />
            <span>
              {safeTarget + 1}th FREE DISH
            </span>
          </div>
        </div>

        <p className="mt-2.5 text-xs font-medium text-stone-300">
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
                {probingPkpass ? 'Preparing Wallet Pass...' : 'Add to Apple Wallet / Google Wallet'}
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </button>
            ) : (
              <Link
                href={walletHref}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-black text-[#18181B] shadow-sm hover:bg-[#FAF8F5] transition"
              >
                <Smartphone className="h-4 w-4 text-[#EA580C]" />
                Open Mobile Wallet Pass
                <ExternalLink className="h-3.5 w-3.5 text-stone-400" />
              </Link>
            )}
          </div>
          {walletHint && <p className="text-[11px] text-amber-300">{walletHint}</p>}
        </div>
      )}
    </div>
  );
}
