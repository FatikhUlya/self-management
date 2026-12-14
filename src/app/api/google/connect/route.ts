// Connect / disconnect Google Calendar for the signed-in user.
//   POST   { code }  → exchanges the popup code, stores the encrypted refresh token,
//                      returns a first access token.
//   DELETE           → revokes the grant at Google and forgets it.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/server/auth';
import { CALENDAR_SCOPE, decrypt, encrypt, exchangeCode, isGoogleServerConfigured, revoke, userDb } from '@/lib/server/google';

export const runtime = 'nodejs';

const Body = z.object({ code: z.string().min(10).max(2048) });

export async function POST(request: NextRequest) {
  if (!isGoogleServerConfigured()) return NextResponse.json({ error: 'server_unconfigured' }, { status: 501 });
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_body' }, { status: 400 });

  const t = await exchangeCode(parsed.data.code);
  if (t.error || !t.access_token) return NextResponse.json({ error: 'exchange_failed' }, { status: 502 });

  // The calendar box on Google's consent screen was left unticked.
  if (!(t.scope ?? '').split(' ').includes(CALENDAR_SCOPE)) {
    await revoke(t.access_token);
    return NextResponse.json({ error: 'scope_missing' }, { status: 400 });
  }

  // Google only sends a refresh token on a fresh grant. If the app was granted
  // before (the old per-browser connection), clear that grant so the next
  // click gives one.
  if (!t.refresh_token) {
    await revoke(t.access_token);
    return NextResponse.json({ error: 'no_refresh_token' }, { status: 409 });
  }

  const db = userDb(auth.jwt);
  const { data: old } = await db.from('google_connections').select('refresh_token_enc').eq('user_id', auth.userId).maybeSingle();
  const { error } = await db.from('google_connections').upsert({
    user_id: auth.userId,
    refresh_token_enc: encrypt(t.refresh_token),
    scope: t.scope ?? '',
    updated_at: new Date().toISOString(),
  });
  if (error) return NextResponse.json({ error: 'store_failed' }, { status: 500 });
  const previous = old?.refresh_token_enc ? decrypt(old.refresh_token_enc) : null;
  if (previous && previous !== t.refresh_token) await revoke(previous);

  return NextResponse.json({ access_token: t.access_token, expires_in: t.expires_in ?? 3600 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const db = userDb(auth.jwt);
  const { data } = await db.from('google_connections').select('refresh_token_enc').eq('user_id', auth.userId).maybeSingle();
  const plain = data?.refresh_token_enc && isGoogleServerConfigured() ? decrypt(data.refresh_token_enc) : null;
  if (plain) await revoke(plain);
  const { error } = await db.from('google_connections').delete().eq('user_id', auth.userId);
  if (error) return NextResponse.json({ error: 'delete_failed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
