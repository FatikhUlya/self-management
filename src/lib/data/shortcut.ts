// The iPhone Shortcut tokens. Cloud mode only. Each token does one thing:
// - habits (migration 031): list and check habits through /api/shortcut/habits
// - capture (migration 036): add an Inbox note through /api/shortcut/capture
import { supabase } from '@/lib/supabase/client';

export interface ShortcutStatus {
  created_at: string;
  last_used_at: string | null;
}

export type ShortcutKind = 'habits' | 'capture';

const TOKENS = {
  habits: { table: 'shortcut_tokens', create: 'create_shortcut_token' },
  capture: { table: 'capture_tokens', create: 'create_capture_token' },
} as const;

/** When the token was made and last used, or null when there is none. */
export async function getShortcutStatus(kind: ShortcutKind): Promise<ShortcutStatus | null> {
  const { data, error } = await supabase.from(TOKENS[kind].table).select('created_at, last_used_at').maybeSingle();
  if (error) throw error;
  return data;
}

/** Makes a new token (the old one stops working) and returns it. It is shown once. */
export async function createShortcutToken(kind: ShortcutKind): Promise<string> {
  const { data, error } = await supabase.rpc(TOKENS[kind].create as never);
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('no_token');
  return data;
}

export async function revokeShortcutToken(kind: ShortcutKind): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('not_signed_in');
  const { error } = await supabase.from(TOKENS[kind].table).delete().eq('user_id', auth.user.id);
  if (error) throw error;
}

export const SHORTCUT_PATH: Record<ShortcutKind, string> = {
  habits: '/api/shortcut/habits',
  capture: '/api/shortcut/capture',
};
