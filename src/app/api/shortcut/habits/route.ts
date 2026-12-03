// iPhone Shortcut for habits (migration 031).
//
//   GET  ?tz=Asia/Jakarta → ["○ Minum air", "✓ Baca"]   (for "Choose from List")
//   POST ?tz=Asia/Jakarta, body { "pick": "○ Minum air" } → text for a notification
//
// Both take `Authorization: Bearer <token>` from Pengaturan → Shortcut iPhone.
// The token can only list and check habits; the database functions check it.
// The list is plain names so iOS shows nothing else; the server finds the
// habit from the picked name again. `pick` may also come as a form field or in
// the address, and `id=<uuid>` still works. The day is today in `tz`;
// `date=YYYY-MM-DD` overrides it. `lang=en` gives English text.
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

interface HabitRow { id: string; name: string; done: boolean }

/** "Name", or "Name (2)" for the second habit with the same name, in list order. */
function namesOf(rows: HabitRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const n = (seen.get(r.name) ?? 0) + 1;
    seen.set(r.name, n);
    return n === 1 ? r.name : `${r.name} (${n})`;
  });
}

const label = (row: HabitRow, name: string) => `${row.done ? '✓' : '○'} ${name}`;
/** The picked label without its ○/✓ mark: the mark may have changed since. */
const bare = (s: string) => s.trim().replace(/^(?:○|✓|●|✔\uFE0F?)\s*/, '').trim().toLowerCase();

async function listHabits(token: string, date: string) {
  const { data, error } = await client().rpc('shortcut_habits' as never, { p_token: token, p_date: date } as never);
  return { rows: (data ?? []) as HabitRow[], error };
}

export async function GET(request: NextRequest) {
  const lang = langOf(request);
  if (!supabaseUrl || !supabaseAnonKey) return fail(lang, 'not_configured');
  const token = tokenOf(request);
  const date = dayOf(request);
  if (!token) return fail(lang, 'invalid_token');
  if (!date) return fail(lang, 'invalid_date');

  const { rows, error } = await listHabits(token, date);
  if (error) return fail(lang, errorKey(error.message));
  const names = namesOf(rows);
  return NextResponse.json(rows.map((r, i) => label(r, names[i])), { headers: { 'cache-control': 'no-store' } });
}

/** Reads `pick`, `id` and `date` from JSON, a form, or the address. */
async function readInput(request: NextRequest): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  let body: Record<string, unknown> = {};
  if (raw.trim()) {
    if ((request.headers.get('content-type') || '').includes('application/x-www-form-urlencoded')) {
      body = Object.fromEntries(new URLSearchParams(raw));
    } else {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
      } catch {
        return null;
      }
    }
  }
  const q = request.nextUrl.searchParams;
  const pick = typeof body.pick === 'string' ? body.pick : q.get('pick') ?? undefined;
  const id = typeof body.id === 'string' ? body.id : q.get('id') ?? undefined;
  return { pick, id, date: body.date };
}

export async function POST(request: NextRequest) {
  const lang = langOf(request);
  if (!supabaseUrl || !supabaseAnonKey) return fail(lang, 'not_configured');
  const token = tokenOf(request);
  if (!token) return fail(lang, 'invalid_token');

  const input = await readInput(request);
  if (!input) return fail(lang, 'bad_request');
  const date = dayOf(request, input.date);
  if (!date) return fail(lang, 'invalid_date');

  // A habit id, or the label picked from the list (an id-less value in `id`
  // is treated as a label too).
  const given = [input.id, input.pick].find((v): v is string => typeof v === 'string' && v.trim() !== '')?.trim() ?? '';
  let habitId = UUID.test(given) ? given : '';
  if (!habitId && given) {
    const { rows, error } = await listHabits(token, date);
    if (error) return fail(lang, errorKey(error.message));
    const names = namesOf(rows);
    const i = names.findIndex((n) => n.toLowerCase() === bare(given));
    if (i >= 0) habitId = rows[i].id;
  }
  if (!habitId) return fail(lang, 'unknown_habit');

  const { data, error } = await client().rpc('shortcut_toggle_habit' as never, { p_token: token, p_habit_id: habitId, p_date: date } as never);
  if (error) return fail(lang, errorKey(error.message));
  const row = (Array.isArray(data) ? data[0] : data) as { name: string; done: boolean } | undefined;
  if (!row) return fail(lang, 'failed');
  return new NextResponse(row.done ? TEXT[lang].done(row.name) : TEXT[lang].undone(row.name), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
