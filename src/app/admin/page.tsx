import fs from 'fs';
import os from 'os';
import path from 'path';
import { redirect } from 'next/navigation';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import { getRestaurantAnalytics } from '@/lib/analytics';
import { fetchRestaurantSlotAlerts } from '@/lib/booking-engine';
import { fetchRestaurantBookings, fetchRestaurantVenueTables } from '@/lib/bookings';
import {
  DEFAULT_CARD_BACKGROUNDS,
  DEFAULT_STAMP_ICONS,
  formatAssetLabel,
  type LoyaltyAssetOption,
} from '@/lib/loyalty-cards';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import type { MenuItem } from '@/types/database';

export const dynamic = 'force-dynamic';

function discoverLoyaltyAssets(
  subDir: 'card-backgrounds' | 'stamp-icons',
  defaults: LoyaltyAssetOption[]
): LoyaltyAssetOption[] {
  try {
    const dir = path.join(process.cwd(), 'public', subDir);
    if (!fs.existsSync(dir)) return defaults;
    const files = fs
      .readdirSync(dir)
      .filter((name) => /\.(svg|png|jpe?g|webp)$/i.test(name));
    if (files.length === 0) return defaults;

    const knownMap = new Map(defaults.map((d) => [d.file, d]));
    const ordered: LoyaltyAssetOption[] = [];
    for (const def of defaults) {
      if (files.includes(def.file)) ordered.push(def);
    }
    for (const f of files.sort()) {
      if (!knownMap.has(f)) {
        ordered.push({ file: f, label: formatAssetLabel(f) });
      }
    }
    return ordered;
  } catch {
    return defaults;
  }
}

function getLanNetworkUrl(): string | null {
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] ?? []) {
        if (net.family === 'IPv4' && !net.internal) {
          return `http://${net.address}:3000`;
        }
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

export default async function AdminPage() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    redirect('/login');
  }

  if (!ctx.hasActiveAccess) {
    redirect('/#pricing');
  }

  if (!ctx.restaurant) {
    redirect('/onboarding');
  }

  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  const [{ data: menuItems }, wheelPrizes, analytics, bookingsResult, floorResult, alertsResult] =
    await Promise.all([
      admin
        .from('menu_items')
        .select('*')
        .eq('restaurant_id', restaurantId)
        .order('category', { ascending: true })
        .order('name', { ascending: true }),
      ensureDefaultWheelPrizes(admin, restaurantId),
      getRestaurantAnalytics(admin, restaurantId),
      fetchRestaurantBookings(admin, restaurantId),
      fetchRestaurantVenueTables(admin, restaurantId),
      fetchRestaurantSlotAlerts(admin, restaurantId),
    ]);

  const availableCardBackgrounds = discoverLoyaltyAssets(
    'card-backgrounds',
    DEFAULT_CARD_BACKGROUNDS
  );
  const availableStampIcons = discoverLoyaltyAssets('stamp-icons', DEFAULT_STAMP_ICONS);

  const { data: broadcastRow, error: broadcastErr } = await admin
    .from('platform_settings')
    .select('value')
    .eq('key', 'broadcast_message')
    .maybeSingle<{ value: string }>();
  const broadcastMessage = broadcastErr ? '' : (broadcastRow?.value ?? '');

  return (
    <AdminDashboardClient
      key={ctx.restaurant.id}
      userEmail={ctx.userEmail}
      broadcastMessage={broadcastMessage}
      initialRestaurant={ctx.restaurant}
      initialRestaurants={ctx.restaurants}
      availableCardBackgrounds={availableCardBackgrounds}
      availableStampIcons={availableStampIcons}
      initialMenuItems={(menuItems as MenuItem[]) ?? []}
      initialWheelPrizes={wheelPrizes}
      initialMetrics={analytics.metrics}
      initialDailyChart={analytics.dailyChart}
      initialHourlyScans={analytics.hourlyScans}
      initialOfferBreakdown={analytics.offerBreakdown}
      initialBookingSources={analytics.bookingSources}
      initialRecentActivity={analytics.recentActivity}
      initialCustomers={analytics.customers}
      initialNegativeAlerts={analytics.negativeFeedbackAlerts}
      initialBookings={bookingsResult.bookings}
      bookingsTableAvailable={bookingsResult.tableAvailable}
      initialVenueTables={floorResult.tables}
      floorTableAvailable={floorResult.floorTableAvailable}
      initialSlotAlerts={alertsResult.alerts}
      appUrl={env.appUrl()}
      suggestedNetworkUrl={getLanNetworkUrl()}
      isSuperAdmin={ctx.isSuperAdmin}
      restaurantCount={ctx.restaurantCount}
      maxRestaurants={ctx.subscription?.max_restaurants ?? 1}
    />
  );
}
