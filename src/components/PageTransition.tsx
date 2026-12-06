'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <>{children}</>;
  }

  return (
    <div className="relative min-h-screen">
      {/* Theatrical Two-Tone Curtain Wipe on Route Navigation */}
      <div
        key={`curtain-${pathname}`}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
      >
        <motion.div
          className="absolute inset-0 bg-[#EA580C]"
          initial={{ y: '0%' }}
          animate={{ y: '-105%' }}
          transition={{ duration: 0.52, ease: [0.77, 0, 0.175, 1] }}
        />
        <motion.div
          className="absolute inset-x-0 top-0 h-3 bg-[#18181B]"
          initial={{ y: '100vh' }}
          animate={{ y: '-105%' }}
          transition={{ duration: 0.52, ease: [0.77, 0, 0.175, 1] }}
        />
      </div>

      <motion.div
        key={`content-${pathname}`}
        initial={{ opacity: 0.9, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </div>
  );
}
