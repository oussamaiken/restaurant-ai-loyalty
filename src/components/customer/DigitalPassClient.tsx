'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  Award,
  Copy,
  Check,
  Share2,
  Ticket,
  Clock,
  CheckCircle2,
  UtensilsCrossed,
} from 'lucide-react';
import { FeedbackFunnel } from './FeedbackFunnel';
import { DigitalWalletCard } from '@/components/loyalty/DigitalWalletCard';
import { formatDateUtc } from '@/lib/date';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { SocialLinksBar } from './SocialLinksBar';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { Customer, PublicRestaurant, Reward } from '@/types/database';

interface DigitalPassClientProps {
  customer: Customer;
  restaurant: PublicRestaurant;
  rewards: Reward[];
  referralUrl: string;
}

export function DigitalPassClient({
  customer,
  restaurant,
  rewards,
  referralUrl,
}: DigitalPassClientProps) {
  const { tr, lang } = useLanguage();
  const [loyaltyPoints, setLoyaltyPoints] = useState(customer.loyalty_points);
  const [copied, setCopied] = useState(false);

  const primaryColor = restaurant.brand_primary_color || '#D97706';
  const accentColor = restaurant.brand_accent_color || '#111827';

  const activeRewards = rewards.filter((r) => r.status === 'active');
  const pastRewards = rewards.filter((r) => r.status !== 'active');

  async function handleCopyReferral() {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  }

  async function handleShareReferral() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: tr(`20% Off at ${restaurant.name}`, `20% kedvezmény itt: ${restaurant.name}`),
          text: tr(
            `Use my VIP link at ${restaurant.name} — when you visit, we BOTH get rewarded!`,
            `Használd a VIP meghívólinkemet ide: ${restaurant.name} — ha ellátogatsz, MINDKETTEN jutalmat kapunk!`
          ),
          url: referralUrl,
        });
        return;
      } catch {
        // User cancelled share; fall back to copy
      }
    }
    await handleCopyReferral();
  }

  return (
    <div className="min-h-screen bg-stone-100 pb-14">
      <div className="mx-auto max-w-md px-4 pt-5 space-y-5">
        {/* Top Nav */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/r/${restaurant.slug}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 border border-stone-200 hover:bg-stone-50"
          >
            <UtensilsCrossed className="h-3.5 w-3.5" />
            {tr('Menu & AI Server', 'Étlap és AI Pincér')}
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-stone-500">
              {tr('VIP Digital Pass', 'VIP Digitális Kártya')}
            </span>
            <LanguageToggle />
          </div>
        </div>

        {/* Wallet Pass Card */}
        <div
          className="rounded-3xl p-6 text-white shadow-xl space-y-5"
          style={{ backgroundColor: accentColor }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/70">
                {restaurant.name}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold">{customer.full_name}</h1>
              <p className="text-xs text-white/70">{customer.phone || customer.email}</p>
            </div>
            {restaurant.logo_url ? (
              <RestaurantAvatar
                name={restaurant.name}
                logoUrl={restaurant.logo_url}
                primaryColor={primaryColor}
                sizeClass="h-12 w-12"
                roundedClass="rounded-2xl"
              />
            ) : (
              <div
                className="flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Award className="h-6 w-6" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3.5">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/70">
                {tr('Loyalty Points', 'Hűségpontok')}
              </div>
              <div className="mt-0.5 text-2xl font-black">{loyaltyPoints}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-white/70">
                {tr('Visits', 'Látogatások')}
              </div>
              <div className="mt-0.5 text-2xl font-black">{customer.visit_count}</div>
            </div>
          </div>
        </div>

        {/* Visual Stamp Card & Add to Apple/Google Wallet */}
        {restaurant.stamp_card_enabled !== false && (
          <DigitalWalletCard
            restaurantName={restaurant.name}
            restaurantLogoUrl={restaurant.logo_url}
            brandPrimaryColor={primaryColor}
            customerName={customer.full_name}
            walletSerial={
              customer.wallet_pass_serial ||
              `VL-${customer.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`
            }
            customerToken={customer.access_token}
            visitStamps={customer.visit_stamps ?? 0}
            stampTarget={restaurant.stamp_card_target ?? 4}
            freeDishesAvailable={customer.free_dishes_available ?? 0}
            rewardTitle={
              restaurant.stamp_card_reward_title ||
              tr('Free Main Dish on Your Next Visit', 'Ingyenes főétel a következő látogatáskor')
            }
            cardBg={restaurant.stamp_card_bg}
            stampIcon={restaurant.stamp_card_icon}
            bgOverlay={restaurant.stamp_card_bg_overlay}
          />
        )}

        {/* Active Rewards */}
        <section className="space-y-3">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-stone-500">
            {tr('Active Rewards', 'Aktív jutalmak')} ({activeRewards.length})
          </h2>

          {activeRewards.length === 0 ? (
            <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center space-y-2">
              <Ticket className="mx-auto h-7 w-7 text-stone-300" />
              <p className="text-sm font-semibold text-stone-700">
                {tr('No active rewards right now', 'Jelenleg nincs aktív jutalmad')}
              </p>
              <p className="text-xs text-stone-500">
                {tr(
                  'Share your referral link below or watch for your birthday treat!',
                  'Oszd meg az alábbi ajánlólinkedet, vagy figyeld a születésnapi meglepetésedet!'
                )}
              </p>
            </div>
          ) : (
            activeRewards.map((reward) => (
              <div
                key={reward.id}
                className="rounded-3xl border-2 border-dashed bg-white p-5 shadow-xs space-y-4 text-center"
                style={{ borderColor: primaryColor }}
              >
                <div>
                  <span
                    className="inline-block rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {reward.type} {tr('Reward', 'Jutalom')}
                  </span>
                  <p className="mt-2 text-base font-bold text-stone-900">{reward.description}</p>
                </div>

                {/* Scannable QR Code for Staff Portal */}
                <div className="mx-auto inline-flex flex-col items-center rounded-2xl bg-stone-50 p-4 border border-stone-200">
                  <QRCodeSVG value={reward.code} size={148} level="M" />
                  <span className="mt-2.5 font-mono text-2xl font-black tracking-widest text-stone-900">
                    {reward.code}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-xs text-stone-500">
                  <Clock className="h-3.5 w-3.5" />
                  {tr('Show to your server · Expires', 'Mutasd meg a pincérnek · Lejár:')}{' '}
                  {lang === 'hu'
                    ? new Intl.DateTimeFormat('hu-HU', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      }).format(new Date(reward.expires_at))
                    : formatDateUtc(reward.expires_at)}
                </div>
              </div>
            ))
          )}
        </section>

        {/* Viral Referral Card */}
        <section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-3">
          <div>
            <h3 className="text-base font-extrabold text-stone-900">
              {tr('Give 20% Off, Get +100 Points', 'Adj 20% kedvezményt, szerezz +100 pontot')}
            </h3>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              {lang === 'hu' ? (
                <>
                  Oszd meg személyes meghívólinkedet egy barátoddal. Ha igényli és beváltja az első
                  látogatásakor itt: {restaurant.name}, <strong>+100 hűségpontot</strong> kapsz!
                </>
              ) : (
                <>
                  Share your personal invite link with a friend. When they claim and redeem their first
                  visit at {restaurant.name}, you earn <strong>+100 loyalty points</strong>!
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-stone-100 p-2.5">
            <code className="flex-1 truncate text-xs font-mono text-stone-700">{referralUrl}</code>
            <button
              type="button"
              onClick={() => void handleCopyReferral()}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 border border-stone-200 hover:bg-stone-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? tr('Copied', 'Másolva') : tr('Copy', 'Másolás')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleShareReferral()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-95"
            style={{ backgroundColor: accentColor }}
          >
            <Share2 className="h-4 w-4" />
            {tr('Share Referral Link with Friends', 'Ajánlólink megosztása barátokkal')}
          </button>
        </section>

        {/* Feedback Funnel */}
        <FeedbackFunnel
          customerToken={customer.access_token}
          restaurantName={restaurant.name}
          googleReviewUrl={restaurant.google_review_url}
          primaryColor={primaryColor}
          onPointsAwarded={(pts) => setLoyaltyPoints(pts)}
        />

        {/* Social Media Links */}
        <SocialLinksBar restaurant={restaurant} />

        {/* Past Rewards History */}
        {pastRewards.length > 0 && (
          <section className="space-y-2">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-stone-500">
              {tr('Reward History', 'Jutalom előzmények')}
            </h2>
            <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
              {pastRewards.map((reward) => (
                <div key={reward.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="font-mono text-sm font-bold text-stone-700">{reward.code}</div>
                    <div className="text-xs text-stone-500">{reward.description}</div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      reward.status === 'redeemed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {reward.status === 'redeemed' && <CheckCircle2 className="h-3 w-3" />}
                    {reward.status === 'redeemed'
                      ? tr('redeemed', 'beváltva')
                      : reward.status === 'expired'
                        ? tr('expired', 'lejárt')
                        : reward.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
