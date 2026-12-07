import type { TableShape } from '@/types/database';

export const FLOOR_ZONES = ['Main Dining Room', 'Outdoor', 'VIP / Bar'] as const;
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
    description: 'Left & right 2-seat booths flanking center 4-seat and 6-seat long tables, plus Outdoor & VIP.',
    tables: [
      { label: 'B1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 24, rotation: 90 },
      { label: 'B2', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 52, rotation: 90 },
      { label: 'B3', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 16, y_pct: 80, rotation: 90 },
      { label: 'T1', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 42, y_pct: 26, rotation: 0 },
      { label: 'T2', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 62, y_pct: 26, rotation: 0 },
      { label: 'T3', shape: '6-seat', zone: 'Main Dining Room', capacity: 6, x_pct: 50, y_pct: 55, rotation: 0 },
      { label: 'T4', shape: '6-seat', zone: 'Main Dining Room', capacity: 6, x_pct: 50, y_pct: 82, rotation: 0 },
      { label: 'B4', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 84, y_pct: 24, rotation: 90 },
      { label: 'P1', shape: '2-seat', zone: 'Outdoor', capacity: 2, x_pct: 32, y_pct: 46, rotation: 0 },
      { label: 'P2', shape: '4-seat', zone: 'Outdoor', capacity: 4, x_pct: 66, y_pct: 46, rotation: 0 },
      { label: 'VIP-1', shape: 'round-vip', zone: 'VIP / Bar', capacity: 6, x_pct: 50, y_pct: 48, rotation: 0 },
    ],
  },
  {
    id: 'cozy-cafe-patio',
    name: 'Cozy Café & Patio',
    badge: '10 Tables',
    description: 'Warm mix of 2-top and 4-top indoor café tables paired with sunny outdoor patio seating.',
    tables: [
      { label: 'C1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 20, y_pct: 26, rotation: 0 },
      { label: 'C2', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 44, y_pct: 26, rotation: 0 },
      { label: 'C3', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 74, y_pct: 30, rotation: 0 },
      { label: 'C4', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 24, y_pct: 66, rotation: 0 },
      { label: 'C5', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 56, y_pct: 68, rotation: 0 },
      { label: 'P1', shape: '2-seat', zone: 'Outdoor', capacity: 2, x_pct: 20, y_pct: 32, rotation: 0 },
      { label: 'P2', shape: '2-seat', zone: 'Outdoor', capacity: 2, x_pct: 48, y_pct: 32, rotation: 0 },
      { label: 'P3', shape: '4-seat', zone: 'Outdoor', capacity: 4, x_pct: 76, y_pct: 36, rotation: 0 },
      { label: 'P4', shape: '4-seat', zone: 'Outdoor', capacity: 4, x_pct: 48, y_pct: 72, rotation: 0 },
      { label: 'Bar-1', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 50, y_pct: 48, rotation: 0 },
    ],
  },
  {
    id: 'vip-lounge-bar',
    name: 'VIP Lounge & Bar',
    badge: '9 Tables',
    description: 'Central round VIP tables framed by perimeter booths and crisp bar counter stations.',
    tables: [
      { label: 'VIP-1', shape: 'round-vip', zone: 'VIP / Bar', capacity: 6, x_pct: 34, y_pct: 36, rotation: 0 },
      { label: 'VIP-2', shape: 'round-vip', zone: 'VIP / Bar', capacity: 6, x_pct: 66, y_pct: 36, rotation: 0 },
      { label: 'Bar 1', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 22, y_pct: 76, rotation: 0 },
      { label: 'Bar 2', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 40, y_pct: 76, rotation: 0 },
      { label: 'Bar 3', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 58, y_pct: 76, rotation: 0 },
      { label: 'Bar 4', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 76, y_pct: 76, rotation: 0 },
      { label: 'L1', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 28, y_pct: 46, rotation: 0 },
      { label: 'L2', shape: '4-seat', zone: 'Main Dining Room', capacity: 4, x_pct: 70, y_pct: 46, rotation: 0 },
      { label: 'Cabana 1', shape: 'round-vip', zone: 'Outdoor', capacity: 5, x_pct: 50, y_pct: 50, rotation: 0 },
    ],
  },
  {
    id: 'barbershop-salon',
    name: 'Barbershop / Salon Floor',
    badge: '6 Chairs',
    description: 'Clean row of 4 styling chairs plus dedicated lounge waiting seating.',
    tables: [
      { label: 'Chair 1', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 20, y_pct: 30, rotation: 0 },
      { label: 'Chair 2', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 40, y_pct: 30, rotation: 0 },
      { label: 'Chair 3', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 60, y_pct: 30, rotation: 0 },
      { label: 'Chair 4', shape: 'station', zone: 'Main Dining Room', capacity: 1, x_pct: 80, y_pct: 30, rotation: 0 },
      { label: 'Wait 1', shape: '2-seat', zone: 'Main Dining Room', capacity: 2, x_pct: 34, y_pct: 74, rotation: 0 },
      { label: 'VIP Suite', shape: 'station', zone: 'VIP / Bar', capacity: 1, x_pct: 50, y_pct: 46, rotation: 0 },
    ],
  },
];
