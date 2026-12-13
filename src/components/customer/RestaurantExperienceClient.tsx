'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gift, Sparkles, UtensilsCrossed, Ticket } from 'lucide-react';
import { LeadCaptureModal } from './LeadCaptureModal';
import { MenuBrowser } from './MenuBrowser';
import { AiMenuChat } from './AiMenuChat';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { OurTabloLogo } from '@/components/Logo';
import { getIndustryPreset } from '@/lib/industryPresets';
import { SocialLinksBar } from './SocialLinksBar';
import { FeedbackFunnel } from './FeedbackFunnel';
import { DigitalWalletCard } from '@/components/loyalty/DigitalWalletCard';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import type { Customer, MenuItem, PublicRestaurant, WheelPrize } from '@/types/database';

interface RestaurantExperienceClientProps {
  restaurant: PublicRestaurant;
  menuItems: MenuItem[];
  wheelPrizes: WheelPrize[];
  tableNumber: string | null;
  referralCode: string | null;
}

export function RestaurantExperienceClient({
  restaurant,
  menuItems,
  wheelPrizes,
  tableNumber,
  referralCode,
}: RestaurantExperienceClientProps) {
  const { t } = useLanguage();
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerProfile, setCustomerProfile] = useState<Customer | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'chat' | 'menu'>('chat');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [unlockedGift, setUnlockedGift] = useState<{ label: string; code: string } | null>(null);

  const primaryColor = restaurant.brand_primary_color || '#D97706';
  const accentColor = restaurant.brand_accent_color || '#111827';
  const preset = getIndustryPreset(restaurant.business_category);
  const storageKey = `tablepulse_pass_${restaurant.slug}`;

  useEffect(() => {
    let cancelled = false;

    async function checkSavedPass() {
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem(storageKey);
      } catch {
        saved = null;
      }

      if (!saved) {
        if (!cancelled) setModalOpen(true);
        return;
      }

      try {
        const res = await fetch(`/api/pass/${encodeURIComponent(saved)}`);
        if (cancelled) return;

        if (res.ok) {
          const passData = (await res.json().catch(() => ({}))) as { customer?: Customer };
          if (passData.customer) {
            setCustomerProfile(passData.customer);
          }
          setCustomerToken(saved);
          setModalOpen(false);
        } else {
          // Stale or deleted customer token in localStorage — clear it and open the wheel
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // Ignore storage errors
          }
          setCustomerToken(null);
          setModalOpen(true);
        }
      } catch {
        if (!cancelled) {
          setCustomerToken(saved);
          setModalOpen(false);
        }
      }
    }

    void checkSavedPass();
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  useEffect(() => {
    void fetch('/api/scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantSlug: restaurant.slug,
        tableNumber,
        referralCode,
      }),
    }).catch(() => {});
  }, [restaurant.slug, tableNumber, referralCode]);

  function handleLeadSuccess(token: string) {
    setCustomerToken(token);
    try {
      window.localStorage.setItem(storageKey, token);
    } catch {
      // Ignore storage errors
    }
    void fetch(`/api/pass/${encodeURIComponent(token)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((passData: { customer?: Customer } | null) => {
        if (passData?.customer) {
          setCustomerProfile(passData.customer);
        }
      })
      .catch(() => undefined);
  }

  function handleAskAboutDish(dishName: string) {
    setMobileTab('chat');
    setPendingPrompt(`Tell me about "${dishName}" — ingredients, allergens, and what pairs well with it.`);
  }

  function handleGoToMenu(gift?: { label: string; code: string } | null) {
    if (gift) {
      setUnlockedGift(gift);
    }
    setMobileTab('menu');
    setModalOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-12">
      {/* Wolt-style Cover Banner + Overlapping Circular Logo Header */}
      <div className="bg-white border-b border-stone-200">
        <div
          className="relative h-36 sm:h-48 w-full overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${primaryColor} 0%, ${accentColor} 100%)`,
          }}
        >
          {restaurant.cover_image_url && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={restaurant.cover_image_url}
              alt={`${restaurant.name} cover`}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
          {tableNumber && (
            <span className="absolute left-4 top-4 rounded-full bg-black/50 backdrop-blur-xs px-3 py-1 text-xs font-bold text-white">
              {preset.qrStationWord} {tableNumber}
            </span>
          )}
          <div className="absolute right-4 top-4 z-10">
            <LanguageToggle />
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 pb-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3.5 min-w-0">
              <div className="-mt-10 relative z-10 rounded-full ring-4 ring-white shadow-lg bg-white">
                <RestaurantAvatar
                  name={restaurant.name}
                  logoUrl={restaurant.logo_url}
                  primaryColor={primaryColor}
                  sizeClass="h-20 w-20"
                  textClass="text-2xl"
                  roundedClass="rounded-full"
                />
              </div>
              <div className="pb-1 min-w-0">
                <h1 className="truncate text-xl sm:text-2xl font-extrabold tracking-tight text-stone-900">
                  {restaurant.name}
                </h1>
                <p className="text-xs text-stone-500">
                  {preset.conciergeTitle} &amp; VIP Loyalty Rewards
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 pb-1">
              {customerToken ? (
                <Link
                  href={`/pass/${customerToken}`}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                  style={{ backgroundColor: accentColor }}
                >
                  <Ticket className="h-3.5 w-3.5" />
                  {t('guest.myDigitalPass')}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Gift className="h-3.5 w-3.5" />
                  {t('guest.claimFreeOffer')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Tab Switcher */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-6xl grid-cols-2">
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
              mobileTab === 'chat'
                ? 'border-orange-600 text-stone-900 bg-orange-50/40'
                : 'border-transparent text-stone-500'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {preset.conciergeTitle}
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('menu')}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-bold border-b-2 transition ${
              mobileTab === 'menu'
                ? 'border-orange-600 text-stone-900 bg-orange-50/40'
                : 'border-transparent text-stone-500'
            }`}
          >
            <UtensilsCrossed className="h-3.5 w-3.5" />
            {preset.catalogLabel} ({menuItems.length})
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-5">
        {unlockedGift && customerToken && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-stone-900">
                  Gift Unlocked: {unlockedGift.label}
                </p>
                <p className="text-xs text-stone-600">
                  Show code <span className="font-mono font-bold text-stone-900">{unlockedGift.code}</span> to your server
                </p>
              </div>
            </div>
            <Link
              href={`/pass/${customerToken}`}
              className="rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-95"
              style={{ backgroundColor: accentColor }}
            >
              {t('guest.viewDigitalPass')}
            </Link>
          </div>
        )}

        {!customerToken && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-white shadow-sm"
            style={{ backgroundColor: accentColor }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  {restaurant.gamification_enabled && wheelPrizes.length > 0
                    ? t('guest.spinWheelHero')
                    : restaurant.welcome_offer_text}
                </p>
                <p className="text-xs text-stone-300">
                  Instant Email pass &amp; promo code · Takes 15 seconds
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              {t('guest.unlockNow')}
            </button>
          </div>
        )}

        {customerProfile && restaurant.stamp_card_enabled !== false && (
          <div className="mb-6">
            <DigitalWalletCard
              compact
              restaurantName={restaurant.name}
              restaurantLogoUrl={restaurant.logo_url}
              brandPrimaryColor={primaryColor}
              customerName={customerProfile.full_name}
              walletSerial={
                customerProfile.wallet_pass_serial ||
                `VL-${customerProfile.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`
              }
              customerToken={customerProfile.access_token}
              visitStamps={customerProfile.visit_stamps ?? 0}
              stampTarget={restaurant.stamp_card_target ?? 4}
              freeDishesAvailable={customerProfile.free_dishes_available ?? 0}
              rewardTitle={
                restaurant.stamp_card_reward_title || 'Free Main Dish on Your Next Visit'
              }
              cardBg={restaurant.stamp_card_bg}
              stampIcon={restaurant.stamp_card_icon}
              bgOverlay={restaurant.stamp_card_bg_overlay}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* AI Menu Assistant */}
          <div className={`lg:col-span-5 ${mobileTab === 'chat' ? 'block' : 'hidden lg:block'}`}>
            <div className="lg:sticky lg:top-20">
              <AiMenuChat
                restaurantSlug={restaurant.slug}
                restaurantName={restaurant.name}
                businessCategory={restaurant.business_category}
                menuItems={menuItems}
                currency={restaurant.currency || 'USD'}
                primaryColor={primaryColor}
                customerToken={customerToken}
                pendingPrompt={pendingPrompt}
                onPendingPromptConsumed={() => setPendingPrompt(null)}
              />
            </div>
          </div>

          {/* Browsable Digital Menu */}
          <div className={`lg:col-span-7 ${mobileTab === 'menu' ? 'block' : 'hidden lg:block'}`}>
            <MenuBrowser
              menuItems={menuItems}
              currency={restaurant.currency || 'USD'}
              primaryColor={primaryColor}
              onAskAboutDish={handleAskAboutDish}
            />
          </div>
        </div>

        {(restaurant.instagram_url || restaurant.facebook_url || restaurant.tiktok_url) && (
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white px-4 py-3.5 shadow-xs">
            <SocialLinksBar restaurant={restaurant} compact />
          </div>
        )}

        <div className="mt-6">
          <FeedbackFunnel
            customerToken={customerToken}
            restaurantSlug={restaurant.slug}
            restaurantName={restaurant.name}
            googleReviewUrl={restaurant.google_review_url}
            primaryColor={primaryColor}
          />
        </div>

        <footer className="mt-8 flex items-center justify-center border-t border-stone-200/80 pt-5 pb-2">
          <OurTabloLogo tone="on-light" subtitle="QR Menu & Loyalty" />
        </footer>
      </main>

      {/* Lead Capture Modal */}
      <LeadCaptureModal
        restaurant={restaurant}
        wheelPrizes={wheelPrizes}
        tableNumber={tableNumber}
        referralCode={referralCode}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onGoToMenu={handleGoToMenu}
        onSuccess={handleLeadSuccess}
      />
    </div>
  );
}
