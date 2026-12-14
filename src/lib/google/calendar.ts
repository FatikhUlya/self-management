// Google Calendar, called straight from the browser with the user's token.
//
// Rules (docs/REDESIGN-PLAN.md §2.3.7):
//  * Google events are read live for the range on screen, never copied.
//  * A failed read throws; nothing local is ever removed because of it.
//  * Life OS only changes or deletes events it created, which carry
//    extendedProperties.private.lifeosId.
//  * Scope is calendar.events only.
//  * Signed in (Supabase): the refresh token is kept, encrypted, on the server
//    (migration 034). Every device gets a fresh access token from
//    /api/google/token without a popup, so the connection follows the account.
//  * Local mode, or a deployment without GOOGLE_CLIENT_SECRET: the old
//    per-browser token, renewed without a prompt when the browser allows it.
import { addDays, toISODate } from '@/lib/date';
import { authJsonHeaders, isSupabaseConfigured } from '@/lib/supabase/client';

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const TOKEN_KEY = 'lifeos:gcal:token';
const CONNECTED_KEY = 'lifeos:gcal:connected';

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(CLIENT_ID) && CLIENT_ID !== 'your-google-client-id.apps.googleusercontent.com';
}

// ── Connection state, shared by every screen ────────────────

export type GoogleStatus =
  | 'unconfigured' // no client id in this deployment
  | 'disconnected' // never connected, or disconnected on purpose
  | 'connected' // token valid
  | 'expired'; // was connected; the token ran out and could not be renewed silently

interface Token {
  value: string;
  expiresAt: number;
}

let status: GoogleStatus = 'disconnected';
let token: Token | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function readToken(): Token | null {
  try {
    const t = JSON.parse(window.localStorage.getItem(TOKEN_KEY) ?? 'null') as Token | null;
    return t && typeof t.value === 'string' && typeof t.expiresAt === 'number' ? t : null;
  } catch {
    return null;
  }
}

function setStatus(next: GoogleStatus) {
  if (status !== next) {
    status = next;
    emit();
  }
}

let initialised = false;
function init() {
  if (initialised || typeof window === 'undefined') return;
  initialised = true;
  if (!isGoogleCalendarConfigured()) {
    status = 'unconfigured';
    return;
  }
  // Tokens from the old integration (1 hour, separate keys) are dropped.
  window.localStorage.removeItem('gcal_access_token');
  window.localStorage.removeItem('gcal_token_expiry');
  token = readToken();
  const wasConnected = window.localStorage.getItem(CONNECTED_KEY) === 'true';
  status = token && token.expiresAt > Date.now() + 60_000 ? 'connected' : wasConnected ? 'expired' : 'disconnected';
  // On the server the connection may already exist (made on another device),
  // or may still be valid when this browser's copy ran out.
  if (serverMode() && status !== 'connected') status = wasConnected ? 'connected' : 'disconnected';
}

// ── Server-kept connection (signed-in mode) ─────────────────

/** Turns false for the session when the deployment has no server secret. */
let serverAvailable = true;
const serverMode = () => isSupabaseConfigured() && serverAvailable;

type ServerToken = { connected: true; access_token: string; expires_in: number } | { connected: false; reason: 'none' | 'revoked' };

