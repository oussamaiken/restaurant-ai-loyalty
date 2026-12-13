import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseSafeCodeParam } from '@/lib/sqlSafe';
import type { PublicRestaurant, TableOrder, TableOrderItem } from '@/types/database';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ trackingCode: string }> }
) {
  const { trackingCode } = await context.params;
  const cleanCode = parseSafeCodeParam(trackingCode, 2, 32)?.toUpperCase();
  if (!cleanCode) {
    return NextResponse.json({ error: 'Invalid or missing tracking code' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from('table_orders')
    .select(
      'id, restaurant_id, tracking_code, table_label, order_type, kitchen_stage, status, opened_at, ready_at'
    )
    .eq('tracking_code', cleanCode)
    .maybeSingle<
      Pick<
        TableOrder,
        | 'id'
        | 'restaurant_id'
        | 'tracking_code'
        | 'table_label'
        | 'order_type'
        | 'kitchen_stage'
        | 'status'
        | 'opened_at'
        | 'ready_at'
      >
    >();

  if (error || !order) {
    return NextResponse.json({ error: 'Order ticket not found' }, { status: 404 });
  }

  const [{ data: rest }, { data: itemRows }] = await Promise.all([
    admin
      .from('public_restaurants')
      .select('name, slug, google_review_url, logo_url, brand_primary_color')
      .eq('id', order.restaurant_id)
      .maybeSingle<
        Pick<
          PublicRestaurant,
          'name' | 'slug' | 'google_review_url' | 'logo_url' | 'brand_primary_color'
        >
      >(),
    admin
      .from('table_order_items')
      .select('name, quantity, kitchen_status')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
  ]);

  return NextResponse.json({
    tracking_code: order.tracking_code,
    restaurant_name: rest?.name || 'VisitLoop Venue',
    restaurant_slug: rest?.slug || '',
    google_review_url: rest?.google_review_url || '',
    logo_url: rest?.logo_url || '',
    brand_primary_color: rest?.brand_primary_color || '#EA580C',
    table_label: order.table_label,
    order_type: order.order_type,
    kitchen_stage: order.kitchen_stage,
    status: order.status,
    opened_at: order.opened_at,
    ready_at: order.ready_at,
    items:
      ((itemRows as Pick<TableOrderItem, 'name' | 'quantity' | 'kitchen_status'>[] | null) ?? []),
  });
}
