'use client';

import * as React from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/** True when the OS asks for less motion. Checked once per mount. */
export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lenis smooth scroll for the page, driven by the GSAP ticker so
 * ScrollTrigger and Lenis read the same scroll position.
 * - Off when the OS asks for reduced motion.
 * - Sheets, menus and anything marked data-lenis-prevent scroll natively.
 * - Paused while a sheet or dialog locks the page (Radix sets data-scroll-locked).
 */
export function SmoothScroll() {
  React.useEffect(() => {
    if (prefersReducedMotion()) return;

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.12,
      prevent: (node) => !!node.closest('[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper], [data-lenis-prevent]'),
    });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const body = document.body;
    const sync = () => (body.hasAttribute('data-scroll-locked') ? lenis.stop() : lenis.start());
    const observer = new MutationObserver(sync);
    observer.observe(body, { attributes: true, attributeFilter: ['data-scroll-locked'] });

    return () => {
      observer.disconnect();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return null;
}
