'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Building2,
  Check,
  ChefHat,
  ChevronDown,
  Layers,
  Loader2,
  Lock,
  Plus,
  UtensilsCrossed,
  Users,
  QrCode,
  Settings,
  LogOut,
  Disc,
  CalendarCheck,
  ExternalLink,
  LayoutGrid,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { OurTabloLogo } from '@/components/Logo';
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
import { AddBranchModal, MultiBranchOverview } from '@/components/admin/MultiBranchOverview';
import { RestaurantAvatar } from '@/components/RestaurantAvatar';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { LanguageToggle } from '@/components/ui/LanguageToggle';
import { AppBackButton } from '@/components/ui/AppBackButton';
import { UpgradeModal } from '@/components/ui/UpgradeModal';
import { useLanguage } from '@/lib/i18n';
import {
  hasFeature,
  normalizePlan,
  type PlanFeature,
  type SubscriptionPlan,
} from '@/lib/plans';
import type { LoyaltyAssetOption } from '@/lib/loyalty-cards';
import type { Booking, MenuItem, Restaurant, SlotAlert, VenueTable, WheelPrize } from '@/types/database';

type AdminTab = 'overview' | 'chain' | 'bookings' | 'floor' | 'menu' | 'payroll' | 'finance' | 'wheel' | 'crm' | 'qr' | 'settings';

const ADMIN_TABS: readonly AdminTab[] = [
  'overview',
  'chain',
  'bookings',
  'floor',
  'menu',
  'payroll',
  'finance',
  'wheel',
  'crm',
  'qr',
  'settings',
];

function parseAdminTab(value: unknown): AdminTab | null {
  return typeof value === 'string' && (ADMIN_TABS as readonly string[]).includes(value)
    ? (value as AdminTab)
    : null;
}

function adminTabUrl(tab: AdminTab): string {
  return tab === 'overview' ? '/admin' : `/admin?tab=${tab}`;
}

interface AdminDashboardClientProps {
  userEmail: string;
  initialRestaurant: Restaurant | null;
  initialRestaurants?: Restaurant[];
  availableCardBackgrounds?: LoyaltyAssetOption[];
  availableStampIcons?: LoyaltyAssetOption[];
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
  broadcastMessage?: string;
  restaurantCount?: number;
  maxRestaurants?: number;
}

