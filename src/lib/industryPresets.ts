export type BusinessCategory = 'restaurant' | 'cafe';

export interface PresetWheelPrize {
  label: string;
  color: string;
  probability_weight: number;
}

export interface PresetCatalogItem {
  category: string;
  name: string;
  description: string;
  price: number;
  ingredients: string;
  dietary_tags?: string[];
}

export interface IndustryPreset {
  id: BusinessCategory;
  label: string;
  shortDesc: string;
  samplePlaceholder: string;
  slugHint: string;
  welcomeOfferText: string;
  qrLocationLabel: string;
  qrStationWord: string;
  catalogLabel: string;
  conciergeTitle: string;
  conciergeRoleDescription: string;
  conciergeSystemPromptHint: string;
  conciergeGreeting: (businessName: string) => string;
  conciergeSuggestedQuestions: string[];
  wheelPrizes: PresetWheelPrize[];
  catalogItems: PresetCatalogItem[];
}

export const BUSINESS_CATEGORIES: BusinessCategory[] = ['restaurant', 'cafe'];

export const INDUSTRY_PRESETS: Record<BusinessCategory, IndustryPreset> = {
  restaurant: {
    id: 'restaurant',
    label: 'Restaurant & Bistro',
    shortDesc: '24/7 table reservations, floor plan seating, QR digital menus, and VIP spin perks.',
    samplePlaceholder: 'Trattoria Maestrale',
    slugHint: 'trattoria-maestrale',
    welcomeOfferText: 'Spin the wheel for a complimentary fresh drink or dessert!',
    qrLocationLabel: 'Table QR',
    qrStationWord: 'Table',
    catalogLabel: 'Digital Menu',
    conciergeTitle: 'AI Menu Server',
    conciergeRoleDescription: 'warm, knowledgeable restaurant host & menu guide',
    conciergeSystemPromptHint:
      'Focus on dishes, ingredients, strict dietary/allergen safety warnings, and fresh drinks, specialty coffee & dessert pairings.',
    conciergeGreeting: (name) =>
      `Hi there! I'm your AI menu server at ${name}. Ask me about ingredients, allergens, dietary options, or fresh pairings!`,
    conciergeSuggestedQuestions: [
      'What is gluten-free & safe for celiac?',
      'Show me your vegetarian signature mains',
      'Which dessert pairs best with specialty coffee?',
      'Any plates without nuts or dairy?',
    ],
    wheelPrizes: [
      { label: 'Complimentary Fresh Drink', color: '#EA580C', probability_weight: 35 },
      { label: 'Free Dessert', color: '#F59E0B', probability_weight: 25 },
      { label: 'Free Specialty Coffee', color: '#D97706', probability_weight: 20 },
      { label: '15% Off Next Visit', color: '#18181B', probability_weight: 15 },
      { label: 'Free Garlic Bruschetta', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Starters',
        name: 'Bruschetta al Pomodoro',
        description: 'Toasted sourdough topped with vine tomatoes, fresh basil, garlic, and extra-virgin olive oil.',
        price: 12,
        ingredients: 'sourdough wheat bread, tomatoes, basil, garlic, olive oil',
        dietary_tags: ['vegan'],
      },
      {
        category: 'Mains',
        name: 'Seafood Spaghetti (Frutti di Mare)',
        description: 'Fresh mussels, prawns, and calamari simmered in roasted garlic herb tomato sauce.',
        price: 24,
        ingredients: 'durum wheat pasta, mussels, prawns, calamari, garlic, tomato, olive oil',
      },
      {
        category: 'Desserts',
        name: 'Classic Espresso Tiramisu',
        description: 'Velvety mascarpone cream layered over espresso-soaked ladyfingers dusted with cocoa.',
        price: 10,
        ingredients: 'mascarpone dairy, eggs, espresso, ladyfingers, cocoa',
        dietary_tags: ['vegetarian'],
      },
    ],
  },

  cafe: {
    id: 'cafe',
    label: 'Café & Bakery',
    shortDesc: 'Counter & table QRs for coffee regulars, terrace bookings, and pastry perks.',
    samplePlaceholder: 'Roast & Crumb Bakery',
    slugHint: 'roast-and-crumb',
    welcomeOfferText: 'Spin to win a free specialty coffee or fresh dessert!',
    qrLocationLabel: 'Table & Counter QR',
    qrStationWord: 'Table',
    catalogLabel: 'Café Menu',
    conciergeTitle: 'AI Barista & Host',
    conciergeRoleDescription: 'friendly specialty barista and café pastry guide',
    conciergeSystemPromptHint:
      'Highlight single-origin roasts, oat/almond milk swaps, pastry freshness, brunch plates, and allergen-safe baked goods.',
    conciergeGreeting: (name) =>
      `Welcome to ${name}! Ask me about milk alternatives, roast notes, vegan pastries, or brunch pairings!`,
    conciergeSuggestedQuestions: [
      'Which pastries are vegan or dairy-free?',
      'What goes best with an Oat Flat White?',
      'Do you have gluten-free breakfast options?',
      'What seasonal cold drinks are available today?',
    ],
    wheelPrizes: [
      { label: 'Free Specialty Coffee', color: '#EA580C', probability_weight: 35 },
      { label: 'Free Dessert', color: '#F59E0B', probability_weight: 25 },
      { label: 'Complimentary Fresh Drink', color: '#D97706', probability_weight: 20 },
      { label: '15% Off Next Visit', color: '#18181B', probability_weight: 15 },
      { label: 'Free Warm Croissant', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Espresso Bar',
        name: 'Single-Origin Flat White',
        description: 'Velvety microfoam over double ristretto with caramel & cocoa notes.',
        price: 5,
        ingredients: 'arabica espresso, steamed milk or oat milk',
      },
      {
        category: 'Bakery',
        name: 'Cardamom Sugar Knot',
        description: 'Hand-twisted Swedish brioche baked fresh every morning with crushed cardamom.',
        price: 6,
        ingredients: 'wheat flour, butter dairy, cardamom, pearl sugar',
        dietary_tags: ['vegetarian'],
      },
      {
        category: 'Brunch',
        name: 'Avocado & Poached Egg Sourdough',
        description: 'Whipped feta, chili flakes, lemon zest, and toasted sourdough.',
        price: 14,
        ingredients: 'sourdough wheat, avocado, egg, feta dairy, chili',
        dietary_tags: ['vegetarian'],
      },
    ],
  },
};

export function normalizeBusinessCategory(raw?: string | null): BusinessCategory {
  if (!raw) return 'restaurant';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'cafe' || normalized === 'bakery' || normalized === 'coffee') {
    return 'cafe';
  }
  return 'restaurant';
}

export function getIndustryPreset(raw?: string | null): IndustryPreset {
  return INDUSTRY_PRESETS[normalizeBusinessCategory(raw)];
}
