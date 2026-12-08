'use client';

import type { TableShape, TableStatus } from '@/types/database';

export const TABLE_SHAPE_META: Record<
  TableShape,
  {
    name: string;
    shortLabel: string;
    defaultCapacity: number;
    widthPx: number;
    heightPx: number;
  }
> = {
  '2-seat': {
    name: '2-Seat Booth',
    shortLabel: '2-Seat',
    defaultCapacity: 2,
    widthPx: 86,
    heightPx: 102,
  },
  '4-seat': {
    name: '4-Seat Square',
    shortLabel: '4-Seat',
    defaultCapacity: 4,
    widthPx: 106,
    heightPx: 106,
  },
  '6-seat': {
    name: '6-Seat Long',
    shortLabel: '6-Seat Long',
    defaultCapacity: 6,
    widthPx: 144,
    heightPx: 106,
  },
  'round-vip': {
    name: 'Round VIP',
    shortLabel: 'Round VIP',
    defaultCapacity: 5,
    widthPx: 118,
    heightPx: 118,
  },
  station: {
    name: 'Counter Seat',
    shortLabel: 'Counter Seat',
    defaultCapacity: 1,
    widthPx: 86,
    heightPx: 86,
  },
};

export const TABLE_STATUS_META: Record<
  TableStatus,
  {
    label: string;
    pillClass: string;
    dotClass: string;
    tableFill: string;
    tableStroke: string;
    chairFill: string;
    chairStroke: string;
    labelBg: string;
    labelText: string;
  }
> = {
  available: {
    label: 'Available',
    pillClass: 'bg-stone-200 text-stone-800 border border-stone-300',
    dotClass: 'bg-emerald-500',
    tableFill: '#E7E5E4',
    tableStroke: '#78716C',
    chairFill: '#FAF8F5',
    chairStroke: '#78716C',
    labelBg: '#FFFFFF',
    labelText: '#EA580C',
  },
  occupied: {
    label: 'Occupied',
    pillClass: 'bg-[#EA580C] text-white border border-[#C2410C]',
    dotClass: 'bg-white',
    tableFill: '#EA580C',
    tableStroke: '#9A3412',
    chairFill: '#FED7AA',
    chairStroke: '#C2410C',
    labelBg: '#18181B',
    labelText: '#FFFFFF',
  },
  reserved: {
    label: 'Reserved',
    pillClass: 'bg-[#F59E0B]/20 text-[#92400E] border border-[#F59E0B]/60',
    dotClass: 'bg-[#F59E0B]',
    tableFill: '#FEF3C7',
    tableStroke: '#D97706',
    chairFill: '#FDE68A',
    chairStroke: '#B45309',
    labelBg: '#F59E0B',
    labelText: '#18181B',
  },
  cleaning: {
    label: 'Cleaning',
    pillClass: 'bg-[#18181B] text-white border border-[#3F3F46]',
    dotClass: 'bg-amber-400',
    tableFill: '#18181B',
    tableStroke: '#52525B',
    chairFill: '#27272A',
    chairStroke: '#52525B',
    labelBg: '#3F3F46',
    labelText: '#FAF8F5',
  },
};

function ChairTop({
  x,
  y,
  fill,
  stroke,
}: {
  x: number;
  y: number;
  fill: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-10" y="-8" width="20" height="4" rx="2" fill={stroke} />
      <rect x="-10" y="-3" width="20" height="12" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
    </g>
  );
}

function ChairBottom({
  x,
  y,
  fill,
  stroke,
}: {
  x: number;
  y: number;
  fill: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-10" y="-9" width="20" height="12" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
      <rect x="-10" y="4" width="20" height="4" rx="2" fill={stroke} />
    </g>
  );
}

function ChairLeft({
  x,
  y,
  fill,
  stroke,
}: {
  x: number;
  y: number;
  fill: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-8" y="-10" width="4" height="20" rx="2" fill={stroke} />
      <rect x="-3" y="-10" width="12" height="20" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
    </g>
  );
}

function ChairRight({
  x,
  y,
  fill,
  stroke,
}: {
  x: number;
  y: number;
  fill: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-9" y="-10" width="12" height="20" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
      <rect x="4" y="-10" width="4" height="20" rx="2" fill={stroke} />
    </g>
  );
}

interface TableShapeSvgProps {
  shape: TableShape;
  status: TableStatus;
  rotation?: number;
  selected?: boolean;
  seatedCount?: number;
  capacity?: number;
  className?: string;
}

