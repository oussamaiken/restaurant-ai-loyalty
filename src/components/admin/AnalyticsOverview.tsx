'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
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
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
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
  DailyChartPoint,
  GuestActivityItem,
  NegativeFeedbackAlert,
} from '@/lib/analytics';
import type { Restaurant } from '@/types/database';

export type { AnalyticsMetrics, DailyChartPoint, GuestActivityItem, NegativeFeedbackAlert };

function AnimatedKpiValue({
  value,
  isPercent = false,
}: {
  value: number;
  isPercent?: boolean;
}) {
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

  return <>{isPercent ? `${display}%` : display.toLocaleString('en-US')}</>;
}

interface AnalyticsOverviewProps {
  restaurant: Restaurant;
  metrics: AnalyticsMetrics;
  dailyChart: DailyChartPoint[];
  recentActivity: GuestActivityItem[];
  negativeAlerts: NegativeFeedbackAlert[];
  onSwitchTab: (tab: 'overview' | 'menu' | 'wheel' | 'crm' | 'qr' | 'settings') => void;
}

export function AnalyticsOverview({
  restaurant,
  metrics,
  dailyChart,
  recentActivity,
  negativeAlerts,
  onSwitchTab,
}: AnalyticsOverviewProps) {
  const cards = [
    {
      label: 'Total QR Scans',
      numericValue: metrics.totalScans,
      isPercent: false,
      sub: 'Counter & table landings tracked',
      icon: QrCode,
      color: 'bg-[#EA580C] text-white',
      highlight: false,
    },
    {
      label: 'Leads Captured',
      numericValue: metrics.leadsCaptured,
      isPercent: false,
      sub: 'Guests in VIP CRM',
      icon: Users,
      color: 'bg-[#18181B] text-[#F59E0B]',
      highlight: false,
    },
    {
      label: 'Promo Redemption Rate',
      numericValue: metrics.redemptionRate,
      isPercent: true,
      sub: `${metrics.redeemedRewards} of ${metrics.totalRewards} rewards redeemed`,
      icon: TicketCheck,
      color: 'bg-[#F59E0B] text-[#18181B]',
      highlight: true,
    },
    {
      label: 'Reviews Generated',
      numericValue: metrics.reviewsGenerated,
      isPercent: false,
      sub: '4–5 star Google Review funnels',
      icon: Star,
      color: 'bg-[#EA580C]/15 border border-[#EA580C]/30 text-[#EA580C]',
      highlight: false,
    },
    {
      label: 'Referral Conversions',
      numericValue: metrics.referralConversions,
      isPercent: false,
      sub: `${metrics.referralLeads} referred guests signed up`,
      icon: Share2,
      color: 'bg-[#18181B] text-white',
      highlight: false,
    },
  ];

  const maxChartValue = Math.max(
    4,
    ...dailyChart.map((d) => Math.max(d.scans, d.redemptions))
  );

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
      {/* Dark Charcoal Live Customer & Staff Portals Banner */}
      <div className="relative flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#18181B] bg-[#18181B] p-5 sm:p-6 text-white shadow-lg">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-white">
              Live Customer &amp; Staff Portals
            </h2>
            <TiltedSticker
              tilt={-2}
              hoverTilt={2}
              useBrushFrame
              bgClass="bg-[#FDE68A]"
              textClass="text-[#18181B]"
            >
              LIVE PORTALS
            </TiltedSticker>
          </div>
          <p className="text-xs text-stone-300">
            Test your customer counter, chair, or table QR flow or open the staff redemption terminal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CurvedHandArrow
            color="#FDE68A"
            direction="down-right"
            className="hidden lg:inline-flex -mr-1 scale-90"
          />
          <Link
            href={`/r/${restaurant.slug}?table=1`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
          >
            Customer QR View
            <ExternalLink className="h-3.5 w-3.5" />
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
              Staff Redemption Portal (PIN: {restaurant.staff_pin})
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
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              className="rounded-2xl border border-[#18181B]/10 bg-white p-4 shadow-xs space-y-3 hover:border-[#EA580C]/50 hover:shadow-[0_12px_28px_-10px_rgba(234,88,12,0.28)] transition-all"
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

      {/* 2-Column Analytics Section: 7-Day Chart (2/3) + Live Guest Feed (1/3) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 2/3: 7-Day Daily QR Scans vs. Rewards Redeemed */}
        <section className="lg:col-span-8 rounded-2xl border border-[#18181B]/10 bg-white p-5 shadow-xs flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-[#18181B]">
                7-Day Guest Engagement
              </h3>
              <p className="text-xs text-stone-500">
                Daily QR scans compared to redeemed rewards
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
                QR Scans
              </BrushBadge>
              <BrushBadge
                variant="tag"
                brushClassName="text-[#18181B]"
                className="px-4 py-1.5"
                contentClassName="gap-1.5 text-[11px] font-black text-[#F59E0B] whitespace-nowrap"
              >
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                Rewards Redeemed
              </BrushBadge>
            </div>
          </div>

          {dailyChart.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] text-xs font-medium text-stone-500">
              No scan or redemption activity recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Bar Chart */}
              <div className="relative flex h-56 items-end justify-between gap-2 sm:gap-4 rounded-2xl border border-[#18181B]/10 bg-[#FAF8F5] px-4 pt-6 pb-3">
                {/* Horizontal Reference Lines */}
                <div className="pointer-events-none absolute inset-x-4 top-6 bottom-10 flex flex-col justify-between">
                  {[1, 0.5, 0].map((ratio) => (
                    <div
                      key={ratio}
                      className="flex items-center border-b border-dashed border-stone-200/80 text-[10px] font-mono text-stone-400"
                    >
                      <span className="-mt-3 bg-[#FAF8F5] pr-1">
                        {Math.round(maxChartValue * ratio)}
                      </span>
                    </div>
                  ))}
                </div>

                {dailyChart.map((day) => {
                  const scanHeightPct = Math.round((day.scans / maxChartValue) * 100);
                  const redeemHeightPct = Math.round((day.redemptions / maxChartValue) * 100);
                  return (
                    <div
                      key={day.dateKey}
                      className="relative z-10 flex flex-1 flex-col items-center gap-2 h-full justify-end"
                    >
                      <div className="flex items-end gap-1.5 w-full justify-center h-[145px]">
                        <div
                          className="group relative w-3 sm:w-5 rounded-t-lg bg-gradient-to-t from-[#EA580C] to-[#F59E0B] transition-all"
                          style={{ height: `${Math.max(day.scans > 0 ? 8 : 2, scanHeightPct)}%` }}
                          title={`${day.label}: ${day.scans} QR scans`}
                        >
                          {day.scans > 0 && (
                            <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-black text-[#EA580C]">
                              {day.scans}
                            </span>
                          )}
                        </div>
                        <div
                          className="group relative w-3 sm:w-5 rounded-t-lg bg-[#18181B] transition-all"
                          style={{
                            height: `${Math.max(day.redemptions > 0 ? 8 : 2, redeemHeightPct)}%`,
                          }}
                          title={`${day.label}: ${day.redemptions} redeemed`}
                        >
                          {day.redemptions > 0 && (
                            <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-black text-[#18181B]">
                              {day.redemptions}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-stone-500 whitespace-nowrap">
                        {day.label.split(',')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right 1/3: Recent Guest Activity Live Feed */}
        <section className="lg:col-span-4 rounded-2xl border border-[#18181B]/10 bg-white p-5 shadow-xs flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-[#EA580C] p-2 text-white">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#18181B]">Recent Guest Activity</h3>
                <p className="text-[11px] text-stone-500">Spins, redemptions &amp; reviews</p>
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
                  Ready for Your First Spin!
                </p>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  Guest wheel spins, VIP redemptions, and reviews appear here live.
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
                  TEST YOUR QR FLOW
                  <ExternalLink className="h-3.5 w-3.5" />
                </BrushBadge>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-[290px] overflow-y-auto pr-1">
              {recentActivity.map((item) => {
                const meta = activityMeta[item.type];
                const Icon = meta.icon;
                return (
                  <div key={item.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className={`mt-0.5 rounded-xl p-1.5 shrink-0 ${meta.badgeClass}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-stone-900">{item.title}</p>
                      <p className="truncate text-[11px] text-stone-500">{item.subtitle}</p>
                      <p className="mt-0.5 text-[10px] text-stone-400">
                        {formatDateTimeUtc(item.timestamp)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Negative Feedback Alert Banner */}
      {negativeAlerts.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-red-900">
                {negativeAlerts.length} Private Negative Feedback Alert
                {negativeAlerts.length > 1 ? 's' : ''}
              </h3>
              <p className="text-xs text-red-700">
                Latest: {negativeAlerts[0].rating}/5 stars from{' '}
                {negativeAlerts[0].customer?.full_name ||
                  negativeAlerts[0].guest_name ||
                  'Table Guest'}{' '}
                — &ldquo;{negativeAlerts[0].comment || 'No comment'}&rdquo;
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('crm')}
            className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
          >
            Review in CRM
          </button>
        </div>
      )}
    </div>
  );
}
