import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge the custom type scale (tailwind.config.ts), otherwise
// text-caption and text-fg look like two colors and one is dropped.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['caption', 'title-sm', 'title', 'h1', 'h1-lg', 'figure', 'eyebrow', 'display', 'score'] }],
    },
  },
});

/** Join class names; later Tailwind classes win over earlier conflicting ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** A UUID (with a valid v4 fallback where crypto.randomUUID is missing). */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Returns the URL only if it is http(s); blocks javascript:, data: and similar schemes. */
export function safeExternalUrl(url: string | null | undefined): string | undefined {
  let v = String(url ?? '').trim();
  if (!v) return undefined;
  // "Tokopedia https://…" → take the URL part
  const inner = v.match(/https?:\/\/\S+/i);
  if (inner) v = inner[0];
  // Bare domains like "tokopedia.com/x" or "www.x.com" get https://
  else if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v)) v = `https://${v}`;
  try {
    const parsed = new URL(v);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}
