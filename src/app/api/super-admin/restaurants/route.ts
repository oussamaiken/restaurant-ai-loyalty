import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ACTIVE_BRANCH_COOKIE, getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { env } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizePlan, type SubscriptionPlan } from '@/lib/plans';
import { sanitizeText } from '@/lib/sanitize';
import type { Restaurant, Subscription } from '@/types/database';

const PLAN_MRR_HUF: Record<SubscriptionPlan, number> = {
  starter: 12900,
  professional: 24900,
  ultimate: 49900,
};

const patchRestaurantSchema = z
  .object({
    id: z.string().uuid().optional(),
    action: z.enum(['extend_trial', 'reset_password', 'set_broadcast']).optional(),
    days: z.coerce.number().int().min(1).max(365).optional(),
    message: z.string().trim().max(400).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
      .optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    owner_email: z.string().trim().email().optional(),
    subscription_plan: z.enum(['starter', 'professional', 'ultimate']).optional(),
    max_branches: z.coerce.number().int().min(1).max(50).optional(),
    status: z.enum(['active', 'trial', 'suspended']).optional(),
    trial_ends_at: z.string().nullable().optional(),
    billing_source: z.enum(['stripe', 'invoice_cash']).optional(),
    activeRestaurantId: z.string().uuid().optional(),
  })
  .strict();

const createClientSchema = z
  .object({
    name: z.string().trim().min(2, 'Restaurant name is required').max(120),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
    owner_email: z.string().trim().email('Valid owner email is required'),
    subscription_plan: z.enum(['starter', 'professional', 'ultimate']).default('professional'),
    max_branches: z.coerce.number().int().min(1).max(50).optional(),
    billing_source: z.enum(['stripe', 'invoice_cash']).optional().default('invoice_cash'),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional()
      .default('HUF'),
    temp_password: z.string().min(6).max(120).optional(),
  })
  .strict();

async function requireSuperAdmin() {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  if (!ctx.isSuperAdmin) {
    return { error: NextResponse.json({ error: 'Super-Admin access required' }, { status: 403 }) };
  }
  return { ctx };
}

