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
} from 'lucide-react';
import type { Customer, Feedback, Restaurant } from '@/types/database';

export interface AnalyticsMetrics {
  totalScans: number;
  leadsCaptured: number;
  totalRewards: number;
  redeemedRewards: number;
  redemptionRate: number;
  reviewsGenerated: number;
  totalFeedback: number;
  referralLeads: number;
  referralConversions: number;
}

export interface NegativeFeedbackAlert extends Feedback {
  customer: Customer | null;
}

interface AnalyticsOverviewProps {
  restaurant: Restaurant;
  metrics: AnalyticsMetrics;
  negativeAlerts: NegativeFeedbackAlert[];
  onSwitchTab: (tab: 'overview' | 'menu' | 'wheel' | 'crm' | 'qr' | 'settings') => void;
}

export function AnalyticsOverview({
  restaurant,
  metrics,
  negativeAlerts,
  onSwitchTab,
}: AnalyticsOverviewProps) {
  const cards = [
    {
      label: 'Total QR Scans',
      value: metrics.totalScans.toLocaleString('en-US'),
      sub: 'Table landings tracked',
      icon: QrCode,
      color: 'bg-amber-50 text-amber-700',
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
      color: 'bg-purple-50 text-purple-700',
    },
    {
      label: 'Referral Conversions',
      value: metrics.referralConversions.toLocaleString('en-US'),
      sub: `${metrics.referralLeads} referred guests signed up`,
      icon: Share2,
      color: 'bg-rose-50 text-rose-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Portal Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-stone-900">Live Restaurant Portals</h2>
          <p className="text-xs text-stone-500">
            Test your customer table QR flow or open the staff redemption terminal.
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
                {negativeAlerts[0].customer?.full_name || negativeAlerts[0].guest_name || 'Table Guest'}{' '}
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
