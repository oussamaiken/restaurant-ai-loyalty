import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { authorizeRole } from '@/lib/authGuard';
import { ensureDefaultWheelPrizes } from '@/lib/wheel';
import type { WheelPrize } from '@/types/database';

const createPrizeSchema = z.object({
  label: z.string().trim().min(1, 'Prize label is required').max(80),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Slice color must be a valid hex color')
    .default('#F59E0B'),
  probability_weight: z.coerce.number().int().min(1, 'Weight must be at least 1').max(10000),
  is_active: z.boolean().optional().default(true),
  sort_order: z.coerce.number().int().min(0).max(1000).optional(),
}).strict();

const patchPrizeSchema = z.union([
  z.object({
    gamification_enabled: z.boolean(),
  }).strict(),
  z.object({
    order: z.array(z.string().uuid()).min(1).max(50),
  }).strict(),
  z.object({
    id: z.string().uuid(),
    label: z.string().trim().min(1).max(80).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    probability_weight: z.coerce.number().int().min(1).max(10000).optional(),
    is_active: z.boolean().optional(),
    sort_order: z.coerce.number().int().min(0).max(1000).optional(),
  }).strict(),
]);

const deletePrizeQuerySchema = z
  .object({
    id: z.string().trim().uuid('Valid prize UUID id is required'),
  })
  .strict();

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const prizes = await ensureDefaultWheelPrizes(admin, guard.restaurantId);

  return NextResponse.json({
    gamification_enabled: guard.restaurant.gamification_enabled,
    prizes,
  });
}

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  const ctx = guard;

  try {
    const body = await request.json();
    const parsed = createPrizeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid prize payload' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from('wheel_prizes')
      .select('sort_order')
      .eq('restaurant_id', ctx.restaurant.id)
      .order('sort_order', { ascending: false })
      .limit(1);

    const nextSortOrder =
      parsed.data.sort_order ?? ((existing?.[0]?.sort_order ?? -1) + 1);

    const { data, error } = await admin
      .from('wheel_prizes')
      .insert({
        restaurant_id: ctx.restaurant.id,
        label: parsed.data.label,
        color: parsed.data.color,
        probability_weight: parsed.data.probability_weight,
        is_active: parsed.data.is_active,
        sort_order: nextSortOrder,
      })
      .select('*')
      .single<WheelPrize>();

    if (error || !data) {
      return NextResponse.json({ error: 'Failed to create wheel prize' }, { status: 500 });
    }

    return NextResponse.json({ prize: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;
  const ctx = guard;

  try {
    const body = await request.json();
    const parsed = patchPrizeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid wheel update' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const payload = parsed.data;

    if ('gamification_enabled' in payload) {
      const { error } = await admin
        .from('restaurants')
        .update({ gamification_enabled: payload.gamification_enabled })
        .eq('id', ctx.restaurant.id)
        .eq('owner_id', ctx.userId);

      if (error) {
        return NextResponse.json({ error: 'Failed to update wheel mode' }, { status: 500 });
      }
      return NextResponse.json({ gamification_enabled: payload.gamification_enabled });
    }

    if ('order' in payload) {
      await Promise.all(
        payload.order.map((id, index) =>
          admin
            .from('wheel_prizes')
            .update({ sort_order: index })
            .eq('id', id)
            .eq('restaurant_id', ctx.restaurant!.id)
        )
      );

      const { data: prizes } = await admin
        .from('wheel_prizes')
        .select('*')
        .eq('restaurant_id', ctx.restaurant.id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

      return NextResponse.json({ prizes: (prizes as WheelPrize[]) ?? [] });
    }

    const { id, ...updates } = payload;
    const { data, error } = await admin
      .from('wheel_prizes')
      .update(updates)
      .eq('id', id)
      .eq('restaurant_id', ctx.restaurant.id)
      .select('*')
      .single<WheelPrize>();

    if (error || !data) {
      return NextResponse.json({ error: 'Wheel prize not found' }, { status: 404 });
    }

    return NextResponse.json({ prize: data });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsedQuery = deletePrizeQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: parsedQuery.error.issues[0]?.message || 'Invalid prize id' },
      { status: 400 }
    );
  }
  const id = parsedQuery.data.id;

  const admin = createAdminClient();
  const { error } = await admin
    .from('wheel_prizes')
    .delete()
    .eq('id', id)
    .eq('restaurant_id', guard.restaurantId);

  if (error) {
    return NextResponse.json({ error: 'Failed to delete prize' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
