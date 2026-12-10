import { cookies } from 'next/headers';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getStaffCookieName, verifyStaffSession } from '@/lib/promo';
import { createAdminClient } from '@/lib/supabase/admin';
import { KitchenDisplayClient } from '@/components/pos/KitchenDisplayClient';
import type { Restaurant, TableOrderItem, TableOrderWithItems } from '@/types/database';

export const dynamic = 'force-dynamic';

type KdsRestaurant = Pick<
  Restaurant,
  'id' | 'name' | 'slug' | 'business_category' | 'brand_primary_color' | 'brand_accent_color' | 'logo_url'
>;

function getSinceIso(): string {
  return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
}

export default async function StaffKitchenPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const { slug: rawSlug } = await searchParams;
  const requestedSlug = rawSlug?.trim() || '';
  const admin = createAdminClient();
  const cookieStore = await cookies();
  const ownerCtx = await getAuthenticatedOwnerContext();

  let restaurant: Restaurant | null = null;

  if (requestedSlug) {
    const { data } = await admin
      .from('restaurants')
      .select('*')
      .eq('slug', requestedSlug)
      .maybeSingle();
    restaurant = (data as Restaurant | null) ?? null;
  }

  if (!restaurant && ownerCtx?.restaurant) {
    restaurant = ownerCtx.restaurant;
  }

  if (!restaurant) {
    const staffCookies = cookieStore
      .getAll()
      .filter((c) => c.name.startsWith('vl_staff_session_'));

    if (staffCookies.length > 0) {
      const slugs = staffCookies.map((c) => c.name.slice('vl_staff_session_'.length));
      const { data: candidates } = await admin
        .from('restaurants')
        .select('*')
        .in('slug', slugs);

      for (const candidate of (candidates as Restaurant[] | null) ?? []) {
        const token = cookieStore.get(getStaffCookieName(candidate.slug))?.value;
        if (verifyStaffSession(token, candidate.id)) {
          restaurant = candidate;
          break;
        }
      }
    }
  }

  if (!restaurant) {
    const { data: firstVenue } = await admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    restaurant = (firstVenue as Restaurant | null) ?? null;
  }

  let initialAuthenticated = false;
  let initialOrders: TableOrderWithItems[] = [];
  let initialPosTablesAvailable = true;

  if (restaurant) {
    const token = cookieStore.get(getStaffCookieName(restaurant.slug))?.value;
    const staffAuthed = verifyStaffSession(token, restaurant.id);
    const ownerAuthed = ownerCtx?.restaurant?.id === restaurant.id;
    initialAuthenticated = staffAuthed || ownerAuthed;

    if (initialAuthenticated) {
      const sinceIso = getSinceIso();
      const { data: rawOrders, error } = await admin
        .from('table_orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .neq('status', 'void')
        .gte('opened_at', sinceIso)
        .order('opened_at', { ascending: true });

      if (error) {
        if (error.code === '42P01' || error.message.includes('does not exist')) {
          initialPosTablesAvailable = false;
        }
      } else {
        const typedOrders = (rawOrders as Omit<TableOrderWithItems, 'items'>[] | null) ?? [];
        const orderIds = typedOrders.map((o) => o.id);
        let allItems: TableOrderItem[] = [];
        if (orderIds.length > 0) {
          const { data: itemRows } = await admin
            .from('table_order_items')
            .select('*')
            .in('order_id', orderIds)
            .order('created_at', { ascending: true });
          allItems = (itemRows as TableOrderItem[] | null) ?? [];
        }
        const itemsByOrder = new Map<string, TableOrderItem[]>();
        for (const item of allItems) {
          const list = itemsByOrder.get(item.order_id) ?? [];
          list.push(item);
          itemsByOrder.set(item.order_id, list);
        }
        initialOrders = typedOrders.map((o) => ({
          ...o,
          items: itemsByOrder.get(o.id) ?? [],
        }));
      }
    }
  }

  const safeRestaurant: KdsRestaurant | null = restaurant
    ? {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        business_category: restaurant.business_category,
        brand_primary_color: restaurant.brand_primary_color,
        brand_accent_color: restaurant.brand_accent_color,
        logo_url: restaurant.logo_url,
      }
    : null;

  return (
    <KitchenDisplayClient
      initialRestaurant={safeRestaurant}
      initialAuthenticated={initialAuthenticated}
      initialOrders={initialOrders}
      initialPosTablesAvailable={initialPosTablesAvailable}
    />
  );
}