async function serverToken(): Promise<ServerToken | 'unavailable'> {
  let res: Response;
  try {
    res = await fetch('/api/google/token', { method: 'POST', headers: await authJsonHeaders(), signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new GoogleError('network', e instanceof Error ? e.message : 'Network error');
  }
  if (res.status === 501) return 'unavailable';
  if (!res.ok) throw new GoogleError(res.status === 401 ? 'auth' : 'http', `Token ${res.status}`, res.status);
  return (await res.json()) as ServerToken;
}

/**
 * Asks the server whether this account is connected. Called once the user is
 * signed in, so a connection made on another device shows here at once.
 */
export async function checkGoogleConnection(): Promise<void> {
  init();
  if (status === 'unconfigured' || !serverMode()) return;
  if (token && token.expiresAt > Date.now() + 60_000) return;
  await accessToken().catch(() => undefined);
}

export function getGoogleStatus(): GoogleStatus {
  init();
  return status;
}

export function subscribeGoogleStatus(fn: () => void): () => void {
  init();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ── Google Identity Services token client ───────────────────

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}

interface GisTokenClient {
  requestAccessToken(options: { prompt: '' | 'consent' }): void;
}

interface GisWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient(config: {
          client_id: string;
          scope: string;
          callback: (r: TokenResponse) => void;
          error_callback?: (e: { type?: string; message?: string }) => void;
        }): GisTokenClient;
        initCodeClient(config: {
          client_id: string;
          scope: string;
          ux_mode: 'popup';
          callback: (r: { code?: string; error?: string }) => void;
          error_callback?: (e: { type?: string; message?: string }) => void;
        }): { requestCode(): void };
        revoke(token: string, done?: () => void): void;
      };
    };
  };
}

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if ((window as unknown as GisWindow).google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoading = null;
      reject(new GoogleError('script', 'Google sign-in script could not load'));
    };
    document.head.appendChild(script);
  });
  return gisLoading;
}

function requestToken(prompt: '' | 'consent'): Promise<Token> {
  return loadGis().then(
    () =>
      new Promise<Token>((resolve, reject) => {
        const oauth2 = (window as unknown as GisWindow).google!.accounts!.oauth2!;
        const timer = window.setTimeout(() => reject(new GoogleError('timeout', 'Google sign-in did not answer')), 60_000);
        const client = oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          callback: (r) => {
            window.clearTimeout(timer);
            if (r.error || !r.access_token) return reject(new GoogleError('auth', r.error ?? 'No access token'));
            resolve({ value: r.access_token, expiresAt: Date.now() + Number(r.expires_in ?? 3600) * 1000 });
          },
          error_callback: (e) => {
            window.clearTimeout(timer);
            reject(new GoogleError('auth', e.type ?? e.message ?? 'Sign-in closed'));
          },
        });
        client.requestAccessToken({ prompt });
      }),
  );
}

function storeToken(t: Token) {
  token = t;
  window.localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  window.localStorage.setItem(CONNECTED_KEY, 'true');
  setStatus('connected');
}

/** Opens Google's window and returns the one-time code for the server. */
function requestCode(): Promise<string> {
  return loadGis().then(
    () =>
      new Promise<string>((resolve, reject) => {
        const oauth2 = (window as unknown as GisWindow).google!.accounts!.oauth2!;
        const timer = window.setTimeout(() => reject(new GoogleError('timeout', 'Google sign-in did not answer')), 120_000);
        const client = oauth2.initCodeClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          ux_mode: 'popup',
          callback: (r) => {
            window.clearTimeout(timer);
            if (r.error || !r.code) return reject(new GoogleError('auth', r.error ?? 'No code'));
            resolve(r.code);
          },
          error_callback: (e) => {
            window.clearTimeout(timer);
            reject(new GoogleError('auth', e.type ?? e.message ?? 'Sign-in closed'));
          },
        });
        client.requestCode();
      }),
  );
}

/** Why a connect attempt failed, for the message shown. */
export type ConnectProblem = 'again' | 'scope' | 'other';
export class GoogleConnectError extends Error {
  constructor(readonly problem: ConnectProblem) {
    super(problem);
    this.name = 'GoogleConnectError';
  }
}

/** Connect (or reconnect). Call from a click: it opens Google's window. */
export async function connectGoogle(): Promise<void> {
  init();
  if (serverMode()) {
    const code = await requestCode();
    const res = await fetch('/api/google/connect', { method: 'POST', headers: await authJsonHeaders(), body: JSON.stringify({ code }) });
    if (res.status !== 501) {
      const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
      if (body.error === 'no_refresh_token') throw new GoogleConnectError('again');
      if (body.error === 'scope_missing') throw new GoogleConnectError('scope');
      if (!res.ok || !body.access_token) throw new GoogleConnectError('other');
      storeToken({ value: body.access_token, expiresAt: Date.now() + Number(body.expires_in ?? 3600) * 1000 });
      return;
    }
    serverAvailable = false;
  }
  const first = window.localStorage.getItem(CONNECTED_KEY) !== 'true';
  storeToken(await requestToken(first ? 'consent' : ''));
}

