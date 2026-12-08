import type { KitchenStage } from '@/types/database';

export const KITCHEN_STAGE_META: Record<
  KitchenStage,
  { label: string; stepIndex: number; badgeClass: string; dotClass: string }
> = {
  received: {
    label: 'Order Received',
    stepIndex: 1,
    badgeClass: 'bg-stone-200 text-stone-800 border border-stone-300',
    dotClass: 'bg-stone-500',
  },
  preparing: {
    label: 'Cooking in Kitchen',
    stepIndex: 2,
    badgeClass: 'bg-[#F59E0B]/20 text-[#92400E] border border-[#F59E0B]/50',
    dotClass: 'bg-[#F59E0B]',
  },
  ready: {
    label: 'Order Ready!',
    stepIndex: 3,
    badgeClass: 'bg-emerald-600 text-white border border-emerald-700',
    dotClass: 'bg-white',
  },
  picked_up: {
    label: 'Served / Picked Up',
    stepIndex: 3,
    badgeClass: 'bg-[#18181B] text-[#FDE68A] border border-[#18181B]',
    dotClass: 'bg-[#FDE68A]',
  },
};

export function computeElapsedMinutes(isoDate: string): number {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / 60000));
}

export function formatElapsedBadge(isoDate: string): string {
  const mins = computeElapsedMinutes(isoDate);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export const SAMPLE_POS_STARTER_MENU = [
  {
    category: 'Starters',
    name: 'Bruschetta al Pomodoro',
    description: 'Toasted sourdough topped with vine tomatoes, fresh basil, and extra-virgin olive oil.',
    price: 9.5,
    ingredients: 'sourdough wheat, tomato, basil, garlic, olive oil',
    allergens: ['gluten'],
    dietary_tags: ['vegan', 'no-pork', 'halal'],
    upsell_hint: 'Pair with Sparkling Citrus Spritz (+$5)',
    image_url: '/images/showcase/restaurant.jpg',
    is_available: true,
    sort_order: 1,
  },
  {
    category: 'Starters',
    name: 'Creamy Burrata & Pesto',
    description: 'Fresh Pugliese burrata with pine nut basil pesto and roasted cherry tomatoes.',
    price: 13.0,
    ingredients: 'burrata dairy, basil, pine nuts, cherry tomatoes, olive oil',
    allergens: ['dairy', 'tree nuts'],
    dietary_tags: ['vegetarian', 'gluten-free', 'no-pork'],
    upsell_hint: 'Suggest Warm Rosemary Focaccia (+$4.50)',
    image_url: '/images/showcase/restaurant.jpg',
    is_available: true,
    sort_order: 2,
  },
  {
    category: 'Mains',
    name: 'Truffle Tagliatelle',
    description: 'Hand-rolled egg ribbon pasta tossed in black truffle butter and aged Parmigiano.',
    price: 21.0,
    ingredients: 'wheat flour, eggs, black truffle, butter dairy, parmigiano',
    allergens: ['gluten', 'dairy', 'eggs'],
    dietary_tags: ['vegetarian', 'no-pork'],
    upsell_hint: 'Customers often add Espresso Tiramisu (+$9.50) after truffle pasta',
    image_url: '/images/hero-seafood-pasta.jpg',
    is_available: true,
    sort_order: 3,
  },
  {
    category: 'Mains',
    name: 'Mediterranean Grilled Sea Bass',
    description: 'Line-caught sea bass fillet with lemon herb potatoes, olives, and charred greens.',
    price: 26.0,
    ingredients: 'sea bass fish, baby potatoes, olive oil, lemon, olives, herbs',
    allergens: ['fish'],
    dietary_tags: ['gluten-free', 'halal', 'no-pork'],
    upsell_hint: 'Pair with Fresh Mint Lemonade (+$5.50)',
    image_url: '/images/hero-seafood-pasta.jpg',
    is_available: true,
    sort_order: 4,
  },
  {
    category: 'Drinks',
    name: 'Fresh Mint Lemonade',
    description: 'Hand-pressed Sicilian lemon juice shaken over crushed ice with garden mint.',
    price: 5.5,
    ingredients: 'lemon juice, cane sugar, mint leaves, sparkling water',
    allergens: [],
    dietary_tags: ['vegan', 'gluten-free', 'halal', 'no-pork'],
    upsell_hint: '',
    image_url: '/images/hero-cover.jpg',
    is_available: true,
    sort_order: 5,
  },
  {
    category: 'Drinks',
    name: 'Single-Origin Flat White',
    description: 'Double ristretto pulled over velvety microfoam (dairy or oat milk).',
    price: 4.8,
    ingredients: 'arabica espresso, milk or oat milk',
    allergens: ['dairy'],
    dietary_tags: ['vegetarian', 'halal', 'no-pork'],
    upsell_hint: 'Offer Cardamom Brioche Knot (+$5) alongside coffee',
    image_url: '/images/hero-cover.jpg',
    is_available: true,
    sort_order: 6,
  },
  {
    category: 'Desserts',
    name: 'Classic Espresso Tiramisu',
    description: 'Whipped mascarpone cream layered over espresso-soaked ladyfingers and cocoa.',
    price: 9.5,
    ingredients: 'mascarpone dairy, eggs, espresso, wheat ladyfingers, cocoa',
    allergens: ['dairy', 'eggs', 'gluten'],
    dietary_tags: ['vegetarian', 'no-pork'],
    upsell_hint: 'Suggest Single-Origin Flat White (+$4.80)',
    image_url: '/images/showcase/restaurant.jpg',
    is_available: true,
    sort_order: 7,
  },
  {
    category: 'Desserts',
    name: 'Pistachio Panna Cotta',
    description: 'Silky vanilla bean cream topped with roasted Sicilian pistachios and berry compote.',
    price: 9.0,
    ingredients: 'cream dairy, vanilla bean, pistachio nuts, mixed berries',
    allergens: ['dairy', 'tree nuts'],
    dietary_tags: ['gluten-free', 'no-pork'],
    upsell_hint: '',
    image_url: '/images/showcase/restaurant.jpg',
    is_available: true,
    sort_order: 8,
  },
] as const;
