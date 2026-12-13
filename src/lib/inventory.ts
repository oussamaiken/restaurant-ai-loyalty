import 'server-only';

import type { createAdminClient } from '@/lib/supabase/admin';

type AdminSupabase = ReturnType<typeof createAdminClient>;

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Re-evaluates availability for menu items that have recipes referencing
 * any of `targetInventoryIds` (or all dishes with recipes if omitted).
 * Dishes with insufficient ingredients are automatically disabled, and
 * previously unavailable dishes are re-enabled once all ingredients are restocked.
 */
export async function syncMenuAvailabilityForIngredients(
  admin: AdminSupabase,
  restaurantId: string,
  targetInventoryIds?: string[]
): Promise<{ disabledDishNames: string[]; enabledDishNames: string[] }> {
  let menuIdsToCheck: string[] | null = null;

  if (targetInventoryIds && targetInventoryIds.length > 0) {
    const { data: affectedLinks, error } = await admin
      .from('menu_item_recipes')
      .select('menu_item_id')
      .eq('restaurant_id', restaurantId)
      .in('inventory_item_id', targetInventoryIds);

    if (error || !affectedLinks || affectedLinks.length === 0) {
      return { disabledDishNames: [], enabledDishNames: [] };
    }
    menuIdsToCheck = Array.from(
      new Set((affectedLinks as { menu_item_id: string }[]).map((r) => r.menu_item_id))
    );
  }

  let recipesQuery = admin
    .from('menu_item_recipes')
    .select('menu_item_id, inventory_item_id, quantity_required')
    .eq('restaurant_id', restaurantId);

  if (menuIdsToCheck) {
    recipesQuery = recipesQuery.in('menu_item_id', menuIdsToCheck);
  }

  const { data: allRecipes, error: recErr } = await recipesQuery;
  if (recErr || !allRecipes || allRecipes.length === 0) {
    return { disabledDishNames: [], enabledDishNames: [] };
  }

  const typedRecipes = allRecipes as {
    menu_item_id: string;
    inventory_item_id: string;
    quantity_required: number;
  }[];

  const neededInventoryIds = Array.from(new Set(typedRecipes.map((r) => r.inventory_item_id)));
  const affectedMenuIds = Array.from(new Set(typedRecipes.map((r) => r.menu_item_id)));

  const [{ data: invRows }, { data: dishRows }] = await Promise.all([
    admin
      .from('inventory_items')
      .select('id, current_stock')
      .eq('restaurant_id', restaurantId)
      .in('id', neededInventoryIds),
    admin
      .from('menu_items')
      .select('id, name, is_available')
      .eq('restaurant_id', restaurantId)
      .in('id', affectedMenuIds),
  ]);

  const stockMap = new Map<string, number>();
  for (const row of (invRows as { id: string; current_stock: number }[] | null) ?? []) {
    stockMap.set(row.id, Number(row.current_stock || 0));
  }

  const recipesByDish = new Map<string, typeof typedRecipes>();
  for (const r of typedRecipes) {
    const list = recipesByDish.get(r.menu_item_id) ?? [];
    list.push(r);
    recipesByDish.set(r.menu_item_id, list);
  }

  const disabledDishNames: string[] = [];
  const enabledDishNames: string[] = [];

  for (const dish of (dishRows as { id: string; name: string; is_available: boolean }[] | null) ?? []) {
    const dishRecipes = recipesByDish.get(dish.id) ?? [];
    if (dishRecipes.length === 0) continue;

    const hasEnoughAll = dishRecipes.every((r) => {
      const stock = stockMap.get(r.inventory_item_id) ?? 0;
      return stock >= Number(r.quantity_required || 0);
    });

    if (!hasEnoughAll && dish.is_available) {
      await admin
        .from('menu_items')
        .update({ is_available: false })
        .eq('id', dish.id)
        .eq('restaurant_id', restaurantId);
      disabledDishNames.push(dish.name);
    } else if (hasEnoughAll && !dish.is_available) {
      await admin
        .from('menu_items')
        .update({ is_available: true })
        .eq('id', dish.id)
        .eq('restaurant_id', restaurantId);
      enabledDishNames.push(dish.name);
    }
  }

  return { disabledDishNames, enabledDishNames };
}

