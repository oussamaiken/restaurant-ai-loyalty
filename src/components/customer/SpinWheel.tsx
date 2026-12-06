'use client';

import { useEffect, useState } from 'react';
import type { WheelPrize } from '@/types/database';

interface SpinWheelProps {
  prizes: Pick<WheelPrize, 'id' | 'label' | 'color'>[];
  restaurantName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  mode?: 'preview' | 'idle' | 'spinning' | 'won';
  winningPrizeIndex?: number | null;
  size?: number;
  onSpinComplete?: () => void;
}

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 7) * 80}ms`,
  duration: `${1600 + (i % 5) * 260}ms`,
  color: ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6', '#EF4444'][i % 6],
  size: 7 + (i % 4) * 2,
}));

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function truncateLabel(text: string, maxLen: number) {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden="true">
      <style>{`
        @keyframes wheel-confetti-fall {
          0% { transform: translateY(-10px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(420px) rotate(540deg); opacity: 0; }
        }
      `}</style>
      {CONFETTI_PIECES.map((piece) => (
        <span
          key={piece.id}
          style={{
            position: 'absolute',
            top: '-12px',
            left: piece.left,
            width: `${piece.size}px`,
            height: `${piece.size * 0.6}px`,
            backgroundColor: piece.color,
            borderRadius: '2px',
            animation: `wheel-confetti-fall ${piece.duration} ease-out ${piece.delay} forwards`,
          }}
        />
      ))}
    </div>
  );
}

export function SpinWheel({
  prizes,
  restaurantName,
  logoUrl,
  primaryColor = '#D97706',
  mode = 'idle',
  winningPrizeIndex = null,
  size = 280,
  onSpinComplete,
}: SpinWheelProps) {
  const safePrizes =
    prizes.length > 0
      ? prizes
      : [
          { id: 'fallback-1', label: 'Free Drink', color: '#10B981' },
          { id: 'fallback-2', label: 'Free Appetizer', color: '#3B82F6' },
          { id: 'fallback-3', label: '15% OFF', color: '#F59E0B' },
          { id: 'fallback-4', label: 'Free Dessert', color: '#EC4899' },
        ];

  const totalSlices = safePrizes.length;
  const sliceDeg = 360 / totalSlices;

  const [rotation, setRotation] = useState(0);
  const [hasTransition, setHasTransition] = useState(false);

  useEffect(() => {
    if (mode !== 'spinning' || winningPrizeIndex === null || winningPrizeIndex === undefined) {
      return;
    }

    const clampedIndex = ((winningPrizeIndex % totalSlices) + totalSlices) % totalSlices;
    const centerAngle = (clampedIndex + 0.5) * sliceDeg;
    const targetOffset = (360 - centerAngle) % 360;
    const targetRotation = 5 * 360 + targetOffset;

    const raf = requestAnimationFrame(() => {
      setHasTransition(true);
      setRotation(targetRotation);
    });

    const timer = setTimeout(() => {
      onSpinComplete?.();
    }, 4250);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [mode, winningPrizeIndex, totalSlices, sliceDeg, onSpinComplete]);

  const cx = 180;
  const cy = 180;
  const radius = 156;

  return (
    <div
      className="relative mx-auto flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {mode === 'preview' && (
        <style>{`
          @keyframes wheel-slow-preview {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}</style>
      )}

      {/* Top Pointer */}
      <div className="absolute -top-2 left-1/2 z-20 -translate-x-1/2 drop-shadow-md">
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <path
            d="M14 26 L3 5 Q2 2 6 2 L22 2 Q26 2 25 5 Z"
            fill="#111827"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
        </svg>
      </div>

      {/* Rotating Wheel */}
      <div
        className="h-full w-full rounded-full shadow-xl"
        style={
          mode === 'preview'
            ? { animation: 'wheel-slow-preview 28s linear infinite' }
            : {
                transform: `rotate(${rotation}deg)`,
                transition: hasTransition
                  ? 'transform 4200ms cubic-bezier(0.17, 0.67, 0.12, 0.99)'
                  : undefined,
              }
        }
      >
        <svg viewBox="0 0 360 360" className="h-full w-full">
          {/* Outer Rim */}
          <circle cx={cx} cy={cy} r={174} fill="#1C1917" />
          <circle cx={cx} cy={cy} r={166} fill="#292524" />

          {/* Rim Pegs */}
          {Array.from({ length: 16 }, (_, i) => {
            const pt = polarToCartesian(cx, cy, 166, i * 22.5);
            return <circle key={i} cx={pt.x} cy={pt.y} r="3" fill="#FDE68A" />;
          })}

          {/* Slices */}
          {safePrizes.map((prize, i) => {
            const startAngle = i * sliceDeg;
            const endAngle = (i + 1) * sliceDeg;
            const midAngle = startAngle + sliceDeg / 2;
            const textPos = polarToCartesian(cx, cy, 102, midAngle);
            const pathData =
              totalSlices === 1
                ? `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`
                : createSlicePath(cx, cy, radius, startAngle, endAngle);

            const labelText = truncateLabel(prize.label, totalSlices > 6 ? 13 : 17);
            // Rotate text along slice radius pointing outward, keeping upright readability
            const textRotation = midAngle - 90;

            return (
              <g key={prize.id}>
                <path
                  d={pathData}
                  fill={prize.color || '#F59E0B'}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  x={textPos.x}
                  y={textPos.y}
                  fill="#FFFFFF"
                  fontSize={totalSlices > 6 ? '11' : '12.5'}
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${textRotation}, ${textPos.x}, ${textPos.y})`}
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.45)' }}
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Inner Hub Ring */}
          <circle cx={cx} cy={cy} r={34} fill="#FFFFFF" stroke="#1C1917" strokeWidth="4" />
          <circle cx={cx} cy={cy} r={28} fill={primaryColor} />
        </svg>
      </div>

      {/* Stationary Center Emblem / Logo */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border-2 border-white shadow-md"
        style={{ backgroundColor: primaryColor }}
      >
        {logoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={logoUrl} alt={restaurantName} className="h-full w-full object-cover" />
        ) : (
          <span className="text-sm font-black text-white">
            {restaurantName.slice(0, 1).toUpperCase() || '★'}
          </span>
        )}
      </div>
    </div>
  );
}
