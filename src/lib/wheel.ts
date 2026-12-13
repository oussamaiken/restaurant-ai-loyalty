import 'server-only';

import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, WheelPrize } from '@/types/database';

export const DEFAULT_WHEEL_PRIZES = [
  { label: 'Complimentary Fresh Drink', color: '#EA580C', probability_weight: 35, sort_order: 0 },
  { label: 'Free Specialty Coffee', color: '#F59E0B', probability_weight: 25, sort_order: 1 },
  { label: '15% Off Next Visit', color: '#18181B', probability_weight: 20, sort_order: 2 },
  { label: 'Free Dessert', color: '#D97706', probability_weight: 20, sort_order: 3 },
] as const;

/**
 * Ensures a restaurant has wheel prizes seeded if none exist yet.
 */
export async function ensureDefaultWheelPrizes(
  supabase: SupabaseClient<Database>,
  restaurantId: string
): Promise<WheelPrize[]> {
  const { data: existing } = await supabase
    .from('wheel_prizes')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (existing && existing.length > 0) {
    return existing as WheelPrize[];
  }

  const rows = DEFAULT_WHEEL_PRIZES.map((p) => ({
    restaurant_id: restaurantId,
    label: p.label,
    color: p.color,
    probability_weight: p.probability_weight,
    is_active: true,
    sort_order: p.sort_order,
  }));

  const { data: inserted } = await supabase.from('wheel_prizes').insert(rows).select('*');
  return (inserted as WheelPrize[]) ?? [];
}

/**
 * Picks a winning prize using cryptographically secure weighted random selection.
 */
export function pickWeightedRandomPrize(prizes: WheelPrize[]): {
  winningPrize: WheelPrize;
  winningPrizeIndex: number;
} {
  if (prizes.length === 0) {
    throw new Error('No active wheel prizes available');
  }

  const totalWeight = prizes.reduce((sum, p) => sum + Math.max(1, p.probability_weight), 0);
  const roll = crypto.randomInt(0, totalWeight);

  let cumulative = 0;
  for (let i = 0; i < prizes.length; i++) {
    cumulative += Math.max(1, prizes[i].probability_weight);
    if (roll < cumulative) {
      return { winningPrize: prizes[i], winningPrizeIndex: i };
    }
  }

  return { winningPrize: prizes[0], winningPrizeIndex: 0 };
}
