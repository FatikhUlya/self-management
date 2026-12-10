// Automatic transaction recording (migration 032).
//
//   POST /api/finance/ingest?tz=Asia/Jakarta
//   Authorization: Bearer lfa_…      (or a "token" field in the body)
//
// Body, any of:
//   { "events": [{ "channel": "email", "id": "<gmail id>", "sender": "…", "title": "…", "text": "…", "time": "…" }] }
//   { "channel": "notification", "app": "DANA", "title": "…", "text": "…" }      (one message)
//   form fields with the same names                                           (MacroDroid, Tasker)
//   plain text: the notification text, with app/title in the address
//
// OTP, PIN and chat messages are dropped here and never stored. Everything
// else is parsed deterministically (src/lib/finance-automation/parse.ts) and
// passed to finance_ingest(), which records, merges duplicates, pairs
// transfers, or leaves the event in the inbox. A POST with no messages is a
// heartbeat: it marks the source as seen and runs housekeeping.
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseMessage, type NormalizedEvent, type RawMessage } from '@/lib/finance-automation/parse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const MAX_BODY = 256 * 1024;
const MAX_MESSAGES = 50; // a message can become two events; finance_ingest takes 100

const message = z.object({
  channel: z.enum(['email', 'notification']).default('notification'),
  id: z.string().trim().max(200).optional(),
  sender: z.string().max(300).optional(),
  app: z.string().max(120).optional(),
  title: z.string().max(300).optional(),
  // Long emails are cut, not refused: the amount is near the top.
  text: z.string().transform((s) => s.slice(0, 8000)),
  time: z.union([z.string().max(40), z.number()]).transform(String).optional(),
});

type ErrorKey = 'not_configured' | 'invalid_token' | 'bad_request' | 'too_large' | 'rate_limited' | 'failed';
const STATUS: Record<ErrorKey, number> = { not_configured: 503, invalid_token: 401, bad_request: 400, too_large: 413, rate_limited: 429, failed: 500 };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });
const fail = (error: ErrorKey) => json({ ok: false, error }, STATUS[error]);

function errorKey(msg: string | undefined): ErrorKey {
  for (const key of ['invalid_token', 'bad_request', 'rate_limited'] as const) if (msg?.includes(key)) return key;
  return 'failed';
}

function timeZoneOf(request: NextRequest): string {
  const tz = request.nextUrl.searchParams.get('tz') || 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return tz;
  } catch {
    return 'Asia/Jakarta';
  }
}

/** The body as a list of messages plus an optional token, whatever its format. */
async function readBody(request: NextRequest): Promise<{ messages: unknown[]; token?: string } | 'too_large' | null> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return 'too_large';
  const q = request.nextUrl.searchParams;
  if (!raw.trim()) return { messages: [] };
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/x-www-form-urlencoded')) {
    const form = Object.fromEntries(new URLSearchParams(raw));
    const { token, ...rest } = form;
    return { messages: rest.text ? [rest] : [], token };
  }
  if (type.includes('text/plain')) {
    return { messages: [{ channel: q.get('channel') || 'notification', app: q.get('app') || undefined, title: q.get('title') || undefined, text: raw }] };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return { messages: parsed };
    if (parsed && typeof parsed === 'object') {
      const o = parsed as Record<string, unknown>;
      const token = typeof o.token === 'string' ? o.token : undefined;
      if (Array.isArray(o.events)) return { messages: o.events, token };
      if (typeof o.text === 'string') return { messages: [o], token };
      return { messages: [], token };
    }
  } catch {
    return null;
  }
  return null;
}

/** Idempotency key: the source's own id, else a hash of the content (and its time, or a 2-minute window). */
function eventId(raw: RawMessage, occurredAt: string): string {
  if (raw.id) return raw.id;
  const when = raw.time ? occurredAt : String(Math.floor(Date.now() / 120_000));
  return 'h_' + createHash('sha256').update([raw.channel, raw.sender ?? '', raw.app ?? '', raw.title ?? '', raw.text, when].join('␟')).digest('hex').slice(0, 40);
}

export async function POST(request: NextRequest) {
  if (!supabaseUrl || !supabaseAnonKey) return fail('not_configured');
  const body = await readBody(request);
  if (body === 'too_large') return fail('too_large');
  if (!body) return fail('bad_request');
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : (body.token ?? '').trim();
  if (!token) return fail('invalid_token');
  if (body.messages.length > MAX_MESSAGES) return fail('bad_request');

  const timeZone = timeZoneOf(request);
  const now = new Date();
  const events: NormalizedEvent[] = [];
  const skipped: Record<string, number> = {};
  let invalid = 0;
  for (const m of body.messages) {
    const parsed = message.safeParse(m);
    if (!parsed.success) {
      invalid += 1;
      continue;
    }
    const raw = parsed.data as RawMessage;
    const result = parseMessage(raw, { now, timeZone });
    if ('skip' in result) {
      skipped[result.skip] = (skipped[result.skip] ?? 0) + 1;
      continue;
    }
    const id = eventId(raw, result.event.occurred_at);
    events.push({ ...result.event, source_event_id: id });
    // The other side of a move the message describes in full (e.g. a pocket top-up).
    if (result.pair) events.push({ ...result.pair, source_event_id: `${id}:pair`.slice(0, 200) });
  }
  if (invalid > 0 && events.length === 0 && Object.keys(skipped).length === 0) return fail('bad_request');

  const client = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const skippedCount = Object.values(skipped).reduce((s, n) => s + n, 0);
  const { data, error } = await client.rpc('finance_ingest' as never, { p_token: token, p_events: events, p_skipped: skippedCount } as never);
  if (error) return fail(errorKey(error.message));
  const r = (data ?? {}) as Record<string, unknown>;
  return json({
    ok: true,
    received: body.messages.length,
    recorded: r.recorded ?? 0,
    review: r.review ?? 0,
    duplicate: r.duplicate ?? 0,
    ignored: r.ignored ?? 0,
    failed: r.failed ?? 0,
    invalid,
    skipped,
  });
}

/** Health check for the setup screen and the Gmail script: is the token valid? */
export async function GET(request: NextRequest) {
  if (!supabaseUrl || !supabaseAnonKey) return fail('not_configured');
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return fail('invalid_token');
  const client = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.rpc('finance_ingest' as never, { p_token: token, p_events: [], p_skipped: 0 } as never);
  if (error) return fail(errorKey(error.message));
  return json({ ok: true });
}
