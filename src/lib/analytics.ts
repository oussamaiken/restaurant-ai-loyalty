import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKING_SOURCE_META } from '@/lib/bookings';
import type { Customer, Database, Feedback, QrScan, Reward } from '@/types/database';

export interface DailyChartPoint {
  dateKey: string;
  label: string;
  scans: number;
  redemptions: number;
}

export interface HourlyScanPoint {
  hour: string;
  'QR Scans': number;
}

export interface OfferBreakdownPoint {
  name: string;
  claims: number;
}

export interface BookingSourcePoint {
  name: string;
  value: number;
}

export interface GuestActivityItem {
  id: string;
  type: 'spin' | 'redeem' | 'review' | 'alert';
  title: string;
  subtitle: string;
  timestamp: string;
}

export interface NegativeFeedbackAlert extends Feedback {
  customer: Customer | null;
}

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

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export async function getRestaurantAnalytics(
  admin: SupabaseClient<Database>,
  restaurantId: string
) {
  const sevenDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  sevenDaysAgo.setUTCHours(0, 0, 0, 0);

  const [
    { count: totalScans },
    { data: recentScans },
    { data: customers },
    { data: rewards },
    { data: feedbackList },
    { data: bookingSourceRows },
  ] = await Promise.all([
    admin
      .from('qr_scans')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurantId),
    admin
      .from('qr_scans')
      .select('id, scanned_at')
      .eq('restaurant_id', restaurantId)
      .gte('scanned_at', sevenDaysAgo.toISOString()),
    admin
      .from('customers')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    admin
      .from('rewards')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    admin
      .from('feedback')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false }),
    admin
      .from('bookings')
      .select('booking_source, status')
      .eq('restaurant_id', restaurantId),
  ]);

  const customerRows = (customers as Customer[]) ?? [];
  const rewardRows = (rewards as Reward[]) ?? [];
  const feedbackRows = (feedbackList as Feedback[]) ?? [];
  const scanRows = (recentScans as Pick<QrScan, 'id' | 'scanned_at'>[]) ?? [];

  const customerMap = new Map<string, Customer>();
  customerRows.forEach((c) => customerMap.set(c.id, c));

  const rewardsByCustomer = new Map<string, Reward[]>();
  rewardRows.forEach((r) => {
    const list = rewardsByCustomer.get(r.customer_id) ?? [];
    list.push(r);
    rewardsByCustomer.set(r.customer_id, list);
  });

  const crmCustomers = customerRows.map((c) => ({
    ...c,
    rewards: rewardsByCustomer.get(c.id) ?? [],
  }));

  const redeemedRewards = rewardRows.filter((r) => r.status === 'redeemed').length;
  const totalRewards = rewardRows.length;
  const redemptionRate =
    totalRewards > 0 ? Math.round((redeemedRewards / totalRewards) * 1000) / 10 : 0;

  const reviewsGenerated = feedbackRows.filter(
    (f) => f.rating >= 4 || f.redirected_to_google
  ).length;

  const negativeFeedbackAlerts: NegativeFeedbackAlert[] = feedbackRows
    .filter((f) => f.rating <= 3)
    .map((f) => ({
      ...f,
      customer: f.customer_id ? customerMap.get(f.customer_id) ?? null : null,
    }));

  const referredLeads = customerRows.filter((c) => Boolean(c.referred_by_customer_id));
  const referralConversions = referredLeads.filter((c) => c.visit_count > 0).length;

  // Build 7-day chart buckets (UTC)
  const dayBuckets = new Map<string, DailyChartPoint>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, {
      dateKey: key,
      label: DAY_LABEL_FORMATTER.format(d),
      scans: 0,
      redemptions: 0,
    });
  }

  scanRows.forEach((s) => {
    const key = s.scanned_at.slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (bucket) bucket.scans += 1;
  });

  rewardRows.forEach((r) => {
    if (r.status === 'redeemed' && r.redeemed_at) {
      const key = r.redeemed_at.slice(0, 10);
      const bucket = dayBuckets.get(key);
      if (bucket) bucket.redemptions += 1;
    }
  });

  const dailyChart = Array.from(dayBuckets.values());

  // Build hourly scan buckets (10 AM - 10 PM UTC)
  const hourCounts = new Map<number, number>();
  for (let h = 10; h <= 22; h++) hourCounts.set(h, 0);
  scanRows.forEach((s) => {
    const dt = new Date(s.scanned_at);
    const hr = dt.getUTCHours();
    if (hourCounts.has(hr)) {
      hourCounts.set(hr, (hourCounts.get(hr) ?? 0) + 1);
    }
  });
  const hourlyScans: HourlyScanPoint[] = Array.from(hourCounts.entries()).map(([h, count]) => ({
    hour: h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`,
    'QR Scans': count,
  }));

  // Build top wheel offers / rewards breakdown
  const offerCounts = new Map<string, number>();
  rewardRows.forEach((r) => {
    const key = r.description?.trim() || 'Welcome Offer';
    offerCounts.set(key, (offerCounts.get(key) ?? 0) + 1);
  });
  const offerBreakdown: OfferBreakdownPoint[] = Array.from(offerCounts.entries())
    .map(([name, claims]) => ({ name, claims }))
    .sort((a, b) => b.claims - a.claims)
    .slice(0, 4);

  // Build chronological Recent Guest Activity feed
  const activityItems: GuestActivityItem[] = [];

  rewardRows.slice(0, 20).forEach((r) => {
    const guest = customerMap.get(r.customer_id);
    const guestName = guest?.full_name || 'Guest';

    activityItems.push({
      id: `claim-${r.id}`,
      type: 'spin',
      title: `${guestName} unlocked "${r.description}"`,
      subtitle: `Code ${r.code} · ${r.type} offer`,
      timestamp: r.created_at,
    });

    if (r.status === 'redeemed' && r.redeemed_at) {
      activityItems.push({
        id: `redeem-${r.id}`,
        type: 'redeem',
        title: `${guestName} redeemed ${r.code}`,
        subtitle: `+50 loyalty pts awarded`,
        timestamp: r.redeemed_at,
      });
    }
  });

  feedbackRows.slice(0, 20).forEach((f) => {
    const guest = f.customer_id ? customerMap.get(f.customer_id) : null;
    const guestName = guest?.full_name || f.guest_name || 'Table Guest';

    if (f.rating >= 4) {
      activityItems.push({
        id: `fb-${f.id}`,
        type: 'review',
        title: `${guestName} rated ${f.rating}★`,
        subtitle: f.google_bonus_awarded
          ? 'Google Maps Review +10 pts'
          : 'Directed to Google Maps Review',
        timestamp: f.created_at,
      });
    } else {
      activityItems.push({
        id: `fb-${f.id}`,
        type: 'alert',
        title: `${guestName} sent private ${f.rating}★ feedback`,
        subtitle: f.comment ? `"${f.comment.slice(0, 60)}"` : 'Private manager note',
        timestamp: f.created_at,
      });
    }
  });

  activityItems.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  // Build Bookings by Source attribution breakdown
  const sourceCounts = new Map<string, number>();
  for (const row of (bookingSourceRows as { booking_source?: string; status?: string }[] | null) ?? []) {
    if (row.status === 'cancelled') continue;
    const rawKey = row.booking_source?.trim() || 'direct';
    const displayName = BOOKING_SOURCE_META[rawKey]?.label ?? rawKey;
    sourceCounts.set(displayName, (sourceCounts.get(displayName) ?? 0) + 1);
  }
  const bookingSources: BookingSourcePoint[] = Array.from(sourceCounts.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  return {
    metrics: {
      totalScans: totalScans ?? 0,
      leadsCaptured: customerRows.length,
      totalRewards,
      redeemedRewards,
      redemptionRate,
      reviewsGenerated,
      totalFeedback: feedbackRows.length,
      referralLeads: referredLeads.length,
      referralConversions,
    } satisfies AnalyticsMetrics,
    dailyChart,
    hourlyScans,
    offerBreakdown,
    bookingSources,
    recentActivity: activityItems.slice(0, 12),
    customers: crmCustomers,
    negativeFeedbackAlerts,
  };
}
