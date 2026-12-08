import type { TableShape } from '@/types/database';

export const FLOOR_ZONES = ['Main Dining Room', 'Outdoor Terrace', 'Private Dining'] as const;
export type FloorZone = (typeof FLOOR_ZONES)[number];

export interface FloorTemplateTableItem {
  label: string;
  shape: TableShape;
  zone: FloorZone;
  capacity: number;
  x_pct: number;
  y_pct: number;
  rotation: number;
}

export interface FloorTemplateDefinition {
  id: string;
  name: string;
  badge: string;
  description: string;
  tables: FloorTemplateTableItem[];
}

export const FLOOR_TEMPLATES: FloorTemplateDefinition[] = [
  {
    id: 'classic-restaurant',
    name: 'Classic Restaurant',
    badge: '11 Tables',
    description:
      'Left & right 2-top window booths flanking center 4-top and 6-top dining tables, plus Outdoor Terrace & Private Dining.',
    tables: [
      { label: 'B1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 24, rotation: 90 },
      { label: 'B2', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 52, rotation: 90 },
      { label: 'B3', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 80, rotation: 90 },
      { label: 'T1', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 42, y_pct: 26, rotation: 0 },
      { label: 'T2', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 62, y_pct: 26, rotation: 0 },
      { label: 'T3', shape: '6-seat', zone: 'Main Dining Room', capacity: 6, x_pct: 50, y_pct: 55, rotation: 0 },
      { label: 'T4', shape: '6-seat', zone: 'Main Dining Room', capacity: 6, x_pct: 50, y_pct: 82, rotation: 0 },
      { label: 'B4', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 84, y_pct: 24, rotation: 90 },
      { label: 'P1', shape: '2-seat', zone: 'Outdoor Terrace', capacity: 2, x_pct: 32, y_pct: 46, rotation: 0 },
      { label: 'P2', shape: '4-seat', zone: 'Outdoor Terrace', capacity: 4, x_pct: 66, y_pct: 46, rotation: 0 },
      { label: 'VIP-1', shape: 'round-vip', zone: 'Private Dining', capacity: 6, x_pct: 50, y_pct: 48, rotation: 0 },
    ],
  },
  {
    id: 'cozy-cafe-patio',
    name: 'Cozy Café & Patio',
    badge: '10 Tables',
    description:
      'Warm mix of 2-top and 4-top indoor café tables paired with sunny Outdoor Terrace tables.',
    tables: [
      { label: 'C1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 20, y_pct: 26, rotation: 0 },
      { label: 'C2', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 44, y_pct: 26, rotation: 0 },
      { label: 'C3', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 74, y_pct: 30, rotation: 0 },
      { label: 'C4', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 24, y_pct: 66, rotation: 0 },
      { label: 'C5', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 56, y_pct: 68, rotation: 0 },
      { label: 'P1', shape: '2-seat', zone: 'Outdoor Terrace', capacity: 2, x_pct: 20, y_pct: 32, rotation: 0 },
      { label: 'P2', shape: '2-seat', zone: 'Outdoor Terrace', capacity: 2, x_pct: 48, y_pct: 32, rotation: 0 },
      { label: 'P3', shape: '4-seat', zone: 'Outdoor Terrace', capacity: 4, x_pct: 76, y_pct: 36, rotation: 0 },
      { label: 'P4', shape: '4-seat', zone: 'Outdoor Terrace', capacity: 4, x_pct: 48, y_pct: 72, rotation: 0 },
      { label: 'Counter 1', shape: 'station', zone: 'Private Dining', capacity: 1, x_pct: 50, y_pct: 48, rotation: 0 },
    ],
  },
  {
    id: 'bistro-private-dining',
    name: 'Bistro & Private Dining',
    badge: '9 Tables',
    description:
      'Central round VIP dining tables framed by 4-top dining room booths, espresso counter seats, and terrace seating.',
    tables: [
      { label: 'VIP-1', shape: 'round-vip', zone: 'Private Dining', capacity: 6, x_pct: 34, y_pct: 36, rotation: 0 },
      { label: 'VIP-2', shape: 'round-vip', zone: 'Private Dining', capacity: 6, x_pct: 66, y_pct: 36, rotation: 0 },
      { label: 'Counter 1', shape: 'station', zone: 'Private Dining', capacity: 1, x_pct: 22, y_pct: 76, rotation: 0 },
      { label: 'Counter 2', shape: 'station', zone: 'Private Dining', capacity: 1, x_pct: 40, y_pct: 76, rotation: 0 },
      { label: 'Counter 3', shape: 'station', zone: 'Private Dining', capacity: 1, x_pct: 58, y_pct: 76, rotation: 0 },
      { label: 'Counter 4', shape: 'station', zone: 'Private Dining', capacity: 1, x_pct: 76, y_pct: 76, rotation: 0 },
      { label: 'T1', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 28, y_pct: 46, rotation: 0 },
      { label: 'T2', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 70, y_pct: 46, rotation: 0 },
      { label: 'Terrace 1', shape: 'round-vip', zone: 'Outdoor Terrace', capacity: 5, x_pct: 50, y_pct: 50, rotation: 0 },
    ],
  },
  {
    id: 'espresso-bakery-floor',
    name: 'Espresso Counter & Bakery',
    badge: '6 Tables',
    description:
      'Clean row of 4 café window counter seats plus 2-top morning pastry booths.',
    tables: [
      { label: 'Counter 1', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 20, y_pct: 30, rotation: 0 },
      { label: 'Counter 2', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 40, y_pct: 30, rotation: 0 },
      { label: 'Counter 3', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 60, y_pct: 30, rotation: 0 },
      { label: 'Counter 4', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 80, y_pct: 30, rotation: 0 },
      { label: 'W1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 34, y_pct: 74, rotation: 0 },
      { label: 'Patio 1', shape: '2-seat', zone: 'Outdoor Terrace', capacity: 2, x_pct: 50, y_pct: 46, rotation: 0 },
    ],
  },
];
