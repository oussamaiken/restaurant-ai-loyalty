import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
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
  is_available: z.boolean().optional().default(true),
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

    // Support both bulk upload ({ items: [...] }) and single item creation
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

      const admin = createAdminClient();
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

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('menu_items')
      .insert({
        restaurant_id: ctx.restaurant.id,
        ...parsedSingle.data,
      })
      .select('*')
      .single<MenuItem>();

    if (error) {
      return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 });
    }

    return NextResponse.json({ item: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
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