/**
 * Atomically deducts recipe ingredients from inventory the first time an order
 * is sent to the kitchen or settled/paid, preventing duplicate deductions.
 */
export async function deductOrderStockIfNeeded(
  admin: AdminSupabase,
  restaurantId: string,
  orderId: string
): Promise<{ deducted: boolean; disabledDishNames: string[] }> {
  // Atomically claim the deduction on table_orders so concurrent / repeat calls never double-deduct
  const { data: claimedOrder, error: claimErr } = await admin
    .from('table_orders')
    .update({ stock_deducted: true })
    .eq('id', orderId)
    .eq('restaurant_id', restaurantId)
    .eq('stock_deducted', false)
    .select('id')
    .maybeSingle<{ id: string }>();

  // If column doesn't exist yet or order was already deducted, bail out gracefully
  if (claimErr || !claimedOrder) {
    return { deducted: false, disabledDishNames: [] };
  }

  const { data: orderItems } = await admin
    .from('table_order_items')
    .select('menu_item_id, quantity')
    .eq('order_id', orderId);

  const qtyByMenuItem = new Map<string, number>();
  for (const row of (orderItems as { menu_item_id: string | null; quantity: number }[] | null) ?? []) {
    if (!row.menu_item_id) continue;
    qtyByMenuItem.set(
      row.menu_item_id,
      (qtyByMenuItem.get(row.menu_item_id) ?? 0) + Number(row.quantity || 0)
    );
  }

  const orderedMenuIds = Array.from(qtyByMenuItem.keys());
  if (orderedMenuIds.length === 0) {
    return { deducted: true, disabledDishNames: [] };
  }

  const { data: recipeRows, error: recErr } = await admin
    .from('menu_item_recipes')
    .select('menu_item_id, inventory_item_id, quantity_required')
    .eq('restaurant_id', restaurantId)
    .in('menu_item_id', orderedMenuIds);

  if (recErr || !recipeRows || recipeRows.length === 0) {
    return { deducted: true, disabledDishNames: [] };
  }

  const usageByInventory = new Map<string, number>();
  for (const rec of recipeRows as {
    menu_item_id: string;
    inventory_item_id: string;
    quantity_required: number;
  }[]) {
    const portionCount = qtyByMenuItem.get(rec.menu_item_id) ?? 0;
    if (portionCount <= 0) continue;
    const totalUsed = portionCount * Number(rec.quantity_required || 0);
    usageByInventory.set(
      rec.inventory_item_id,
      (usageByInventory.get(rec.inventory_item_id) ?? 0) + totalUsed
    );
  }

  const touchedInvIds = Array.from(usageByInventory.keys());
  if (touchedInvIds.length === 0) {
    return { deducted: true, disabledDishNames: [] };
  }

  const { data: invRows } = await admin
    .from('inventory_items')
    .select('id, current_stock')
    .eq('restaurant_id', restaurantId)
    .in('id', touchedInvIds);

  const nowIso = new Date().toISOString();
  for (const inv of (invRows as { id: string; current_stock: number }[] | null) ?? []) {
    const deductAmount = usageByInventory.get(inv.id) ?? 0;
    const nextStock = Math.max(0, round3(Number(inv.current_stock || 0) - deductAmount));
    await admin
      .from('inventory_items')
      .update({
        current_stock: nextStock,
        updated_at: nowIso,
      })
      .eq('id', inv.id)
      .eq('restaurant_id', restaurantId);
  }

  const { disabledDishNames } = await syncMenuAvailabilityForIngredients(
    admin,
    restaurantId,
    touchedInvIds
  );

  return { deducted: true, disabledDishNames };
}
