'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

interface AccentBaseProps {
  className?: string;
  color?: string;
}

/**
 * Hand-drawn marker circle animated on scroll (`pathLength` draw-in) to wrap key words.
 */
export function MarkerCircle({
  children,
  className = '',
  color = '#FDE68A',
}: {
  children: ReactNode;
  className?: string;
  color?: string;
}) {
  return (
    <span className={`relative inline-block px-3 py-0.5 ${className}`}>
      <span className="relative z-10">{children}</span>
      <svg
        viewBox="0 0 220 82"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-2 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+16px)] z-0 overflow-visible"
      >
        <motion.path
          d="M22 18 C64 4, 174 3, 206 24 C224 36, 208 69, 150 75 C82 81, 14 70, 9 43 C5 23, 40 12, 108 11"
          stroke={color}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.4 }}
          whileInView={{ pathLength: 1, opacity: 0.95 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </span>
  );
}

/**
 * Hand-drawn rough double marker underline animated cleanly on scroll.
 */
export function DoubleUnderline({
  children,
  className = '',
  color = '#FDE68A',
}: {
  children: ReactNode;
  className?: string;
  color?: string;
}) {
  return (
    <span className={`relative inline-block pb-2.5 ${className}`}>
      <span className="relative z-10">{children}</span>
      <svg
        viewBox="0 0 260 28"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-0.5 left-0 h-4 sm:h-5 w-full overflow-visible"
      >
        <motion.path
          d="M4 11 C76 5, 184 5, 255 10"
          stroke={color}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.5 }}
          whileInView={{ pathLength: 1, opacity: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M14 21 C90 15, 196 15, 246 20"
          stroke={color}
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.4 }}
          whileInView={{ pathLength: 1, opacity: 0.92 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </span>
  );
}

/**
 * Playful hand-sketched curved arrow pointing toward primary CTAs.
 */
export function CurvedHandArrow({
  className = '',
  color = '#FDE68A',
  label,
  direction = 'down-right',
}: AccentBaseProps & { label?: string; direction?: 'down-right' | 'down-left' }) {
  const flipped = direction === 'down-left';
  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 108 52"
        fill="none"
        aria-hidden="true"
        className={`h-10 w-20 shrink-0 overflow-visible ${flipped ? 'scale-x-[-1]' : ''}`}
      >
        <motion.path
          d="M8 10 C32 4, 62 12, 74 42"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M60 35 L75 44 L82 28"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.35, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      {label && (
        <span className="-rotate-2 rounded-lg border border-white/25 bg-black/25 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#FDE68A]">
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * High-contrast tilted sticker badge with subtle hover tilt animation & optional brush frame.
 */
export function TiltedSticker({
  children,
  tilt = -3,
  hoverTilt = 3,
  bgClass = 'bg-[#FAF8F5]',
  textClass = 'text-[#18181B]',
  useBrushFrame = false,
  className = '',
}: {
  children: ReactNode;
  tilt?: number;
  hoverTilt?: number;
  bgClass?: string;
  textClass?: string;
  useBrushFrame?: boolean;
  className?: string;
}) {
  if (useBrushFrame) {
    return (
      <motion.span
        initial={{ rotate: tilt }}
        whileHover={{ rotate: hoverTilt, scale: 1.07, y: -2 }}
        transition={{ type: 'spring', stiffness: 360, damping: 18 }}
        className={`relative inline-flex cursor-default items-center justify-center px-5 py-2 text-[10px] font-black uppercase tracking-wider ${textClass} ${className}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${bgClass}`}
          style={{
            maskImage: 'url(/brand/brush-frame.svg)',
            WebkitMaskImage: 'url(/brand/brush-frame.svg)',
            maskSize: '100% 100%',
            WebkitMaskSize: '100% 100%',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
          }}
        />
        <span className="relative z-10">{children}</span>
      </motion.span>
    );
  }

  return (
    <motion.span
      initial={{ rotate: tilt }}
      whileHover={{ rotate: hoverTilt, scale: 1.07, y: -2 }}
      transition={{ type: 'spring', stiffness: 360, damping: 18 }}
      className={`inline-flex cursor-default items-center rounded-xl border-2 border-dashed border-[#18181B] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider shadow-[3px_3px_0px_#18181B] ${bgClass} ${textClass} ${className}`}
    >
      {children}
    </motion.span>
  );
}

/**
 * Subtle hand-drawn sparkle bursts + halftone dot doodles for Hero and Pricing framing.
 */
export function SparkleDoodleBurst({
  className = '',
  color = '#FDE68A',
}: AccentBaseProps) {
  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-visible ${className}`}
    >
      <motion.path
        d="M46 10 C47 28, 47 36, 46 54 M25 32 C41 31, 51 31, 67 32"
        stroke={color}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        whileInView={{ pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M75 56 C75 66, 75 72, 75 82 M62 69 C71 68, 79 68, 88 69"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        whileInView={{ pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      />
      <circle cx="18" cy="64" r="3" fill={color} fillOpacity="0.8" />
      <circle cx="29" cy="75" r="2.2" fill={color} fillOpacity="0.65" />
      <circle cx="15" cy="78" r="1.8" fill={color} fillOpacity="0.5" />
      <circle cx="78" cy="20" r="2.5" fill={color} fillOpacity="0.75" />
    </svg>
  );
}
