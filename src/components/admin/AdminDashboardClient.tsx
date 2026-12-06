'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  UtensilsCrossed,
  Users,
  QrCode,
  Settings,
  LogOut,
  Sparkles,
  Disc,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  AnalyticsOverview,
  type AnalyticsMetrics,
  type DailyChartPoint,
  type GuestActivityItem,
  type NegativeFeedbackAlert,
} from './AnalyticsOverview';
import { MenuManager } from './MenuManager';
import { CrmTable, type CrmCustomerRow } from './CrmTable';
import { QrGenerator } from './QrGenerator';
import { SettingsForm } from './SettingsForm';
import { WheelManager } from './WheelManager';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import type { MenuItem, Restaurant, WheelPrize } from '@/types/database';

type AdminTab = 'overview' | 'menu' | 'wheel' | 'crm' | 'qr' | 'settings';

interface AdminDashboardClientProps {
  userEmail: string;
  initialRestaurant: Restaurant | null;
  initialMenuItems: MenuItem[];
  initialWheelPrizes: WheelPrize[];
  initialMetrics: AnalyticsMetrics;
  initialDailyChart: DailyChartPoint[];
  initialRecentActivity: GuestActivityItem[];
  initialCustomers: CrmCustomerRow[];
  initialNegativeAlerts: NegativeFeedbackAlert[];
  appUrl: string;
  suggestedNetworkUrl?: string | null;
  isSuperAdmin?: boolean;
  restaurantCount?: number;
  maxRestaurants?: number;
}

export function AdminDashboardClient({
  userEmail,
  initialRestaurant,
  initialMenuItems,
  initialWheelPrizes,
  initialMetrics,
  initialDailyChart,
  initialRecentActivity,
  initialCustomers,
  initialNegativeAlerts,
  appUrl,
  suggestedNetworkUrl,
  isSuperAdmin = false,
  restaurantCount = 1,
  maxRestaurants = 1,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(initialRestaurant);
  const [customers, setCustomers] = useState<CrmCustomerRow[]>(initialCustomers);
  const [negativeAlerts, setNegativeAlerts] =
    useState<NegativeFeedbackAlert[]>(initialNegativeAlerts);
  const [metrics, setMetrics] = useState<AnalyticsMetrics>(initialMetrics);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  function handleDeleteCustomer(customerId: string) {
    const removed = customers.find((c) => c.id === customerId);
    setCustomers((prev) => prev.filter((c) => c.id !== customerId));
    setNegativeAlerts((prev) => prev.filter((a) => a.customer_id !== customerId));
    if (removed) {
      const removedRewards = removed.rewards.length;
      const removedRedeemed = removed.rewards.filter((r) => r.status === 'redeemed').length;
      setMetrics((prev) => {
        const nextTotal = Math.max(0, prev.totalRewards - removedRewards);
        const nextRedeemed = Math.max(0, prev.redeemedRewards - removedRedeemed);
        return {
          ...prev,
          leadsCaptured: Math.max(0, prev.leadsCaptured - 1),
          totalRewards: nextTotal,
          redeemedRewards: nextRedeemed,
          redemptionRate:
            nextTotal > 0 ? Math.round((nextRedeemed / nextTotal) * 1000) / 10 : 0,
        };
      });
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-stone-100 px-4 py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-600" />
              <span className="text-base font-extrabold text-stone-900">TablePulse AI</span>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          <SettingsForm
            mode="create"
            restaurant={null}
            defaultOwnerEmail={userEmail}
            onSaved={(created) => {
              setRestaurant(created);
              router.refresh();
            }}
          />
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Analytics Overview', icon: BarChart3 },
    { id: 'menu', label: 'Menu Manager', icon: UtensilsCrossed },
    { id: 'wheel', label: 'Wheel & Offers', icon: Disc },
    { id: 'crm', label: 'CRM & Feedback', icon: Users },
    { id: 'qr', label: 'QR Generator', icon: QrCode },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-stone-100 pb-16">
      {/* Top Navbar */}
      <header className="print:hidden sticky top-0 z-30 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              title="Update restaurant profile image"
              className="rounded-xl transition hover:opacity-90"
            >
              <RestaurantAvatar
                name={restaurant.name}
                logoUrl={restaurant.logo_url}
                primaryColor={restaurant.brand_primary_color || '#D97706'}
                sizeClass="h-9 w-9"
              />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold text-stone-900">
                {restaurant.name}
              </h1>
              <p className="truncate text-[11px] text-stone-500">
                Owner Dashboard · {userEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 border-t border-stone-100">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
                  active
                    ? 'border-stone-900 text-stone-900'
                    : 'border-transparent text-stone-500 hover:text-stone-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pt-6">
        {activeTab === 'overview' && (
          <AnalyticsOverview
            restaurant={restaurant}
            metrics={metrics}
            dailyChart={initialDailyChart}
            recentActivity={initialRecentActivity}
            negativeAlerts={negativeAlerts}
            onSwitchTab={setActiveTab}
          />
        )}
        {activeTab === 'menu' && (
          <MenuManager
            initialItems={initialMenuItems}
            currency={restaurant.currency || 'USD'}
            onCurrencyChange={(nextCurrency) =>
              setRestaurant((prev) => (prev ? { ...prev, currency: nextCurrency } : prev))
            }
          />
        )}
        {activeTab === 'wheel' && (
          <WheelManager
            restaurant={restaurant}
            initialPrizes={initialWheelPrizes}
            onGamificationChange={(enabled) =>
              setRestaurant((prev) => (prev ? { ...prev, gamification_enabled: enabled } : prev))
            }
          />
        )}
        {activeTab === 'crm' && (
          <CrmTable
            customers={customers}
            negativeAlerts={negativeAlerts}
            onDeleteCustomer={handleDeleteCustomer}
          />
        )}
        {activeTab === 'qr' && (
          <QrGenerator
            restaurant={restaurant}
            appUrl={appUrl}
            suggestedNetworkUrl={suggestedNetworkUrl}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsForm
            mode="edit"
            restaurant={restaurant}
            defaultOwnerEmail={userEmail}
            planBadgeText={
              isSuperAdmin
                ? `Super Admin · ${restaurantCount} Location${restaurantCount === 1 ? '' : 's'} Active`
                : `${Math.min(restaurantCount, maxRestaurants)} / ${maxRestaurants} Restaurant Active`
            }
            onSaved={(updated) => setRestaurant(updated)}
          />
        )}
      </main>
    </div>
  );
}
