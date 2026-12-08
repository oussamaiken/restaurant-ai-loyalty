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
  Disc,
  CalendarCheck,
  LayoutGrid,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { VisitLoopLogo } from '@/components/VisitLoopLogo';
import { BrushBadge } from '@/components/BrushBadge';
import { BrushDivider } from '@/components/BrushDivider';
import { createClient } from '@/lib/supabase/client';
import {
  AnalyticsOverview,
  type AnalyticsMetrics,
  type BookingSourcePoint,
  type DailyChartPoint,
  type GuestActivityItem,
  type HourlyScanPoint,
  type NegativeFeedbackAlert,
  type OfferBreakdownPoint,
} from './AnalyticsOverview';
import { MenuManager } from './MenuManager';
import { CrmTable, type CrmCustomerRow } from './CrmTable';
import { QrGenerator } from './QrGenerator';
import { SettingsForm } from './SettingsForm';
import { WheelManager } from './WheelManager';
import { BookingsManager } from '@/components/bookings/BookingsManager';
import { FloorPlanWorkspace } from '@/components/floor/FloorPlanWorkspace';
import { StaffPayrollManager } from '@/components/admin/StaffPayrollManager';
import { FinanceManager } from '@/components/admin/FinanceManager';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import type { Booking, MenuItem, Restaurant, SlotAlert, VenueTable, WheelPrize } from '@/types/database';

type AdminTab = 'overview' | 'bookings' | 'floor' | 'menu' | 'payroll' | 'finance' | 'wheel' | 'crm' | 'qr' | 'settings';

interface AdminDashboardClientProps {
  userEmail: string;
  initialRestaurant: Restaurant | null;
  initialMenuItems: MenuItem[];
  initialWheelPrizes: WheelPrize[];
  initialMetrics: AnalyticsMetrics;
  initialDailyChart: DailyChartPoint[];
  initialHourlyScans?: HourlyScanPoint[];
  initialOfferBreakdown?: OfferBreakdownPoint[];
  initialBookingSources?: BookingSourcePoint[];
  initialRecentActivity: GuestActivityItem[];
  initialCustomers: CrmCustomerRow[];
  initialNegativeAlerts: NegativeFeedbackAlert[];
  initialBookings?: Booking[];
  bookingsTableAvailable?: boolean;
  initialVenueTables?: VenueTable[];
  floorTableAvailable?: boolean;
  initialSlotAlerts?: SlotAlert[];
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
  initialHourlyScans = [],
  initialOfferBreakdown = [],
  initialBookingSources = [],
  initialRecentActivity,
  initialCustomers,
  initialNegativeAlerts,
  initialBookings = [],
  bookingsTableAvailable = true,
  initialVenueTables = [],
  floorTableAvailable = true,
  initialSlotAlerts = [],
  appUrl,
  suggestedNetworkUrl,
  isSuperAdmin = false,
  restaurantCount = 1,
  maxRestaurants = 1,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(initialRestaurant);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [wheelPrizes, setWheelPrizes] = useState<WheelPrize[]>(initialWheelPrizes);
  const [customers, setCustomers] = useState<CrmCustomerRow[]>(initialCustomers);
  const [negativeAlerts, setNegativeAlerts] =
    useState<NegativeFeedbackAlert[]>(initialNegativeAlerts);
  const [metrics, setMetrics] = useState<AnalyticsMetrics>(initialMetrics);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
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
      <div className="min-h-screen bg-[#FAF8F5] text-stone-900">
        <div className="bg-[#18181B] text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-4">
            <VisitLoopLogo tone="on-dark" subtitle="Owner Setup" />
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="group cursor-pointer transition-transform hover:-translate-y-0.5"
            >
              <BrushBadge
                variant="eyebrow"
                brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
                className="px-6 py-2"
                contentClassName="gap-1.5 text-xs font-black uppercase tracking-wider text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </BrushBadge>
            </button>
          </div>
        </div>
        <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip />

        <div className="mx-auto max-w-3xl px-4 py-8">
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
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
    { id: 'floor', label: 'Floor Plan', icon: LayoutGrid },
    { id: 'menu', label: 'Menu & POS', icon: UtensilsCrossed },
    { id: 'payroll', label: 'Staff & Payroll', icon: Wallet },
    { id: 'finance', label: 'Finance & Profit', icon: TrendingUp },
    { id: 'wheel', label: 'Wheel & Offers', icon: Disc },
    { id: 'crm', label: 'CRM & Feedback', icon: Users },
    { id: 'qr', label: 'QR Generator', icon: QrCode },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  if (activeTab === 'floor') {
    return (
      <div className="fixed inset-0 flex h-screen w-screen flex-col overflow-hidden bg-[#FAF8F5] text-stone-900 p-3 sm:p-4">
        <FloorPlanWorkspace
          restaurant={restaurant}
          initialTables={initialVenueTables}
          floorTableAvailable={floorTableAvailable}
          bookings={bookings}
          appUrl={appUrl}
          mode="admin"
          fullViewport
          onBackToAdmin={() => setActiveTab('overview')}
          onBookingSynced={(bookingId, tableLabel) => {
            setBookings((prev) =>
              prev.map((row) =>
                row.id === bookingId
                  ? {
                      ...row,
                      status: 'checked_in',
                      service_or_table: tableLabel,
                      checked_in_at: new Date().toISOString(),
                    }
                  : row
              )
            );
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 pb-16 overflow-x-clip">
      {/* Editorial Charcoal Brand Header & Brush-Stroke Nav */}
      <header className="print:hidden sticky top-0 z-30 bg-[#18181B] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3.5 min-w-0">
            <VisitLoopLogo tone="on-dark" />

            <span className="hidden sm:block h-7 w-px bg-white/15" aria-hidden="true" />

            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Update business profile image"
                className="rounded-xl ring-2 ring-[#EA580C]/40 transition hover:ring-[#EA580C]"
              >
                <RestaurantAvatar
                  name={restaurant.name}
                  logoUrl={restaurant.logo_url}
                  primaryColor={restaurant.brand_primary_color || '#EA580C'}
                  sizeClass="h-9 w-9"
                />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-sm sm:text-base font-black tracking-tight text-white">
                    {restaurant.name}
                  </h1>
                  <BrushBadge
                    variant="tag"
                    brushClassName="text-[#EA580C]/25"
                    className="hidden sm:inline-flex px-4 py-1"
                    contentClassName="text-[10px] font-black uppercase tracking-wider text-amber-300"
                  >
                    Owner
                  </BrushBadge>
                </div>
                <p className="truncate text-[11px] font-medium text-stone-400">
                  {userEmail}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="group cursor-pointer transition-transform hover:-translate-y-0.5 shrink-0"
          >
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
              className="px-6 py-2.5"
              contentClassName="gap-1.5 text-xs font-black uppercase tracking-wider text-white whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </BrushBadge>
          </button>
        </div>

        {/* Navigation Tabs */}
        <nav className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 sm:px-6 py-2.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="shrink-0 cursor-pointer transition"
              >
                {active ? (
                  <BrushBadge
                    variant="eyebrow"
                    brushClassName="text-[#EA580C]"
                    className="px-5 py-2"
                    contentClassName="gap-2 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
                  >
                    <Icon className="h-4 w-4 text-amber-200" />
                    {tab.label}
                  </BrushBadge>
                ) : (
                  <span className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-stone-400 hover:bg-white/5 hover:text-white transition whitespace-nowrap">
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Hand-Drawn Dark Brush Transition into Warm Cream Workspace */}
      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip className="print:hidden" />

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 pt-5">
        {activeTab === 'overview' && (
          <AnalyticsOverview
            restaurant={restaurant}
            metrics={metrics}
            dailyChart={initialDailyChart}
            hourlyScans={initialHourlyScans}
            offerBreakdown={initialOfferBreakdown}
            bookingSources={initialBookingSources}
            recentActivity={initialRecentActivity}
            negativeAlerts={negativeAlerts}
            onSwitchTab={setActiveTab}
          />
        )}
        {activeTab === 'bookings' && (
          <BookingsManager
            restaurant={restaurant}
            initialBookings={bookings}
            tableAvailable={bookingsTableAvailable}
            initialVenueTables={initialVenueTables}
            floorTableAvailable={floorTableAvailable}
            initialSlotAlerts={initialSlotAlerts}
            customers={customers}
            appUrl={appUrl}
            mode="admin"
            onBookingsChange={setBookings}
            onOpenFloorPlan={() => setActiveTab('floor')}
          />
        )}
        {activeTab === 'menu' && (
          <MenuManager
            initialItems={menuItems}
            currency={restaurant.currency || 'USD'}
            paymentTiming={restaurant.payment_timing || 'pay_after'}
            restaurantSlug={restaurant.slug}
            onCurrencyChange={(nextCurrency) =>
              setRestaurant((prev) => (prev ? { ...prev, currency: nextCurrency } : prev))
            }
            onPaymentTimingChange={(nextTiming) =>
              setRestaurant((prev) => (prev ? { ...prev, payment_timing: nextTiming } : prev))
            }
          />
        )}
        {activeTab === 'payroll' && (
          <StaffPayrollManager
            currency={restaurant.currency || 'USD'}
            restaurantName={restaurant.name}
            restaurantSlug={restaurant.slug}
          />
        )}
        {activeTab === 'finance' && (
          <FinanceManager
            currency={restaurant.currency || 'USD'}
            restaurantName={restaurant.name}
            restaurantSlug={restaurant.slug}
            restaurantId={restaurant.id}
          />
        )}
        {activeTab === 'wheel' && (
          <WheelManager
            restaurant={restaurant}
            initialPrizes={wheelPrizes}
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
            onPresetApplied={({ restaurant: nextRest, wheelPrizes: nextPrizes, menuItems: nextItems }) => {
              setRestaurant(nextRest);
              if (nextPrizes.length > 0) setWheelPrizes(nextPrizes);
              if (nextItems.length > 0) setMenuItems(nextItems);
              router.refresh();
            }}
          />
        )}
      </main>
    </div>
  );
}
