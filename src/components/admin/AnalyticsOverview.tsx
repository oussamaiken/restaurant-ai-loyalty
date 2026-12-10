'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { AreaChart, BarChart, BarList, DonutChart, Legend } from '@tremor/react';
import {
  QrCode,
  Users,
  TicketCheck,
  Star,
  Share2,
  ExternalLink,
  AlertTriangle,
  Gift,
  CheckCircle2,
  Activity,
  Clock,
  Filter,
  PieChart,
  Layers,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { ActionTooltip } from '@/components/ui/ActionTooltip';
import { useLanguage } from '@/lib/i18n';
import {
  CurvedHandArrow,
  DoubleUnderline,
  SparkleDoodleBurst,
  StepWheelAiIcon,
  TiltedSticker,
} from '@/components/HandDrawnAccents';
import { formatDateTimeUtc } from '@/lib/date';
import type {
  AnalyticsMetrics,
  BookingSourcePoint,
  DailyChartPoint,
  GuestActivityItem,
  HourlyScanPoint,
  NegativeFeedbackAlert,
  OfferBreakdownPoint,
} from '@/lib/analytics';
import type { Restaurant } from '@/types/database';

export type {
  AnalyticsMetrics,
  BookingSourcePoint,
  DailyChartPoint,
  GuestActivityItem,
  HourlyScanPoint,
  NegativeFeedbackAlert,
  OfferBreakdownPoint,
};

const SAMPLE_METRICS: AnalyticsMetrics = {
  totalScans: 418,
  leadsCaptured: 264,
  totalRewards: 312,
  redeemedRewards: 146,
  redemptionRate: 46.8,
  reviewsGenerated: 68,
  totalFeedback: 74,
  referralLeads: 41,
  referralConversions: 19,
};

const SAMPLE_7_DAY_DATA = [
  { date: 'Mon', 'QR Scans': 42, 'Rewards Redeemed': 14 },
  { date: 'Tue', 'QR Scans': 49, 'Rewards Redeemed': 17 },
  { date: 'Wed', 'QR Scans': 56, 'Rewards Redeemed': 21 },
  { date: 'Thu', 'QR Scans': 61, 'Rewards Redeemed': 22 },
  { date: 'Fri', 'QR Scans': 74, 'Rewards Redeemed': 27 },
  { date: 'Sat', 'QR Scans': 82, 'Rewards Redeemed': 29 },
  { date: 'Sun', 'QR Scans': 54, 'Rewards Redeemed': 16 },
];

const SAMPLE_OFFERS: OfferBreakdownPoint[] = [
  { name: '15% Off Next Visit', claims: 124 },
  { name: 'Free Drink / Add-On', claims: 92 },
  { name: 'VIP Birthday Gift', claims: 58 },
  { name: 'Express Upgrade', claims: 38 },
];

const SAMPLE_BOOKING_SOURCES: BookingSourcePoint[] = [
  { name: 'Google Maps', value: 44 },
  { name: 'Instagram', value: 28 },
  { name: 'Website', value: 19 },
  { name: 'QR Stand', value: 14 },
];

const SAMPLE_HOURLY_SCANS: HourlyScanPoint[] = [
  { hour: '10 AM', 'QR Scans': 18 },
  { hour: '11 AM', 'QR Scans': 27 },
  { hour: '12 PM', 'QR Scans': 46 },
  { hour: '1 PM', 'QR Scans': 52 },
  { hour: '2 PM', 'QR Scans': 34 },
  { hour: '3 PM', 'QR Scans': 22 },
  { hour: '4 PM', 'QR Scans': 25 },
  { hour: '5 PM', 'QR Scans': 39 },
  { hour: '6 PM', 'QR Scans': 58 },
  { hour: '7 PM', 'QR Scans': 64 },
  { hour: '8 PM', 'QR Scans': 48 },
  { hour: '9 PM', 'QR Scans': 26 },
  { hour: '10 PM', 'QR Scans': 11 },
];

function AnimatedKpiValue({
  value,
  isPercent = false,
}: {
  value: number;
  isPercent?: boolean;
}) {
  const { lang } = useLanguage();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const durationMs = 650;
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const current = value * eased;
      setDisplay(isPercent ? Math.round(current * 10) / 10 : Math.round(current));
      if (elapsed < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [value, isPercent]);

  return (
    <>{isPercent ? `${display}%` : display.toLocaleString(lang === 'hu' ? 'hu-HU' : 'en-US')}</>
  );
}

interface AnalyticsOverviewProps {
  restaurant: Restaurant;
  metrics: AnalyticsMetrics;
  dailyChart: DailyChartPoint[];
  hourlyScans?: HourlyScanPoint[];
  offerBreakdown?: OfferBreakdownPoint[];
  bookingSources?: BookingSourcePoint[];
  recentActivity: GuestActivityItem[];
  negativeAlerts: NegativeFeedbackAlert[];
  branchCount?: number;
  onOpenChainOverview?: () => void;
  onSwitchTab: (tab: 'overview' | 'bookings' | 'menu' | 'wheel' | 'crm' | 'qr' | 'settings') => void;
}

export function AnalyticsOverview({
  restaurant,
  metrics,
  dailyChart,
  hourlyScans = [],
  offerBreakdown = [],
  bookingSources = [],
  recentActivity,
  negativeAlerts,
  branchCount = 1,
  onOpenChainOverview,
  onSwitchTab,
}: AnalyticsOverviewProps) {
  const { tr, lang } = useLanguage();
  const [dataMode, setDataMode] = useState<'sample' | 'live'>(
    metrics.totalScans === 0 ? 'sample' : 'live'
  );

  const isSample = dataMode === 'sample';
  const activeMetrics = isSample ? SAMPLE_METRICS : metrics;

  const huDayMap: Record<string, string> = {
    Mon: 'Hét',
    Tue: 'Ked',
    Wed: 'Sze',
    Thu: 'Csü',
    Fri: 'Pén',
    Sat: 'Szo',
    Sun: 'Vas',
  };

  const huHourMap: Record<string, string> = {
    '10 AM': '10:00',
    '11 AM': '11:00',
    '12 PM': '12:00',
    '1 PM': '13:00',
    '2 PM': '14:00',
    '3 PM': '15:00',
    '4 PM': '16:00',
    '5 PM': '17:00',
    '6 PM': '18:00',
    '7 PM': '19:00',
    '8 PM': '20:00',
    '9 PM': '21:00',
    '10 PM': '22:00',
  };

  const areaChartData = isSample
    ? SAMPLE_7_DAY_DATA.map((d) => ({
        ...d,
        date: lang === 'hu' ? huDayMap[d.date] ?? d.date : d.date,
      }))
    : dailyChart.map((d) => ({
        date: d.label.split(',')[0],
        'QR Scans': d.scans,
        'Rewards Redeemed': d.redemptions,
      }));

  const conversionFunnel = [
    { name: tr('QR Scans', 'QR-beolvasások'), value: activeMetrics.totalScans },
    { name: tr('Wheel Spins', 'Kerékpörgetések'), value: activeMetrics.totalRewards },
    { name: tr('Rewards Redeemed', 'Beváltott jutalmak'), value: activeMetrics.redeemedRewards },
    {
      name: tr('5-Star Google Reviews', '5 csillagos Google-értékelések'),
      value: activeMetrics.reviewsGenerated,
    },
  ];

  const sampleOfferLabels: Record<string, string> = {
    '15% Off Next Visit': tr('15% Off Next Visit', '15% kedvezmény a következő látogatásra'),
    'Free Drink / Add-On': tr('Free Drink / Add-On', 'Ingyenes ital / kiegészítő'),
    'VIP Birthday Gift': tr('VIP Birthday Gift', 'VIP születésnapi ajándék'),
    'Express Upgrade': tr('Express Upgrade', 'Expressz bővítés'),
  };

  const offerChartData = isSample
    ? SAMPLE_OFFERS.map((o) => ({ ...o, name: sampleOfferLabels[o.name] ?? o.name }))
    : offerBreakdown.length > 0
      ? offerBreakdown
      : [{ name: tr('No claimed prizes yet', 'Még nincs beváltott nyeremény'), claims: 0 }];

  const hourlyChartData = (
    isSample
      ? SAMPLE_HOURLY_SCANS
      : hourlyScans.length > 0
        ? hourlyScans
        : SAMPLE_HOURLY_SCANS.map((h) => ({ ...h, 'QR Scans': 0 }))
  ).map((h) => ({
    ...h,
    hour: lang === 'hu' ? huHourMap[h.hour] ?? h.hour : h.hour,
  }));

  const sampleSourceLabels: Record<string, string> = {
    Website: tr('Website', 'Weboldal'),
    'QR Stand': tr('QR Stand', 'QR-állvány'),
  };

  const bookingSourceData = isSample
    ? SAMPLE_BOOKING_SOURCES.map((s) => ({ ...s, name: sampleSourceLabels[s.name] ?? s.name }))
    : bookingSources.length > 0
      ? bookingSources
      : [{ name: tr('No tracked bookings yet', 'Még nincs követett foglalás'), value: 0 }];

  const cards = [
    {
      label: tr('Total QR Scans', 'Összes QR-beolvasás'),
      numericValue: activeMetrics.totalScans,
      isPercent: false,
      sub: tr('Counter & table landings tracked', 'Követett pultos és asztali belépések'),
      icon: QrCode,
      color: 'bg-[#EA580C] text-white',
      highlight: false,
    },
    {
      label: tr('Leads Captured', 'Gyűjtött vendégek'),
      numericValue: activeMetrics.leadsCaptured,
      isPercent: false,
      sub: tr('Guests in VIP CRM', 'Vendégek a VIP CRM-ben'),
      icon: Users,
      color: 'bg-[#18181B] text-[#F59E0B]',
      highlight: false,
    },
    {
      label: tr('Promo Redemption Rate', 'Kuponbeváltási arány'),
      numericValue: activeMetrics.redemptionRate,
      isPercent: true,
      sub: tr(
        `${activeMetrics.redeemedRewards} of ${activeMetrics.totalRewards} rewards redeemed`,
        `${activeMetrics.redeemedRewards} / ${activeMetrics.totalRewards} jutalom beváltva`
      ),
      icon: TicketCheck,
      color: 'bg-[#F59E0B] text-[#18181B]',
      highlight: true,
    },
    {
      label: tr('Reviews Generated', 'Generált értékelések'),
      numericValue: activeMetrics.reviewsGenerated,
      isPercent: false,
      sub: tr('4–5 star Google Review funnels', '4–5 csillagos Google-értékelés átirányítás'),
      icon: Star,
      color: 'bg-[#EA580C]/15 border border-[#EA580C]/30 text-[#EA580C]',
      highlight: false,
    },
    {
      label: tr('Referral Conversions', 'Ajánlási konverziók'),
      numericValue: activeMetrics.referralConversions,
      isPercent: false,
      sub: tr(
        `${activeMetrics.referralLeads} referred guests signed up`,
        `${activeMetrics.referralLeads} ajánlott vendég regisztrált`
      ),
      icon: Share2,
      color: 'bg-[#18181B] text-white',
      highlight: false,
    },
  ];

  const activityMeta: Record<
    GuestActivityItem['type'],
    { icon: typeof Gift; badgeClass: string }
  > = {
    spin: { icon: Gift, badgeClass: 'bg-[#F59E0B]/20 text-[#EA580C]' },
    redeem: { icon: CheckCircle2, badgeClass: 'bg-[#18181B] text-[#F59E0B]' },
    review: { icon: Star, badgeClass: 'bg-[#EA580C]/15 text-[#EA580C]' },
    alert: { icon: AlertTriangle, badgeClass: 'bg-red-100 text-red-700' },
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Sample Data Preview Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <BrushBadge
            variant="tag"
            brushClassName={isSample ? 'text-[#F59E0B]/30' : 'text-[#EA580C]/20'}
            className="px-4 py-1.5"
            contentClassName="text-[10px] font-black uppercase tracking-wider text-[#18181B]"
          >
            {isSample
              ? tr('Showing Sample Preview Metrics', 'Minta előnézeti adatok megjelenítése')
              : tr('Connected to Live Supabase Data', 'Élő Supabase-adatokhoz csatlakoztatva')}
          </BrushBadge>
          {metrics.totalScans === 0 && isSample && (
            <span className="text-xs font-medium text-stone-500">
              {tr(
                'Auto-enabled until your first live QR scan arrives',
                'Automatikusan bekapcsolva az első élő QR-beolvasásig'
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenChainOverview && (
            <ActionTooltip
              text={tr(
                'View combined sales, net profit, bookings, and low-stock alerts across all branches.',
                'Összesített forgalom, nettó profit, foglalások és alacsony készletriasztások megtekintése az összes egységben.'
              )}
            >
              <button
                type="button"
                onClick={onOpenChainOverview}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#18181B]/15 bg-white px-4 py-2 text-xs font-black text-[#18181B] shadow-xs hover:border-[#EA580C] hover:text-[#EA580C] transition cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5 text-[#EA580C]" />
                {tr(`All Branches (${branchCount})`, `Összes egység (${branchCount})`)}
              </button>
            </ActionTooltip>
          )}

          <div className="inline-flex items-center rounded-full border border-[#18181B]/15 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`rounded-full px-4 py-1.5 text-xs font-black transition cursor-pointer ${
                dataMode === 'live'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              {tr('Live Data', 'Élő adatok')}
            </button>
            <button
              type="button"
              onClick={() => setDataMode('sample')}
              className={`rounded-full px-4 py-1.5 text-xs font-black transition cursor-pointer ${
                dataMode === 'sample'
                  ? 'bg-[#EA580C] text-white shadow-xs'
                  : 'text-stone-600 hover:text-[#18181B]'
              }`}
            >
              {tr('Sample Preview', 'Minta előnézet')}
            </button>
          </div>
        </div>
      </div>

      {/* Dark Charcoal Live Customer & Staff Portals Banner */}
      <div className="relative flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#18181B] bg-[#18181B] p-5 sm:p-6 text-white shadow-lg">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-white">
              {tr('Live Customer & Staff Portals', 'Élő vendég- és személyzeti portálok')}
            </h2>
            <TiltedSticker
              tilt={-2}
              hoverTilt={2}
              useBrushFrame
              bgClass="bg-[#FDE68A]"
              textClass="text-[#18181B]"
            >
              {tr('LIVE PORTALS', 'ÉLŐ PORTÁLOK')}
            </TiltedSticker>
          </div>
          <p className="text-xs text-stone-300">
            {tr(
              'Test your guest table QR flow, shareable booking link, host stand, or server redemption terminal.',
              'Teszteld a vendég asztali QR-folyamatot, a megosztható foglalási linket, a hosztpultot vagy a személyzeti beváltó terminált.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CurvedHandArrow
            color="#FDE68A"
            direction="down-right"
            className="hidden lg:inline-flex -mr-1 scale-90"
          />
          <Link
            href={`/book/${restaurant.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-[#FDE68A] hover:bg-white/20 transition"
          >
            {tr('Customer Booking Link', 'Vendég foglalási link')}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/r/${restaurant.slug}?table=1`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            {tr('Customer QR View', 'Vendég QR-nézet')}
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/staff/bookings?slug=${restaurant.slug}`}
            target="_blank"
            className="group transition-transform hover:-translate-y-0.5"
          >
            <BrushBadge
              variant="tag"
              brushClassName="text-[#F59E0B] group-hover:text-[#FBBF24] transition-colors"
              className="px-5 py-2.5"
              contentClassName="gap-1.5 text-xs font-black uppercase tracking-wide text-[#18181B] whitespace-nowrap"
            >
              {tr(
                `Host Check-In View (PIN: ${restaurant.staff_pin})`,
                `Hoszt bejelentkeztető (PIN: ${restaurant.staff_pin})`
              )}
              <ExternalLink className="h-3.5 w-3.5" />
            </BrushBadge>
          </Link>
          <Link
            href={`/staff/${restaurant.slug}`}
            target="_blank"
            className="group transition-transform hover:-translate-y-0.5"
          >
            <BrushBadge
              variant="eyebrow"
              brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
              className="px-6 py-2.5"
              contentClassName="gap-1.5 text-xs font-black uppercase tracking-wide text-white whitespace-nowrap"
            >
              {tr(
                `Staff Redemption Portal (PIN: ${restaurant.staff_pin})`,
                `Személyzeti beváltó portál (PIN: ${restaurant.staff_pin})`
              )}
              <ExternalLink className="h-3.5 w-3.5" />
            </BrushBadge>
          </Link>
        </div>
      </div>

      {/* KPI Grid with Unified Palette, Hover Lift & Animated Count-Up */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={`${dataMode}-${card.label}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              className="rounded-3xl border border-[#18181B]/10 bg-white p-5 shadow-xs space-y-3 hover:border-[#EA580C]/50 hover:shadow-[0_12px_28px_-10px_rgba(234,88,12,0.28)] transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-600">{card.label}</span>
                <div className={`rounded-xl p-2 shrink-0 ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-black text-[#18181B]">
                  {card.highlight ? (
                    <DoubleUnderline color="#EA580C" className="pb-1.5">
                      <AnimatedKpiValue value={card.numericValue} isPercent={card.isPercent} />
                    </DoubleUnderline>
                  ) : (
                    <AnimatedKpiValue value={card.numericValue} isPercent={card.isPercent} />
                  )}
                </div>
                <p className="mt-1 text-[11px] font-medium text-stone-500">{card.sub}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Primary Row: Tremor 7-Day AreaChart (2/3) + Recent Guest Activity Feed (1/3) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-8 rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#EA580C]/20"
                className="px-4 py-1"
                contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
              >
                {tr('Engagement Curve', 'Aktivitási görbe')}
              </BrushBadge>
              <h3 className="text-base font-black text-[#18181B]">
                {tr('7-Day Guest Engagement', '7 napos vendégaktivitás')}
              </h3>
              <p className="text-xs text-stone-500">
                {tr('Daily QR scans vs. redeemed rewards', 'Napi QR-beolvasások és beváltott jutalmak')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#EA580C]"
                className="px-4 py-1.5"
                contentClassName="gap-1.5 text-[11px] font-black text-white whitespace-nowrap"
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                {tr('QR Scans', 'QR-beolvasások')}
              </BrushBadge>
              <BrushBadge
                variant="tag"
                brushClassName="text-[#18181B]"
                className="px-4 py-1.5"
                contentClassName="gap-1.5 text-[11px] font-black text-[#F59E0B] whitespace-nowrap"
              >
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                {tr('Rewards Redeemed', 'Beváltott jutalmak')}
              </BrushBadge>
            </div>
          </div>

          <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-3 sm:p-4">
            <AreaChart
              className="h-64"
              data={areaChartData}
              index="date"
              categories={['QR Scans', 'Rewards Redeemed']}
              colors={['orange', 'amber']}
              curveType="monotone"
              showAnimation={true}
              showGridLines={true}
              showLegend={false}
              yAxisWidth={36}
            />
          </div>
        </section>

        {/* Right 1/3: Recent Guest Activity Live Feed */}
        <section className="lg:col-span-4 rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-[#EA580C] p-2 text-white">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#18181B]">
                  {tr('Recent Guest Activity', 'Legutóbbi vendégaktivitás')}
                </h3>
                <p className="text-[11px] text-stone-500">
                  {tr('Spins, redemptions & reviews', 'Pörgetések, beváltások és értékelések')}
                </p>
              </div>
            </div>
          </div>

          {recentActivity.length === 0 ? (
            <div className="relative flex-1 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-6 text-center">
              <div className="relative flex items-center justify-center">
                <SparkleDoodleBurst
                  color="#EA580C"
                  className="absolute -top-4 -right-5 h-12 w-12 opacity-80"
                />
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#18181B] p-2 shadow-sm">
                  <StepWheelAiIcon className="h-12 w-12" />
                </div>
              </div>
              <div className="space-y-1 max-w-xs">
                <p className="text-xs font-black uppercase tracking-wide text-[#18181B]">
                  {tr('Ready for Your First Spin!', 'Készen áll az első pörgetésre!')}
                </p>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  {tr(
                    'Guest wheel spins, VIP redemptions, and reviews appear here live.',
                    'A vendégek pörgetései, VIP-beváltásai és értékelései itt jelennek meg élőben.'
                  )}
                </p>
              </div>
              <Link
                href={`/r/${restaurant.slug}?table=1`}
                target="_blank"
                className="group pt-1 transition-transform hover:-translate-y-0.5"
              >
                <BrushBadge
                  variant="eyebrow"
                  brushClassName="text-[#EA580C] group-hover:text-[#F97316] transition-colors"
                  className="px-6 py-2.5"
                  contentClassName="gap-1.5 text-[11px] font-black uppercase tracking-wider text-white whitespace-nowrap"
                >
                  {tr('TEST YOUR QR FLOW', 'QR-FOLYAMAT TESZTELÉSE')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </BrushBadge>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-[290px] overflow-y-auto pr-1">
              {recentActivity.map((item) => {
                const meta = activityMeta[item.type];
                const Icon = meta.icon;
                const parsedDate = new Date(item.timestamp);
                const formattedTimestamp =
                  lang === 'hu' && !Number.isNaN(parsedDate.getTime())
                    ? new Intl.DateTimeFormat('hu-HU', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'UTC',
                      }).format(parsedDate)
                    : formatDateTimeUtc(item.timestamp);
                return (
                  <div key={item.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className={`mt-0.5 rounded-xl p-1.5 shrink-0 ${meta.badgeClass}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-stone-900">{item.title}</p>
                      <p className="truncate text-[11px] text-stone-500">{item.subtitle}</p>
                      <p className="mt-0.5 text-[10px] text-stone-400">{formattedTimestamp}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom 3-Card Tremor Analytics Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Card 1: Customer Conversion Loop (Tremor BarList) */}
        <section className="rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#EA580C]/20"
                className="px-4 py-1"
                contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
              >
                {tr('Conversion Funnel', 'Konverziós tölcsér')}
              </BrushBadge>
              <h3 className="text-base font-black text-[#18181B]">
                {tr('Customer Conversion Loop', 'Vendég konverziós ciklus')}
              </h3>
              <p className="text-xs text-stone-500">
                {tr(
                  'Step-by-step drop-off across every touchpoint',
                  'Lépésről lépésre az érintkezési pontokon'
                )}
              </p>
            </div>
            <div className="rounded-xl bg-[#EA580C] p-2 text-white shrink-0">
              <Filter className="h-4 w-4" />
            </div>
          </div>

          <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-4">
            <BarList
              data={conversionFunnel}
              color="orange"
              sortOrder="none"
              showAnimation={true}
              valueFormatter={(v: number) => v.toLocaleString(lang === 'hu' ? 'hu-HU' : 'en-US')}
            />
          </div>
        </section>

        {/* Card 2: Top Redeemed Wheel Offers (Tremor DonutChart + Legend) */}
        <section className="rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#F59E0B]/25"
                className="px-4 py-1"
                contentClassName="text-[10px] font-black uppercase tracking-wider text-[#18181B]"
              >
                {tr('Prize Breakdown', 'Nyeremények megoszlása')}
              </BrushBadge>
              <h3 className="text-base font-black text-[#18181B]">
                {tr('Top Redeemed Wheel Offers', 'Legtöbbször beváltott keréknyeremények')}
              </h3>
              <p className="text-xs text-stone-500">
                {tr(
                  'Most-claimed rewards by returning guests',
                  'A visszatérő vendégek legnépszerűbb jutalmai'
                )}
              </p>
            </div>
            <div className="rounded-xl bg-[#F59E0B] p-2 text-[#18181B] shrink-0">
              <PieChart className="h-4 w-4" />
            </div>
          </div>

          <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-4 flex flex-col items-center gap-4">
            <DonutChart
              className="h-40"
              data={offerChartData}
              category="claims"
              index="name"
              variant="donut"
              colors={['orange', 'amber', 'stone', 'zinc']}
              showAnimation={true}
              valueFormatter={(v: number) => `${v} ${tr('claims', 'igénylés')}`}
            />
            <Legend
              categories={offerChartData.map((d) => d.name)}
              colors={['orange', 'amber', 'stone', 'zinc']}
              className="justify-center"
            />
          </div>
        </section>

        {/* Card 3: Peak Customer Scan Hours (Tremor BarChart) */}
        <section className="rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <BrushBadge
                variant="tag"
                brushClassName="text-[#18181B]/10"
                className="px-4 py-1"
                contentClassName="text-[10px] font-black uppercase tracking-wider text-[#18181B]"
              >
                {tr('Traffic Hours', 'Forgalmas órák')}
              </BrushBadge>
              <h3 className="text-base font-black text-[#18181B]">
                {tr('Peak Customer Scan Hours', 'Csúcsidőszaki QR-beolvasások')}
              </h3>
              <p className="text-xs text-stone-500">
                {tr(
                  'Hourly QR traffic from 10 AM – 10 PM',
                  'Óránkénti QR-forgalom 10:00 – 22:00 között'
                )}
              </p>
            </div>
            <div className="rounded-xl bg-[#18181B] p-2 text-[#F59E0B] shrink-0">
              <Clock className="h-4 w-4" />
            </div>
          </div>

          <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-3">
            <BarChart
              className="h-52"
              data={hourlyChartData}
              index="hour"
              categories={['QR Scans']}
              colors={['orange']}
              showAnimation={true}
              showLegend={false}
              yAxisWidth={32}
            />
          </div>
        </section>
      </div>

      {/* Bookings by Channel Source Breakdown */}
      <section className="rounded-3xl border border-[#18181B]/10 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <BrushBadge
              variant="tag"
              brushClassName="text-[#EA580C]/15"
              className="px-4 py-1"
              contentClassName="text-[10px] font-black uppercase tracking-wider text-[#EA580C]"
            >
              {tr('Channel Attribution', 'Csatorna-hozzárendelés')}
            </BrushBadge>
            <h3 className="text-base font-black text-[#18181B]">
              {tr('Bookings by Source', 'Foglalások forrás szerint')}
            </h3>
            <p className="text-xs text-stone-500">
              {tr(
                'Reservations attributed via Google Maps, Instagram bio, Website, and QR stands',
                'Google Térképről, Instagramról, weboldalról és QR-állványokról érkező foglalások'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSwitchTab('bookings')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-bold text-[#18181B] hover:border-[#EA580C] hover:text-[#EA580C] transition"
          >
            {tr('Open Bookings & Links', 'Foglalások és linkek megnyitása')}
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] p-4">
          <BarList
            data={bookingSourceData}
            color="amber"
            showAnimation={true}
            valueFormatter={(v: number) => `${v} ${tr('bookings', 'foglalás')}`}
          />
        </div>
      </section>

      {/* Negative Feedback Alert Banner */}
      {negativeAlerts.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-red-900">
                {lang === 'hu'
                  ? `${negativeAlerts.length} privát negatív visszajelzés`
                  : `${negativeAlerts.length} Private Negative Feedback Alert${negativeAlerts.length > 1 ? 's' : ''}`}
              </h3>
              <p className="text-xs text-red-700">
                {tr('Latest:', 'Legutóbbi:')} {negativeAlerts[0].rating}/5{' '}
                {tr('stars from', 'csillag —')}{' '}
                {negativeAlerts[0].customer?.full_name ||
                  negativeAlerts[0].guest_name ||
                  tr('Table Guest', 'Asztali vendég')}{' '}
                — &ldquo;{negativeAlerts[0].comment || tr('No comment', 'Nincs megjegyzés')}&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('crm')}
            className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            {tr('Review in CRM', 'Megtekintés a CRM-ben')}
          </button>
        </div>
      )}
    </div>
  );
}