/** Disconnect: revoke the token and forget it on this device. */
export function disconnectGoogle(): void {
  init();
  const current = token?.value;
  token = null;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(CONNECTED_KEY);
  setStatus(isGoogleCalendarConfigured() ? 'disconnected' : 'unconfigured');
  if (serverMode()) void authJsonHeaders().then((headers) => fetch('/api/google/connect', { method: 'DELETE', headers })).catch(() => undefined);
  if (current) void loadGis().then(() => (window as unknown as GisWindow).google?.accounts?.oauth2?.revoke(current)).catch(() => undefined);
}

let renewing: Promise<string> | null = null;
/** A valid token, renewed without a prompt when it is about to expire. */
async function accessToken(): Promise<string> {
  init();
  if (status === 'unconfigured') throw new GoogleError('unconfigured', 'Google Calendar is not set up');
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  if (serverMode()) {
    if (renewing) return renewing;
    const attempt: Promise<string> = serverToken()
      .then((r) => {
        if (r === 'unavailable') {
          // No server secret in this deployment: use the per-browser token.
          serverAvailable = false;
          if (renewing === attempt) renewing = null;
          return accessToken();
        }
        if (!r.connected) {
          token = null;
          window.localStorage.removeItem(TOKEN_KEY);
          if (r.reason === 'revoked') setStatus('expired');
          else {
            window.localStorage.removeItem(CONNECTED_KEY);
            setStatus('disconnected');
          }
          throw new GoogleError(r.reason === 'revoked' ? 'expired' : 'disconnected', 'Not connected');
        }
        storeToken({ value: r.access_token, expiresAt: Date.now() + Number(r.expires_in) * 1000 });
        return r.access_token;
      })
      .finally(() => {
        if (renewing === attempt) renewing = null;
      });
    renewing = attempt;
    return attempt;
  }
  if (status === 'disconnected') throw new GoogleError('disconnected', 'Not connected');
  renewing ??= requestToken('')
    .then((t) => {
      storeToken(t);
      return t.value;
    })
    .catch((e) => {
      token = null;
      setStatus('expired');
      throw e instanceof GoogleError ? e : new GoogleError('expired', String(e));
    })
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

// ── REST calls ──────────────────────────────────────────────

class GoogleError extends Error {
  constructor(readonly kind: 'unconfigured' | 'disconnected' | 'expired' | 'auth' | 'script' | 'timeout' | 'network' | 'http', message: string, readonly status?: number) {
    super(message);
    this.name = 'GoogleError';
  }
}

async function call<T>(path: string, init: RequestInit = {}, retried = false): Promise<T | null> {
  const value = await accessToken();
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${value}`, 'Content-Type': 'application/json', ...init.headers },
      signal: init.signal ?? AbortSignal.timeout(20_000),
    });
  } catch (e) {
    throw new GoogleError('network', e instanceof Error ? e.message : 'Network error');
  }
  if (res.status === 401 && !retried) {
    // Token revoked or expired early: renew once, then retry.
    token = null;
    return call<T>(path, init, true);
  }
  if (res.status === 204) return null;
  if (!res.ok) throw new GoogleError('http', `Google Calendar ${res.status}`, res.status);
  return (await res.json()) as T;
}

/** An event as Google returns it (the fields Life OS uses). */
export interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
}

/** All events between two days (inclusive), every page. Throws on failure. */
export async function listGoogleEvents(from: string, to: string): Promise<GoogleEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date(`${from}T00:00:00`).toISOString(),
    timeMax: new Date(`${addDays(to, 1)}T00:00:00`).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
    showDeleted: 'false',
  });
  const items: GoogleEvent[] = [];
  let pageToken: string | undefined;
  do {
    if (pageToken) params.set('pageToken', pageToken);
    const page = await call<{ items?: GoogleEvent[]; nextPageToken?: string }>(`?${params}`);
    items.push(...(page?.items ?? []).filter((e) => e.status !== 'cancelled'));
    pageToken = page?.nextPageToken;
  } while (pageToken);
  return items;
}

/** Local date and time of a Google event, for showing it next to Life OS items. */
export function googleEventTimes(e: GoogleEvent): { date: string; endDate: string; start: string | null; end: string | null; allDay: boolean } {
  if (e.start.date) {
    // All-day: Google's end date is exclusive.
    const endDate = e.end.date ? addDays(e.end.date, -1) : e.start.date;
    return { date: e.start.date, endDate: endDate < e.start.date ? e.start.date : endDate, start: null, end: null, allDay: true };
  }
  const s = new Date(e.start.dateTime!);
  const en = new Date(e.end.dateTime ?? e.start.dateTime!);
  const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { date: toISODate(s), endDate: toISODate(en), start: hm(s), end: hm(en), allDay: false };
}

export const lifeosIdOf = (e: GoogleEvent): string | undefined => e.extendedProperties?.private?.lifeosId;

/** What Life OS sends: an item with a date and either times or all-day. */
export interface OutgoingEvent {
  lifeosId: string;
  title: string;
  notes?: string | null;
  date: string;
  endDate?: string | null;
  allDay: boolean;
  start?: string | null;
  end?: string | null;
}

function toGoogleBody(item: OutgoingEvent) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lastDay = item.endDate && item.endDate > item.date ? item.endDate : item.date;
  let start: Record<string, string>;
  let end: Record<string, string>;
  if (item.allDay || !item.start) {
    start = { date: item.date };
    end = { date: addDays(lastDay, 1) };
  } else {
    const s = item.start.slice(0, 5);
    let e = item.end?.slice(0, 5) || null;
    let endDay = lastDay;
    if (lastDay === item.date) {
      // One day: no end means one hour; an end at or before the start means past midnight.
      if (!e) e = plusOneHour(s);
      if (e <= s) endDay = addDays(item.date, 1);
    } else if (!e) {
      e = s;
    }
    start = { dateTime: `${item.date}T${s}:00`, timeZone };
    end = { dateTime: `${endDay}T${e}:00`, timeZone };
  }
  return {
    summary: item.title,
    description: item.notes ?? '',
    start,
    end,
    extendedProperties: { private: { lifeosId: item.lifeosId } },
  };
}

function plusOneHour(hm: string): string {
  const [h, m] = hm.split(':').map(Number);
  return `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Creates the event, or updates it when Life OS made it. Returns the Google id. */
export async function saveGoogleEvent(item: OutgoingEvent, googleId?: string | null): Promise<string> {
  const body = JSON.stringify(toGoogleBody(item));
  if (googleId) {
    const existing = await getOwnEvent(googleId, item.lifeosId);
    if (existing) {
      await call(`/${encodeURIComponent(googleId)}`, { method: 'PUT', body });
      return googleId;
    }
    // Gone, or not ours (an old untagged copy): make our own.
  }
  const created = await call<GoogleEvent>('', { method: 'POST', body });
  return created!.id;
}

/** Deletes the event only when Life OS made it for this item. */
export async function deleteGoogleEvent(googleId: string, lifeosId: string): Promise<void> {
  const existing = await getOwnEvent(googleId, lifeosId);
  if (!existing) return;
  try {
    await call(`/${encodeURIComponent(googleId)}`, { method: 'DELETE' });
  } catch (e) {
    if (e instanceof GoogleError && (e.status === 404 || e.status === 410)) return;
    throw e;
  }
}

async function getOwnEvent(googleId: string, lifeosId: string): Promise<GoogleEvent | null> {
  try {
    const e = await call<GoogleEvent>(`/${encodeURIComponent(googleId)}`);
    return e && e.status !== 'cancelled' && lifeosIdOf(e) === lifeosId ? e : null;
  } catch (e) {
    if (e instanceof GoogleError && (e.status === 404 || e.status === 410)) return null;
    throw e;
  }
}
