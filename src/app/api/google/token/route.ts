// A fresh one-hour Google access token for the signed-in user, from the
// refresh token kept on the server. No popup, on any device.
//   POST → { connected: true, access_token, expires_in }
//        | { connected: false, reason: 'none' | 'revoked' }
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { decrypt, isGoogleServerConfigured, refreshAccess, userDb } from '@/lib/server/google';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (!isGoogleServerConfigured()) return NextResponse.json({ error: 'server_unconfigured' }, { status: 501 });
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const db = userDb(auth.jwt);
  const { data, error } = await db.from('google_connections').select('refresh_token_enc').eq('user_id', auth.userId).maybeSingle();
  if (error) return NextResponse.json({ error: 'read_failed' }, { status: 500 });
  if (!data) return NextResponse.json({ connected: false, reason: 'none' });

  const refreshToken = decrypt(data.refresh_token_enc);
  if (!refreshToken) return NextResponse.json({ connected: false, reason: 'revoked' });

  const t = await refreshAccess(refreshToken);
  if (t.error === 'invalid_grant') {
    // Access was removed at Google (or the token expired): forget it.
    await db.from('google_connections').delete().eq('user_id', auth.userId);
    return NextResponse.json({ connected: false, reason: 'revoked' });
  }
  if (t.error || !t.access_token) return NextResponse.json({ error: 'refresh_failed' }, { status: 502 });

  return NextResponse.json({ connected: true, access_token: t.access_token, expires_in: t.expires_in ?? 3600 });
}
