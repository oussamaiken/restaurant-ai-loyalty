import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendNegativeFeedbackAlertToOwner } from '@/lib/notifications';
import type { Customer, Feedback, Restaurant } from '@/types/database';

const createFeedbackSchema = z
  .object({
    customerToken: z.string().min(10).optional().nullable(),
    restaurantSlug: z.string().min(1).max(120).optional().nullable(),
    guestName: z.string().trim().max(120).optional().default(''),
    guestEmail: z.string().trim().max(180).optional().default(''),
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional().default(''),
    autoRedirect: z.boolean().optional().default(false),
  })
  .refine((data) => Boolean(data.customerToken || data.restaurantSlug), {
    message: 'Missing customerToken or restaurantSlug',
  });

const googleClickSchema = z.object({
  customerToken: z.string().min(10),
  feedbackId: z.string().uuid(),
});

/**
 * Submit a 1-5 star rating.
 * - 4-5 stars: marks redirected_to_google=true, optionally awards +10 pts immediately, and returns googleReviewUrl.
 * - 1-3 stars: saves private feedback and emails the restaurant owner alert.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid feedback submission' },
        { status: 400 }
      );
    }

    const {
      customerToken,
      restaurantSlug,
      guestName,
      guestEmail,
      rating,
      comment,
      autoRedirect,
    } = parsed.data;
    const supabase = createAdminClient();

    let customer: Customer | null = null;
    let restaurant: Restaurant | null = null;

    if (customerToken) {
      const { data: foundCustomer } = await supabase
        .from('customers')
        .select('*')
        .eq('access_token', customerToken)
        .maybeSingle<Customer>();

      customer = foundCustomer ?? null;
      if (customer) {
        const { data: foundRestaurant } = await supabase
          .from('restaurants')
          .select('*')
          .eq('id', customer.restaurant_id)
          .maybeSingle<Restaurant>();
        restaurant = foundRestaurant ?? null;
      }
    }

    if (!restaurant && restaurantSlug) {
      const { data: foundRestaurant } = await supabase
        .from('restaurants')
        .select('*')
        .eq('slug', restaurantSlug.trim())
        .maybeSingle<Restaurant>();
      restaurant = foundRestaurant ?? null;
    }

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant or pass not found' }, { status: 404 });
    }

    const isPositive = rating >= 4;
    const shouldAwardBonus = Boolean(
      isPositive && autoRedirect && customer && restaurant.google_review_url
    );

    const { data: feedback, error: insertError } = await supabase
      .from('feedback')
      .insert({
        restaurant_id: restaurant.id,
        customer_id: customer?.id ?? null,
        guest_name: customer ? customer.full_name : guestName,
        guest_email: customer ? customer.email : guestEmail,
        rating,
        comment: isPositive ? '' : comment,
        redirected_to_google: isPositive,
        google_bonus_awarded: shouldAwardBonus,
      })
      .select('*')
      .single<Feedback>();

    if (insertError || !feedback) {
      return NextResponse.json({ error: 'Failed to save feedback' }, { status: 500 });
    }

    let updatedPoints = customer?.loyalty_points ?? 0;

    if (customer) {
      await supabase
        .from('customers')
        .update({ feedback_requested: true })
        .eq('id', customer.id);

      if (shouldAwardBonus) {
        const { data: awarded } = await supabase.rpc('award_customer_loyalty', {
          p_customer_id: customer.id,
          p_points: 10,
          p_visits: 0,
        });
        if (awarded) {
          updatedPoints = (awarded as Customer).loyalty_points;
        }
      }
    }

    if (!isPositive) {
      const ownerAlert = await sendNegativeFeedbackAlertToOwner({
        restaurant,
        customer,
        guestName,
        guestEmail,
        rating,
        comment,
      });
      return NextResponse.json(
        {
          feedback,
          action: 'private_feedback_saved',
          ownerAlertSent: ownerAlert.sent,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      {
        feedback,
        action: 'google_review',
        googleReviewUrl: restaurant.google_review_url || null,
        loyaltyPoints: updatedPoints,
        bonusAwarded: shouldAwardBonus,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}

/**
 * Awards +10 bonus loyalty points once when a 4-5 star customer clicks the Google Review link.
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = googleClickSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid Google review click payload' }, { status: 400 });
    }

    const { customerToken, feedbackId } = parsed.data;
    const supabase = createAdminClient();

    const { data: customer } = await supabase
      .from('customers')
      .select('*')
      .eq('access_token', customerToken)
      .maybeSingle<Customer>();

    if (!customer) {
      return NextResponse.json({ error: 'Customer pass not found' }, { status: 404 });
    }

    const { data: updatedFeedback } = await supabase
      .from('feedback')
      .update({
        redirected_to_google: true,
        google_bonus_awarded: true,
      })
      .eq('id', feedbackId)
      .eq('customer_id', customer.id)
      .gte('rating', 4)
      .eq('google_bonus_awarded', false)
      .select('*')
      .maybeSingle<Feedback>();

    if (!updatedFeedback) {
      return NextResponse.json({
        awarded: false,
        loyaltyPoints: customer.loyalty_points,
        message: 'Bonus points already claimed or feedback ineligible.',
      });
    }

    const { data: updatedCustomer, error: rpcError } = await supabase.rpc('award_customer_loyalty', {
      p_customer_id: customer.id,
      p_points: 10,
      p_visits: 0,
    });

    if (rpcError) {
      return NextResponse.json({ error: 'Failed to award bonus points' }, { status: 500 });
    }

    return NextResponse.json({
      awarded: true,
      pointsAdded: 10,
      loyaltyPoints: (updatedCustomer as Customer)?.loyalty_points ?? customer.loyalty_points + 10,
    });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}