export function AdminDashboardClient({
  userEmail,
  initialRestaurant,
  initialRestaurants,
  availableCardBackgrounds,
  availableStampIcons,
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
  broadcastMessage = '',
  restaurantCount = 1,
  maxRestaurants = 1,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(initialRestaurant);
  const [branches, setBranches] = useState<Restaurant[]>(
    initialRestaurants && initialRestaurants.length > 0
      ? initialRestaurants
      : initialRestaurant
        ? [initialRestaurant]
        : []
  );
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [wheelPrizes, setWheelPrizes] = useState<WheelPrize[]>(initialWheelPrizes);
  const [customers, setCustomers] = useState<CrmCustomerRow[]>(initialCustomers);
  const [negativeAlerts, setNegativeAlerts] =
    useState<NegativeFeedbackAlert[]>(initialNegativeAlerts);
  const [metrics, setMetrics] = useState<AnalyticsMetrics>(initialMetrics);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
  const [activeTab, setActiveTabState] = useState<AdminTab>('overview');
  const [openDropdown, setOpenDropdown] = useState<'operations' | 'business' | null>(null);
  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [switchingBranchId, setSwitchingBranchId] = useState<string | null>(null);
  const [chainRefreshCounter, setChainRefreshCounter] = useState(0);
  const [upgradeFeature, setUpgradeFeature] = useState<PlanFeature | null>(null);
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [broadcastDismissed, setBroadcastDismissed] = useState(false);
  const currentPlan = normalizePlan(restaurant?.subscription_plan);
  const navRef = useRef<HTMLElement | null>(null);
  const branchDropdownRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const activeTabRef = useRef<AdminTab>('overview');

  // In-app tab history so the standalone Desktop App can step back tab-by-tab.
  function setActiveTab(tab: AdminTab, options?: { replace?: boolean }) {
    if (typeof window === 'undefined') {
      setActiveTabState(tab);
      return;
    }
    if (tab === activeTabRef.current && !options?.replace) return;
    const currentState = (window.history.state ?? {}) as Record<string, unknown>;
    const currentDepth = typeof currentState.adminDepth === 'number' ? currentState.adminDepth : 0;
    if (options?.replace) {
      window.history.replaceState(
        { ...currentState, adminTab: tab, adminDepth: currentDepth },
        '',
        adminTabUrl(tab)
      );
    } else {
      window.history.pushState(
        { ...currentState, adminTab: tab, adminDepth: currentDepth + 1 },
        '',
        adminTabUrl(tab)
      );
    }
    activeTabRef.current = tab;
    setActiveTabState(tab);
  }

  function goBackInApp() {
    const state = (window.history.state ?? {}) as Record<string, unknown>;
    const depth = typeof state.adminDepth === 'number' ? state.adminDepth : 0;
    if (depth > 0) {
      window.history.back();
    } else {
      setActiveTab('overview', { replace: true });
    }
  }

  useEffect(() => {
    const initialTab = parseAdminTab(new URLSearchParams(window.location.search).get('tab'));
    if (initialTab && initialTab !== activeTabRef.current) {
      activeTabRef.current = initialTab;
      setActiveTabState(initialTab);
    }
    function handlePopState(event: PopStateEvent) {
      const state = (event.state ?? {}) as Record<string, unknown>;
      const tab =
        parseAdminTab(state.adminTab) ??
        parseAdminTab(new URLSearchParams(window.location.search).get('tab')) ??
        'overview';
      activeTabRef.current = tab;
      setActiveTabState(tab);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
      if (branchDropdownRef.current && !branchDropdownRef.current.contains(e.target as Node)) {
        setBranchDropdownOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setBranchDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  function openDropdownMenu(key: 'operations' | 'business') {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpenDropdown(key);
  }

  function scheduleCloseDropdown() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpenDropdown(null);
    }, 150);
  }

  function selectNavTab(tab: AdminTab) {
    if (tab === 'chain' && !hasFeature(currentPlan, 'multi_branch')) {
      setOpenDropdown(null);
      setBranchDropdownOpen(false);
      setUpgradeFeature('multi_branch');
      return;
    }
    if (tab === 'finance' && !hasFeature(currentPlan, 'inventory_profit')) {
      setOpenDropdown(null);
      setBranchDropdownOpen(false);
      setUpgradeFeature('inventory_profit');
      return;
    }
    if (tab === 'payroll' && !hasFeature(currentPlan, 'payroll')) {
      setOpenDropdown(null);
      setBranchDropdownOpen(false);
      setUpgradeFeature('payroll');
      return;
    }
    setActiveTab(tab);
    setOpenDropdown(null);
    setBranchDropdownOpen(false);
  }

  async function handleSuperAdminPlanChange(nextPlan: SubscriptionPlan) {
    if (!restaurant || switchingPlan) return;
    setSwitchingPlan(true);
    const nextMaxBranches = nextPlan === 'ultimate' ? 3 : 1;
    setRestaurant((prev) =>
      prev ? { ...prev, subscription_plan: nextPlan, max_branches: nextMaxBranches } : prev
    );
    setBranches((prev) =>
      prev.map((b) =>
        b.id === restaurant.id
          ? { ...b, subscription_plan: nextPlan, max_branches: nextMaxBranches }
          : b
      )
    );
    try {
      await fetch('/api/admin/restaurant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription_plan: nextPlan,
          max_branches: nextMaxBranches,
        }),
      });
    } finally {
      setSwitchingPlan(false);
    }
  }

  async function handleSwitchBranch(targetBranchId: string) {
    setBranchDropdownOpen(false);
    if (!restaurant) return;
    if (targetBranchId === restaurant.id) {
      setActiveTab('overview');
      return;
    }

    setSwitchingBranchId(targetBranchId);
    try {
      const res = await fetch('/api/admin/branches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeBranchId: targetBranchId }),
      });
      if (res.ok) {
        setActiveTab('overview');
        router.refresh();
      }
    } finally {
      setSwitchingBranchId(null);
    }
  }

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
            <OurTabloLogo tone="on-dark" subtitle="Owner Setup" />
            <div className="flex items-center gap-2.5">
              <LanguageToggle />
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
                  {t('nav.signOut')}
                </BrushBadge>
              </button>
            </div>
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

  const operationsItems: {
    id: 'bookings' | 'menu';
    label: string;
    description: string;
    icon: typeof CalendarCheck;
  }[] = [
    {
      id: 'bookings',
      label: t('nav.bookingsWaitlist'),
      description: t('nav.bookingsDesc'),
      icon: CalendarCheck,
    },
    {
      id: 'menu',
      label: t('nav.menuInventoryFull'),
      description: t('nav.menuInventoryDesc'),
      icon: UtensilsCrossed,
    },
  ];

  const businessItems: {
    id: 'finance' | 'payroll' | 'wheel' | 'crm' | 'qr' | 'settings';
    label: string;
    description: string;
    icon: typeof TrendingUp;
  }[] = [
    {
      id: 'finance',
      label: t('nav.financeProfit'),
      description: t('nav.financeDesc'),
      icon: TrendingUp,
    },
    {
      id: 'payroll',
      label: t('nav.staffPayroll'),
      description: t('nav.staffDesc'),
      icon: Wallet,
    },
    {
      id: 'wheel',
      label: t('nav.wheelOffers'),
      description: t('nav.wheelDesc'),
      icon: Disc,
    },
    {
      id: 'crm',
      label: t('nav.crmFeedback'),
      description: t('nav.crmDesc'),
      icon: Users,
    },
    {
      id: 'qr',
      label: t('nav.qrGenerator'),
      description: t('nav.qrDesc'),
      icon: QrCode,
    },
    {
      id: 'settings',
      label: t('nav.settings'),
      description: t('nav.settingsDesc'),
      icon: Settings,
    },
  ];

  const isOperationsActive = activeTab === 'bookings' || activeTab === 'menu';
  const isBusinessActive =
    activeTab === 'finance' ||
    activeTab === 'payroll' ||
    activeTab === 'wheel' ||
    activeTab === 'crm' ||
    activeTab === 'qr' ||
    activeTab === 'settings';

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
          onBackToAdmin={goBackInApp}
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
            {activeTab !== 'overview' && <AppBackButton onBack={goBackInApp} />}
            <button
              type="button"
              onClick={() => selectNavTab('overview')}
              aria-label="OurTablo home"
              className="shrink-0 rounded-xl transition hover:opacity-90"
            >
              <OurTabloLogo tone="on-dark" />
            </button>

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
                    {t('nav.owner')}
                  </BrushBadge>
                </div>
                <p className="truncate text-[11px] font-medium text-stone-400">
                  {userEmail}
                </p>
              </div>
            </div>

            {/* 1-Click Branch Switcher Dropdown */}
            <div ref={branchDropdownRef} className="relative">
              <ActionTooltip
                text="Switch between your restaurant branches or view combined Chain totals across all locations."
                placement="bottom"
              >
                <button
                  type="button"
                  onClick={() => setBranchDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-3 py-2 text-xs font-black text-white hover:border-[#EA580C] hover:bg-white/15 transition cursor-pointer"
                >
                  {switchingBranchId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" />
                  ) : (
                    <Building2 className="h-3.5 w-3.5 text-[#F59E0B]" />
                  )}
                  <span className="max-w-[150px] truncate">
                    {activeTab === 'chain'
                      ? `${t('nav.allBranches')} (${branches.length})`
                      : restaurant.branch_label?.trim() ||
                        (restaurant.is_primary ? t('nav.mainBranch') : restaurant.name)}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-stone-400 transition-transform ${
                      branchDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </ActionTooltip>

              {branchDropdownOpen && (
                <div className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-stone-200/90 bg-[#FAF8F5] p-2 text-[#18181B] shadow-2xl ring-1 ring-black/10">
                  <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-stone-400">
                    {t('nav.branchSwitcher')} ({branches.length})
                  </div>

                  <button
                    type="button"
                    onClick={() => selectNavTab('chain')}
                    className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                      activeTab === 'chain'
                        ? 'bg-[#EA580C]/15 text-[#18181B] ring-1 ring-[#EA580C]/35'
                        : 'hover:bg-white text-stone-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#18181B] text-[#F59E0B]">
                        <Layers className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="flex items-center gap-1.5 text-xs font-black text-[#18181B]">
                          {t('nav.allBranchesChainSummary')}
                          {!hasFeature(currentPlan, 'multi_branch') && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-800 border border-amber-300">
                              <Lock className="h-2.5 w-2.5" />
                              ULTIMATE
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {t('nav.combinedSalesProfitStock')}
                        </p>
                      </div>
                    </div>
                    {activeTab === 'chain' && <Check className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                  </button>

                  <div className="my-1.5 border-t border-stone-200" />

                  <div className="max-h-56 space-y-1 overflow-y-auto pr-0.5">
                    {branches.map((b) => {
                      const isCurrent = b.id === restaurant.id && activeTab !== 'chain';
                      const label =
                        b.branch_label?.trim() || (b.is_primary ? t('nav.mainBranch') : b.name);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => void handleSwitchBranch(b.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                            isCurrent
                              ? 'bg-white shadow-xs ring-1 ring-[#EA580C]/40'
                              : 'hover:bg-white text-stone-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isCurrent ? 'bg-emerald-500' : 'bg-[#EA580C]'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black text-[#18181B]">{label}</p>
                              <p className="truncate text-[10px] text-stone-500">
                                {b.name} · {b.currency || 'USD'}
                              </p>
                            </div>
                          </div>
                          {isCurrent && <Check className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-1.5 border-t border-stone-200 pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBranchDropdownOpen(false);
                        if (!hasFeature(currentPlan, 'multi_branch')) {
                          setUpgradeFeature('multi_branch');
                          return;
                        }
                        setAddBranchOpen(true);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-2 text-xs font-black uppercase tracking-wide text-white hover:bg-[#C2410C] transition"
                    >
                      {hasFeature(currentPlan, 'multi_branch') ? (
                        <Plus className="h-3.5 w-3.5" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      {t('nav.addNewBranch')}
                      {!hasFeature(currentPlan, 'multi_branch') && (
                        <span className="rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-black">
                          ULTIMATE
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isSuperAdmin && (
              <>
                <Link
                  href="/super-admin"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-[11px] font-black uppercase tracking-wide text-amber-300 hover:bg-amber-400/25 transition whitespace-nowrap"
                >
                  <span>Boss Panel</span>
                </Link>
                <select
                  aria-label="Super-Admin Plan Switcher"
                  value={currentPlan}
                  disabled={switchingPlan}
                  onChange={(e) =>
                    void handleSuperAdminPlanChange(e.target.value as SubscriptionPlan)
                  }
                  className="rounded-xl border border-amber-400/40 bg-white/10 px-2.5 py-1.5 text-[11px] font-black text-amber-200 outline-none hover:bg-white/15"
                >
                  <option value="starter" className="text-stone-900">
                    Plan: Starter (12 900 Ft)
                  </option>
                  <option value="professional" className="text-stone-900">
                    Plan: Pro (24 900 Ft)
                  </option>
                  <option value="ultimate" className="text-stone-900">
                    Plan: Ultimate (49 900 Ft)
                  </option>
                </select>
              </>
            )}
            <LanguageToggle />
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
                {t('nav.signOut')}
              </BrushBadge>
            </button>
          </div>
        </div>

        {/* Compact Navigation Bar with Hover/Click Dropdown Menus */}
        <nav
          ref={navRef}
          aria-label="Admin Dashboard Navigation"
          className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 sm:px-6 py-2.5"
        >
          {/* 1. Analytics Overview */}
          <ActionTooltip
            text="Shows live KPIs, guest scans, redemptions, and revenue insights."
            placement="bottom"
          >
            <button
              type="button"
              onClick={() => selectNavTab('overview')}
              className="shrink-0 cursor-pointer transition"
            >
              {activeTab === 'overview' ? (
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#EA580C]"
                  className="px-5 py-2"
                  contentClassName="gap-2 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
                >
                  <BarChart3 className="h-4 w-4 text-amber-200" />
                  {t('nav.analyticsOverview')}
                </BrushBadge>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 hover:text-white transition whitespace-nowrap">
                  <BarChart3 className="h-4 w-4" />
                  {t('nav.analyticsOverview')}
                </span>
              )}
            </button>
          </ActionTooltip>

          {/* 2. Floor Plan */}
          <ActionTooltip
            text="Opens the full-screen interactive floor map, table seating, and live POS."
            placement="bottom"
          >
            <button
              type="button"
              onClick={() => selectNavTab('floor')}
              className="shrink-0 cursor-pointer transition"
            >
              <span className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 hover:text-white transition whitespace-nowrap">
                <LayoutGrid className="h-4 w-4 text-[#F59E0B]" />
                {t('nav.floorPlan')}
              </span>
            </button>
          </ActionTooltip>

          {/* 3. Operations Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => openDropdownMenu('operations')}
            onMouseLeave={scheduleCloseDropdown}
          >
            <button
              type="button"
              aria-expanded={openDropdown === 'operations'}
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'operations' ? null : 'operations'))
              }
              className="shrink-0 cursor-pointer transition"
            >
              {isOperationsActive ? (
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#EA580C]"
                  className="px-5 py-2"
                  contentClassName="gap-1.5 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
                >
                  <UtensilsCrossed className="h-4 w-4 text-amber-200" />
                  <span>{t('nav.operations')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      openDropdown === 'operations' ? 'rotate-180' : ''
                    }`}
                  />
                </BrushBadge>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
                    openDropdown === 'operations'
                      ? 'bg-white/10 text-white'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <UtensilsCrossed className="h-4 w-4" />
                  <span>{t('nav.operations')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      openDropdown === 'operations' ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              )}
            </button>

            {openDropdown === 'operations' && (
              <div className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-stone-200/90 bg-[#FAF8F5] p-2 text-[#18181B] shadow-2xl ring-1 ring-black/10">
                <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-stone-400">
                  {t('nav.dailyService')}
                </div>
                <div className="space-y-1">
                  {operationsItems.map((item) => {
                    const ItemIcon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectNavTab(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                          active
                            ? 'bg-[#EA580C]/12 text-[#18181B] ring-1 ring-[#EA580C]/30'
                            : 'hover:bg-white text-stone-700'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              active ? 'bg-[#EA580C] text-white' : 'bg-white text-[#EA580C] border border-stone-200'
                            }`}
                          >
                            <ItemIcon className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-xs font-black text-[#18181B]">{item.label}</p>
                            <p className="text-[10px] text-stone-500">{item.description}</p>
                          </div>
                        </div>
                        {active && <Check className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                      </button>
                    );
                  })}

                  <ActionTooltip
                    text="Opens the live kitchen screen where chefs mark orders as Preparing or Ready."
                    placement="right"
                    className="w-full"
                  >
                    {hasFeature(currentPlan, 'kds') ? (
                      <Link
                        href={`/staff/kitchen?slug=${encodeURIComponent(restaurant.slug)}`}
                        onClick={() => setOpenDropdown(null)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition hover:bg-white text-stone-700"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#18181B] text-[#F59E0B]">
                            <ChefHat className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="text-xs font-black text-[#18181B]">{t('nav.kds')}</p>
                            <p className="text-[10px] text-stone-500">{t('nav.kdsDesc')}</p>
                          </div>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenDropdown(null);
                          setUpgradeFeature('kds');
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition hover:bg-white text-stone-700"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-200 text-stone-600">
                            <ChefHat className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="flex items-center gap-1.5 text-xs font-black text-[#18181B]">
                              {t('nav.kds')}
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-cyan-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-cyan-800 border border-cyan-300">
                                <Lock className="h-2.5 w-2.5" />
                                PRO
                              </span>
                            </p>
                            <p className="text-[10px] text-stone-500">{t('nav.kdsDesc')}</p>
                          </div>
                        </div>
                        <Lock className="h-3.5 w-3.5 shrink-0 text-cyan-600" />
                      </button>
                    )}
                  </ActionTooltip>
                </div>
              </div>
            )}
          </div>

          {/* 4. Business & Growth Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => openDropdownMenu('business')}
            onMouseLeave={scheduleCloseDropdown}
          >
            <button
              type="button"
              aria-expanded={openDropdown === 'business'}
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'business' ? null : 'business'))
              }
              className="shrink-0 cursor-pointer transition"
            >
              {isBusinessActive ? (
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#EA580C]"
                  className="px-5 py-2"
                  contentClassName="gap-1.5 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
                >
                  <TrendingUp className="h-4 w-4 text-amber-200" />
                  <span>{t('nav.businessGrowth')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      openDropdown === 'business' ? 'rotate-180' : ''
                    }`}
                  />
                </BrushBadge>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
                    openDropdown === 'business'
                      ? 'bg-white/10 text-white'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <TrendingUp className="h-4 w-4" />
                  <span>{t('nav.businessGrowth')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      openDropdown === 'business' ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              )}
            </button>

            {openDropdown === 'business' && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-stone-200/90 bg-[#FAF8F5] p-2 text-[#18181B] shadow-2xl ring-1 ring-black/10">
                <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-stone-400">
                  {t('nav.financeTeamMarketing')}
                </div>
                <div className="space-y-1">
                  {businessItems.map((item) => {
                    const ItemIcon = item.icon;
                    const active = activeTab === item.id;
                    const lockedBadge =
                      item.id === 'finance' && !hasFeature(currentPlan, 'inventory_profit')
                        ? 'ULTIMATE'
                        : item.id === 'payroll' && !hasFeature(currentPlan, 'payroll')
                          ? 'ULTIMATE'
                          : null;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectNavTab(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                          active
                            ? 'bg-[#EA580C]/12 text-[#18181B] ring-1 ring-[#EA580C]/30'
                            : 'hover:bg-white text-stone-700'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              active ? 'bg-[#EA580C] text-white' : 'bg-white text-[#EA580C] border border-stone-200'
                            }`}
                          >
                            <ItemIcon className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="flex items-center gap-1.5 text-xs font-black text-[#18181B]">
                              {item.label}
                              {lockedBadge && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-800 border border-amber-300">
                                  <Lock className="h-2.5 w-2.5" />
                                  {lockedBadge}
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-stone-500">{item.description}</p>
                          </div>
                        </div>
                        {active && <Check className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </nav>
      </header>

      {/* Hand-Drawn Dark Brush Transition into Warm Cream Workspace */}
      <BrushDivider fillColor="#18181B" bgClass="bg-[#FAF8F5]" flip className="print:hidden" />

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 pt-5">
        {broadcastMessage && broadcastMessage.trim().length > 0 && !broadcastDismissed && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-4 py-3 text-xs font-bold text-amber-950 shadow-xs">
            <span className="flex items-center gap-2">
              <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[10px] font-black uppercase text-white">
                OurTablo
              </span>
              <span>{broadcastMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setBroadcastDismissed(true)}
              className="shrink-0 text-[11px] font-black text-amber-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}
        {activeTab === 'chain' && (
          <MultiBranchOverview
            activeBranchId={restaurant.id}
            switchingBranchId={switchingBranchId}
            refreshTrigger={chainRefreshCounter}
            onOpenBranch={handleSwitchBranch}
            onOpenAddBranchModal={() => setAddBranchOpen(true)}
          />
        )}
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
            branchCount={branches.length}
            onOpenChainOverview={() => selectNavTab('chain')}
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
            availableCardBackgrounds={availableCardBackgrounds}
            availableStampIcons={availableStampIcons}
            onGamificationChange={(enabled) =>
              setRestaurant((prev) => (prev ? { ...prev, gamification_enabled: enabled } : prev))
            }
            onRestaurantUpdated={(updated) => {
              setRestaurant(updated);
              setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            }}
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
                ? `Super Admin · ${Math.max(restaurantCount, branches.length)} Location${Math.max(restaurantCount, branches.length) === 1 ? '' : 's'} Active`
                : `${Math.max(restaurantCount, branches.length)} ${Math.max(restaurantCount, branches.length) === 1 ? 'Branch' : 'Branches'} Active (Max ${Math.max(maxRestaurants, branches.length)})`
            }
            onSaved={(updated) => {
              setRestaurant(updated);
              setBranches((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            }}
            onPresetApplied={({ restaurant: nextRest, wheelPrizes: nextPrizes, menuItems: nextItems }) => {
              setRestaurant(nextRest);
              setBranches((prev) => prev.map((b) => (b.id === nextRest.id ? nextRest : b)));
              if (nextPrizes.length > 0) setWheelPrizes(nextPrizes);
              if (nextItems.length > 0) setMenuItems(nextItems);
              router.refresh();
            }}
          />
        )}
      </main>

      {addBranchOpen && (
        <AddBranchModal
          existingBranches={branches}
          defaultBranchId={restaurant.id}
          onClose={() => setAddBranchOpen(false)}
          onCreated={(createdBranch) => {
            setBranches((prev) => [...prev, createdBranch]);
            setAddBranchOpen(false);
            setChainRefreshCounter((c) => c + 1);
            setActiveTab('overview');
            router.refresh();
          }}
        />
      )}
      {upgradeFeature && (
        <UpgradeModal
          feature={upgradeFeature}
          currentPlan={currentPlan}
          restaurantName={restaurant.name}
          onClose={() => setUpgradeFeature(null)}
        />
      )}
    </div>
  );
}
