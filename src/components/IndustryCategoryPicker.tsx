'use client';

import { Check, Coffee, UtensilsCrossed } from 'lucide-react';
import { BrushBadge } from '@/components/BrushBadge';
import { DoubleUnderline } from '@/components/HandDrawnAccents';
import { useLanguage } from '@/lib/i18n';
import {
  BUSINESS_CATEGORIES,
  INDUSTRY_PRESETS,
  type BusinessCategory,
} from '@/lib/industryPresets';

const CATEGORY_ICONS: Record<BusinessCategory, typeof UtensilsCrossed> = {
  restaurant: UtensilsCrossed,
  cafe: Coffee,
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
  const { tr } = useLanguage();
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
            {tr('1-CLICK DINING & CAFÉ PRESETS', '1 KATTINTÁSOS ÉTTERMI ÉS KÁVÉZÓ SABLONOK')}
          </BrushBadge>

          {isCompact ? (
            <h4 className="text-sm font-black uppercase tracking-tight text-[#18181B]">
              {tr('Choose Your', 'Válaszd ki a')}{' '}
              <DoubleUnderline color="#EA580C" className="pb-1">
                {tr('Restaurant or Café', 'Étterem vagy Kávézó')}
              </DoubleUnderline>{' '}
              {tr('Style', 'Stílusod')}
            </h4>
          ) : (
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight leading-tight text-[#18181B]">
              {tr('Choose Your', 'Válaszd ki a')}{' '}
              <DoubleUnderline color="#EA580C" className="pb-1.5">
                {tr('Restaurant or Café', 'Étterem vagy Kávézó')}
              </DoubleUnderline>{' '}
              {tr('Style', 'Stílusod')}
            </h2>
          )}
        </div>
      )}

      <div className={isCompact ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2'}>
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
                isCompact ? 'p-3 gap-1.5' : 'p-4 gap-2.5'
              } ${
                selected
                  ? 'border-[#EA580C] bg-[#FFF7ED] shadow-[3px_3px_0px_#EA580C]'
                  : 'border-[#18181B]/10 bg-[#FAF8F5] hover:border-[#EA580C]/50 hover:bg-white'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`flex shrink-0 items-center justify-center rounded-xl transition ${
                    isCompact ? 'h-8 w-8' : 'h-9 w-9'
                  } ${selected ? 'bg-[#EA580C] text-white' : iconBg}`}
                >
                  <Icon className={isCompact ? 'h-4 w-4' : 'h-4.5 w-4.5'} />
                </span>
                {selected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EA580C] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>

              <div className="space-y-0.5">
                <p
                  className={`font-black leading-tight text-[#18181B] ${
                    isCompact ? 'text-xs' : 'text-sm'
                  }`}
                >
                  {preset.label}
                </p>
                {!isCompact && (
                  <p className="text-[11px] leading-relaxed text-stone-600">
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
