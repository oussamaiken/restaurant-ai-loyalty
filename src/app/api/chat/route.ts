import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateMenuAssistantReply } from '@/lib/gemini';
import type { MenuItem } from '@/types/database';

const chatRequestSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  message: z.string().trim().min(1, 'Please enter a message').max(1000),
  customerToken: z.string().trim().max(120).optional().nullable(),
  sessionId: z.string().trim().max(120).optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        message: z.string().min(1).max(2000),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = chatRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid chat request' },
        { status: 400 }
      );
    }

    const { restaurantSlug, message, customerToken, sessionId, history } = parsed.data;
    const supabase = createAdminClient();

    // 1. Resolve restaurant (safe select('*') in case business_category migration hasn't run yet)
    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('*')
      .eq('slug', restaurantSlug.trim())
      .maybeSingle();

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    // 2. Resolve optional customer_id from pass token
    let customerId: string | null = null;
    if (customerToken) {
      const { data: customer } = await supabase
        .from('customers')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('access_token', customerToken)
        .maybeSingle();
      if (customer) {
        customerId = customer.id;
      }
    }

    // 3. Load structured, available menu items from PostgreSQL
    const { data: menuItems, error: menuError } = await supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .eq('is_available', true)
      .order('category', { ascending: true })
      .order('name', { ascending: true });

    if (menuError) {
      console.error('[API /chat] Failed to load menu_items:', menuError);
      return NextResponse.json({ error: 'Unable to load restaurant menu' }, { status: 500 });
    }

    // 4. Generate strictly grounded AI server response
    const reply = await generateMenuAssistantReply({
      restaurantName: restaurant.name,
      menuItems: (menuItems as MenuItem[]) ?? [],
      currency: restaurant.currency || 'USD',
      businessCategory:
        (restaurant as { business_category?: string | null }).business_category ?? 'restaurant',
      history,
      userMessage: message,
    });

    // 5. Persist conversation turn to chat_logs
    const normalizedSessionId = sessionId || null;
    await supabase.from('chat_logs').insert([
      {
        restaurant_id: restaurant.id,
        customer_id: customerId,
        session_id: normalizedSessionId,
        role: 'user',
        message,
      },
      {
        restaurant_id: restaurant.id,
        customer_id: customerId,
        session_id: normalizedSessionId,
        role: 'assistant',
        message: reply,
      },
    ]);

    return NextResponse.json({
      reply,
      restaurantName: restaurant.name,
    });
  } catch (err) {
    console.error('[API /chat] Error:', err);
    return NextResponse.json(
      { error: 'The AI Menu Assistant is temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
