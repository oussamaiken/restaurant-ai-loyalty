export type SubscriptionPlan = 'starter' | 'professional' | 'ultimate';

export type PlanFeature =
  // Starter
  | 'floor_plan'
  | 'bookings'
  | 'qr_menu'
  | 'guests'
  | 'review_booster'
  | 'basic_reports'
  // Professional
  | 'pos'
  | 'kds'
  | 'szamlazz_nav'
  | 'ntak_reports'
  | 'z_report_close'
  | 'no_show_deposits'
  // Ultimate
  | 'multi_branch'
  | 'payroll'
  | 'inventory_profit'
  | 'ai_concierge';

const STARTER_FEATURES: readonly PlanFeature[] = [
  'floor_plan',
  'bookings',
  'qr_menu',
  'guests',
  'review_booster',
  'basic_reports',
] as const;

const PROFESSIONAL_FEATURES: readonly PlanFeature[] = [
  ...STARTER_FEATURES,
  'pos',
  'kds',
  'szamlazz_nav',
  'ntak_reports',
  'z_report_close',
  'no_show_deposits',
] as const;

const ULTIMATE_FEATURES: readonly PlanFeature[] = [
  ...PROFESSIONAL_FEATURES,
  'multi_branch',
  'payroll',
  'inventory_profit',
  'ai_concierge',
] as const;

export const PLAN_FEATURES: Record<SubscriptionPlan, readonly PlanFeature[]> = {
  starter: STARTER_FEATURES,
  professional: PROFESSIONAL_FEATURES,
  ultimate: ULTIMATE_FEATURES,
};

export interface PlanMetadata {
  id: SubscriptionPlan;
  badge: 'STARTER' | 'PRO' | 'ULTIMATE';
  nameEn: string;
  nameHu: string;
  priceHuf: string;
  priceDisplayEn: string;
  priceDisplayHu: string;
  maxBranches: number;
  highlightsEn: string[];
  highlightsHu: string[];
}

export const PLAN_META: Record<SubscriptionPlan, PlanMetadata> = {
  starter: {
    id: 'starter',
    badge: 'STARTER',
    nameEn: 'Starter Package',
    nameHu: 'Starter csomag',
    priceHuf: '12 900',
    priceDisplayEn: '12 900 HUF / month + VAT',
    priceDisplayHu: '12 900 Ft / hó + ÁFA',
    maxBranches: 1,
    highlightsEn: [
      '1 Branch included (Main Branch)',
      '24/7 Table Reservations & Bilingual QR Menu',
      'Interactive 2D Floor Plan & Guest CRM',
    ],
    highlightsHu: [
      '1 üzlethelyiség (Fő üzlet)',
      '0–24 asztalfoglalás és kétnyelvű QR étlap',
      'Interaktív 2D asztaltérkép és Vendég CRM',
    ],
  },
  professional: {
    id: 'professional',
    badge: 'PRO',
    nameEn: 'Professional Package',
    nameHu: 'Professional csomag',
    priceHuf: '24 900',
    priceDisplayEn: '24 900 HUF / month + VAT',
    priceDisplayHu: '24 900 Ft / hó + ÁFA',
    maxBranches: 1,
    highlightsEn: [
      'Built-in Touch POS & Slide-Over Orders Drawer',
      'Live Kitchen Display (KDS) with red allergy guardrails',
      'Számlázz.hu / NAV Online E-Invoicing (5% / 27% / AAM)',
      'NTAK Hospitality Reporting & 1-Click End-of-Day Z-Report',
    ],
    highlightsHu: [
      'Beépített érintőképernyős POS és Rendelések fiók',
      'Élő konyhai kijelző (KDS) piros allergia-figyelmeztetéssel',
      'Számlázz.hu / NAV e-számlázás (5% / 27% / AAM)',
      'NTAK vendéglátói jelentés és 1-kattintásos Z-jelentés',
    ],
  },
  ultimate: {
    id: 'ultimate',
    badge: 'ULTIMATE',
    nameEn: 'Ultimate Package',
    nameHu: 'Ultimate csomag',
    priceHuf: '49 900',
    priceDisplayEn: '49 900 HUF / month + VAT',
    priceDisplayHu: '49 900 Ft / hó + ÁFA',
    maxBranches: 3,
    highlightsEn: [
      'Multi-Branch Management (up to 3 branches) & Chain Summary',
      'Staff Shifts, Schedules & Automated Monthly HUF Payroll',
      'Inventory & Recipe Food-Costing + True Net Profit & VAT Export',
      '24/7 AI Menu/Allergy Assistant & AI Review Manager',
    ],
    highlightsHu: [
      'Több üzlet kezelése (akár 3 üzlet) és Lánc-összesítő',
      'Személyzeti műszakok és automatizált havi HUF bérezés',
      'Készlet- és receptúra-költség + Nettó profit és könyvelői ÁFA export',
      '0–24 AI étlap-asszisztens és AI értékeléskezelő',
    ],
  },
};

