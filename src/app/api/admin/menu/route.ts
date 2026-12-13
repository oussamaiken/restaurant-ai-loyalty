import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeText } from '@/lib/sanitize';
import { authorizeRole } from '@/lib/authGuard';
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
  ntak_category: z.enum(['ETEL', 'ALKOHOLMENTES', 'ALKOHOLOS', 'EGYEB']).optional().default('ETEL'),
}).strict();

const seedSampleMenuSchema = z
  .object({
    seedSampleMenu: z.literal(true),
  })
  .strict();

const bulkMenuSchema = z.object({
  items: z.array(menuItemInputSchema).min(1).max(200),
}).strict();

const patchMenuSchema = menuItemInputSchema
  .partial()
  .extend({
    id: z.string().uuid(),
  })
  .strict();

const deleteMenuQuerySchema = z
  .object({
    id: z.string().trim().uuid('Valid menu item UUID id is required'),
  })
  .strict();

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('menu_items')
    .select('*')
    .eq('restaurant_id', guard.restaurantId)
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Failed to load menu items' }, { status: 500 });
  }

  return NextResponse.json({ items: (data as MenuItem[]) ?? [] });
}

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  try {
    const body = await request.json();
    const admin = createAdminClient();

    // 1-click starter menu seeding (Starters, Mains, Drinks, Desserts)
    if (body?.seedSampleMenu !== undefined) {
      const parsedSeed = seedSampleMenuSchema.safeParse(body);
      if (!parsedSeed.success) {
        return NextResponse.json(
          { error: parsedSeed.error.issues[0]?.message || 'Invalid starter menu request' },
          { status: 400 }
        );
      }
      const seedRows = SAMPLE_POS_STARTER_MENU.map((item) => ({
        restaurant_id: guard.restaurantId,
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
          restaurant_id: guard.restaurantId,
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
        restaurant_id: guard.restaurantId,
        ...item,
        category: sanitizeText(item.category, 80),
        name: sanitizeText(item.name, 140),
        description: sanitizeText(item.description, 1000),
        ingredients: sanitizeText(item.ingredients, 1000),
        allergens: item.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean),
        dietary_tags: item.dietary_tags.map((d) => sanitizeText(d, 60)).filter(Boolean),
        upsell_hint: sanitizeText(item.upsell_hint, 300),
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

    const sanitizedSingle = {
      ...parsedSingle.data,
      category: sanitizeText(parsedSingle.data.category, 80),
      name: sanitizeText(parsedSingle.data.name, 140),
      description: sanitizeText(parsedSingle.data.description, 1000),
      ingredients: sanitizeText(parsedSingle.data.ingredients, 1000),
      allergens: parsedSingle.data.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean),
      dietary_tags: parsedSingle.data.dietary_tags.map((d) => sanitizeText(d, 60)).filter(Boolean),
      upsell_hint: sanitizeText(parsedSingle.data.upsell_hint, 300),
    };

    let { data, error } = await admin
      .from('menu_items')
      .insert({
        restaurant_id: guard.restaurantId,
        ...sanitizedSingle,
      })
      .select('*')
      .single<MenuItem>();

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        error.message?.includes('upsell_hint') ||
        error.message?.includes('ntak_category'))
    ) {
      const restData = { ...sanitizedSingle };
      delete (restData as { upsell_hint?: string }).upsell_hint;
      delete (restData as { sort_order?: number }).sort_order;
      delete (restData as { ntak_category?: string }).ntak_category;
      const fallback = await admin
        .from('menu_items')
        .insert({
          restaurant_id: guard.restaurantId,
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
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  try {
    const body = await request.json();
    const parsed = patchMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu update' },
        { status: 400 }
      );
    }

    const { id, ...rawUpdates } = parsed.data;
    const updates = {
      ...rawUpdates,
      ...(rawUpdates.category !== undefined ? { category: sanitizeText(rawUpdates.category, 80) } : {}),
      ...(rawUpdates.name !== undefined ? { name: sanitizeText(rawUpdates.name, 140) } : {}),
      ...(rawUpdates.description !== undefined
        ? { description: sanitizeText(rawUpdates.description, 1000) }
        : {}),
      ...(rawUpdates.ingredients !== undefined
        ? { ingredients: sanitizeText(rawUpdates.ingredients, 1000) }
        : {}),
      ...(rawUpdates.allergens !== undefined
        ? { allergens: rawUpdates.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean) }
        : {}),
      ...(rawUpdates.dietary_tags !== undefined
        ? { dietary_tags: rawUpdates.dietary_tags.map((d) => sanitizeText(d, 60)).filter(Boolean) }
        : {}),
      ...(rawUpdates.upsell_hint !== undefined
        ? { upsell_hint: sanitizeText(rawUpdates.upsell_hint, 300) }
        : {}),
    };
    const admin = createAdminClient();
    let { data, error } = await admin
      .from('menu_items')
      .update(updates)
      .eq('id', id)
      .eq('restaurant_id', guard.restaurantId)
      .select('*')
      .single<MenuItem>();

    if (
      error &&
      (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('ntak_category'))
    ) {
      const restUpdates = { ...updates };
      delete (restUpdates as { ntak_category?: string }).ntak_category;
      const retry = await admin
        .from('menu_items')
        .update(restUpdates)
        .eq('id', id)
        .eq('restaurant_id', guard.restaurantId)
        .select('*')
        .single<MenuItem>();
      data = retry.data;
      error = retry.error;
    }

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
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsedQuery = deleteMenuQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues[0]?.message || 'Invalid menu item id' },
      { status: 400 }
    );
  }
  const id = parsedQuery.data.id;

  const admin = createAdminClient();
  const { error } = await admin
    .from('menu_items')
    .delete()
    .eq('id', id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
