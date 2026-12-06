interface BrushDividerProps {
  fillColor?: string;
  bgClass?: string;
  flip?: boolean;
  className?: string;
}

export function BrushDivider({
  fillColor = '#18181B',
  bgClass = 'bg-transparent',
  flip = false,
  className = '',
}: BrushDividerProps) {
  const isDefaultDark = fillColor.toUpperCase() === '#18181B';
  const flipClass = flip ? 'scale-y-[-1]' : '';

  return (
    <div
      className={`relative w-full overflow-hidden leading-none select-none pointer-events-none ${bgClass} ${className}`}
      aria-hidden="true"
    >
      {isDefaultDark ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src="/brand/brush-dark.svg"
          alt=""
          className={`block h-14 sm:h-20 md:h-24 w-full object-fill ${flipClass}`}
        />
      ) : (
        <div
          className={`block h-14 sm:h-20 md:h-24 w-full ${flipClass}`}
          style={{
            backgroundColor: fillColor,
            maskImage: 'url(/brand/brush-dark.svg)',
            WebkitMaskImage: 'url(/brand/brush-dark.svg)',
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center',
            WebkitMaskPosition: 'center',
          }}
        />
      )}
    </div>
  );
}