export interface FeatureUpgradeInfo {
  labelEn: string;
  labelHu: string;
  descEn: string;
  descHu: string;
  requiredPlan: SubscriptionPlan;
}

export const FEATURE_META: Record<PlanFeature, FeatureUpgradeInfo> = {
  floor_plan: {
    labelEn: 'Interactive 2D Floor Plan',
    labelHu: 'Interaktív 2D asztaltérkép',
    descEn: 'Manage dining rooms, tables, and real-time seat occupancy.',
    descHu: 'Kezeld a termeket, asztalokat és az élő foglaltságot.',
    requiredPlan: 'starter',
  },
  bookings: {
    labelEn: 'Table Reservations',
    labelHu: 'Asztalfoglalás',
    descEn: 'Accept 24/7 commission-free bookings and walk-in waitlists.',
    descHu: 'Fogadj 0–24 jutalékmentes asztalfoglalásokat és várólistát.',
    requiredPlan: 'starter',
  },
  qr_menu: {
    labelEn: 'Bilingual QR Menu',
    labelHu: 'Kétnyelvű QR étlap',
    descEn: 'Publish digital menus in English and Hungarian.',
    descHu: 'Tedd közzé a digitális étlapot magyarul és angolul.',
    requiredPlan: 'starter',
  },
  guests: {
    labelEn: 'Guest CRM & VIP Lookup',
    labelHu: 'Vendég CRM és VIP keresés',
    descEn: 'Track repeat guests, preferences, and dietary notes.',
    descHu: 'Kövesd a visszatérő vendégeket és allergia-megjegyzéseket.',
    requiredPlan: 'starter',
  },
  review_booster: {
    labelEn: 'Google Review Booster',
    labelHu: 'Google értékelésnövelő',
    descEn: 'Collect more 5-star reviews automatically.',
    descHu: 'Gyűjts több 5 csillagos Google értékelést automatikusan.',
    requiredPlan: 'starter',
  },
  basic_reports: {
    labelEn: 'Daily Sales Summary',
    labelHu: 'Alap forgalmi összesítő',
    descEn: 'View daily overview metrics and QR scans.',
    descHu: 'Tekintsd meg a napi mutatókat és QR beolvasásokat.',
    requiredPlan: 'starter',
  },
  pos: {
    labelEn: 'Built-in Touch POS Terminal',
    labelHu: 'Beépített érintőképernyős POS',
    descEn: 'Ring up dine-in & takeaway orders, split checks, and print 80mm receipts with zero external POS hardware.',
    descHu: 'Kezelj helybeni és elviteles rendeléseket, oszd fel a számlát és nyomtass 80 mm-es blokkot külső POS nélkül.',
    requiredPlan: 'professional',
  },
  kds: {
    labelEn: 'Live Kitchen Display System (KDS)',
    labelHu: 'Élő Konyhai Kijelző (KDS)',
    descEn: 'Send orders straight to kitchen screens with bright red allergy guardrails and live guest order-ready buzzers.',
    descHu: 'Küldd a rendeléseket közvetlenül a konyhai kijelzőre piros allergia-riasztással és vendég QR hívóval.',
    requiredPlan: 'professional',
  },
  szamlazz_nav: {
    labelEn: 'Számlázz.hu / NAV Online E-Invoicing',
    labelHu: 'Számlázz.hu / NAV Online E-Számlázás',
    descEn: 'Issue 1-click NAV-reported Nyugta and Áfás Számla invoices with automatic 5% / 27% / AAM Hungarian VAT rules.',
    descHu: 'Állíts ki 1 kattintással NAV-jelentett nyugtát és Áfás számlát automatikus 5% / 27% / AAM szabályokkal.',
    requiredPlan: 'professional',
  },
  ntak_reports: {
    labelEn: 'Legal NTAK Hospitality Reporting',
    labelHu: 'Jogszabályi NTAK vendéglátói jelentés',
    descEn: 'Automatically categorize daily revenue by NTAK category (Étel, Alkoholmentes, Alkoholos, Egyéb) with JSON/CSV export.',
    descHu: 'Automatikus NTAK kategória-bontás (Étel, Alkoholmentes, Alkoholos, Egyéb) azonnali JSON/CSV exporttal.',
    requiredPlan: 'professional',
  },
  z_report_close: {
    labelEn: '1-Click End-of-Day Z-Report & Auto-Reconcile',
    labelHu: '1-kattintásos Napi Zárás (Z-jelentés)',
    descEn: 'Auto-match cash & card totals against paid orders, verify NAV receipts, and lock your daily NTAK snapshot.',
    descHu: 'Egyeztesd a kasszát és bankkártyát a rendelésekkel, ellenőrizd a NAV blokkokat és zárold a napi NTAK zárást.',
    requiredPlan: 'professional',
  },
  no_show_deposits: {
    labelEn: 'No-Show Booking Deposits',
    labelHu: 'Foglalási előleg védelem',
    descEn: 'Require advance table deposits for large groups and credit them automatically on the final POS bill.',
    descHu: 'Kérj előleget nagyobb asztalfoglalásokhoz, amely automatikusan jóváíródik a POS számlán.',
    requiredPlan: 'professional',
  },
  multi_branch: {
    labelEn: 'Multi-Branch & Chain Summary',
    labelHu: 'Több üzlet és Lánc-összesítő',
    descEn: 'Manage up to 3 restaurant branches under one account with real-time combined sales, profit, and low-stock alerts.',
    descHu: 'Kezelj akár 3 üzlethelyiséget egyetlen fiókból összesített forgalommal, profittal és készletriasztásokkal.',
    requiredPlan: 'ultimate',
  },
  payroll: {
    labelEn: 'Staff Shifts & Automated HUF Payroll',
    labelHu: 'Személyzeti beosztás és HUF bérszámfejtés',
    descEn: 'Build weekly staff schedules, track hours/overtime, record cash advances, and export monthly payroll CSVs.',
    descHu: 'Készíts heti beosztást, kövesd a munkaórákat, rögzíts előlegeket és exportálj havi bérlistát.',
    requiredPlan: 'ultimate',
  },
  inventory_profit: {
    labelEn: 'Finance, Net Profit & Inventory Costing',
    labelHu: 'Pénzügy, Nettó Profit és Készletkezelés',
    descEn: 'Track supplier invoices, recipe food cost %, auto-deduct ingredients on every sale, and export accountant VAT reports.',
    descHu: 'Kezeld a beszállítói számlákat, receptúra-költséget, automata készletlevonást és könyvelői ÁFA kimutatásokat.',
    requiredPlan: 'ultimate',
  },
  ai_concierge: {
    labelEn: '24/7 AI Menu Assistant & Review Manager',
    labelHu: '0–24 AI étlap-asszisztens és értékeléskezelő',
    descEn: 'Answer guest allergy and pairing questions automatically and generate smart AI replies to customer reviews.',
    descHu: 'Válaszolj automatikusan a vendégek allergia- és ételpárosítási kérdéseire és készíts AI válaszokat értékelésekre.',
    requiredPlan: 'ultimate',
  },
};

/**
 * Graceful fallback: if `subscription_plan` is missing/null (e.g., before migration runs),
 * default to `'ultimate'` so existing accounts never experience unexpected lockouts.
 */
export function normalizePlan(raw?: string | null): SubscriptionPlan {
  if (!raw || !raw.trim()) return 'ultimate';
  const clean = raw.trim().toLowerCase();
  if (clean === 'starter' || clean === 'professional' || clean === 'ultimate') {
    return clean;
  }
  return 'ultimate';
}

export function hasFeature(plan: string | null | undefined, feature: PlanFeature): boolean {
  const normalized = normalizePlan(plan);
  return PLAN_FEATURES[normalized].includes(feature);
}

export function getRequiredPlan(feature: PlanFeature): SubscriptionPlan {
  return FEATURE_META[feature].requiredPlan;
}
