// Quick capture from the iPhone (migration 036).
//
//   POST, body { "text": "revisi denah besok jam 9" } → text for a notification
//
// Takes `Authorization: Bearer <token>` from Pengaturan → Tangkap cepat dari
// iPhone. The token can only add a note to the Inbox; it reads nothing. The
// text may also be a form field or a plain-text body, but never part of the
// address, because addresses end up in logs. `lang=en` gives English text.
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
/** 2,000 characters fit in this many characters of JSON, escapes included. */
const MAX_BODY = 16_000;

const TEXT = {
  id: {
    not_configured: 'Tangkap cepat butuh mode cloud (Supabase).',
    invalid_token: 'Token tidak valid. Buat token baru di Pengaturan → Tangkap cepat dari iPhone.',
    empty_text: 'Teksnya kosong, jadi tidak ada yang disimpan.',
    too_long: 'Teksnya terlalu panjang. Maksimal 2.000 karakter.',
    rate_limited: 'Terlalu banyak catatan dalam waktu singkat. Coba lagi nanti.',
    use_post: 'Ubah Metode menjadi POST di tindakan Dapatkan Isi URL.',
    bad_request: 'Permintaan tidak valid. Di Isi Permintaan pilih JSON, lalu isi kolom text.',
    failed: 'Tidak bisa menyimpan. Coba lagi sebentar lagi.',
    saved: '✓ Masuk Inbox',
    duplicate: '✓ Sudah ada di Inbox',
  },
  en: {
    not_configured: 'Quick capture needs cloud mode (Supabase).',
    invalid_token: 'Invalid token. Make a new one in Settings → Quick capture from iPhone.',
    empty_text: 'The text is empty, so nothing was saved.',
    too_long: 'The text is too long. The limit is 2,000 characters.',
    rate_limited: 'Too many notes in a short time. Try again later.',
    use_post: 'Change Method to POST in the Get Contents of URL action.',
    bad_request: 'Invalid request. Set Request Body to JSON and fill in the text field.',
    failed: "Couldn't save. Try again in a moment.",
    saved: '✓ Added to Inbox',
    duplicate: '✓ Already in the Inbox',
  },
};
type Key = keyof (typeof TEXT)['id'];
const STATUS: Record<Key, number> = {
  not_configured: 503, invalid_token: 401, empty_text: 400, too_long: 413, rate_limited: 429, use_post: 405, bad_request: 400, failed: 500, saved: 200, duplicate: 200,
};

function reply(request: NextRequest, key: Key) {
  const lang = request.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'id';
  return new NextResponse(TEXT[lang][key], {
    status: STATUS[key],
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...(key === 'use_post' ? { allow: 'POST' } : {}) },
  });
}

/** The text of the request, or null when the body can't be read. */
function textOf(raw: string, type: string): string | null {
  if (type.includes('text/plain')) return raw;
  if (type.includes('application/x-www-form-urlencoded')) return new URLSearchParams(raw).get('text');
  try {
    const body: unknown = JSON.parse(raw);
    const text = body && typeof body === 'object' ? (body as Record<string, unknown>).text : null;
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}

export function GET(request: NextRequest) {
  return reply(request, 'use_post');
}

export async function POST(request: NextRequest) {
  if (!supabaseUrl || !supabaseAnonKey) return reply(request, 'not_configured');
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return reply(request, 'invalid_token');

  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return reply(request, 'too_long');
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(request, 'too_long');
  const text = textOf(raw, request.headers.get('content-type') || '');
  if (text === null) return reply(request, 'bad_request');

  const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Postgres text cannot hold a null character.
  const { data, error } = await supabase.rpc('capture_note' as never, { p_token: token, p_text: text.replace(/\u0000/g, '') } as never);
  if (error) {
    const known = (['invalid_token', 'empty_text', 'too_long', 'rate_limited'] as const).find((k) => error.message?.includes(k));
    return reply(request, known ?? 'failed');
  }
  return reply(request, (data as unknown) === 'duplicate' ? 'duplicate' : (data as unknown) === 'saved' ? 'saved' : 'failed');
}
