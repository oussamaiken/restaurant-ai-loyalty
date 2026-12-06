'use client';

import {
  Coffee,
  Dumbbell,
  Scissors,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Store,
  UtensilsCrossed,
  Check,
} from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { DoubleUnderline } from '@/components/HandDrawnAccents';
import {
  BUSINESS_CATEGORIES,
  INDUSTRY_PRESETS,
  type BusinessCategory,
} from '@/lib/industryPresets';

const CATEGORY_ICONS: Record<BusinessCategory, typeof Store> = {
  restaurant: UtensilsCrossed,
  cafe: Coffee,
  barber: Scissors,
  salon: Sparkles,
  clothing: Shirt,
  grocery: ShoppingBasket,
  gym: Dumbbell,
  other: Store,
};

interface IndustryCategoryPickerProps {
  value: BusinessCategory;
  onChange: (category: BusinessCategory) => void;
  mode?: 'full' | 'compact';
  showHeading?: boolean;
}

export function IndustryCategoryPicker({
  value,
  onChange,
  mode = 'full',
  showHeading = true,
}: IndustryCategoryPickerProps) {
  const isCompact = mode === 'compact';

  return (
    <div className={isCompact ? 'space-y-3' : 'space-y-5'}>
      {showHeading && (
        <div className="space-y-2">
          <BrushBadge
            variant="eyebrow"
            brushClassName="text-[#EA580C]"
            className={isCompact ? 'px-5 py-1.5' : 'px-6 py-2'}
            contentClassName="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-white"
          >
            1-CLICK INDUSTRY SETUP
          </BrushBadge>

          {isCompact ? (
            <h4 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
              What Kind of{' '}
              <DoubleUnderline color="#EA580C" className="pb-1">
                Business
              </DoubleUnderline>{' '}
              Are You Growing?
            </h4>
          ) : (
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight leading-tight text-[#18181B]">
              What Kind of{' '}
              <DoubleUnderline color="#EA580C" className="pb-1.5">
                Business
              </DoubleUnderline>{' '}
              Are You Growing?
            </h2>
          )}
        </div>
      )}

      <div
        className={
          isCompact
            ? 'grid grid-cols-2 gap-2'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
        }
      >
        {BUSINESS_CATEGORIES.map((categoryId, idx) => {
          const preset = INDUSTRY_PRESETS[categoryId];
          const Icon = CATEGORY_ICONS[categoryId];
          const selected = value === categoryId;
          const iconBg =
            idx % 2 === 0 ? 'bg-[#EA580C] text-white' : 'bg-[#18181B] text-[#F59E0B]';

          return (
            <button
              key={categoryId}
              type="button"
              onClick={() => onChange(categoryId)}
              className={`group relative flex flex-col items-start text-left rounded-2xl border-2 transition cursor-pointer ${
                isCompact ? 'p-2.5 gap-1.5' : 'p-4 gap-2.5'
              } ${
                selected
                  ? 'border-[#EA580C] bg-[#FFF7ED] shadow-[3px_3px_0px_#EA580C]'
                  : 'border-[#18181B]/10 bg-[#FAF8F5] hover:border-[#EA580C]/50 hover:bg-white'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`flex shrink-0 items-center justify-center rounded-xl transition ${
                    isCompact ? 'h-7 w-7' : 'h-9 w-9'
                  } ${selected ? 'bg-[#EA580C] text-white' : iconBg}`}
                >
                  <Icon className={isCompact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} />
                </span>
                {selected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EA580C] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <p
                  className={`font-black tracking-tight text-[#18181B] ${
                    isCompact ? 'text-[11px] leading-tight' : 'text-xs sm:text-sm'
                  }`}
                >
                  {preset.label}
                </p>
                {!isCompact && (
                  <p className="mt-1 text-[11px] text-stone-500 leading-snug">
                    {preset.shortDesc}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