export async function GET() {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  const admin = createAdminClient();
  const [restaurantsRes, subsRes, ordersRes, tablesRes, broadcastRes] = await Promise.all([
    admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: false })
      .returns<Restaurant[]>(),
    admin.from('subscriptions').select('*').returns<Subscription[]>(),
    admin.from('table_orders').select('restaurant_id'),
    admin.from('venue_tables').select('restaurant_id'),
    admin
      .from('platform_settings')
      .select('value')
      .eq('key', 'broadcast_message')
      .maybeSingle<{ value: string }>(),
  ]);

  if (restaurantsRes.error) {
    return NextResponse.json({ error: 'Failed to load restaurants' }, { status: 500 });
  }

  const restaurants = restaurantsRes.data ?? [];
  const subs = subsRes.error ? [] : (subsRes.data ?? []);
  const subByUser = new Map<string, Subscription>(subs.map((s) => [s.user_id, s]));

  const usageByRestaurant: Record<string, { ordersCount: number; tablesCount: number }> = {};
  for (const r of restaurants) {
    usageByRestaurant[r.id] = { ordersCount: 0, tablesCount: 0 };
  }
  for (const row of (ordersRes.data as Array<{ restaurant_id: string }> | null) ?? []) {
    if (usageByRestaurant[row.restaurant_id]) {
      usageByRestaurant[row.restaurant_id].ordersCount += 1;
    }
  }
  for (const row of (tablesRes.data as Array<{ restaurant_id: string }> | null) ?? []) {
    if (usageByRestaurant[row.restaurant_id]) {
      usageByRestaurant[row.restaurant_id].tablesCount += 1;
    }
  }

  const breakdown = { starter: 0, professional: 0, ultimate: 0 };
  let estimatedMrrHuf = 0;
  let activePaidAccounts = 0;

  for (const r of restaurants) {
    const plan = normalizePlan(r.subscription_plan);
    breakdown[plan] += 1;
    if ((r.status ?? 'active') !== 'suspended') {
      estimatedMrrHuf += PLAN_MRR_HUF[plan];
    }
    const sub = subByUser.get(r.owner_id);
    if ((r.status ?? 'active') !== 'suspended' && (!sub || sub.status === 'active' || sub.status === 'trialing')) {
      activePaidAccounts += 1;
    }
  }

  return NextResponse.json({
    restaurants,
    usageByRestaurant,
    broadcastMessage: broadcastRes.error ? '' : (broadcastRes.data?.value ?? ''),
    kpis: {
      totalRestaurants: restaurants.length,
      activePaidAccounts,
      breakdown,
      estimatedMrrHuf,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = patchRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update payload' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // 1. Jump straight into a client restaurant's /admin workspace
    if (parsed.data.activeRestaurantId) {
      const response = NextResponse.json({ ok: true, redirectUrl: '/admin' });
      response.cookies.set(ACTIVE_BRANCH_COOKIE, parsed.data.activeRestaurantId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
      return response;
    }

    // 2. Global Platform Broadcast Message
    if (parsed.data.action === 'set_broadcast') {
      const cleanMsg = sanitizeText(parsed.data.message || '', 400);
      const { error: bcErr } = await admin
        .from('platform_settings')
        .upsert(
          { key: 'broadcast_message', value: cleanMsg, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (bcErr) {
        return NextResponse.json(
          { error: 'platform_settings table is not migrated yet. Apply add_super_admin_controls.sql.' },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, broadcastMessage: cleanMsg });
    }

    // 3. Send Password Reset Email via Supabase Auth
    if (parsed.data.action === 'reset_password') {
      const targetEmail = (parsed.data.owner_email || '').trim().toLowerCase();
      if (!targetEmail) {
        return NextResponse.json({ error: 'Owner email is required for password reset' }, { status: 400 });
      }
      const redirectTo = `${env.appUrl()}/login`;
      const { error: resetErr } = await admin.auth.resetPasswordForEmail(targetEmail, {
        redirectTo,
      });
      if (resetErr) {
        return NextResponse.json(
          { error: resetErr.message || 'Could not send password reset email' },
          { status: 500 }
        );
      }
      return NextResponse.json({
        ok: true,
        message: `Password reset email sent to ${targetEmail}`,
      });
    }

    if (!parsed.data.id) {
      return NextResponse.json({ error: 'Restaurant id is required' }, { status: 400 });
    }

    // 4. Quick +14d Trial extension
    const updateFields: Partial<Restaurant> = {};
    if (parsed.data.action === 'extend_trial') {
      const days = parsed.data.days ?? 14;
      const trialEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      updateFields.status = 'trial';
      updateFields.trial_ends_at = trialEnd;
    } else {
      if (parsed.data.name !== undefined) updateFields.name = sanitizeText(parsed.data.name, 120);
      if (parsed.data.slug !== undefined) updateFields.slug = parsed.data.slug.toLowerCase();
      if (parsed.data.currency !== undefined) updateFields.currency = parsed.data.currency;
      if (parsed.data.owner_email !== undefined) {
        updateFields.owner_email = parsed.data.owner_email.toLowerCase();
      }
      if (parsed.data.subscription_plan !== undefined) {
        updateFields.subscription_plan = parsed.data.subscription_plan;
      }
      if (parsed.data.max_branches !== undefined) {
        updateFields.max_branches = parsed.data.max_branches;
      }
      if (parsed.data.status !== undefined) {
        updateFields.status = parsed.data.status;
      }
      if (parsed.data.trial_ends_at !== undefined) {
        updateFields.trial_ends_at = parsed.data.trial_ends_at;
      }
      if (parsed.data.billing_source !== undefined) {
        updateFields.billing_source = parsed.data.billing_source;
      }
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    let { data, error } = await admin
      .from('restaurants')
      .update(updateFields)
      .eq('id', parsed.data.id)
      .select('*')
      .single<Restaurant>();

    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      const fallback = { ...updateFields };
      delete fallback.status;
      delete fallback.trial_ends_at;
      delete fallback.billing_source;
      if (Object.keys(fallback).length === 0) {
        return NextResponse.json(
          {
            error:
              'Run supabase/migrations/add_super_admin_controls.sql in Supabase to enable status/trial columns.',
          },
          { status: 400 }
        );
      }
      const retry = await admin
        .from('restaurants')
        .update(fallback)
        .eq('id', parsed.data.id)
        .select('*')
        .single<Restaurant>();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'That URL slug is already taken by another restaurant.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: 'Failed to update restaurant' }, { status: 500 });
    }

    if (data?.owner_id && parsed.data.subscription_plan) {
      await admin
        .from('subscriptions')
        .upsert(
          {
            user_id: data.owner_id,
            plan_tier: parsed.data.subscription_plan,
            status: parsed.data.status === 'suspended' ? 'canceled' : 'active',
            max_restaurants:
              parsed.data.max_branches ?? (parsed.data.subscription_plan === 'ultimate' ? 3 : 1),
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .maybeSingle();
    }

    return NextResponse.json({ restaurant: data });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  try {
    const body = await request.json();
    const parsed = createClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid client details' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const cleanName = sanitizeText(parsed.data.name, 120);
    const cleanSlug = parsed.data.slug.toLowerCase();
    const cleanEmail = parsed.data.owner_email.toLowerCase();
    const plan = parsed.data.subscription_plan;
    const maxBranches = parsed.data.max_branches ?? (plan === 'ultimate' ? 3 : 1);

    let ownerId = auth.ctx.userId;
    let generatedPassword: string | null = null;
    if (cleanEmail !== auth.ctx.userEmail.toLowerCase()) {
      const tempPass = parsed.data.temp_password || `OT-${randomBytes(6).toString('hex')}!`;
      const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
        email: cleanEmail,
        password: tempPass,
        email_confirm: true,
      });

      if (createdUser?.user) {
        ownerId = createdUser.user.id;
        generatedPassword = tempPass;
      } else if (userErr) {
        const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const existing = listed?.users?.find((u) => (u.email || '').toLowerCase() === cleanEmail);
        if (existing) {
          ownerId = existing.id;
        }
      }
    }

    let { data: createdRestaurant, error: insertErr } = await admin
      .from('restaurants')
      .insert({
        owner_id: ownerId,
        owner_email: cleanEmail,
        name: cleanName,
        slug: cleanSlug,
        currency: parsed.data.currency || 'HUF',
        timezone: 'Europe/Budapest',
        staff_pin: '1234',
        welcome_offer_text: 'Get a FREE Dessert or Drink on your next visit!',
        brand_primary_color: '#EA580C',
        brand_accent_color: '#18181B',
        subscription_plan: plan,
        max_branches: maxBranches,
        status: 'active',
        billing_source: parsed.data.billing_source || 'invoice_cash',
      })
      .select('*')
      .single<Restaurant>();

    if (insertErr && (insertErr.code === '42703' || insertErr.code === 'PGRST204')) {
      const retry = await admin
        .from('restaurants')
        .insert({
          owner_id: ownerId,
          owner_email: cleanEmail,
          name: cleanName,
          slug: cleanSlug,
          currency: parsed.data.currency || 'HUF',
          timezone: 'Europe/Budapest',
          staff_pin: '1234',
          welcome_offer_text: 'Get a FREE Dessert or Drink on your next visit!',
          brand_primary_color: '#EA580C',
          brand_accent_color: '#18181B',
          subscription_plan: plan,
          max_branches: maxBranches,
        })
        .select('*')
        .single<Restaurant>();
      createdRestaurant = retry.data;
      insertErr = retry.error;
    }

    if (insertErr || !createdRestaurant) {
      if (insertErr?.code === '23505') {
        return NextResponse.json(
          { error: 'That URL slug is already taken. Please choose another.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: 'Failed to create restaurant client' }, { status: 500 });
    }

    await admin
      .from('subscriptions')
      .upsert(
        {
          user_id: ownerId,
          plan_tier: plan,
          status: 'active',
          max_restaurants: maxBranches,
        },
        { onConflict: 'user_id' }
      )
      .select('id')
      .maybeSingle();

    return NextResponse.json(
      {
        restaurant: createdRestaurant,
        generatedPassword,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSuperAdmin();
  if ('error' in auth) return auth.error;

  const id = request.nextUrl.searchParams.get('id')?.trim() || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Valid restaurant UUID id is required' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin.from('restaurants').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: 'Failed to delete restaurant' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, deletedId: id });
}
