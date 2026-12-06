'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';

export type BrushButtonVariant = 'dark-orange' | 'dark-white' | 'white-dark' | 'orange-dark';

interface BrushButtonProps {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  variant?: BrushButtonVariant;
  brushStyle?: 'primary' | 'alt';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const VARIANT_CLASSES: Record<
  BrushButtonVariant,
  { paint: string; text: string }
> = {
  'dark-orange': {
    paint: 'bg-[#18181B] group-hover:bg-[#EA580C]',
    text: 'text-white',
  },
  'dark-white': {
    paint: 'bg-[#18181B] group-hover:bg-white',
    text: 'text-white group-hover:text-[#18181B]',
  },
  'white-dark': {
    paint: 'bg-white group-hover:bg-[#18181B]',
    text: 'text-[#18181B] group-hover:text-white',
  },
  'orange-dark': {
    paint: 'bg-[#EA580C] group-hover:bg-[#18181B]',
    text: 'text-white',
  },
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-6 py-2.5 text-xs',
  md: 'px-8 py-3.5 text-sm',
  lg: 'px-9 py-4 text-sm',
};

export function BrushButton({
  children,
  href,
  onClick,
  type = 'button',
  disabled = false,
  variant = 'dark-orange',
  brushStyle = 'primary',
  size = 'lg',
  className = '',
}: BrushButtonProps) {
  const styles = VARIANT_CLASSES[variant];
  const maskUrl =
    brushStyle === 'alt' ? 'url(/brand/btn-brush-alt.svg)' : 'url(/brand/btn-brush.svg)';

  const inner = (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 drop-shadow-[0_8px_16px_rgba(24,24,27,0.22)]"
      >
        <span
          className={`block h-full w-full transition-colors duration-200 ${styles.paint}`}
          style={{
            maskImage: maskUrl,
            WebkitMaskImage: maskUrl,
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center',
            WebkitMaskPosition: 'center',
          }}
        />
      </span>
      <span
        className={`relative z-10 inline-flex items-center justify-center gap-2 font-black tracking-tight transition-colors duration-200 ${styles.text}`}
      >
        {children}
      </span>
    </>
  );

  const baseClass = `group relative inline-flex items-center justify-center cursor-pointer select-none disabled:opacity-55 disabled:cursor-not-allowed ${SIZE_CLASSES[size]} ${className}`;

  if (href) {
    return (
      <motion.div
        whileHover={{ scale: 1.03, y: -1 }}
        whileTap={{ scale: 0.97 }}
        className="inline-block"
      >
        <Link href={href} className={baseClass}>
          {inner}
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={baseClass}
    >
      {inner}
    </motion.button>
  );
}
