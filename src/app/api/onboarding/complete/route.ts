import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import { getIndustryPreset, normalizeBusinessCategory } from '@/lib/industryPresets';
import { FLOOR_TEMPLATES } from '@/components/floor/floorTemplates';
import type { Restaurant } from '@/types/database';

const wheelPrizeInputSchema = z.object({
  label: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#EA580C'),
  probability_weight: z.number().int().min(1).max(1000).default(25),
}).strict();

const menuItemInputSchema = z.object({
  category: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().default(''),
  price: z.number().min(0).max(999999),
  ingredients: z.string().trim().max(500).optional().default(''),
  allergens: z.array(z.string().trim().max(40)).optional().default([]),
  dietary_tags: z.array(z.string().trim().max(40)).optional().default([]),
  image_url: z.string().trim().max(1000).optional().default(''),
}).strict();

const onboardingSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name is required').max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  logo_url: z.string().trim().max(1000).optional().default(''),
  cover_image_url: z.string().trim().max(1000).optional().default(''),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .default('USD'),
  timezone: z.string().trim().min(2).max(80).default('America/New_York'),
  google_review_url: z.string().trim().max(500).optional().default(''),
  welcome_offer_text: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .default('Spin the wheel for an instant welcome gift!'),
  staff_pin: z.string().regex(/^\d{4}$/, 'Staff PIN must be exactly 4 digits').default('1234'),
  business_category: z.string().trim().max(40).optional().default('restaurant'),
  wheel_prizes: z.array(wheelPrizeInputSchema).max(12).optional().default([]),
  menu_items: z.array(menuItemInputSchema).max(50).optional().default([]),
}).strict();

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!ctx.hasActiveAccess) {
    return NextResponse.json(
      { error: 'An active Starter subscription is required before launching your restaurant.' },
      { status: 402 }
    );
  }

  if (!ctx.canCreateRestaurant) {
    return NextResponse.json(
      {
        error:
          'Your account already has its 1 active restaurant. Upgrade or contact support for additional locations.',
      },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid onboarding details' },
      { status: 400 }
    );
  }

  const { wheel_prizes, menu_items, business_category, ...restaurantInput } = parsed.data;
  const resolvedCategory = normalizeBusinessCategory(business_category);
  const preset = getIndustryPreset(resolvedCategory);
  const admin = createAdminClient();

  const subPlanRaw = ctx.subscription?.plan_tier;
  const resolvedPlan: 'starter' | 'professional' | 'ultimate' =
    subPlanRaw === 'starter' || subPlanRaw === 'professional' || subPlanRaw === 'ultimate'
      ? subPlanRaw
      : 'starter';
  const maxBranches = resolvedPlan === 'ultimate' ? 3 : 1;

  let { data: restaurant, error: insertError } = await admin
    .from('restaurants')
    .insert({
      owner_id: ctx.userId,
      owner_email: ctx.userEmail,
      brand_primary_color: '#EA580C',
      brand_accent_color: '#18181B',
      business_category: resolvedCategory,
      subscription_plan: resolvedPlan,
      max_branches: maxBranches,
      ...restaurantInput,
    })
    .select('*')
    .single<Restaurant>();

  if (
    insertError &&
    (insertError.code === '42703' ||
      insertError.code === 'PGRST204' ||
      insertError.message?.includes('business_category') ||
      insertError.message?.includes('subscription_plan'))
  ) {
    const fallbackInsert = await admin
      .from('restaurants')
      .insert({
        owner_id: ctx.userId,
        owner_email: ctx.userEmail,
        brand_primary_color: '#EA580C',
        brand_accent_color: '#18181B',
        ...restaurantInput,
      })
      .select('*')
      .single<Restaurant>();
    restaurant = fallbackInsert.data;
    insertError = fallbackInsert.error;
  }

  if (insertError || !restaurant) {
    if (insertError?.code === '23505') {
      return NextResponse.json(
        { error: 'That URL slug is already taken. Please choose another.' },
        { status: 409 }
      );
    }
    if (insertError?.code === '23514') {
      return NextResponse.json(
        { error: 'Your plan allows 1 restaurant per account.' },
        { status: 409 }
      );
    }
    console.error('[API /onboarding/complete POST] Error:', insertError);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }

  const effectivePrizes = wheel_prizes.length > 0 ? wheel_prizes : preset.wheelPrizes;
  if (effectivePrizes.length > 0) {
    const prizeRows = effectivePrizes.map((prize, idx) => ({
      restaurant_id: restaurant.id,
      label: prize.label,
      color: prize.color,
      probability_weight: prize.probability_weight,
      is_active: true,
      sort_order: idx,
    }));
    await admin.from('wheel_prizes').insert(prizeRows);
  } else {
    await ensureDefaultWheelPrizes(admin, restaurant.id);
  }

  if (menu_items.length > 0) {
    const menuRows = menu_items.map((item) => ({
      restaurant_id: restaurant.id,
      category: item.category,
      name: item.name,
      description: item.description,
      price: item.price,
      ingredients: item.ingredients,
      allergens: item.allergens,
      dietary_tags: item.dietary_tags,
      image_url: item.image_url,
      is_available: true,
    }));
    await admin.from('menu_items').insert(menuRows);
  }

  // Seed a starter Restaurant or Café floor plan (Main Dining Room + Outdoor Terrace + Private Dining)
  try {
    const starterTpl =
      resolvedCategory === 'cafe' ? FLOOR_TEMPLATES[1] : FLOOR_TEMPLATES[0];
    if (starterTpl) {
      await admin.from('venue_tables').insert(
        starterTpl.tables.map((t) => ({
          restaurant_id: restaurant.id,
          label: t.label,
          shape: t.shape,
          zone: t.zone,
          capacity: t.capacity,
          x_pct: t.x_pct,
          y_pct: t.y_pct,
          rotation: t.rotation,
          status: 'available' as const,
        }))
      );
    }
  } catch {
    // Non-blocking fallback if venue_tables is not yet migrated in some environment
  }

  return NextResponse.json({ restaurant }, { status: 201 });
}
