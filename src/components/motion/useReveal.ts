'use client';

import * as React from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { prefersReducedMotion } from './SmoothScroll';

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Elements marked data-reveal (every Card and List) fade up as they scroll
 * into view, in small staggered batches. Runs again on every route, and
 * picks up cards that appear later (data loaded, item added).
 *
 * - Pages render in the browser after sign-in (the server only sends the
 *   loading skeleton), so hiding cards before they animate never hides
 *   anything the visitor has already seen.
 * - A new card is hidden at once, but its trigger is made only once the
 *   layout has been calm for a moment: a card that grows when its data
 *   arrives is measured at its real position.
 * - When the page changes height later (other year, other period), waiting
 *   triggers are measured again, or they could sit below the end of the page.
 * - Only opacity and position change, so hidden items stay focusable;
 *   focusing one scrolls it into view, which reveals it.
 * - Nothing moves when the OS asks for reduced motion.
 */
export function useReveal(scope: React.RefObject<HTMLElement>, routeKey: string) {
  useGSAP(
    (_context, contextSafe) => {
      const root = scope.current;
      if (!root || prefersReducedMotion() || !contextSafe) return;

      const seen = new WeakSet<Element>();
      let pending: HTMLElement[] = [];
      let settle: ReturnType<typeof setTimeout> | undefined;

      const flush = contextSafe(() => {
        const batch = pending.filter((el) => el.isConnected);
        pending = [];
        if (!batch.length) return;
        ScrollTrigger.batch(batch, {
          start: 'top 95%',
          once: true,
          onEnter: (entered) =>
            gsap.to(entered, {
              opacity: 1,
              y: 0,
              duration: 0.6,
              ease: 'power3.out',
              stagger: 0.07,
              overwrite: true,
              // A leftover transform would trap fixed children and add a stacking context.
              clearProps: 'transform',
            }),
        });
      });

      const scan = contextSafe(() => {
        const fresh = gsap.utils
          .toArray<HTMLElement>('[data-reveal]', root)
          .filter((el) => !seen.has(el))
          // Nested cards move with their parent.
          .filter((el) => !el.parentElement?.closest('[data-reveal]'));
        if (fresh.length) {
          fresh.forEach((el) => seen.add(el));
          gsap.set(fresh, { opacity: 0, y: 20 });
          pending.push(...fresh);
        }
        clearTimeout(settle);
        settle = setTimeout(flush, 120);
      });

      scan();
      const observer = new MutationObserver(scan);
      observer.observe(root, { childList: true, subtree: true });

      let remeasure: ReturnType<typeof setTimeout> | undefined;
      const resize = new ResizeObserver(() => {
        clearTimeout(remeasure);
        remeasure = setTimeout(() => ScrollTrigger.refresh(), 120);
      });
      resize.observe(root);
      return () => {
        observer.disconnect();
        resize.disconnect();
        clearTimeout(settle);
        clearTimeout(remeasure);
      };
    },
    { scope, dependencies: [routeKey], revertOnUpdate: true },
  );
}
