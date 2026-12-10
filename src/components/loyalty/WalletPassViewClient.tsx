'use client';

import Link from 'next/link';
import { ArrowLeft, Download, Printer, Share2, Smartphone } from 'lucide-react';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { useLanguage } from '@/lib/i18n';
import { DigitalWalletCard } from './DigitalWalletCard';
import type { Customer, PublicRestaurant, Reward } from '@/types/database';

interface WalletPassViewClientProps {
  customer: Customer;
  restaurant: PublicRestaurant;
  rewards: Reward[];
}

export function WalletPassViewClient({
  customer,
  restaurant,
  rewards,
}: WalletPassViewClientProps) {
  const { t } = useLanguage();
  const walletSerial =
    customer.wallet_pass_serial ||
    `VL-${customer.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const activeRewards = rewards.filter((r) => r.status === 'active');

  async function handleNativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${restaurant.name} VIP Stamp Card`,
          text: `My ${restaurant.name} VIP Pass (${walletSerial})`,
          url: window.location.href,
        });
      } catch {
        // User cancelled share
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] px-4 py-6 pb-16 text-[#18181B]">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between print:hidden">
          <Link
            href={`/pass/${customer.access_token}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('guest.fullVipPass')}
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <span className="font-mono text-[11px] font-black text-stone-500">{walletSerial}</span>
          </div>
        </div>

        <DigitalWalletCard
          restaurantName={restaurant.name}
          restaurantLogoUrl={restaurant.logo_url}
          brandPrimaryColor={restaurant.brand_primary_color || '#EA580C'}
          customerName={customer.full_name}
          walletSerial={walletSerial}
          customerToken={customer.access_token}
          visitStamps={customer.visit_stamps ?? 0}
          stampTarget={restaurant.stamp_card_target ?? 4}
          freeDishesAvailable={customer.free_dishes_available ?? 0}
          rewardTitle={restaurant.stamp_card_reward_title || 'Free Main Dish on Your Next Visit'}
          cardBg={restaurant.stamp_card_bg}
          stampIcon={restaurant.stamp_card_icon}
          bgOverlay={restaurant.stamp_card_bg_overlay}
          hideWalletButton
        />

        {/* Quick Save to Phone & Offline Caching Guide */}
        <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-3 print:hidden">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#EA580C]" />
            <h2 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
              {t('guest.saveToHomeScreen')}
            </h2>
          </div>
          <ol className="list-decimal space-y-1.5 pl-4 text-xs text-stone-600">
            <li>
              <strong>iPhone (Safari):</strong> Tap the <strong>Share</strong> icon at the bottom
              of your browser and choose <strong>&ldquo;Add to Home Screen&rdquo;</strong> for
              1-tap offline QR access.
            </li>
            <li>
              <strong>Android (Chrome):</strong> Tap the <strong>⋮ Menu</strong> in the top-right
              and pick <strong>&ldquo;Add to Home screen&rdquo;</strong> or{' '}
              <strong>&ldquo;Install app&rdquo;</strong>.
            </li>
          </ol>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#18181B] px-4 py-2.5 text-xs font-black text-[#F59E0B] hover:bg-stone-800"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('guest.savePrintCardPdf')}
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs font-bold text-[#18181B] hover:border-[#EA580C]"
            >
              <Share2 className="h-3.5 w-3.5 text-[#EA580C]" />
              {t('guest.share')}
            </button>
          </div>
        </div>

        {activeRewards.length > 0 && (
          <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#EA580C]">
              <Download className="h-3.5 w-3.5" />
              Linked Promo Codes ({activeRewards.length})
            </p>
            <div className="space-y-1.5">
              {activeRewards.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-stone-100 bg-[#FAF8F5] px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-[#18181B]">{r.description}</span>
                  <span className="font-mono font-black text-[#EA580C]">{r.code}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
