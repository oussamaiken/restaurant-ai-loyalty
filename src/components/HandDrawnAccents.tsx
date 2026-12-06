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
        <span className="-rotate-2 rounded-lg border border-[#18181B]/40 bg-[#18181B] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#FDE68A] shadow-xs">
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

/**
 * Custom Step 01 Vector: Isometric QR stand card with warm gold laser scan line.
 */
export function StepQrScanIcon({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Stand shadow base */}
      <ellipse cx="32" cy="56" rx="18" ry="3.5" fill="#EA580C" fillOpacity="0.28" />
      {/* Back tilt card */}
      <path
        d="M19 14 C19 11.8 20.8 10 23 10 L43 10 C45.2 10 47 11.8 47 14 L49 50 L17 50 Z"
        fill="#FAF8F5"
        stroke="#EA580C"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Top orange accent bar */}
      <path d="M20.5 14.5 H45.5" stroke="#EA580C" strokeWidth="3.5" strokeLinecap="round" />
      {/* QR Finder squares */}
      <rect x="23" y="21" width="7.5" height="7.5" rx="1.5" stroke="#18181B" strokeWidth="2.4" />
      <rect x="25.8" y="23.8" width="2" height="2" fill="#EA580C" />
      <rect x="35.5" y="21" width="7.5" height="7.5" rx="1.5" stroke="#18181B" strokeWidth="2.4" />
      <rect x="38.3" y="23.8" width="2" height="2" fill="#EA580C" />
      <rect x="23" y="34" width="7.5" height="7.5" rx="1.5" stroke="#18181B" strokeWidth="2.4" />
      <rect x="25.8" y="36.8" width="2" height="2" fill="#18181B" />
      {/* QR data pixels */}
      <rect x="35.5" y="34.5" width="3" height="3" rx="0.6" fill="#18181B" />
      <rect x="40" y="34.5" width="3" height="3" rx="0.6" fill="#EA580C" />
      <rect x="35.5" y="39" width="7.5" height="2.8" rx="0.8" fill="#18181B" />
      {/* Warm gold scan laser line */}
      <path d="M14 31.5 H52" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
      {/* Corner sparkle */}
      <path
        d="M52 10 L53.2 13.5 L56.8 14.7 L53.2 15.9 L52 19.4 L50.8 15.9 L47.2 14.7 L50.8 13.5 Z"
        fill="#F59E0B"
      />
    </svg>
  );
}

/**
 * Custom Step 02 Vector: Spinning prize wheel paired with AI sparkle burst.
 */
export function StepWheelAiIcon({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Wheel segments */}
      <circle cx="29" cy="35" r="20" fill="#18181B" stroke="#FAF8F5" strokeWidth="2.2" />
      <path d="M29 35 L29 17 A18 18 0 0 1 47 35 Z" fill="#EA580C" />
      <path d="M29 35 L47 35 A18 18 0 0 1 29 53 Z" fill="#F59E0B" />
      <path d="M29 35 L29 53 A18 18 0 0 1 11 35 Z" fill="#FAF8F5" />
      <path d="M29 35 L11 35 A18 18 0 0 1 29 17 Z" fill="#FB923C" />
      {/* Center cap */}
      <circle cx="29" cy="35" r="5.5" fill="#18181B" stroke="#FAF8F5" strokeWidth="2" />
      <circle cx="29" cy="35" r="2.2" fill="#F59E0B" />
      {/* Top pointer */}
      <path d="M29 18 L25 11.5 H33 Z" fill="#F59E0B" stroke="#18181B" strokeWidth="1.5" strokeLinejoin="round" />
      {/* AI 4-point sparkle top-right */}
      <path
        d="M50 8 L52.2 14.5 L58.8 16.8 L52.2 19 L50 25.5 L47.8 19 L41.2 16.8 L47.8 14.5 Z"
        fill="#F59E0B"
        stroke="#FAF8F5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="55" cy="28" r="2.2" fill="#EA580C" />
    </svg>
  );
}

/**
 * Custom Step 03 Vector: 5-star Google review shield in cream, orange, and warm gold.
 */
export function StepReviewShieldIcon({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      {/* Shield body */}
      <path
        d="M32 8 L51 15.2 V30.5 C51 42.6 42.9 51.9 32 56 C21.1 51.9 13 42.6 13 30.5 V15.2 Z"
        fill="#FAF8F5"
        stroke="#EA580C"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Inner dark seal */}
      <path
        d="M32 13.5 L46 19 V30 C46 39.2 39.9 46.6 32 50 C24.1 46.6 18 39.2 18 30 V19 Z"
        fill="#18181B"
      />
      {/* Hero Gold Star */}
      <path
        d="M32 20.5 L34.9 26.4 L41.4 27.3 L36.7 31.9 L37.8 38.4 L32 35.3 L26.2 38.4 L27.3 31.9 L22.6 27.3 L29.1 26.4 Z"
        fill="#F59E0B"
        stroke="#FAF8F5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* 5-star gold review ribbon bottom */}
      <rect x="14" y="42" width="36" height="10" rx="5" fill="#EA580C" stroke="#18181B" strokeWidth="1.8" />
      <circle cx="21" cy="47" r="1.6" fill="#F59E0B" />
      <circle cx="26.5" cy="47" r="1.6" fill="#FAF8F5" />
      <circle cx="32" cy="47" r="1.6" fill="#F59E0B" />
      <circle cx="37.5" cy="47" r="1.6" fill="#FAF8F5" />
      <circle cx="43" cy="47" r="1.6" fill="#F59E0B" />
    </svg>
  );
}

/**
 * Hand-drawn curved horizontal connector arrow placed between desktop step cards.
 */
export function StepConnectorArrow({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 68 32"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-visible ${className}`}
    >
      <motion.path
        d="M4 20 C20 6, 42 6, 58 17"
        stroke="#F59E0B"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeDasharray="4 4"
        initial={{ pathLength: 0, opacity: 0.4 }}
        whileInView={{ pathLength: 1, opacity: 0.9 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M50 11 L60 18 L51 24"
        stroke="#EA580C"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        whileInView={{ pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.4, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}
