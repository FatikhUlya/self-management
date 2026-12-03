'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MODULES, moduleForPath, type ModuleId } from '@/lib/navigation';

const KEY = 'lifeos:ui:last-route';

/**
 * Remembers the last page visited in each module, so opening a module from
 * the navigation returns to the sub-page (and its query) the user left.
 */
export function useModuleLinks(): Record<ModuleId, string> {
  const pathname = usePathname();
  const [links, setLinks] = useState<Record<ModuleId, string>>(
    () => Object.fromEntries(MODULES.map((m) => [m.id, m.href])) as Record<ModuleId, string>,
  );

  useEffect(() => {
    let saved: Partial<Record<ModuleId, string>> = {};
    try {
      saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    } catch {
      /* ignore */
    }
    const current = moduleForPath(pathname);
    if (current && pathname) {
      saved[current.id] = pathname + window.location.search;
      window.localStorage.setItem(KEY, JSON.stringify(saved));
    }
    setLinks(
      Object.fromEntries(
        MODULES.map((m) => {
          const last = saved[m.id];
          // Ignore a remembered route that no longer belongs to the module.
          const valid = last && moduleForPath(last.split('?')[0])?.id === m.id;
          return [m.id, valid ? last : m.href];
        }),
      ) as Record<ModuleId, string>,
    );
  }, [pathname]);

  return links;
}
