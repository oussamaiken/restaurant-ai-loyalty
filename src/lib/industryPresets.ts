export type BusinessCategory =
  | 'restaurant'
  | 'cafe'
  | 'barber'
  | 'salon'
  | 'clothing'
  | 'grocery'
  | 'gym'
  | 'other';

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

export const BUSINESS_CATEGORIES: BusinessCategory[] = [
  'restaurant',
  'cafe',
  'barber',
  'salon',
  'clothing',
  'grocery',
  'gym',
  'other',
];

export const INDUSTRY_PRESETS: Record<BusinessCategory, IndustryPreset> = {
  restaurant: {
    id: 'restaurant',
    label: 'Restaurant & Bistro',
    shortDesc: 'Table QR menus, allergen Q&A, spin desserts & Google reviews.',
    samplePlaceholder: 'Trattoria Maestrale',
    slugHint: 'trattoria-maestrale',
    welcomeOfferText: 'Spin the wheel for a complimentary starter or dessert!',
    qrLocationLabel: 'Table QR',
    qrStationWord: 'Table',
    catalogLabel: 'Digital Menu',
    conciergeTitle: 'AI Menu Server',
    conciergeRoleDescription: 'warm, knowledgeable restaurant server & sommelier',
    conciergeSystemPromptHint:
      'Focus on dishes, ingredients, strict dietary/allergen safety warnings, and starter/drink pairings.',
    conciergeGreeting: (name) =>
      `Hi there! I'm your AI menu server at ${name}. Ask me about ingredients, allergens, dietary options, or drink pairings!`,
    conciergeSuggestedQuestions: [
      'What is gluten-free & safe for celiac?',
      'Show me your vegetarian signature mains',
      'Which dish pairs best with sparkling wine?',
      'Any plates without nuts or dairy?',
    ],
    wheelPrizes: [
      { label: 'Free Garlic Bread', color: '#EA580C', probability_weight: 35 },
      { label: 'Free Soft Drink', color: '#F59E0B', probability_weight: 30 },
      { label: '15% Off Next Visit', color: '#18181B', probability_weight: 20 },
      { label: 'Free Homemade Tiramisu', color: '#FB923C', probability_weight: 10 },
      { label: 'Chef Mystery Tasting', color: '#D97706', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Starters',
        name: 'Bruschetta al Pomodoro',
        description: 'Toasted sourdough topped with vine tomatoes, fresh basil, garlic, and olive oil.',
        price: 12,
        ingredients: 'sourdough wheat bread, tomatoes, basil, garlic, olive oil',
        dietary_tags: ['vegan'],
      },
      {
        category: 'Mains',
        name: 'Seafood Spaghetti (Frutti di Mare)',
        description: 'Fresh mussels, prawns, and calamari simmered in white wine garlic tomato sauce.',
        price: 24,
        ingredients: 'durum wheat pasta, mussels, prawns, calamari, garlic, tomato',
      },
      {
        category: 'Desserts',
        name: 'Classic Espresso Tiramisu',
        description: 'Mascarpone cream layered over espresso-soaked ladyfingers dusted with cocoa.',
        price: 10,
        ingredients: 'mascarpone dairy, eggs, espresso, ladyfingers, cocoa',
        dietary_tags: ['vegetarian'],
      },
    ],
  },

  cafe: {
    id: 'cafe',
    label: 'Café & Bakery',
    shortDesc: 'Counter & table QRs for morning coffee regulars and pastry perks.',
    samplePlaceholder: 'Roast & Crumb Bakery',
    slugHint: 'roast-and-crumb',
    welcomeOfferText: 'Spin to win a free espresso upgrade or fresh pastry!',
    qrLocationLabel: 'Counter & Table QR',
    qrStationWord: 'Table',
    catalogLabel: 'Café Menu',
    conciergeTitle: 'AI Barista Concierge',
    conciergeRoleDescription: 'friendly specialty barista and pastry guide',
    conciergeSystemPromptHint:
      'Highlight single-origin roasts, oat/almond milk swaps, pastry freshness, and allergen-safe baked goods.',
    conciergeGreeting: (name) =>
      `Welcome to ${name}! Ask me about milk alternatives, roast notes, vegan pastries, or morning pairings!`,
    conciergeSuggestedQuestions: [
      'Which pastries are vegan or dairy-free?',
      'What goes best with an Oat Flat White?',
      'Do you have gluten-free breakfast options?',
      'What seasonal drinks are available today?',
    ],
    wheelPrizes: [
      { label: 'Free Oat Milk Upgrade', color: '#F59E0B', probability_weight: 35 },
      { label: 'Free Double Espresso', color: '#18181B', probability_weight: 25 },
      { label: 'Free Warm Croissant', color: '#EA580C', probability_weight: 20 },
      { label: '20% Off Morning Order', color: '#D97706', probability_weight: 15 },
      { label: 'Free Bag of Beans (250g)', color: '#FB923C', probability_weight: 5 },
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

  barber: {
    id: 'barber',
    label: 'Barbershop & Grooming',
    shortDesc: 'Chair & mirror QRs to boost 3-week rebookings and beard upgrades.',
    samplePlaceholder: 'Maison Trim & Co.',
    slugHint: 'maison-trim',
    welcomeOfferText: 'Spin the wheel for a free hot towel upgrade or beard perk!',
    qrLocationLabel: 'Chair / Mirror QR',
    qrStationWord: 'Chair',
    catalogLabel: 'Services & Cuts',
    conciergeTitle: 'AI Grooming & Booking Advisor',
    conciergeRoleDescription: 'sharp, welcoming barbershop host & grooming specialist',
    conciergeSystemPromptHint:
      'Focus on haircut styles, beard sculpting, styling products, skin sensitivities, and add-on grooming upgrades.',
    conciergeGreeting: (name) =>
      `Hey! Welcome to ${name}. Ask me about our cuts, beard treatments, hair clay recommendations, or maintenance tips!`,
    conciergeSuggestedQuestions: [
      'Which haircut includes a beard sculpt?',
      'What styling clay gives a matte natural hold?',
      'Which treatment helps dry skin & coarse beards?',
      'How long does the Signature Skin Fade take?',
    ],
    wheelPrizes: [
      { label: 'Free Hot Towel Shave Add-On', color: '#EA580C', probability_weight: 30 },
      { label: 'Free Beard Trim', color: '#18181B', probability_weight: 25 },
      { label: '20% Off Next Cut', color: '#F59E0B', probability_weight: 25 },
      { label: 'Free Styling Clay Sample', color: '#D97706', probability_weight: 15 },
      { label: 'VIP Express Touch-Up', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Haircuts',
        name: 'Signature Skin Fade & Style',
        description: 'Precision clipper & scissor cut finished with straight-razor neck shave.',
        price: 38,
        ingredients: 'precision fade, razor neck line, wash & style',
      },
      {
        category: 'Beard Care',
        name: 'Beard Sculpt & Hot Towel',
        description: 'Eucalyptus steam towel, crisp line-up, and cedarwood conditioning oil.',
        price: 26,
        ingredients: 'steam towel, razor line-up, cedarwood beard oil',
      },
      {
        category: 'Grooming Shelf',
        name: 'Matte Texture Styling Clay',
        description: 'Strong-hold, zero-shine kaolin clay formulated without parabens.',
        price: 24,
        ingredients: 'kaolin clay, beeswax, essential oils',
      },
    ],
  },

  salon: {
    id: 'salon',
    label: 'Beauty Salon & Spa',
    shortDesc: 'Mirror & suite QRs for glowing reviews, scalp rituals & repeat bookings.',
    samplePlaceholder: 'Velvet Glow Studio',
    slugHint: 'velvet-glow',
    welcomeOfferText: 'Spin to unlock a complimentary gloss mask or spa upgrade!',
    qrLocationLabel: 'Chair / Mirror QR',
    qrStationWord: 'Suite',
    catalogLabel: 'Treatments & Services',
    conciergeTitle: 'AI Beauty & Spa Specialist',
    conciergeRoleDescription: 'warm, attentive beauty salon and skincare concierge',
    conciergeSystemPromptHint:
      'Highlight hair color/care rituals, facials, sensitive-skin ingredients, fragrance-free formulas, and treatment pairings.',
    conciergeGreeting: (name) =>
      `Welcome to ${name}! Ask me about treatments, sensitive-skin formulas, aftercare tips, or service add-ons!`,
    conciergeSuggestedQuestions: [
      'Which facial is best for sensitive skin?',
      'What add-on pairs well with a blowout?',
      'Are your hair masks sulfate- and paraben-free?',
      'Which treatment hydrates color-treated hair?',
    ],
    wheelPrizes: [
      { label: 'Free Express Gloss Mask', color: '#EA580C', probability_weight: 30 },
      { label: 'Free Brow Tint Upgrade', color: '#F59E0B', probability_weight: 25 },
      { label: '20% Off Next Treatment', color: '#18181B', probability_weight: 25 },
      { label: 'Free Herbal Scalp Massage', color: '#FB923C', probability_weight: 15 },
      { label: 'VIP Spa Gift Bag', color: '#D97706', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Hair & Color',
        name: 'Signature Gloss & Blowout',
        description: 'Shine-boosting ammonia-free gloss glaze followed by bouncy signature blowout.',
        price: 65,
        ingredients: 'ammonia-free glaze, keratin serum, thermal protectant',
      },
      {
        category: 'Skincare',
        name: 'Hydra-Barrier Calm Facial',
        description: 'Gentle ceramide and hyaluronic infusion tailored for sensitive skin.',
        price: 85,
        ingredients: 'hyaluronic acid, ceramides, fragrance-free botanicals',
        dietary_tags: ['sensitive-skin'],
      },
      {
        category: 'Aftercare',
        name: 'Silk Repair Hair Oil (50ml)',
        description: 'Cold-pressed argan & camellia oil for weightless frizz control.',
        price: 34,
        ingredients: 'argan oil, camellia seed oil, vitamin E',
      },
    ],
  },

  clothing: {
    id: 'clothing',
    label: 'Clothing & Retail Store',
    shortDesc: 'Checkout & fitting room QRs to turn browsers into VIP shoppers.',
    samplePlaceholder: 'Veloce Concept Store',
    slugHint: 'veloce-store',
    welcomeOfferText: 'Spin the wheel for instant outfit savings or a free VIP tote!',
    qrLocationLabel: 'Checkout & Fitting Room QR',
    qrStationWord: 'Zone',
    catalogLabel: 'Featured Collection',
    conciergeTitle: 'AI Style & Sizing Assistant',
    conciergeRoleDescription: 'helpful boutique stylist and inventory guide',
    conciergeSystemPromptHint:
      'Focus on fabric materials, fit/sizing guidance, outfit styling pairings, care instructions, and in-store stock.',
    conciergeGreeting: (name) =>
      `Hey! Welcome to ${name}. Ask me about outfit pairings, fabric details, fit advice, or today's featured pieces!`,
    conciergeSuggestedQuestions: [
      'What pieces pair well with the relaxed linen jacket?',
      'Which items are 100% organic cotton?',
      'Do your heavyweight tees run true to size?',
      'Show me gift ideas under $50',
    ],
    wheelPrizes: [
      { label: '15% Off Next Outfit', color: '#EA580C', probability_weight: 35 },
      { label: 'Free VIP Canvas Tote', color: '#18181B', probability_weight: 25 },
      { label: '$10 Off $60+ Basket', color: '#F59E0B', probability_weight: 20 },
      { label: 'Free Express Hemming', color: '#D97706', probability_weight: 15 },
      { label: '25% Off VIP Pass', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Outerwear',
        name: 'Relaxed Linen Chore Jacket',
        description: 'Breathable stone-washed European linen overshirt with corozo buttons.',
        price: 118,
        ingredients: '100% linen, corozo nut buttons, relaxed boxy fit',
      },
      {
        category: 'Essentials',
        name: 'Heavyweight Boxy Tee (280gsm)',
        description: 'Combed organic cotton jersey pre-shrunk with ribbed crew collar.',
        price: 42,
        ingredients: '100% organic cotton, true to size',
      },
      {
        category: 'Accessories',
        name: 'Signature VisitLoop Canvas Tote',
        description: 'Heavy-duck natural canvas tote with reinforced stitched straps.',
        price: 28,
        ingredients: '14oz organic cotton canvas',
      },
    ],
  },

  grocery: {
    id: 'grocery',
    label: 'Grocery & Mini-Market',
    shortDesc: 'Checkout & aisle QRs for weekly basket rewards and fresh deals.',
    samplePlaceholder: 'Harvest Corner Market',
    slugHint: 'harvest-market',
    welcomeOfferText: 'Spin for basket discounts, fresh bakery treats & VIP club perks!',
    qrLocationLabel: 'Checkout & Aisle QR',
    qrStationWord: 'Aisle',
    catalogLabel: 'Featured Deals & Pantry',
    conciergeTitle: 'AI Aisle & Deal Finder',
    conciergeRoleDescription: 'helpful neighborhood market grocer and recipe assistant',
    conciergeSystemPromptHint:
      'Help shoppers find weekly market deals, allergen-free pantry staples, organic produce, and quick meal bundles.',
    conciergeGreeting: (name) =>
      `Welcome to ${name}! Ask me about weekly deals, organic or allergen-free items, or quick dinner ingredients!`,
    conciergeSuggestedQuestions: [
      'What weekly fresh deals are on today?',
      'Which pantry snacks are nut-free and gluten-free?',
      'Suggest a quick 15-minute dinner bundle',
      'Do you carry local artisan sourdough or cheeses?',
    ],
    wheelPrizes: [
      { label: 'Free Fresh Pastry', color: '#F59E0B', probability_weight: 30 },
      { label: '$5 Off Next Basket', color: '#EA580C', probability_weight: 30 },
      { label: 'Free Cold-Pressed Juice', color: '#D97706', probability_weight: 20 },
      { label: '10% Off Organic Produce', color: '#18181B', probability_weight: 15 },
      { label: 'Free Canvas Grocery Bag', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Bakery',
        name: 'Country Sea-Salt Sourdough Loaf',
        description: 'Naturally leavened 24-hour fermented loaf baked fresh every morning.',
        price: 7,
        ingredients: 'stoneground wheat flour, water, sea salt',
        dietary_tags: ['vegan'],
      },
      {
        category: 'Produce Bundle',
        name: 'Local Organic Salad & Herb Box',
        description: 'Crisp seasonal baby greens, heirloom tomatoes, and fresh basil.',
        price: 11,
        ingredients: 'organic mixed greens, tomatoes, sweet basil',
        dietary_tags: ['vegan', 'gluten-free'],
      },
      {
        category: 'Pantry',
        name: 'Cold-Pressed Sicilian Olive Oil',
        description: 'Early-harvest unfiltered extra virgin olive oil for finishing.',
        price: 19,
        ingredients: '100% cold-pressed olives',
        dietary_tags: ['vegan', 'gluten-free'],
      },
    ],
  },

  gym: {
    id: 'gym',
    label: 'Gym & Fitness Studio',
    shortDesc: 'Front desk & bar QRs for shake perks, guest passes & retention.',
    samplePlaceholder: 'PulseForm Studio',
    slugHint: 'pulseform-studio',
    welcomeOfferText: 'Spin to win a free protein shake or VIP buddy pass!',
    qrLocationLabel: 'Front Desk & Studio QR',
    qrStationWord: 'Station',
    catalogLabel: 'Classes & Fuel Bar',
    conciergeTitle: 'AI Fitness & Fuel Concierge',
    conciergeRoleDescription: 'energetic fitness studio host and nutrition bar guide',
    conciergeSystemPromptHint:
      'Focus on studio classes, recovery perks, dairy-free/vegan protein shakes, macros, and guest pass offers.',
    conciergeGreeting: (name) =>
      `Hey athlete! Welcome to ${name}. Ask me about classes, recovery sessions, post-workout shakes, or guest passes!`,
    conciergeSuggestedQuestions: [
      'Which post-workout shakes are dairy-free?',
      'Which class is best for beginners today?',
      'What are the ingredients in your Green Recovery Smoothie?',
      'How do friend guest passes work?',
    ],
    wheelPrizes: [
      { label: 'Free Post-Workout Shake', color: '#EA580C', probability_weight: 30 },
      { label: 'Free Friend Day Pass', color: '#18181B', probability_weight: 25 },
      { label: '20% Off Studio Gear', color: '#F59E0B', probability_weight: 25 },
      { label: 'Free Recovery Sauna Pass', color: '#D97706', probability_weight: 15 },
      { label: '1 Free 1-on-1 PT Session', color: '#FB923C', probability_weight: 5 },
    ],
    catalogItems: [
      {
        category: 'Studio Passes',
        name: 'Signature HIIT & Mobility Drop-In',
        description: '50-minute coach-led strength, conditioning, and mobility session.',
        price: 28,
        ingredients: 'towel service, locker access, heart-rate tracking',
      },
      {
        category: 'Fuel Bar',
        name: 'Cacao Pea-Protein Smoothie',
        description: '30g plant protein blended with banana, almond butter, and raw cacao.',
        price: 9,
        ingredients: 'pea protein, banana, almond butter, cacao, oat milk',
        dietary_tags: ['vegan', 'dairy-free', 'gluten-free'],
      },
      {
        category: 'Recovery',
        name: 'Electrolyte Hydration Shot',
        description: 'Zero-sugar magnesium, potassium, and citrus recovery booster.',
        price: 5,
        ingredients: 'magnesium, sea salt, lemon, natural electrolytes',
        dietary_tags: ['vegan', 'gluten-free'],
      },
    ],
  },

  other: {
    id: 'other',
    label: 'Other Local Business',
    shortDesc: 'Custom counter & desk QRs tailored to any service or local shop.',
    samplePlaceholder: 'Avenue Local Studio',
    slugHint: 'avenue-studio',
    welcomeOfferText: 'Spin the wheel to unlock an instant welcome VIP reward!',
    qrLocationLabel: 'Counter & Desk QR',
    qrStationWord: 'Station',
    catalogLabel: 'Services & Catalog',
    conciergeTitle: 'AI Guest Concierge',
    conciergeRoleDescription: 'warm, knowledgeable local business concierge',
    conciergeSystemPromptHint:
      'Focus on featured services, packages, pricing clarity, gift add-ons, and customer care questions.',
    conciergeGreeting: (name) =>
      `Welcome to ${name}! Ask me about our featured services, pricing, bundles, or today's VIP offers!`,
    conciergeSuggestedQuestions: [
      'What are your most popular packages?',
      'Which option is best for a first-time visitor?',
      'Do you offer any bundles or starter kits?',
      'How do VIP referral rewards work?',
    ],
    wheelPrizes: [
      { label: 'Complimentary Drink', color: '#EA580C', probability_weight: 35 },
      { label: 'Free Express Add-On', color: '#F59E0B', probability_weight: 30 },
      { label: '15% Off Next Visit', color: '#18181B', probability_weight: 25 },
      { label: 'VIP Mystery Gift', color: '#FB923C', probability_weight: 10 },
    ],
    catalogItems: [
      {
        category: 'Featured',
        name: 'Signature Welcome Experience',
        description: 'Our most popular first-time visit service tailored to your preferences.',
        price: 35,
        ingredients: 'personal consultation, priority service, care notes',
      },
      {
        category: 'Add-Ons',
        name: 'Starter Care Kit',
        description: 'Take-home essentials curated by our team for longer-lasting results.',
        price: 20,
        ingredients: 'travel kit, care guide',
      },
      {
        category: 'VIP Perks',
        name: 'Bring-a-Friend Welcome Pass',
        description: 'Shareable VIP invite with 20% off for both you and a friend.',
        price: 0,
        ingredients: 'referral reward pass',
      },
    ],
  },
};

export function normalizeBusinessCategory(raw?: string | null): BusinessCategory {
  if (!raw) return 'restaurant';
  const normalized = raw.trim().toLowerCase() as BusinessCategory;
  if (normalized in INDUSTRY_PRESETS) {
    return normalized;
  }
  return 'restaurant';
}

export function getIndustryPreset(raw?: string | null): IndustryPreset {
  return INDUSTRY_PRESETS[normalizeBusinessCategory(raw)];
}
