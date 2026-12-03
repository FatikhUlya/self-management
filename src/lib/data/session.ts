// Who the data belongs to and where it lives. Set once auth is known
// (see components/providers/DataSessionSync.tsx); every store reads it.
export type DataSession =
  | { mode: 'remote'; userId: string }
  | { mode: 'local'; userId: 'local' };

let current: DataSession | null = null;
const listeners = new Set<() => void>();

export function getDataSession(): DataSession | null {
  return current;
}

export function setDataSession(next: DataSession | null) {
  if (current?.mode === next?.mode && current?.userId === next?.userId) return;
  current = next;
  listeners.forEach((fn) => fn());
}

export function onDataSessionChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
