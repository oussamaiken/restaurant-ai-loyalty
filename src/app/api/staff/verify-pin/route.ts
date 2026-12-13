import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getStaffCookieName,
  signStaffSession,
  verifyPinHash,
  verifyStaffSession,
} from '@/lib/promo';
import {
  buildRateLimitKey,
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  rateLimitExceededResponse,
  recordFailedAttempt,
} from '@/lib/rateLimit';
import type { Restaurant, StaffMember } from '@/types/database';

const pinSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
}).strict();

const deletePinSessionQuerySchema = z
  .object({
    restaurantSlug: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  const restaurantSlug = request.nextUrl.searchParams.get('restaurantSlug')?.trim();
  if (!restaurantSlug) {
    return NextResponse.json({ error: 'Missing restaurantSlug' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, name, slug, brand_primary_color')
    .eq('slug', restaurantSlug)
    .maybeSingle();

  if (!restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const cookieToken = request.cookies.get(getStaffCookieName(restaurant.slug))?.value;
  const authenticated = verifyStaffSession(cookieToken, restaurant.id);

  return NextResponse.json({
    authenticated,
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      brand_primary_color: restaurant.brand_primary_color,
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = pinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid PIN format' },
        { status: 400 }
      );
    }

    const { restaurantSlug, pin } = parsed.data;
    const cleanSlug = restaurantSlug.trim().toLowerCase();
    const ip = getClientIp(request);
    const limitKeys = [
      buildRateLimitKey('staff_pin', ip, cleanSlug),
      buildRateLimitKey('staff_pin_ip', ip),
    ];

    const guard = checkRateLimit(limitKeys);
    if (!guard.allowed) {
      return rateLimitExceededResponse(guard.retryAfterSeconds);
    }

    const supabase = createAdminClient();
    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id, name, slug, staff_pin, brand_primary_color')
      .eq('slug', restaurantSlug.trim())
      .maybeSingle<Pick<Restaurant, 'id' | 'name' | 'slug' | 'staff_pin' | 'brand_primary_color'>>();

    if (!restaurant) {
      const nextState = recordFailedAttempt(limitKeys);
      if (nextState.locked) {
        return rateLimitExceededResponse(nextState.retryAfterSeconds);
      }
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    let pinMatched = verifyPinHash(pin, restaurant.staff_pin);

    if (!pinMatched) {
      const { data: staffRows } = await supabase
        .from('staff_members')
        .select('id, pin_code')
        .eq('restaurant_id', restaurant.id)
        .eq('is_active', true)
        .neq('pin_code', '')
        .returns<Pick<StaffMember, 'id' | 'pin_code'>[]>();

      if (staffRows && staffRows.length > 0) {
        pinMatched = staffRows.some((s) => Boolean(s.pin_code) && verifyPinHash(pin, s.pin_code!));
      }
    }

    if (!pinMatched) {
      const nextState = recordFailedAttempt(limitKeys);
      if (nextState.locked) {
        return rateLimitExceededResponse(nextState.retryAfterSeconds);
      }
      return NextResponse.json({ error: 'Incorrect 4-digit staff PIN' }, { status: 401 });
    }

    clearRateLimit(limitKeys);

    const sessionToken = signStaffSession(restaurant.id);
    const response = NextResponse.json({
      verified: true,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        brand_primary_color: restaurant.brand_primary_color,
      },
    });

    response.cookies.set(getStaffCookieName(restaurant.slug), sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 12 * 60 * 60,
    });

    return response;
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const parsedQuery = deletePinSessionQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json({ error: 'Invalid query parameter' }, { status: 400 });
  }
  const restaurantSlug = parsedQuery.data.restaurantSlug || '';
  const response = NextResponse.json({ ok: true });
  if (restaurantSlug) {
    response.cookies.delete(getStaffCookieName(restaurantSlug));
  }
  return response;
}
