import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';

const scanSchema = z.object({
  restaurantSlug: z.string().min(1).max(120),
  tableNumber: z.string().max(40).optional().nullable(),
  referralCode: z.string().max(40).optional().nullable(),
}).strict();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = scanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid scan payload' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id')
      .eq('slug', parsed.data.restaurantSlug.trim())
      .maybeSingle();

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const { error } = await supabase.from('qr_scans').insert({
      restaurant_id: restaurant.id,
      table_number: parsed.data.tableNumber?.trim() || null,
      referral_code: parsed.data.referralCode?.trim().toUpperCase() || null,
    });

    if (error) {
      return NextResponse.json({ error: 'Failed to record QR scan' }, { status: 500 });
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}
