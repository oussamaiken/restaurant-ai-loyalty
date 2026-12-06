'use client';

import Link from 'next/link';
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
import { formatDateTimeUtc } from '@/lib/date';
import type {
  AnalyticsMetrics,
  DailyChartPoint,
  GuestActivityItem,
  NegativeFeedbackAlert,
} from '@/lib/analytics';
import type { Restaurant } from '@/types/database';

export type { AnalyticsMetrics, DailyChartPoint, GuestActivityItem, NegativeFeedbackAlert };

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
      value: metrics.totalScans.toLocaleString('en-US'),
      sub: 'Table landings tracked',
      icon: QrCode,
      color: 'bg-orange-50 text-orange-700',
    },
    {
      label: 'Leads Captured',
      value: metrics.leadsCaptured.toLocaleString('en-US'),
      sub: 'Guests in VIP CRM',
      icon: Users,
      color: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Promo Redemption Rate',
      value: `${metrics.redemptionRate}%`,
      sub: `${metrics.redeemedRewards} of ${metrics.totalRewards} rewards redeemed`,
      icon: TicketCheck,
      color: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Reviews Generated',
      value: metrics.reviewsGenerated.toLocaleString('en-US'),
      sub: '4–5 star Google Review funnels',
      icon: Star,
      color: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Referral Conversions',
      value: metrics.referralConversions.toLocaleString('en-US'),
      sub: `${metrics.referralLeads} referred guests signed up`,
      icon: Share2,
      color: 'bg-rose-50 text-rose-700',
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
    spin: { icon: Gift, badgeClass: 'bg-amber-100 text-amber-700' },
    redeem: { icon: CheckCircle2, badgeClass: 'bg-emerald-100 text-emerald-700' },
    review: { icon: Star, badgeClass: 'bg-purple-100 text-purple-700' },
    alert: { icon: AlertTriangle, badgeClass: 'bg-red-100 text-red-700' },
  };

  return (
    <div className="space-y-6">
      {/* Quick Portal Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-stone-900">Live Customer &amp; Staff Portals</h2>
          <p className="text-xs text-stone-500">
            Test your customer counter/chair/table QR flow or open the staff redemption terminal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/r/${restaurant.slug}?table=1`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-bold text-stone-800 hover:bg-stone-100"
          >
            Customer Table View
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/staff/${restaurant.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-stone-800"
          >
            Staff Redemption Portal (PIN: {restaurant.staff_pin})
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">{card.label}</span>
                <div className={`rounded-xl p-2 ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-black text-stone-900">{card.value}</div>
                <p className="mt-0.5 text-[11px] text-stone-500">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2-Column Analytics Section: 7-Day Chart (2/3) + Live Guest Feed (1/3) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 2/3: 7-Day Daily QR Scans vs. Rewards Redeemed */}
        <section className="lg:col-span-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-stone-900">
                7-Day Guest Engagement
              </h3>
              <p className="text-xs text-stone-500">
                Daily QR scans compared to redeemed rewards
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                QR Scans
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Rewards Redeemed
              </span>
            </div>
          </div>

          {dailyChart.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-2xl bg-stone-50 text-xs text-stone-500">
              No scan or redemption activity recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Bar Chart */}
              <div className="relative flex h-56 items-end justify-between gap-2 sm:gap-4 rounded-2xl border border-stone-100 bg-[#FAF8F5] px-4 pt-6 pb-3">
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
                          className="group relative w-3 sm:w-5 rounded-t-lg bg-gradient-to-t from-orange-600 to-amber-500 transition-all"
                          style={{ height: `${Math.max(day.scans > 0 ? 8 : 2, scanHeightPct)}%` }}
                          title={`${day.label}: ${day.scans} QR scans`}
                        >
                          {day.scans > 0 && (
                            <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-stone-700">
                              {day.scans}
                            </span>
                          )}
                        </div>
                        <div
                          className="group relative w-3 sm:w-5 rounded-t-lg bg-emerald-500 transition-all"
                          style={{
                            height: `${Math.max(day.redemptions > 0 ? 8 : 2, redeemHeightPct)}%`,
                          }}
                          title={`${day.label}: ${day.redemptions} redeemed`}
                        >
                          {day.redemptions > 0 && (
                            <span className="hidden sm:block absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-emerald-700">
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
        <section className="lg:col-span-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-orange-50 p-2 text-orange-600">
                <Activity className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-stone-900">Recent Guest Activity</h3>
                <p className="text-[11px] text-stone-500">Spins, redemptions &amp; reviews</p>
              </div>
            </div>
          </div>

          {recentActivity.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-2xl bg-stone-50 p-6 text-center text-xs text-stone-500">
              Guest wheel spins, redemptions, and reviews will appear here in real time.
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
