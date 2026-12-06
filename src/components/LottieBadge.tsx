'use client';

import dynamic from 'next/dynamic';
import type { LottieProps } from 'lottie-react';
import qrSparkAnimation from '../../public/lottie/qr-spark.json';
import stepScanAnimation from '../../public/lottie/step-scan.json';
import stepWheelAnimation from '../../public/lottie/step-wheel.json';
import stepStarAnimation from '../../public/lottie/step-star.json';

const DynamicLottie = dynamic(
  () => import('lottie-react').then((mod) => mod.Lottie),
  { ssr: false }
) as React.ComponentType<LottieProps>;

export type LottieAnimationName =
  | 'qr-spark'
  | 'step-scan'
  | 'step-wheel'
  | 'step-star'
  | 'qr-phone-scan';

const ANIMATION_MAP: Record<LottieAnimationName, string | object> = {
  'qr-spark': qrSparkAnimation,
  'step-scan': stepScanAnimation,
  'step-wheel': stepWheelAnimation,
  'step-star': stepStarAnimation,
  'qr-phone-scan': '/lottie/qr-phone-scan.json',
};

interface LottieBadgeProps {
  name: LottieAnimationName;
  className?: string;
}

export function LottieBadge({ name, className = 'h-12 w-12' }: LottieBadgeProps) {
  return (
    <div className={`${className} shrink-0`} aria-hidden="true">
      <DynamicLottie src={ANIMATION_MAP[name]} loop autoplay className="h-full w-full" />
    </div>
  );
}
