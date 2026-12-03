'use client';

import * as React from 'react';
import { animate, useReducedMotion } from 'motion/react';

export interface AnimatedNumberProps {
  value: number;
  /** Formats each frame, e.g. (n) => formatNumber(n, locale). Default: integer. */
  format?: (n: number) => string;
  className?: string;
}

/**
 * A number that counts to its new value. Screen readers get the final
 * value only; the moving digits are hidden from them.
 */
export function AnimatedNumber({ value, format, className }: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const fmt = React.useCallback((n: number) => (format ? format(n) : String(Math.round(n))), [format]);
  const from = React.useRef(0);
  const [shown, setShown] = React.useState(() => fmt(reduce ? value : 0));

  React.useEffect(() => {
    if (reduce) {
      setShown(fmt(value));
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.9,
      ease: [0.2, 0, 0, 1],
      onUpdate: (v) => setShown(fmt(Math.round(v))),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce, fmt]);

  return (
    <span className={className}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{fmt(value)}</span>
    </span>
  );
}