export function TableShapeSvg({
  shape,
  status,
  rotation = 0,
  selected = false,
  seatedCount,
  capacity,
  className = '',
}: TableShapeSvgProps) {
  const palette = TABLE_STATUS_META[status] ?? TABLE_STATUS_META.available;
  const defaultCap = TABLE_SHAPE_META[shape]?.defaultCapacity ?? 2;
  const totalSeats = capacity && capacity > 0 ? capacity : defaultCap;
  const isOccupied = status === 'occupied';
  const occupiedCount = isOccupied
    ? seatedCount !== undefined && seatedCount > 0
      ? Math.min(seatedCount, totalSeats)
      : totalSeats
    : 0;
  const isPartialOccupied = isOccupied && occupiedCount > 0 && occupiedCount < totalSeats;

  const tableFill = isPartialOccupied ? '#FFEDD5' : palette.tableFill;
  const strokeColor = selected
    ? '#EA580C'
    : isPartialOccupied
      ? '#EA580C'
      : palette.tableStroke;
  const strokeW = selected ? 3 : 2.2;

  const chairStyle = (chairIndex: number) => {
    if (!isOccupied) {
      return { fill: palette.chairFill, stroke: palette.chairStroke };
    }
    if (chairIndex < occupiedCount) {
      return { fill: '#EA580C', stroke: '#9A3412' };
    }
    return { fill: '#E7E5E4', stroke: '#78716C' };
  };

  const wrapperStyle = {
    transform: `rotate(${rotation}deg)`,
    transition: 'transform 180ms ease',
  };

  if (shape === '2-seat') {
    const c0 = chairStyle(0);
    const c1 = chairStyle(1);
    return (
      <svg
        viewBox="0 0 88 104"
        style={wrapperStyle}
        className={`h-full w-full overflow-visible drop-shadow-xs ${className}`}
        aria-hidden="true"
      >
        <ChairTop x={44} y={14} fill={c0.fill} stroke={c0.stroke} />
        <ChairBottom x={44} y={90} fill={c1.fill} stroke={c1.stroke} />
        <rect
          x="16"
          y="28"
          width="56"
          height="48"
          rx="12"
          fill={tableFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
      </svg>
    );
  }

  if (shape === '4-seat') {
    const c0 = chairStyle(0);
    const c1 = chairStyle(1);
    const c2 = chairStyle(2);
    const c3 = chairStyle(3);
    return (
      <svg
        viewBox="0 0 110 110"
        style={wrapperStyle}
        className={`h-full w-full overflow-visible drop-shadow-xs ${className}`}
        aria-hidden="true"
      >
        <ChairTop x={55} y={14} fill={c0.fill} stroke={c0.stroke} />
        <ChairBottom x={55} y={96} fill={c1.fill} stroke={c1.stroke} />
        <ChairLeft x={14} y={55} fill={c2.fill} stroke={c2.stroke} />
        <ChairRight x={96} y={55} fill={c3.fill} stroke={c3.stroke} />
        <rect
          x="27"
          y="27"
          width="56"
          height="56"
          rx="11"
          fill={tableFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
      </svg>
    );
  }

  if (shape === '6-seat') {
    const c0 = chairStyle(0);
    const c1 = chairStyle(1);
    const c2 = chairStyle(2);
    const c3 = chairStyle(3);
    const c4 = chairStyle(4);
    const c5 = chairStyle(5);
    return (
      <svg
        viewBox="0 0 148 110"
        style={wrapperStyle}
        className={`h-full w-full overflow-visible drop-shadow-xs ${className}`}
        aria-hidden="true"
      >
        <ChairTop x={52} y={14} fill={c0.fill} stroke={c0.stroke} />
        <ChairTop x={96} y={14} fill={c1.fill} stroke={c1.stroke} />
        <ChairBottom x={52} y={96} fill={c2.fill} stroke={c2.stroke} />
        <ChairBottom x={96} y={96} fill={c3.fill} stroke={c3.stroke} />
        <ChairLeft x={14} y={55} fill={c4.fill} stroke={c4.stroke} />
        <ChairRight x={134} y={55} fill={c5.fill} stroke={c5.stroke} />
        <rect
          x="27"
          y="27"
          width="94"
          height="56"
          rx="18"
          fill={tableFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
      </svg>
    );
  }

  if (shape === 'round-vip') {
    const radialAngles = [0, 72, 144, 216, 288];
    return (
      <svg
        viewBox="0 0 124 124"
        style={wrapperStyle}
        className={`h-full w-full overflow-visible drop-shadow-xs ${className}`}
        aria-hidden="true"
      >
        {radialAngles.map((deg, idx) => {
          const ci = chairStyle(idx);
          return (
            <g key={deg} transform={`rotate(${deg} 62 62)`}>
              <ChairTop x={62} y={14} fill={ci.fill} stroke={ci.stroke} />
            </g>
          );
        })}
        <circle
          cx="62"
          cy="62"
          r="34"
          fill={tableFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
        <circle
          cx="62"
          cy="62"
          r="27"
          fill="none"
          stroke={isOccupied && !isPartialOccupied ? '#FDE68A' : '#F59E0B'}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      </svg>
    );
  }

  // 'station': Counter seat / solo booth
  const cs = chairStyle(0);
  return (
    <svg
      viewBox="0 0 92 92"
      style={wrapperStyle}
      className={`h-full w-full overflow-visible drop-shadow-xs ${className}`}
      aria-hidden="true"
    >
      {/* Counter / Mirror ledge */}
      <rect
        x="18"
        y="10"
        width="56"
        height="14"
        rx="6"
        fill="#18181B"
        stroke={selected ? '#EA580C' : '#3F3F46'}
        strokeWidth="2"
      />
      {/* Swivel base ring */}
      <circle
        cx="46"
        cy="54"
        r="24"
        fill={cs.fill}
        stroke={cs.stroke}
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      {/* Station cushion seat */}
      <circle
        cx="46"
        cy="52"
        r="18"
        fill={tableFill}
        stroke={strokeColor}
        strokeWidth={strokeW}
      />
      {/* Curved chair backrest */}
      <path
        d="M27 56 C27 72, 65 72, 65 56"
        fill="none"
        stroke={strokeColor}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
