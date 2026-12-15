import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { authorizeRole } from '@/lib/authGuard';
import { env } from '@/lib/env';
import type { Restaurant } from '@/types/database';

const restaurantUpsertSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name is required').max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  google_review_url: z.string().trim().max(500).optional().default(''),
  welcome_offer_text: z.string().trim().min(3).max(200),
  staff_pin: z.string().regex(/^\d{4}$/, 'Staff PIN must be exactly 4 digits'),
  timezone: z.string().trim().min(2).max(80).default('America/New_York'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
    .default('HUF'),
  logo_url: z.string().trim().max(1000).optional().default(''),
  cover_image_url: z.string().trim().max(1000).optional().default(''),
  reservation_bg_url: z.string().trim().max(1000).nullable().optional(),
  instagram_url: z.string().trim().max(500).optional().default(''),
  facebook_url: z.string().trim().max(500).optional().default(''),
  tiktok_url: z.string().trim().max(500).optional().default(''),
  owner_email: z.string().trim().email('Valid owner alert email required').or(z.literal('')).default(''),
  brand_primary_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Primary color must be a valid hex color')
    .default('#D97706'),
  brand_accent_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Accent color must be a valid hex color')
    .default('#111827'),
  sender_name: z.string().trim().max(100).optional().default(''),
  twilio_sender_number: z.string().trim().max(30).optional().default(''),
  business_category: z.string().trim().max(40).optional(),
  payment_timing: z.enum(['pay_after', 'pay_before']).optional(),
  booking_deposit_enabled: z.boolean().optional(),
  booking_deposit_min_guests: z.coerce.number().int().min(1).max(50).optional(),
  booking_deposit_amount: z.coerce.number().min(0).max(999999).optional(),
  booking_deposit_per_guest: z.boolean().optional(),
  vat_dine_in_percent: z.coerce.number().min(0).max(100).optional(),
  vat_takeaway_percent: z.coerce.number().min(0).max(100).optional(),
  stamp_card_enabled: z.boolean().optional(),
  stamp_card_target: z.coerce.number().int().min(1).max(30).optional(),
  stamp_card_reward_title: z.string().trim().min(1).max(160).optional(),
  stamp_card_bg: z.string().trim().min(1).max(1000).optional(),
  stamp_card_icon: z.string().trim().min(1).max(200).optional(),
  stamp_card_bg_overlay: z.coerce.number().min(0.15).max(0.65).optional(),
  default_language: z.enum(['en', 'hu']).optional(),
  branch_label: z.string().trim().max(80).optional(),
  group_name: z.string().trim().max(80).optional(),
  szamlazz_agent_key: z.string().trim().max(250).nullable().optional(),
  szamlazz_prefix: z.string().trim().max(12).optional(),
  vat_mode: z.enum(['standard_hu', 'aam']).optional(),
  ntak_reg_number: z.string().trim().max(60).nullable().optional(),
  subscription_plan: z.enum(['starter', 'professional', 'ultimate']).optional(),
  max_branches: z.coerce.number().int().min(1).max(50).optional(),
}).strict();

export async function GET() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ restaurant: ctx.restaurant, userEmail: ctx.userEmail });
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!ctx.hasActiveAccess) {
    return NextResponse.json(
      { error: 'Active subscription required to create a restaurant.' },
      { status: 402 }
    );
  }

  if (!ctx.canCreateRestaurant || ctx.restaurant) {
    return NextResponse.json(
      { error: '1 / 1 Restaurant Active — this account already manages its 1 restaurant.' },
      { status: 409 }
    );
  }

  try {
    const body = await request.json();
    const parsed = restaurantUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid restaurant details' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from('restaurants')
      .insert({
        owner_id: ctx.userId,
        ...parsed.data,
        owner_email: parsed.data.owner_email || ctx.userEmail,
      })
      .select('*')
      .single<Restaurant>();

    if (error) {
      console.error('[API /admin/restaurant POST] Supabase error:', error);
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'That URL slug is already taken. Please choose another.' },
          { status: 409 }
        );
      }
      if (error.code === '23514') {
        return NextResponse.json(
          { error: 'Each account may own at most 1 restaurant on the current plan.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: `Failed to create restaurant: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ restaurant: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner']);
  if ('error' in guard) return guard.error;
  const ctx = { restaurant: guard.restaurant, userId: guard.userId };

  try {
    const body = await request.json();
    const parsed = restaurantUpsertSchema.partial().strict().safeParse(body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) {
      return NextResponse.json(
        { error: parsed.success ? 'No settings provided' : parsed.error.issues[0]?.message || 'Invalid restaurant settings' },
        { status: 400 }
      );
    }

    const updatePayload = { ...parsed.data };
    if ('subscription_plan' in updatePayload || 'max_branches' in updatePayload) {
      const ownerCtx = await getAuthenticatedOwnerContext();
      const email = (ownerCtx?.userEmail || '').trim().toLowerCase();
      const isSuperAdmin = email.length > 0 && env.superAdminEmails().includes(email);
      if (!isSuperAdmin) {
        return NextResponse.json(
          { error: 'Only platform super-admins can change subscription plans directly.' },
          { status: 403 }
        );
      }
      if (updatePayload.subscription_plan && !updatePayload.max_branches) {
        updatePayload.max_branches = updatePayload.subscription_plan === 'ultimate' ? 3 : 1;
      }
    }

    const admin = createAdminClient();
    let { data, error } = await admin
      .from('restaurants')
      .update(updatePayload)
      .eq('id', ctx.restaurant.id)
      .eq('owner_id', ctx.userId)
      .select('*')
      .single<Restaurant>();

    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        error.message?.includes('business_category') ||
        error.message?.includes('payment_timing') ||
        error.message?.includes('szamlazz_') ||
        error.message?.includes('vat_mode') ||
        error.message?.includes('ntak_reg_number') ||
        error.message?.includes('subscription_plan') ||
        error.message?.includes('max_branches') ||
        error.message?.includes('reservation_bg_url'))
    ) {
      const restPayload = { ...updatePayload };
      if (error.message?.includes('payment_timing')) {
        delete restPayload.payment_timing;
      }
      if (error.message?.includes('business_category')) {
        delete restPayload.business_category;
      }
      if (
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        error.message?.includes('szamlazz_') ||
        error.message?.includes('vat_mode') ||
        error.message?.includes('ntak_reg_number') ||
        error.message?.includes('subscription_plan') ||
        error.message?.includes('max_branches')
      ) {
        delete restPayload.szamlazz_agent_key;
        delete restPayload.szamlazz_prefix;
        delete restPayload.vat_mode;
        delete restPayload.ntak_reg_number;
        delete restPayload.subscription_plan;
        delete restPayload.max_branches;
        delete restPayload.reservation_bg_url;
      }
      const retry = await admin
        .from('restaurants')
        .update(restPayload)
        .eq('id', ctx.restaurant.id)
        .eq('owner_id', ctx.userId)
        .select('*')
        .single<Restaurant>();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'That URL slug is already in use by another restaurant.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: 'Failed to update restaurant settings' }, { status: 500 });
    }

    return NextResponse.json({ restaurant: data });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}
