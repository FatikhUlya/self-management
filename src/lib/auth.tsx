'use client';

// Who is signed in. With Supabase not configured the app runs in local mode
// (data in this browser) and there is no sign-in.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase as supabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';

// The users and financial_accounts rows are written before the typed tables exist for this user.
const supabase = supabaseClient as any;

/** Accounts a new cloud account starts with (as the app always has). */
const STARTER_ACCOUNTS = ['Tunai', 'Bank BCA', 'Bank Mandiri', 'GoPay', 'OVO', 'ShopeePay'];

interface AuthValue {
  user: User | null;
  /** True until the session is known and the account row is ready. */
  loading: boolean;
  /** Supabase is configured: data lives in the cloud and needs sign-in. */
  isDbConnected: boolean;
  /** The account row could not be prepared (network or database); data would fail to save. */
  setupError: string | null;
  retrySetup: () => void;
  signIn: (email: string, password: string) => Promise<{ error: unknown }>;
  signUp: (email: string, password: string) => Promise<{ error: unknown }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Every table points at public.users, so the row must exist before anything is saved. */
async function prepareAccount(user: User): Promise<string | null> {
  const { error } = await supabase.from('users').upsert({ id: user.id, email: user.email }, { onConflict: 'id' });
  if (error) {
    console.error('[auth] users row', error);
    return error.message || 'error';
  }
  const { data: accounts, error: accErr } = await supabase.from('financial_accounts').select('id').eq('user_id', user.id).limit(1);
  if (!accErr && accounts && accounts.length === 0) {
    const { error: seedErr } = await supabase.from('financial_accounts').insert(STARTER_ACCOUNTS.map((name) => ({ user_id: user.id, name })));
    if (seedErr) console.error('[auth] starter accounts', seedErr);
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isDbConnected] = useState(() => isSupabaseConfigured());
  const [user, setUser] = useState<User | null>(null);
  const [resolved, setResolved] = useState(!isDbConnected);
  const [preparedFor, setPreparedFor] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isDbConnected) return;
    supabaseClient.auth
      .getSession()
      .then(({ data }) => setUser(data.session?.user ?? null))
      .catch((err) => console.error('[auth] session', err))
      .finally(() => setResolved(true));
    const { data } = supabaseClient.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, [isDbConnected]);

  const userId = user?.id ?? null;
  useEffect(() => {
    if (!user || !userId) return;
    let live = true;
    setSetupError(null);
    prepareAccount(user).then((err) => {
      if (!live) return;
      setSetupError(err);
      if (!err) setPreparedFor(userId);
    });
    return () => {
      live = false;
    };
    // Only when the signed-in person changes (token refreshes hand out a new user object).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, attempt]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (!error && data?.user) setUser(data.user);
    return { error };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (!error && data?.user) setUser(data.user);
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    await supabaseClient.auth.signOut();
    setUser(null);
    setPreparedFor(null);
  }, []);

  const retrySetup = useCallback(() => setAttempt((n) => n + 1), []);

  const loading = !resolved || (userId != null && preparedFor !== userId && !setupError);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, isDbConnected, setupError, retrySetup, signIn, signUp, signOut }),
    [user, loading, isDbConnected, setupError, retrySetup, signIn, signUp, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
