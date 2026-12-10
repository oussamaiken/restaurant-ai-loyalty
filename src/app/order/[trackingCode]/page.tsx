import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { OrderTrackerClient, type TrackedOrderData } from '@/components/pos/OrderTrackerClient';
import { VenueLanguageScope } from '@/lib/i18n';
import type {
  AppLanguage,
  KitchenStage,
  OrderItemKitchenStatus,
  OrderType,
  TableOrderStatus,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function TrackOrderPage({
  params,
}: {
  params: Promise<{ trackingCode: string }>;
}) {
  const { trackingCode: rawCode } = await params;
  const trackingCode = decodeURIComponent(rawCode).trim().toUpperCase();

  if (!trackingCode) {
    notFound();
  }

  const admin = createAdminClient();

  const { data: order, error } = await admin
    .from('table_orders')
    .select(
      'id, tracking_code, restaurant_id, table_label, order_type, kitchen_stage, status, opened_at, ready_at'
    )
    .eq('tracking_code', trackingCode)
    .neq('status', 'void')
    .order('opened_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !order) {
    notFound();
  }

  const [{ data: restaurant }, { data: items }] = await Promise.all([
    admin
      .from('restaurants')
      .select('name, slug, google_review_url, logo_url, brand_primary_color, default_language')
      .eq('id', order.restaurant_id)
      .maybeSingle(),
    admin
      .from('table_order_items')
      .select('name, quantity, kitchen_status')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
  ]);

  if (!restaurant) {
    notFound();
  }

  const initialOrder: TrackedOrderData = {
    tracking_code: order.tracking_code,
    restaurant_name: restaurant.name,
    restaurant_slug: restaurant.slug,
    google_review_url: restaurant.google_review_url,
    logo_url: restaurant.logo_url,
    brand_primary_color: restaurant.brand_primary_color,
    table_label: order.table_label,
    order_type: order.order_type as OrderType,
    kitchen_stage: order.kitchen_stage as KitchenStage,
    status: order.status as TableOrderStatus,
    opened_at: order.opened_at,
    ready_at: order.ready_at,
    items: (items ?? []).map((it) => ({
      name: it.name,
      quantity: it.quantity,
      kitchen_status: it.kitchen_status as OrderItemKitchenStatus,
    })),
  };

  return (
    <VenueLanguageScope
      defaultLanguage={(restaurant as { default_language?: AppLanguage }).default_language}
    >
      <OrderTrackerClient initialOrder={initialOrder} />
    </VenueLanguageScope>
  );
}
