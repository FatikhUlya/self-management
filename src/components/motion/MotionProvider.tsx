'use client';

import { LazyMotion, MotionConfig, domMax } from 'motion/react';

/**
 * Motion for component animation (sliding active pills, toasts, numbers).
 * Use `m.*` from 'motion/react', never `motion.*`: LazyMotion keeps the
 * bundle small and `strict` fails loudly if a full `motion.*` slips in.
 * reducedMotion="user": the OS "reduce motion" setting turns movement off.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
