import { useId } from 'react';

interface OurTabloMarkProps {
  className?: string;
}

/**
 * Pure SVG OurTablo emblem: continuous warm orange-to-red (#FF6B00 -> #E02020)
 * rounded arch loop twisting at the base into an intertwined fork (left) and spoon (right).
 */
export function OurTabloMark({ className = 'h-9 w-9' }: OurTabloMarkProps) {
  const gradId = useId().replace(/:/g, '');
  const maskId = `${gradId}-cross`;

  return (
    <svg
      viewBox="0 0 120 144"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="20"
          y1="14"
          x2="100"
          y2="132"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FF6B00" />
          <stop offset="55%" stopColor="#F25C05" />
          <stop offset="100%" stopColor="#E02020" />
        </linearGradient>

        {/* Clean gap around the foreground fork crossover so the infinity twist reads over/under */}
        <mask id={maskId}>
          <rect width="120" height="144" fill="white" />
          <path
            d="M46 76 C50 84, 58 92, 60 104 C61 112, 57 120, 50 125"
            stroke="black"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </mask>
      </defs>

      {/* Outer continuous arch + bottom-right ribbon passing behind into spoon stem */}
      <g mask={`url(#${maskId})`}>
        <path
          d="M 48 124 C 31 124, 24 111, 24 94 L 24 56 C 24 27, 40 16, 60 16 C 80 16, 96 27, 96 56 L 96 94 C 96 113, 84 126, 70 126 C 60 126, 56 117, 56 107 C 56 95, 68 85, 73 74"
          stroke={`url(#${gradId})`}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Bottom-left ribbon crossing OVER into the fork neck */}
      <path
        d="M 24 94 C 24 114, 36 126, 48 126 C 58 126, 62 117, 62 106 C 62 94, 50 84, 46 73"
        stroke={`url(#${gradId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />

      {/* Right Spoon Bowl + tapered stem */}
      <path
        d="M 73 77 C 71 71, 70 67, 67 63 C 62 58, 61 48, 65 40 C 68 34, 73 31, 77 31 C 82 31, 87 35, 89 42 C 92 50, 89 59, 82 64 C 78 67, 76 71, 74 77 Z"
        fill={`url(#${gradId})`}
      />
      {/* Subtle highlight inside spoon bowl */}
      <path
        d="M 83 38 C 86 43, 86 50, 82 56"
        stroke="#FFF7ED"
        strokeOpacity="0.85"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Left 4-Tine Dining Fork + tapered neck */}
      <path
        d="M 45 77 C 43 70, 40 67, 37 64 C 35 61, 35 58, 35 54 L 35 32.5 C 35 31.2, 37.2 31.2, 37.2 32.5 L 37.2 50.5 L 40.3 50.5 L 40.3 32.5 C 40.3 31.2, 42.5 31.2, 42.5 32.5 L 42.5 50.5 L 45.6 50.5 L 45.6 32.5 C 45.6 31.2, 47.8 31.2, 47.8 32.5 L 47.8 50.5 L 50.9 50.5 L 50.9 32.5 C 50.9 31.2, 53.1 31.2, 53.1 32.5 L 53.1 54 C 53.1 58, 53 61, 51 64 C 48 67, 47 71, 46 77 Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

interface OurTabloLogoProps {
  tone?: 'on-dark' | 'on-orange' | 'on-light';
  subtitle?: string;
  markBgClass?: string;
  layout?: 'horizontal' | 'stacked';
}

export function OurTabloLogo({
  tone = 'on-light',
  subtitle,
  markBgClass,
  layout = 'horizontal',
}: OurTabloLogoProps) {
  const wordmarkColor =
    tone === 'on-orange'
      ? 'text-white'
      : tone === 'on-dark'
        ? 'text-[#FF6B00]'
        : 'text-[#F25C05]';

  const subtitleColor =
    tone === 'on-orange'
      ? 'text-orange-100'
      : tone === 'on-dark'
        ? 'text-stone-400'
        : 'text-stone-500';

  if (layout === 'stacked') {
    return (
      <span className="inline-flex flex-col items-center gap-1.5 text-center">
        <span
          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${
            markBgClass ?? 'bg-white shadow-sm ring-1 ring-stone-200/80'
          }`}
        >
          <OurTabloMark className="h-14 w-14" />
        </span>
        <span className="leading-tight">
          <span
            className={`block text-lg font-bold uppercase tracking-[0.22em] ${wordmarkColor}`}
          >
            OURTABLO
          </span>
          {subtitle && (
            <span className={`mt-0.5 block text-[10px] font-bold uppercase tracking-widest ${subtitleColor}`}>
              {subtitle}
            </span>
          )}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          markBgClass ?? (tone === 'on-light' ? 'bg-white shadow-xs ring-1 ring-stone-200/80' : 'bg-white shadow-sm')
        }`}
      >
        <OurTabloMark className="h-8 w-8" />
      </span>
      <span className="leading-tight text-left">
        <span
          className={`block text-base sm:text-lg font-extrabold uppercase tracking-[0.14em] ${wordmarkColor}`}
        >
          OURTABLO
        </span>
        {subtitle && (
          <span className={`block text-[10px] font-bold uppercase tracking-widest ${subtitleColor}`}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}

export const Logo = OurTabloLogo;
