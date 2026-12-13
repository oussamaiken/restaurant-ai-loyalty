import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ACTIVE_BRANCH_COOKIE, getAuthenticatedOwnerContext } from '@/lib/admin-auth';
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
    subscription_plan: z.enum(['starter', 'professional', 'ultimate']).optional(),
    max_branches: z.coerce.number().int().min(1).max(50).optional(),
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
  const [restaurantsRes, subsRes] = await Promise.all([
    admin
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: false })
      .returns<Restaurant[]>(),
    admin.from('subscriptions').select('*').returns<Subscription[]>(),
  ]);

  if (restaurantsRes.error) {
    return NextResponse.json({ error: 'Failed to load restaurants' }, { status: 500 });
  }

  const restaurants = restaurantsRes.data ?? [];
  const subs = subsRes.error ? [] : (subsRes.data ?? []);
  const subByUser = new Map<string, Subscription>(subs.map((s) => [s.user_id, s]));

  const breakdown = { starter: 0, professional: 0, ultimate: 0 };
  let estimatedMrrHuf = 0;
  let activePaidAccounts = 0;

  for (const r of restaurants) {
    const plan = normalizePlan(r.subscription_plan);
    breakdown[plan] += 1;
    estimatedMrrHuf += PLAN_MRR_HUF[plan];
    const sub = subByUser.get(r.owner_id);
    if (!sub || sub.status === 'active' || sub.status === 'trialing') {
      activePaidAccounts += 1;
    }
  }

  return NextResponse.json({
    restaurants,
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

    // Jump straight into a client restaurant's /admin workspace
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

    if (!parsed.data.id) {
      return NextResponse.json({ error: 'Restaurant id is required' }, { status: 400 });
    }

    const updateFields: Partial<Restaurant> = {};
    if (parsed.data.subscription_plan !== undefined) {
      updateFields.subscription_plan = parsed.data.subscription_plan;
    }
    if (parsed.data.max_branches !== undefined) {
      updateFields.max_branches = parsed.data.max_branches;
    }
    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data, error } = await admin
      .from('restaurants')
      .update(updateFields)
      .eq('id', parsed.data.id)
      .select('*')
      .single<Restaurant>();

    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') {
        return NextResponse.json(
          {
            error:
              'Please run supabase/migrations/add_subscription_plan_gating.sql in Supabase to persist plan columns.',
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: 'Failed to update restaurant plan' }, { status: 500 });
    }

    if (data?.owner_id && parsed.data.subscription_plan) {
      await admin
        .from('subscriptions')
        .upsert(
          {
            user_id: data.owner_id,
            plan_tier: parsed.data.subscription_plan,
            status: 'active',
            max_restaurants: parsed.data.max_branches ?? (parsed.data.subscription_plan === 'ultimate' ? 3 : 1),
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

    // Resolve or create Supabase Auth owner user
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
        // Look up existing user by email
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

    // Activate subscription for invoice/bank-transfer client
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
