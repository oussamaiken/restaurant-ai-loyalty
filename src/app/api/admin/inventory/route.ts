import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { syncMenuAvailabilityForIngredients } from '@/lib/inventory';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, InventoryItem, MenuItem, MenuItemRecipe } from '@/types/database';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function isMissingInventoryError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('inventory_items')) ||
    Boolean(err.message?.includes('menu_item_recipes'))
  );
}

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;

  const [invRes, recRes, menuRes] = await Promise.all([
    admin
      .from('inventory_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('name', { ascending: true }),
    admin
      .from('menu_item_recipes')
      .select('*')
      .eq('restaurant_id', restaurantId),
    admin
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('category', { ascending: true })
      .order('name', { ascending: true }),
  ]);

  if (isMissingInventoryError(invRes.error) || isMissingInventoryError(recRes.error)) {
    return NextResponse.json({
      inventoryTablesAvailable: false,
      inventoryItems: [],
      lowStockItems: [],
      recipes: [],
      menuCostSummaries: [],
    });
  }

  if (invRes.error || recRes.error || menuRes.error) {
    console.error('[API /admin/inventory GET] Error:', invRes.error || recRes.error || menuRes.error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }

  const inventoryItems = ((invRes.data as InventoryItem[] | null) ?? []).map((i) => ({
    ...i,
    current_stock: Number(i.current_stock || 0),
    min_stock_alert: Number(i.min_stock_alert || 0),
    unit_cost: Number(i.unit_cost || 0),
  }));

  const recipes = ((recRes.data as MenuItemRecipe[] | null) ?? []).map((r) => ({
    ...r,
    quantity_required: Number(r.quantity_required || 0),
  }));

  const menuItems = ((menuRes.data as MenuItem[] | null) ?? []).map((m) => ({
    ...m,
    price: Number(m.price || 0),
  }));

  const invById = new Map<string, (typeof inventoryItems)[number]>();
  for (const inv of inventoryItems) invById.set(inv.id, inv);

  const recipesByDish = new Map<string, typeof recipes>();
  for (const rec of recipes) {
    const list = recipesByDish.get(rec.menu_item_id) ?? [];
    list.push(rec);
    recipesByDish.set(rec.menu_item_id, list);
  }

  const menuCostSummaries = menuItems.map((dish) => {
    const dishRecipes = recipesByDish.get(dish.id) ?? [];
    let recipeCost = 0;
    const ingredients = dishRecipes.map((r) => {
      const inv = invById.get(r.inventory_item_id);
      const lineCost = inv ? round2(r.quantity_required * inv.unit_cost) : 0;
      recipeCost += lineCost;
      return {
        id: r.id,
        inventory_item_id: r.inventory_item_id,
        ingredient_name: inv?.name ?? 'Unknown Ingredient',
        unit: inv?.unit ?? 'pcs',
        current_stock: inv?.current_stock ?? 0,
        unit_cost: inv?.unit_cost ?? 0,
        quantity_required: r.quantity_required,
        line_cost: lineCost,
      };
    });

    recipeCost = round2(recipeCost);
    const foodCostPct = dish.price > 0 ? round2((recipeCost / dish.price) * 100) : 0;
    const netDishProfit = round2(dish.price - recipeCost);

    return {
      menu_item_id: dish.id,
      dish_name: dish.name,
      category: dish.category,
      price: dish.price,
      is_available: dish.is_available,
      recipeCost,
      foodCostPct,
      netDishProfit,
      ingredients,
    };
  });

  const lowStockItems = inventoryItems.filter(
    (item) => item.current_stock <= item.min_stock_alert
  );

  return NextResponse.json({
    inventoryTablesAvailable: true,
    inventoryItems,
    lowStockItems,
    recipes,
    menuCostSummaries,
  });
}

const createIngredientSchema = z.object({
  entity: z.literal('ingredient'),
  name: z.string().trim().min(1, 'Ingredient name is required').max(120),
  unit: z.enum(['kg', 'g', 'L', 'ml', 'pcs']).default('kg'),
  current_stock: z.coerce.number().min(0).max(999999).default(0),
  min_stock_alert: z.coerce.number().min(0).max(999999).default(5),
  unit_cost: z.coerce.number().min(0).max(999999).default(0),
  supplier_name: z.string().trim().max(120).nullable().optional().default(''),
}).strict();

const saveRecipeSchema = z.object({
  entity: z.literal('recipe'),
  menu_item_id: z.string().uuid(),
  items: z
    .array(
      z.object({
        inventory_item_id: z.string().uuid(),
        quantity_required: z.coerce.number().positive('Quantity must be > 0').max(99999),
      }).strict()
    )
    .max(50),
}).strict();

const quickRestockSchema = z.object({
  entity: z.literal('restock'),
  inventory_item_id: z.string().uuid(),
  add_quantity: z.coerce.number().positive('Restock quantity must be > 0').max(999999),
  unit_cost: z.coerce.number().min(0).max(999999).optional(),
}).strict();

const inventoryPostSchema = z.discriminatedUnion('entity', [
  createIngredientSchema,
  saveRecipeSchema,
  quickRestockSchema,
]);

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = inventoryPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid inventory input' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const input = parsed.data;
  const nowIso = new Date().toISOString();

  if (input.entity === 'ingredient') {
    const { data, error } = await admin
      .from('inventory_items')
      .insert({
        restaurant_id: restaurantId,
        name: input.name,
        unit: input.unit,
        current_stock: round3(input.current_stock),
        min_stock_alert: round3(input.min_stock_alert),
        unit_cost: round2(input.unit_cost),
        supplier_name: input.supplier_name ?? '',
        updated_at: nowIso,
      })
      .select('*')
      .single<InventoryItem>();

    if (error || !data) {
      console.error('[API /admin/inventory POST ingredient] Error:', error);
      return NextResponse.json(
        { error: isMissingInventoryError(error) ? 'Inventory setup required' : 'Internal server error' },
        { status: isMissingInventoryError(error) ? 503 : 500 }
      );
    }

    return NextResponse.json({ item: data }, { status: 201 });
  }

  if (input.entity === 'restock') {
    const { data: current } = await admin
      .from('inventory_items')
      .select('*')
      .eq('id', input.inventory_item_id)
      .eq('restaurant_id', restaurantId)
      .maybeSingle<InventoryItem>();

    if (!current) {
      return NextResponse.json({ error: 'Ingredient not found' }, { status: 404 });
    }

    const nextStock = round3(Number(current.current_stock || 0) + input.add_quantity);
    const patch: Database['public']['Tables']['inventory_items']['Update'] = {
      current_stock: nextStock,
      updated_at: nowIso,
    };
    if (input.unit_cost !== undefined) {
      patch.unit_cost = round2(input.unit_cost);
    }

    const { data: updated, error } = await admin
      .from('inventory_items')
      .update(patch)
      .eq('id', current.id)
      .eq('restaurant_id', restaurantId)
      .select('*')
      .single<InventoryItem>();

    if (error || !updated) {
      console.error('[API /admin/inventory POST restock] Error:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }

    const syncResult = await syncMenuAvailabilityForIngredients(admin, restaurantId, [current.id]);
    return NextResponse.json({ item: updated, ...syncResult });
  }

  // Save full recipe list for a menu_item_id
  const { data: ownedDish } = await admin
    .from('menu_items')
    .select('id')
    .eq('id', input.menu_item_id)
    .eq('restaurant_id', restaurantId)
    .maybeSingle<{ id: string }>();

  if (!ownedDish) {
    return NextResponse.json({ error: 'Dish not found' }, { status: 404 });
  }

  const { error: delErr } = await admin
    .from('menu_item_recipes')
    .delete()
    .eq('restaurant_id', restaurantId)
    .eq('menu_item_id', input.menu_item_id);

  if (delErr) {
    console.error('[API /admin/inventory POST recipe delete] Error:', delErr);
    return NextResponse.json(
      { error: isMissingInventoryError(delErr) ? 'Inventory setup required' : 'Internal server error' },
      { status: isMissingInventoryError(delErr) ? 503 : 500 }
    );
  }

  if (input.items.length > 0) {
    const rows = input.items.map((it) => ({
      restaurant_id: restaurantId,
      menu_item_id: input.menu_item_id,
      inventory_item_id: it.inventory_item_id,
      quantity_required: round3(it.quantity_required),
    }));

    const { error: insErr } = await admin.from('menu_item_recipes').insert(rows);
    if (insErr) {
      console.error('[API /admin/inventory POST recipe insert] Error:', insErr);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }

    const syncResult = await syncMenuAvailabilityForIngredients(
      admin,
      restaurantId,
      input.items.map((it) => it.inventory_item_id)
    );
    return NextResponse.json({ ok: true, ...syncResult }, { status: 201 });
  }

  return NextResponse.json({ ok: true, disabledDishNames: [], enabledDishNames: [] }, { status: 201 });
}

const patchIngredientSchema = z.object({
  entity: z.literal('ingredient'),
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120).optional(),
  unit: z.enum(['kg', 'g', 'L', 'ml', 'pcs']).optional(),
  current_stock: z.coerce.number().min(0).max(999999).optional(),
  min_stock_alert: z.coerce.number().min(0).max(999999).optional(),
  unit_cost: z.coerce.number().min(0).max(999999).optional(),
  supplier_name: z.string().trim().max(120).nullable().optional(),
}).strict();

const deleteInventoryQuerySchema = z
  .object({
    entity: z.enum(['ingredient', 'recipe']),
    id: z.string().trim().uuid('Valid UUID id required'),
  })
  .strict();

export async function PATCH(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = patchIngredientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid ingredient update' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const restaurantId = guard.restaurantId;
  const input = parsed.data;

  const patch: Database['public']['Tables']['inventory_items']['Update'] = {
    updated_at: new Date().toISOString(),
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.unit !== undefined) patch.unit = input.unit;
  if (input.current_stock !== undefined) patch.current_stock = round3(input.current_stock);
  if (input.min_stock_alert !== undefined) patch.min_stock_alert = round3(input.min_stock_alert);
  if (input.unit_cost !== undefined) patch.unit_cost = round2(input.unit_cost);
  if (input.supplier_name !== undefined) patch.supplier_name = input.supplier_name ?? '';

  const { data, error } = await admin
    .from('inventory_items')
    .update(patch)
    .eq('id', input.id)
    .eq('restaurant_id', restaurantId)
    .select('*')
    .single<InventoryItem>();

  if (error || !data) {
    console.error('[API /admin/inventory PATCH] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  const syncResult = await syncMenuAvailabilityForIngredients(admin, restaurantId, [data.id]);
  return NextResponse.json({ item: data, ...syncResult });
}

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsedQuery = deleteInventoryQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues[0]?.message || 'Valid entity and UUID id required' },
      { status: 400 }
    );
  }
  const { entity, id } = parsedQuery.data;

  const admin = createAdminClient();
  const tableName = entity === 'ingredient' ? 'inventory_items' : 'menu_item_recipes';
  const { error } = await admin
    .from(tableName)
    .delete()
    .eq('id', id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    console.error('[API /admin/inventory DELETE] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
