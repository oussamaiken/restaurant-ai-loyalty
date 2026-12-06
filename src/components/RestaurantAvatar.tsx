interface RestaurantAvatarProps {
  name: string;
  logoUrl?: string | null;
  primaryColor?: string;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
}

export function RestaurantAvatar({
  name,
  logoUrl,
  primaryColor = '#D97706',
  sizeClass = 'h-9 w-9',
  textClass = 'text-sm',
  roundedClass = 'rounded-xl',
}: RestaurantAvatarProps) {
  if (logoUrl && logoUrl.trim().length > 0) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={logoUrl}
        alt={`${name} logo`}
        className={`${sizeClass} ${roundedClass} shrink-0 object-cover border border-black/10 bg-white`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} ${textClass} flex shrink-0 items-center justify-center font-black text-white`}
      style={{ backgroundColor: primaryColor }}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase() || 'R'}
    </div>
  );
}
