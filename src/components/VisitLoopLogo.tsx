interface VisitLoopMarkProps {
  className?: string;
}

export function VisitLoopMark({ className = 'h-8 w-8' }: VisitLoopMarkProps) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vlPinGrad" x1="25" y1="8" x2="90" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="55%" stopColor="#EA580C" />
          <stop offset="100%" stopColor="#C2410C" />
        </linearGradient>
        <linearGradient id="vlLoopLeft" x1="6" y1="22" x2="64" y2="68" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="vlLoopRight" x1="52" y1="28" x2="112" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>

      {/* Center Location Pin */}
      <path
        d="M60 8C42.3 8 28 22.1 28 39.5C28 57.6 53.8 83.8 58.3 88.2C59.2 89.1 60.8 89.1 61.7 88.2C66.2 83.8 92 57.6 92 39.5C92 22.1 77.7 8 60 8Z"
        fill="url(#vlPinGrad)"
      />
      <circle cx="60" cy="39" r="16" fill="#FFF7ED" fillOpacity="0.28" />

      {/* Left Loop Ribbon + Upward Arrow */}
      <path
        d="M27 25C13 28 8 44 13 57C18 70 35 73 48 61L60 49"
        stroke="url(#vlLoopLeft)"
        strokeWidth="9.5"
        strokeLinecap="round"
      />
      <path d="M18 19L34 21L26 35Z" fill="#F97316" />

      {/* Checkmark + Right Loop Ribbon + Downward Arrow */}
      <path
        d="M49 45L58 53L76 35C86 25 103 28 107 42C111 54 103 68 89 71"
        stroke="url(#vlLoopRight)"
        strokeWidth="9.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M84 62L96 77L77 77Z" fill="#F59E0B" />

      {/* Crisp Checkmark Highlight */}
      <path
        d="M50 45L58 53L72 39"
        stroke="#FDE68A"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface VisitLoopLogoProps {
  tone?: 'on-dark' | 'on-orange' | 'on-light';
  subtitle?: string;
  markBgClass?: string;
}

export function VisitLoopLogo({
  tone = 'on-light',
  subtitle,
  markBgClass,
}: VisitLoopLogoProps) {
  const visitColor = tone === 'on-light' ? 'text-[#18181B]' : 'text-white';
  const loopColor =
    tone === 'on-orange'
      ? 'text-[#FDE68A]'
      : 'bg-gradient-to-r from-[#EA580C] to-[#F59E0B] bg-clip-text text-transparent';
  const subtitleColor =
    tone === 'on-orange'
      ? 'text-orange-100'
      : tone === 'on-dark'
        ? 'text-stone-400'
        : 'text-stone-500';

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          markBgClass ?? (tone === 'on-orange' ? 'bg-[#18181B] shadow-md' : 'bg-[#18181B]')
        }`}
      >
        <VisitLoopMark className="h-7 w-7" />
      </span>
      <span className="leading-tight text-left">
        <span className="block text-base sm:text-lg font-black tracking-tight">
          <span className={visitColor}>Visit</span>
          <span className={loopColor}>Loop</span>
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
