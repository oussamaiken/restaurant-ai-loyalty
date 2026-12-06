import { UtensilsCrossed } from 'lucide-react';

interface DishThumbnailProps {
  name: string;
  imageUrl?: string | null;
  sizeClass?: string;
  roundedClass?: string;
}

export function DishThumbnail({
  name,
  imageUrl,
  sizeClass = 'h-24 w-24',
  roundedClass = 'rounded-2xl',
}: DishThumbnailProps) {
  if (imageUrl && imageUrl.trim().length > 0) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={imageUrl}
        alt={name}
        className={`${sizeClass} ${roundedClass} shrink-0 object-cover border border-stone-200/80 bg-stone-100`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} flex shrink-0 flex-col items-center justify-center bg-gradient-to-br from-amber-50 via-orange-50 to-stone-100 border border-amber-200/60 text-amber-700/70`}
      aria-hidden="true"
    >
      <UtensilsCrossed className="h-6 w-6" />
    </div>
  );
}
