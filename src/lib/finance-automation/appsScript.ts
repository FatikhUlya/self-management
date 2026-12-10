// The Google Apps Script the owner pastes into script.google.com. It runs in
// their own Google account, reads only emails from the listed senders
// (read-only Gmail scope), and posts them to /api/finance/ingest every 5
// minutes. No Google token ever reaches the app's server.

export const APPS_SCRIPT_MANIFEST = `{
  "timeZone": "Asia/Jakarta",
  "runtimeVersion": "V8",
  "exceptionLogging": "STACKDRIVER",
  "dependencies": {
    "enabledAdvancedServices": [{ "userSymbol": "Gmail", "serviceId": "gmail", "version": "v1" }]
  },
  "oauthScopes": [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.scriptapp"
  ]
}`;

/**
 * Default sender filter. BCA, BTN and Jago are the owner's verified addresses;
 * SeaBank is a domain only until a real email is seen.
 */
export const DEFAULT_SENDERS = ['bca@bca.co.id', 'balebybtn@btn.co.id', 'noreply@jago.com', 'seabank.co.id'];

export function appsScriptSource(endpoint: string, token: string, senders: string[] = DEFAULT_SENDERS): string {
  return `// Life OS · Keuangan otomatis: email transaksi bank → Life OS.
// Berjalan di akun Google-mu sendiri. Hanya membaca email dari PENGIRIM di bawah.
// Pasang: jalankan install() sekali. Ambil riwayat: jalankan syncHistory() sekali.

const ENDPOINT = ${JSON.stringify(endpoint)};
const TOKEN = ${JSON.stringify(token)}; // rahasia: jangan dibagikan
// Pengirim email transaksi. Cocokkan dengan alamat di email yang benar-benar kamu terima.
const SENDERS = ${JSON.stringify(senders)};
const LOOKBACK_DAYS = 3;   // sync() memeriksa 3 hari terakhir; email yang sudah terkirim dilewati
const HISTORY_DAYS = 30;   // syncHistory()

function install() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  sync();
}

function sync() { run_(LOOKBACK_DAYS, true); }
function syncHistory() { run_(HISTORY_DAYS, false); }

function run_(days, useCache) {
  const props = PropertiesService.getUserProperties();
  const sent = useCache ? JSON.parse(props.getProperty('sent') || '{}') : {};
  const query = '(' + SENDERS.map(function (s) { return 'from:' + s; }).join(' OR ') + ') newer_than:' + days + 'd';
  let pageToken;
  let posted = 0;
  do {
    const res = Gmail.Users.Messages.list('me', { q: query, maxResults: 50, pageToken: pageToken });
    const ids = (res.messages || []).map(function (m) { return m.id; }).filter(function (id) { return !sent[id]; });
    const events = ids.map(function (id) {
      const m = Gmail.Users.Messages.get('me', id, { format: 'full' });
      const header = function (name) {
        const h = (m.payload.headers || []).filter(function (x) { return x.name.toLowerCase() === name; })[0];
        return h ? h.value : '';
      };
      return { channel: 'email', id: id, sender: header('from'), title: header('subject'), text: bodyOf_(m.payload).slice(0, 8000), time: String(m.internalDate) };
    });
    if (events.length || posted === 0) post_(events); // an empty post is a heartbeat
    posted += 1;
    const now = Date.now();
    ids.forEach(function (id) { sent[id] = now; });
    pageToken = useCache ? null : res.nextPageToken;
  } while (pageToken);
  if (useCache) {
    const cutoff = Date.now() - (LOOKBACK_DAYS + 2) * 864e5;
    Object.keys(sent).forEach(function (id) { if (sent[id] < cutoff) delete sent[id]; });
    props.setProperty('sent', JSON.stringify(sent));
  }
}

function post_(events) {
  const r = UrlFetchApp.fetch(ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + TOKEN },
    payload: JSON.stringify({ events: events }),
    muteHttpExceptions: true,
  });
  // A failed post throws: the emails stay unsent and are tried again in 5 minutes.
  if (r.getResponseCode() !== 200) throw new Error('Life OS ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
}

function bodyOf_(part) {
  const queue = [part];
  let html = '';
  while (queue.length) {
    const p = queue.shift();
    if (p.parts) queue.push.apply(queue, p.parts);
    if (p.body && p.body.data) {
      const bytes = typeof p.body.data === 'string' ? Utilities.base64DecodeWebSafe(p.body.data) : p.body.data;
      const text = Utilities.newBlob(bytes).getDataAsString('UTF-8');
      if (p.mimeType === 'text/plain') return text;
      if (p.mimeType === 'text/html' && !html) html = text;
    }
  }
  return html
    .replace(/<(style|script)[\\s\\S]*?<\\/\\1>/gi, ' ')
    .replace(/<br\\s*\\/?>|<\\/(p|div|tr|li)>/gi, '\\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \\t]+/g, ' ');
}
`;
}
