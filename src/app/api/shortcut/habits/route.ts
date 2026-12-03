// iPhone Shortcut for habits (migration 031).
//
//   GET  ?tz=Asia/Jakarta        → { "○ Minum air": "<id>", "✓ Baca": "<id>" }
//   POST ?tz=Asia/Jakarta&id=<id> → plain text for a notification
//
// Both take `Authorization: Bearer <token>` from Pengaturan → Shortcut iPhone.
// The token can only list and check habits; the database functions check it.
// The day is today in `tz` (the address in Settings carries the phone's zone);
// `date=YYYY-MM-DD` overrides it. POST also accepts { "id", "date" } as JSON.
// `lang=en` gives English text.
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const TEXT = {
  id: {
    not_configured: 'Shortcut butuh mode cloud (Supabase).',
    invalid_token: 'Token tidak valid. Buat token baru di Pengaturan → Shortcut iPhone.',
    invalid_date: 'Tanggal tidak valid. Salin ulang alamat dari Pengaturan → Shortcut iPhone.',
    unknown_habit: 'Habit tidak ditemukan. Mungkin sudah diarsipkan.',
    bad_request: 'Permintaan tidak valid.',
    failed: 'Tidak bisa menyimpan. Coba lagi sebentar lagi.',
    done: (name: string) => `✓ ${name} selesai`,
    undone: (name: string) => `${name} batal dicentang`,
  },
  en: {
    not_configured: 'The Shortcut needs cloud mode (Supabase).',
    invalid_token: 'Invalid token. Make a new one in Settings → iPhone Shortcut.',
    invalid_date: 'Invalid date. Copy the address again from Settings → iPhone Shortcut.',
    unknown_habit: 'Habit not found. It may be archived.',
    bad_request: 'Invalid request.',
    failed: "Couldn't save. Try again in a moment.",
    done: (name: string) => `✓ ${name} done`,
    undone: (name: string) => `${name} unchecked`,
  },
};
type Lang = keyof typeof TEXT;
type ErrorKey = 'not_configured' | 'invalid_token' | 'invalid_date' | 'unknown_habit' | 'bad_request' | 'failed';
const STATUS: Record<ErrorKey, number> = { not_configured: 503, invalid_token: 401, invalid_date: 400, unknown_habit: 404, bad_request: 400, failed: 500 };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function langOf(request: NextRequest): Lang {
  return request.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'id';
}

/** `date`, else today in `tz`, else today in UTC. Empty when neither is valid. */
function dayOf(request: NextRequest, bodyDate?: unknown): string {
  const q = request.nextUrl.searchParams;
  const date = typeof bodyDate === 'string' && bodyDate ? bodyDate : q.get('date') || '';
  if (date) return DATE.test(date) ? date : '';
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone: q.get('tz') || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return '';
  }
}

function tokenOf(request: NextRequest): string {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function fail(lang: Lang, key: ErrorKey) {
  return new NextResponse(TEXT[lang][key], { status: STATUS[key], headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}

/** The database's own error code (invalid_token, …) or "failed". */
function errorKey(message: string | undefined): ErrorKey {
  for (const key of ['invalid_token', 'invalid_date', 'unknown_habit'] as const) if (message?.includes(key)) return key;
  return 'failed';
}

function client() {
  return createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET(request: NextRequest) {
  const lang = langOf(request);
  if (!supabaseUrl || !supabaseAnonKey) return fail(lang, 'not_configured');
  const token = tokenOf(request);
  const date = dayOf(request);
  if (!token) return fail(lang, 'invalid_token');
  if (!date) return fail(lang, 'invalid_date');

  const { data, error } = await client().rpc('shortcut_habits' as never, { p_token: token, p_date: date } as never);
  if (error) return fail(lang, errorKey(error.message));

  // A dictionary of label → id: Shortcuts' "Choose from List" shows the labels,
  // then "Get Dictionary Value" gives the id. Same names get a number.
  const out: Record<string, string> = {};
  for (const row of (data ?? []) as { id: string; name: string; done: boolean }[]) {
    const base = `${row.done ? '✓' : '○'} ${row.name}`;
    let label = base;
    for (let n = 2; label in out; n += 1) label = `${base} (${n})`;
    out[label] = row.id;
  }
  return NextResponse.json(out, { headers: { 'cache-control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const lang = langOf(request);
  if (!supabaseUrl || !supabaseAnonKey) return fail(lang, 'not_configured');
  const token = tokenOf(request);
  if (!token) return fail(lang, 'invalid_token');

  // The id comes in the address (?id=) or as JSON; a body is optional.
  let body: { id?: unknown; date?: unknown } = {};
  const raw = await request.text();
  if (raw.trim()) {
    try {
      body = (JSON.parse(raw) ?? {}) as typeof body;
    } catch {
      return fail(lang, 'bad_request');
    }
  }
  const id = request.nextUrl.searchParams.get('id') || body.id;
  const date = dayOf(request, body.date);
  if (typeof id !== 'string' || !UUID.test(id.trim())) return fail(lang, 'unknown_habit');
  if (!date) return fail(lang, 'invalid_date');

  const { data, error } = await client().rpc('shortcut_toggle_habit' as never, { p_token: token, p_habit_id: id.trim(), p_date: date } as never);
  if (error) return fail(lang, errorKey(error.message));
  const row = (Array.isArray(data) ? data[0] : data) as { name: string; done: boolean } | undefined;
  if (!row) return fail(lang, 'failed');
  return new NextResponse(row.done ? TEXT[lang].done(row.name) : TEXT[lang].undone(row.name), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
