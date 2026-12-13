import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateMenuAssistantReply } from '@/lib/gemini';
import { sanitizeText } from '@/lib/sanitize';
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
      }).strict()
    )
    .max(20)
    .optional()
    .default([]),
}).strict();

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
    const cleanMessage = sanitizeText(message, 1000);
    if (!cleanMessage) {
      return NextResponse.json({ error: 'Please enter a valid message' }, { status: 400 });
    }
    const cleanHistory = history.map((h) => ({
      role: h.role,
      message: sanitizeText(h.message, 2000),
    }));
    const supabase = createAdminClient();

    // 1. Resolve restaurant with explicit safe columns (never exposing staff_pin or owner contact)
    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id, name, slug, currency, business_category')
      .eq('slug', restaurantSlug.trim())
      .maybeSingle<{
        id: string;
        name: string;
        slug: string;
        currency: string;
        business_category?: string | null;
      }>();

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
      .select(
        'id, restaurant_id, category, name, description, price, ingredients, allergens, dietary_tags, is_available, image_url'
      )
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
      history: cleanHistory,
      userMessage: cleanMessage,
    });

    // 5. Persist conversation turn to chat_logs
    const normalizedSessionId = sessionId || null;
    await supabase.from('chat_logs').insert([
      {
        restaurant_id: restaurant.id,
        customer_id: customerId,
        session_id: normalizedSessionId,
        role: 'user',
        message: cleanMessage,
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
