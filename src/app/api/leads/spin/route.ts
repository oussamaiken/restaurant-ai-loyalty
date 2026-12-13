import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import {
  generateAccessToken,
  generatePromoCode,
  generateReferralCode,
  generateWalletSerial,
  isValidMonthDay,
  normalizePhone,
} from '@/lib/promo';
import { ensureDefaultWheelPrizes, pickWeightedRandomPrize } from '@/lib/wheel';
import { sendWelcomeNotifications } from '@/lib/notifications';
import { sanitizeText } from '@/lib/sanitize';
import { optionalPhoneSchema } from '@/lib/validation';
import type { Customer, Restaurant, Reward } from '@/types/database';

const spinLeadSchema = z
  .object({
    restaurantSlug: z.string().min(1).max(120),
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    countryCode: z.string().trim().max(8).optional().default('+1'),
    phone: optionalPhoneSchema.optional().default(''),
    email: z.string().trim().email('Valid email address is required').max(180),
    birthMonth: z.coerce.number().int().min(1).max(12),
    birthDay: z.coerce.number().int().min(1).max(31),
    birthYear: z
      .union([z.coerce.number().int().min(1900).max(new Date().getFullYear()), z.literal(''), z.null()])
      .optional(),
    tableNumber: z.string().trim().max(40).optional().nullable(),
    referralCode: z.string().trim().max(40).optional().nullable(),
    ref: z.string().trim().max(40).optional().nullable(),
  })
  .strict()
  .refine((data) => isValidMonthDay(data.birthMonth, data.birthDay), {
    message: 'Invalid birth month/day combination',
    path: ['birthDay'],
  });

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json();
    const parsed = spinLeadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid form submission' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = createAdminClient();

    // 1. Resolve restaurant
    const { data: restaurant, error: restError } = await supabase
      .from('restaurants')
      .select(
        'id, name, slug, welcome_offer_text, gamification_enabled, logo_url, brand_primary_color, owner_email, sender_name, twilio_sender_number'
      )
      .eq('slug', input.restaurantSlug.trim())
      .maybeSingle<Restaurant>();

    if (restError || !restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const hasPhone = input.phone.replace(/\D/g, '').length > 0;
    const normalizedPhone = hasPhone ? normalizePhone(input.countryCode, input.phone) : null;
    const normalizedEmail = input.email.toLowerCase();

    if (normalizedPhone && normalizedPhone.length < 8) {
      return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 });
    }

    // 2. Anti-cheat: Check if customer already exists by phone (if provided) OR email
    const [phoneMatchResult, emailMatchResult] = await Promise.all([
      normalizedPhone
        ? supabase
            .from('customers')
            .select('*')
            .eq('restaurant_id', restaurant.id)
            .eq('phone', normalizedPhone)
            .maybeSingle<Customer>()
        : Promise.resolve({ data: null }),
      supabase
        .from('customers')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('email', normalizedEmail)
        .maybeSingle<Customer>(),
    ]);

    const existingCustomer = phoneMatchResult.data ?? emailMatchResult.data ?? null;

    if (existingCustomer) {
      await supabase
        .from('customers')
        .update({
          last_scan_at: new Date().toISOString(),
          ...(input.tableNumber ? { table_number: input.tableNumber } : {}),
        })
        .eq('id', existingCustomer.id);

      await supabase
        .from('rewards')
        .update({ status: 'expired' })
        .eq('customer_id', existingCustomer.id)
        .eq('status', 'active')
        .lte('expires_at', new Date().toISOString());

      const { data: rewards } = await supabase
        .from('rewards')
        .select('*')
        .eq('customer_id', existingCustomer.id)
        .order('created_at', { ascending: false });

      const rewardList = (rewards as Reward[]) ?? [];
      const activeReward = rewardList.find((r) => r.status === 'active') ?? null;
      const passUrl = `${env.appUrl()}/pass/${existingCustomer.access_token}`;

      return NextResponse.json({
        alreadyClaimed: true,
        customer: existingCustomer,
        activeReward,
        rewards: rewardList,
        passUrl,
      });
    }

    // 3. Resolve optional referral link
    const incomingRef = (input.referralCode || input.ref || '').trim().toUpperCase();
    let referredByCustomerId: string | null = null;
    if (incomingRef) {
      const { data: referrer } = await supabase
        .from('customers')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('referral_code', incomingRef)
        .maybeSingle();

      if (referrer) {
        referredByCustomerId = referrer.id;
      }
    }

    // 4. Select winning prize (weighted random on server if gamification is enabled)
    let winningPrize = null;
    let winningPrizeIndex = 0;
    let totalSlices = 0;

    if (restaurant.gamification_enabled) {
      const allPrizes = await ensureDefaultWheelPrizes(supabase, restaurant.id);
      const activePrizes = allPrizes.filter((p) => p.is_active);
      if (activePrizes.length > 0) {
        const picked = pickWeightedRandomPrize(activePrizes);
        winningPrize = picked.winningPrize;
        winningPrizeIndex = picked.winningPrizeIndex;
        totalSlices = activePrizes.length;
      }
    }

    // 5. Create new customer
    const parsedBirthYear =
      typeof input.birthYear === 'number' && Number.isFinite(input.birthYear) ? input.birthYear : null;
    const cleanFullName = sanitizeText(input.fullName, 120);
    const cleanTableNumber = sanitizeText(input.tableNumber, 40) || null;
    if (cleanFullName.length < 2) {
      return NextResponse.json({ error: 'Please enter a valid full name.' }, { status: 400 });
    }

    let createdCustomer: Customer | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const referralCode = generateReferralCode(cleanFullName);
      const accessToken = generateAccessToken();
      const walletPassSerial = generateWalletSerial();

      const { data, error } = await supabase
        .from('customers')
        .insert({
          restaurant_id: restaurant.id,
          full_name: cleanFullName,
          phone: normalizedPhone,
          email: normalizedEmail,
          birth_month: input.birthMonth,
          birth_day: input.birthDay,
          birth_year: parsedBirthYear,
          referral_code: referralCode,
          referred_by_customer_id: referredByCustomerId,
          access_token: accessToken,
          wallet_pass_serial: walletPassSerial,
          table_number: cleanTableNumber,
          last_scan_at: new Date().toISOString(),
        })
        .select('*')
        .single<Customer>();

      if (!error && data) {
        createdCustomer = data;
        break;
      }

      if (error?.code !== '23505') {
        console.error('[API /leads/spin] Customer insert error:', error);
        return NextResponse.json({ error: 'Unable to create customer profile.' }, { status: 500 });
      }
    }

    if (!createdCustomer) {
      return NextResponse.json({ error: 'Failed to create customer profile.' }, { status: 500 });
    }

    // 6. Create reward valid for 14 days
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const rewardDescription = winningPrize
      ? winningPrize.label
      : restaurant.welcome_offer_text || 'FREE Appetizer on your next visit!';
    const codePrefix = winningPrize ? 'WIN' : 'APP';

    let createdReward: Reward | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generatePromoCode(codePrefix);
      const { data, error } = await supabase
        .from('rewards')
        .insert({
          restaurant_id: restaurant.id,
          customer_id: createdCustomer.id,
          type: 'welcome',
          code,
          description: rewardDescription,
          status: 'active',
          reminder_sent: false,
          expires_at: expiresAt,
        })
        .select('*')
        .single<Reward>();

      if (!error && data) {
        createdReward = data;
        break;
      }

      if (error?.code !== '23505') {
        console.error('[API /leads/spin] Reward insert error:', error);
        return NextResponse.json({ error: 'Unable to create reward.' }, { status: 500 });
      }
    }

    if (!createdReward) {
      return NextResponse.json({ error: 'Failed to generate unique promo code.' }, { status: 500 });
    }

    // 7. Record scan linkage
    await supabase.from('qr_scans').insert({
      restaurant_id: restaurant.id,
      table_number: input.tableNumber || null,
      referral_code: incomingRef || null,
      customer_id: createdCustomer.id,
    });

    // 8. Dispatch Welcome Email / SMS with their specific won prize
    const passUrl = `${env.appUrl()}/pass/${createdCustomer.access_token}`;
    const notifications = await sendWelcomeNotifications({
      restaurant,
      customer: createdCustomer,
      reward: createdReward,
      passUrl,
    });

    return NextResponse.json(
      {
        alreadyClaimed: false,
        winningPrizeId: winningPrize?.id ?? null,
        winningPrizeIndex,
        totalSlices,
        prize: winningPrize,
        promoCode: createdReward.code,
        expiresAt: createdReward.expires_at,
        customer: createdCustomer,
        reward: createdReward,
        rewards: [createdReward],
        passUrl,
        notifications,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[API /leads/spin] Unexpected error:', err);
    return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
  }
}
