import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { SAMPLE_POS_STARTER_MENU } from '@/lib/pos';
import type { MenuItem } from '@/types/database';

const menuItemInputSchema = z.object({
  category: z.string().trim().min(1, 'Category is required').max(80),
  name: z.string().trim().min(1, 'Dish name is required').max(140),
  description: z.string().trim().max(1000).optional().default(''),
  price: z.coerce.number().min(0, 'Price must be non-negative').max(99999),
  ingredients: z.string().trim().max(1000).optional().default(''),
  allergens: z.array(z.string().trim().min(1)).optional().default([]),
  dietary_tags: z.array(z.string().trim().min(1)).optional().default([]),
  image_url: z.string().trim().max(1000).optional().default(''),
  upsell_hint: z.string().trim().max(300).optional().default(''),
  is_available: z.boolean().optional().default(true),
  sort_order: z.coerce.number().int().min(0).max(9999).optional().default(0),
});

const bulkMenuSchema = z.object({
  items: z.array(menuItemInputSchema).min(1).max(200),
});

const patchMenuSchema = menuItemInputSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) return NextResponse.json({ items: [] });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('menu_items')
    .select('*')
    .eq('restaurant_id', ctx.restaurant.id)
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Failed to load menu items' }, { status: 500 });
  }

  return NextResponse.json({ items: (data as MenuItem[]) ?? [] });
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Create your restaurant profile first' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const admin = createAdminClient();

    // 1-click starter menu seeding (Starters, Mains, Drinks, Desserts)
    if (body?.seedSampleMenu === true) {
      const seedRows = SAMPLE_POS_STARTER_MENU.map((item) => ({
        restaurant_id: ctx.restaurant!.id,
        category: item.category,
        name: item.name,
        description: item.description,
        price: item.price,
        ingredients: item.ingredients,
        allergens: [...item.allergens],
        dietary_tags: [...item.dietary_tags],
        upsell_hint: item.upsell_hint,
        image_url: item.image_url,
        is_available: item.is_available,
        sort_order: item.sort_order,
      }));

      let { data, error } = await admin.from('menu_items').insert(seedRows).select('*');
      if (
        error &&
        (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('upsell_hint'))
      ) {
        // Fallback before add_pos_and_order_tracking.sql migration runs
        const fallbackRows = SAMPLE_POS_STARTER_MENU.map((item) => ({
          restaurant_id: ctx.restaurant!.id,
          category: item.category,
          name: item.name,
          description: item.description,
          price: item.price,
          ingredients: item.ingredients,
          allergens: [...item.allergens],
          dietary_tags: [...item.dietary_tags],
          image_url: item.image_url,
          is_available: item.is_available,
        }));
        const fallbackRes = await admin.from('menu_items').insert(fallbackRows).select('*');
        data = fallbackRes.data;
        error = fallbackRes.error;
      }

      if (error) {
        return NextResponse.json({ error: 'Failed to seed sample menu' }, { status: 500 });
      }
      return NextResponse.json({ items: (data as MenuItem[]) ?? [] }, { status: 201 });
    }

    // Bulk upload ({ items: [...] })
    if (Array.isArray(body?.items)) {
      const parsedBulk = bulkMenuSchema.safeParse(body);
      if (!parsedBulk.success) {
        return NextResponse.json(
          { error: parsedBulk.error.issues[0]?.message || 'Invalid bulk menu items' },
          { status: 400 }
        );
      }

      const rows = parsedBulk.data.items.map((item) => ({
        restaurant_id: ctx.restaurant!.id,
        ...item,
      }));

      const { data, error } = await admin.from('menu_items').insert(rows).select('*');
      if (error) {
        return NextResponse.json({ error: 'Failed to import menu items' }, { status: 500 });
      }
      return NextResponse.json({ items: (data as MenuItem[]) ?? [] }, { status: 201 });
    }

    const parsedSingle = menuItemInputSchema.safeParse(body);
    if (!parsedSingle.success) {
      return NextResponse.json(
        { error: parsedSingle.error.issues[0]?.message || 'Invalid menu item' },
        { status: 400 }
      );
    }

    let { data, error } = await admin
      .from('menu_items')
      .insert({
        restaurant_id: ctx.restaurant.id,
        ...parsedSingle.data,
      })
      .select('*')
      .single<MenuItem>();

    if (
      error &&
      (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('upsell_hint'))
    ) {
      const restData = { ...parsedSingle.data };
      delete (restData as { upsell_hint?: string }).upsell_hint;
      delete (restData as { sort_order?: number }).sort_order;
      const fallback = await admin
        .from('menu_items')
        .insert({
          restaurant_id: ctx.restaurant.id,
          ...restData,
        })
        .select('*')
        .single<MenuItem>();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 });
    }

    return NextResponse.json({ item: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

async function handleUpdateMenuItem(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });

  try {
    const body = await request.json();
    const parsed = patchMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu update' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('menu_items')
      .update(updates)
      .eq('id', id)
      .eq('restaurant_id', ctx.restaurant.id)
      .select('*')
      .single<MenuItem>();

    if (error || !data) {
      return NextResponse.json({ error: 'Failed to update menu item' }, { status: 404 });
    }

    return NextResponse.json({ item: data });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  return handleUpdateMenuItem(request);
}

export async function PATCH(request: NextRequest) {
  return handleUpdateMenuItem(request);
}

export async function DELETE(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ctx.restaurant) return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });

  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Missing menu item id' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('menu_items')
    .delete()
    .eq('id', id)
    .eq('restaurant_id', ctx.restaurant.id);

  if (error) {
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
