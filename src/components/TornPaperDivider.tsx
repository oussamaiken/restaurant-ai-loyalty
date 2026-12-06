interface TornPaperDividerProps {
  fillColor: string;
  flip?: boolean;
  className?: string;
}

export function TornPaperDivider({
  fillColor,
  flip = false,
  className = '',
}: TornPaperDividerProps) {
  return (
    <div
      className={`w-full overflow-hidden leading-none select-none ${
        flip ? 'rotate-180' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="block h-10 sm:h-14 w-full"
      >
        <path
          fill={fillColor}
          d="M0,48 L48,38 L92,50 L144,30 L196,46 L248,26 L302,44 L360,28 L412,48 L468,24 L524,42 L582,30 L640,48 L700,26 L758,44 L816,28 L874,48 L934,26 L994,45 L1054,24 L1112,46 L1172,30 L1232,48 L1292,28 L1352,44 L1404,32 L1440,42 L1440,72 L0,72 Z"
        />
      </svg>
    </div>
  );
}
