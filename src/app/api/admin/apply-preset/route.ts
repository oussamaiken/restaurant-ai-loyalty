import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getIndustryPreset, normalizeBusinessCategory } from '@/lib/industryPresets';
import type { MenuItem, Restaurant, WheelPrize } from '@/types/database';

const applyPresetSchema = z.object({
  businessCategory: z.string().trim().min(1).max(40),
  replaceWheel: z.boolean().optional().default(true),
  seedCatalogIfEmpty: z.boolean().optional().default(true),
  replaceCatalog: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Business profile not found' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = applyPresetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid preset selection' },
      { status: 400 }
    );
  }

  const category = normalizeBusinessCategory(parsed.data.businessCategory);
  const preset = getIndustryPreset(category);
  const admin = createAdminClient();
  const restaurantId = ctx.restaurant.id;

  // 1. Update business_category + recommended welcome_offer_text
  let { data: updatedRestaurant, error: updateErr } = await admin
    .from('restaurants')
    .update({
      business_category: category,
      welcome_offer_text: preset.welcomeOfferText,
    })
    .eq('id', restaurantId)
    .eq('owner_id', ctx.userId)
    .select('*')
    .single<Restaurant>();

  if (
    updateErr &&
    (updateErr.code === '42703' ||
      updateErr.code === 'PGRST204' ||
      updateErr.message?.includes('business_category'))
  ) {
    const fallbackUpdate = await admin
      .from('restaurants')
      .update({
        welcome_offer_text: preset.welcomeOfferText,
      })
      .eq('id', restaurantId)
      .eq('owner_id', ctx.userId)
      .select('*')
      .single<Restaurant>();
    updatedRestaurant = fallbackUpdate.data
      ? { ...fallbackUpdate.data, business_category: category }
      : null;
    updateErr = fallbackUpdate.error;
  }

  if (updateErr || !updatedRestaurant) {
    return NextResponse.json(
      { error: 'Failed to update business category settings' },
      { status: 500 }
    );
  }

  // 2. Load recommended wheel prizes
  let updatedWheelPrizes: WheelPrize[] = [];
  if (parsed.data.replaceWheel) {
    await admin.from('wheel_prizes').delete().eq('restaurant_id', restaurantId);
    const prizeRows = preset.wheelPrizes.map((p, idx) => ({
      restaurant_id: restaurantId,
      label: p.label,
      color: p.color,
      probability_weight: p.probability_weight,
      is_active: true,
      sort_order: idx,
    }));
    const { data: insertedPrizes } = await admin
      .from('wheel_prizes')
      .insert(prizeRows)
      .select('*');
    updatedWheelPrizes = (insertedPrizes as WheelPrize[]) ?? [];
  } else {
    const { data: existingPrizes } = await admin
      .from('wheel_prizes')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .order('sort_order', { ascending: true });
    updatedWheelPrizes = (existingPrizes as WheelPrize[]) ?? [];
  }

  // 3. Seed sample catalog items if requested or empty
  let updatedMenuItems: MenuItem[] = [];
  const { data: existingItems } = await admin
    .from('menu_items')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('category', { ascending: true });

  const currentItems = (existingItems as MenuItem[]) ?? [];

  if (parsed.data.replaceCatalog) {
    await admin.from('menu_items').delete().eq('restaurant_id', restaurantId);
  }

  if (parsed.data.replaceCatalog || (parsed.data.seedCatalogIfEmpty && currentItems.length === 0)) {
    const catalogRows = preset.catalogItems.map((item) => ({
      restaurant_id: restaurantId,
      category: item.category,
      name: item.name,
      description: item.description,
      price: item.price,
      ingredients: item.ingredients,
      allergens: [],
      dietary_tags: item.dietary_tags ?? [],
      image_url: '',
      is_available: true,
    }));
    const { data: insertedItems } = await admin
      .from('menu_items')
      .insert(catalogRows)
      .select('*');
    updatedMenuItems = (insertedItems as MenuItem[]) ?? [];
  } else {
    updatedMenuItems = currentItems;
  }

  return NextResponse.json({
    restaurant: updatedRestaurant,
    wheelPrizes: updatedWheelPrizes,
    menuItems: updatedMenuItems,
    category,
    presetLabel: preset.label,
  });
}
