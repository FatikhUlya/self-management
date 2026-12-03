// The iPhone Shortcut token (migration 031). Cloud mode only: the token lets
// the Shortcut reach this account's habits through /api/shortcut/habits.
import { supabase } from '@/lib/supabase/client';

export interface ShortcutStatus {
  created_at: string;
  last_used_at: string | null;
}

/** When the token was made and last used, or null when there is none. */
export async function getShortcutStatus(): Promise<ShortcutStatus | null> {
  const { data, error } = await supabase.from('shortcut_tokens').select('created_at, last_used_at').maybeSingle();
  if (error) throw error;
  return data;
}

/** Makes a new token (the old one stops working) and returns it. It is shown once. */
export async function createShortcutToken(): Promise<string> {
  const { data, error } = await supabase.rpc('create_shortcut_token' as never);
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('no_token');
  return data;
}

export async function revokeShortcutToken(): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('not_signed_in');
  const { error } = await supabase.from('shortcut_tokens').delete().eq('user_id', auth.user.id);
  if (error) throw error;
}

export const SHORTCUT_PATH = '/api/shortcut/habits';
