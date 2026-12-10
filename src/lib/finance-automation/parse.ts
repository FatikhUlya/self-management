// Turns a bank email or a phone notification into one normalized event for
// finance_ingest() (migration 032). Deterministic only: regular expressions
// and keyword lists, never a guess. Amounts are decimal strings ("100000.00"),
// never floats.
//
// Two layers:
//  1. Provider parsers (PROVIDER_PARSERS): exact formats, written from real,
//     anonymized samples with a fixture test each. Confidence ≥ 0.9, so their
//     events are recorded automatically.
//  2. The generic parser: Indonesian keywords. Confidence is capped at 0.6, so
//     its events always wait in the inbox for one tap.
//
// This file has no imports so Node can test it directly
// (scripts/test-finance-automation.mjs) and the browser can use the labels.

export type Channel = 'email' | 'notification';
export type EventKind =
  | 'income' | 'expense' | 'transfer_in' | 'transfer_out' | 'topup_in' | 'topup_out'
  | 'fee' | 'refund' | 'cashback' | 'interest' | 'unknown';
export type EventStatus = 'success' | 'pending' | 'failed' | 'cancelled' | 'reversal';

/** What a source sends: an email or a notification, as text. */
export interface RawMessage {
  channel: Channel;
  /** Gmail message id or notification key; the API hashes the content when absent. */
  id?: string;
  /** Email From header. */
  sender?: string;
  /** App name or package of a notification. */
  app?: string;
  /** Email subject or notification title. */
  title?: string;
  text: string;
  /** When it happened (ISO or epoch ms); the arrival time when absent. */
  time?: string;
}

/** The shape finance_process_event() reads. */
export interface NormalizedEvent {
  channel: Channel;
  source_event_id: string;
  provider: string;
  parser: string;
  kind: EventKind;
  status: EventStatus;
  amount: string | null;
  fee: string;
  currency: 'IDR';
  occurred_at: string;
  local_date: string;
  merchant: string | null;
  description: string | null;
  reference: string | null;
  account_hint: string | null;
  reported_balance: string | null;
  suggested_category: string | null;
  confidence: number;
  excerpt: string;
}

export type SkipReason = 'sensitive' | 'chat_app' | 'promo' | 'not_transaction' | 'empty';
export type ParseResult =
  | { skip: SkipReason }
  /** pair: the other side of a move the message fully describes (its own event, same reference). */
  | { event: Omit<NormalizedEvent, 'source_event_id'>; pair?: Omit<NormalizedEvent, 'source_event_id'> };

// ── Providers ────────────────────────────────────────────────────────
export interface Provider {
  key: string;
  label: string;
  type: 'bank' | 'ewallet';
  /** Matches the email From header. */
  sender?: RegExp;
  /** Matches the notification's app name or package. */
  app?: RegExp;
}

export const PROVIDERS: Provider[] = [
  { key: 'bca', label: 'BCA', type: 'bank', sender: /@(?:[a-z0-9-]+\.)*bca\.co\.id\b|\bbca\b/i, app: /\bbca\b|mybca|klikbca/i },
  { key: 'btn', label: 'BTN', type: 'bank', sender: /@(?:[a-z0-9-]+\.)*btn\.co\.id\b|\bbtn\b/i, app: /\bbtn\b/i },
  { key: 'jago', label: 'Bank Jago', type: 'bank', sender: /@(?:[a-z0-9-]+\.)*jago\.com\b|\bjago\b/i, app: /\bjago\b/i },
  { key: 'seabank', label: 'SeaBank', type: 'bank', sender: /seabank/i, app: /seabank/i },
  { key: 'dana', label: 'DANA', type: 'ewallet', sender: /@(?:[a-z0-9-]+\.)*dana\.id\b/i, app: /^dana\b|(?:^|\.)dana$|\bid\.dana\b/i },
  { key: 'shopeepay', label: 'ShopeePay', type: 'ewallet', sender: /shopeepay/i, app: /shopee/i },
  { key: 'gopay', label: 'GoPay', type: 'ewallet', sender: /gopay|gojek/i, app: /gopay|gojek/i },
  { key: 'ovo', label: 'OVO', type: 'ewallet', sender: /@(?:[a-z0-9-]+\.)*ovo\.id\b/i, app: /^ovo\b|\bovo\.id\b/i },
];
export const providerLabel = (key: string) => PROVIDERS.find((p) => p.key === key)?.label ?? key;

/**
 * Sender addresses checked against the owner's real transaction emails.
 * A provider parser trusts an email fully only when it comes from one of these;
 * a display name or another address of the same bank is kept for review.
 */
export const VERIFIED_SENDERS: Record<string, string[]> = {
  bca: ['bca@bca.co.id'],
  btn: ['balebybtn@btn.co.id'],
  jago: ['noreply@jago.com'],
};

/** The address in a From header: "BCA <bca@bca.co.id>" → "bca@bca.co.id". */
export function senderAddress(from: string | undefined): string {
  const m = (from ?? '').match(/<([^<>\s]+@[^<>\s]+)>/) ?? (from ?? '').match(/([^\s<>"]+@[^\s<>"]+)/);
  return (m?.[1] ?? '').toLowerCase();
}

export function detectProvider(raw: Pick<RawMessage, 'channel' | 'sender' | 'app'>): Provider | null {
  const field = raw.channel === 'email' ? raw.sender : raw.app;
  if (!field) return null;
  return PROVIDERS.find((p) => (raw.channel === 'email' ? p.sender : p.app)?.test(field)) ?? null;
}

// ── Privacy ──────────────────────────────────────────────────────────
const SENSITIVE = /\b(?:otp|one[- ]time password|kode (?:verifikasi|otp|rahasia|aktivasi|keamanan|akses)|verification code|jangan (?:berikan|bagikan|beritahu|memberikan)|kata sandi|password|pin)\b/i;
const CHAT_APPS = /whatsapp|telegram|\bline\b|messenger|instagram|signal|discord|\bsms\b|messages|gmail|outlook/i;
const PROMO = /\b(?:promo|voucher|diskon|kupon|undian|kesempatan|penawaran|dapatkan|jangan lewatkan|cashback hingga|s\.?d\.?|hemat hingga)\b/i;
const DONE = /\b(?:berhasil|sukses|telah|sudah|diterima|masuk|keluar|terdebet|terkredit|dibayar|successful|received)\b/i;

/** A message that must not be stored or sent on: OTP, PIN, passwords. */
export const isSensitive = (text: string) => SENSITIVE.test(text);

/** Hides account, card and phone numbers (keeps the last 4) and email addresses. */
export function mask(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})/gi, '•••@$1')
    .replace(/(?:\+?62|0)8\d{7,12}\b/g, (m) => `••••${m.slice(-4)}`)
    .replace(/\b\d[\d -]{6,}\d\b/g, (m) => {
      const digits = m.replace(/\D/g, '');
      return digits.length >= 8 ? `••••${digits.slice(-4)}` : m;
    });
}

// ── Money ────────────────────────────────────────────────────────────
/**
 * "100.000" / "1.250.000,00" / "1,250,000.00" / "50.000,5" → "100000.00" …
 * A last separator followed by one or two digits is the decimal mark;
 * three digits after every separator means thousands.
 */
export function toDecimal(raw: string): string | null {
  const s = raw.replace(/[^0-9.,]/g, '').replace(/[.,]+$/, '');
  if (!s || !/\d/.test(s)) return null;
  const seps = s.match(/[.,]/g) ?? [];
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let whole = s;
  let frac = '';
  if (last >= 0) {
    const tail = s.slice(last + 1);
    const mixed = new Set(seps).size > 1;
    if (tail.length <= 2 && (mixed || seps.length === 1)) {
      whole = s.slice(0, last);
      frac = tail;
    }
  }
  if (/[.,]/.test(whole) && !/^\d{1,3}(?:[.,]\d{3})*$/.test(whole)) return null;
  const digits = whole.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');
  if (!/^\d{1,13}$/.test(digits)) return null;
  return `${digits}.${frac.padEnd(2, '0')}`;
}

const MONEY = /(?:rp\.?|idr)\s*([0-9][0-9.,]*)/gi;

interface MoneyHit { value: string; role: 'amount' | 'fee' | 'balance' }

function moneyIn(text: string): MoneyHit[] {
  const hits: MoneyHit[] = [];
  for (const m of Array.from(text.matchAll(MONEY))) {
    const value = toDecimal(m[1]);
    if (!value || value === '0.00') continue;
    const before = text.slice(Math.max(0, (m.index ?? 0) - 28), m.index).toLowerCase();
    const role = /saldo|balance|sisa/.test(before) ? 'balance' : /biaya|admin|fee/.test(before) ? 'fee' : 'amount';
    hits.push({ value, role });
  }
  return hits;
}

// ── Kinds and status ─────────────────────────────────────────────────
const IN = /\b(?:masuk|diterima|menerima|terima|kredit|terkredit|\bcr\b|received|incoming|dikirim(?:kan)? ke (?:anda|kamu)|dana masuk|uang masuk)\b/i;
const OUT = /\b(?:keluar|pembayaran|bayar|membayar|dibayar|pembelian|beli|debit|terdebet|\bdb\b|tarik tunai|penarikan|payment|purchase|qris|kirim(?: uang)?|transfer ke|mengirim)\b/i;

function statusOf(t: string): EventStatus {
  if (/\b(?:gagal|tidak berhasil|failed|ditolak|declined)\b/i.test(t)) return 'failed';
  if (/\b(?:dibatalkan|pembatalan|cancel(?:led|ed)?)\b/i.test(t)) return 'cancelled';
  if (/\b(?:reversal|koreksi)\b/i.test(t)) return 'reversal';
  if (/\b(?:pending|sedang diproses|dalam proses|menunggu|on process|processing)\b/i.test(t)) return 'pending';
  return 'success';
}

function kindOf(t: string, provider: Provider | null): EventKind {
  const dirIn = IN.test(t);
  const dirOut = OUT.test(t);
  const dir = dirIn && !dirOut ? 1 : dirOut && !dirIn ? -1 : 0;
  if (/\b(?:refund|pengembalian dana)\b/i.test(t)) return 'refund';
  if (/\bcashback\b/i.test(t)) return 'cashback';
  if (/\b(?:bunga|interest)\b/i.test(t)) return 'interest';
  if (/\b(?:top ?-?up|isi saldo)\b/i.test(t)) return dir > 0 || (dir === 0 && provider?.type === 'ewallet') ? 'topup_in' : 'topup_out';
  if (/\b(?:transfer|trf|bi-?fast|antar ?bank|pemindahbukuan|kirim uang)\b/i.test(t)) return dir > 0 ? 'transfer_in' : dir < 0 ? 'transfer_out' : 'unknown';
  if (dir > 0) return 'income';
  if (dir < 0) return 'expense';
  return 'unknown';
}

// ── Categories ───────────────────────────────────────────────────────
// Names as stored by the app (src/lib/data/tables/money.ts).
const SPEND_RULES: [RegExp, string][] = [
  [/gofood|grabfood|shopeefood|restoran|resto\b|cafe|coffee|kopi|starbucks|mcdonald|\bkfc\b|warung|bakery|pizza/i, 'Makanan & Minuman'],
  [/indomaret|alfamart|alfamidi|superindo|hypermart|transmart|lotte mart|tokopedia|lazada|blibli|\bshopee\b(?!pay| ?food)/i, 'Belanja & Kebutuhan'],
  [/\bspbu\b|pertamina|shell\b|\bbp\b|gojek|goride|gocar|grab(?:bike|car)?\b|\bkai\b|\bkrl\b|\bmrt\b|transjakarta|\btol\b|parkir|bluebird/i, 'Transportasi'],
  [/\bpln\b|token listrik|pdam|telkom|indihome|pulsa|paket data|bpjs|tagihan|internet|first media|biznet/i, 'Tagihan & Utilitas'],
  [/netflix|spotify|youtube|disney|vidio|steam|playstation|bioskop|\bcgv\b|\bxxi\b|apple\.com|google \*/i, 'Hiburan & Hobi'],
  [/apotek|kimia farma|halodoc|alodokter|klinik|rumah sakit|\brs\b/i, 'Kesehatan'],
  [/kursus|udemy|coursera|sekolah|kampus|universitas|gramedia/i, 'Pendidikan'],
  [/zakat|infaq|infak|sedekah|donasi|kitabisa/i, 'Ibadah & Donasi'],
  [/biaya admin|admin fee|biaya transfer/i, 'Biaya Admin'],
];
const INCOME_RULES: [RegExp, string][] = [
  [/\bgaji\b|salary|payroll/i, 'Gaji'],
  [/\bbunga\b|interest|dividen/i, 'Investasi'],
];

export function suggestCategory(text: string, kind: EventKind): string | null {
  const income = kind === 'income' || kind === 'interest' || kind === 'cashback' || kind === 'refund';
  for (const [re, cat] of income ? INCOME_RULES : SPEND_RULES) if (re.test(text)) return cat;
  if (kind === 'interest') return 'Investasi';
  return null;
}

// ── Pieces of text ───────────────────────────────────────────────────
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function merchantOf(t: string): string | null {
  const m = t.match(/\b(?:merchant|di|ke|kepada|pada|at|to)\s+([A-Z0-9][A-Za-z0-9&'./ -]{1,40}?)(?=\s*(?:[,.;:\n]|sebesar|senilai|rp\b|idr\b|berhasil|pada\b|tanggal|$))/i);
  if (!m) return null;
  const name = clean(m[1]);
  if (/^(?:rekening|akun|anda|kamu|saldo|nomor|no)\b/i.test(name) || name.length < 2) return null;
  return name;
}

function referenceOf(t: string): string | null {
  const m = t.match(/\b(?:no\.?\s*ref(?:erensi)?|ref(?:erence)?(?:\s*no\.?)?|id transaksi|transaction id|no\.?\s*transaksi|kode transaksi)\s*[:#.]?\s*([A-Z0-9][A-Z0-9-]{5,39})\b/i);
  return m ? m[1].toUpperCase() : null;
}

function accountHintOf(t: string): string | null {
  // A masked or long number after "rekening/kartu": its last 4 digits. Never an amount.
  const m = t.match(/\b(?:rek(?:ening)?|no\.?\s*rek(?:ening)?|account|kartu|card)\b[^\n]{0,24}?(?<!rp\.?\s?|idr\s?)((?:[x*•]{2,}|\d{2,})[\dx*• -]*\d{3,4})\b(?![.,]\d)/i);
  if (m) return m[1].replace(/\D/g, '').slice(-4);
  const pocket = t.match(/\bkantong\s+["“]?([A-Za-z0-9 ]{2,24}?)["”]?(?=[\s,.;:]|$)/i);
  return pocket ? clean(pocket[1]) : null;
}

function localDate(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function timeOf(raw: RawMessage, now: Date): string {
  if (raw.time) {
    const n = /^\d{10,13}$/.test(raw.time) ? Number(raw.time.length === 10 ? Number(raw.time) * 1000 : raw.time) : Date.parse(raw.time);
    if (Number.isFinite(n) && n > 0 && n <= now.getTime() + 5 * 60_000) return new Date(n).toISOString();
  }
  return now.toISOString();
}

// ── Provider parsers (exact formats) ─────────────────────────────────
type ParsedFields = Partial<Omit<NormalizedEvent, 'channel' | 'source_event_id' | 'provider' | 'parser' | 'occurred_at' | 'local_date' | 'excerpt'>>;

export interface ProviderParser {
  /** "bca-email@1": provider, channel and version, stored on each event. */
  name: string;
  provider: string;
  channel: Channel;
  /**
   * Returns null when the message is not this parser's format. `pair` is the
   * other side of a move the message describes in full (e.g. main account →
   * pocket), sent as its own event so the engine pairs or drops both.
   */
  parse(text: string, raw: RawMessage): (ParsedFields & { pair?: Pick<ParsedFields, 'kind' | 'account_hint' | 'description'> }) | null;
}

/** The value after `label`, up to the next of `labels` (or the end). Works on one-line text, colons optional. */
export function fieldOf(text: string, label: string, labels: string[]): string | null {
  const esc = (l: string) => l.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const next = labels.filter((l) => l !== label).map(esc).join('|');
  const m = new RegExp(`(?:^|\\s)${esc(label)}\\s*:?\\s+(.+?)(?=\\s+(?:${next})\\s*:?\\s|$)`, 'i').exec(text);
  return m ? m[1].replace(/^:\s*/, '').trim() || null : null;
}

const lastDigits = (s: string | null) => {
  const d = (s ?? '').replace(/\D/g, '');
  return d.length >= 4 ? d.slice(-4) : null;
};

// myBCA transaction email (English). Fixture: scripts/finance-fixtures/bca-email-pocket-topup.txt
const BCA_LABELS = ['Status', 'Transaction Date', 'Transaction Type', 'Source of Fund', 'Beneficiary Pocket Account No.', 'Beneficiary Pocket', 'Amount', 'Reference No.', 'Please save this email'];
const bcaEmail: ProviderParser = {
  name: 'bca-email@1',
  provider: 'bca',
  channel: 'email',
  parse(text) {
    if (!/Transaction Type\s*:/i.test(text) || !/Amount\s*:\s*IDR/i.test(text)) return null;
    const f = (l: string) => fieldOf(text, l, BCA_LABELS);
    const statusText = f('Status') ?? '';
    const type = f('Transaction Type') ?? '';
    const amount = toDecimal(f('Amount') ?? '');
    const status: EventStatus = /\b(?:failed|gagal|rejected)\b/i.test(statusText) ? 'failed'
      : /\b(?:pending|in process|diproses)\b/i.test(statusText) ? 'pending'
        : /\b(?:successful|success|berhasil)\b/i.test(statusText) ? 'success' : 'pending';
    const reference = (f('Reference No.') ?? '').replace(/\s+/g, '').slice(0, 80) || null;
    const source = lastDigits(f('Source of Fund'));
    const pocket = f('Beneficiary Pocket');
    if (/top up pocket/i.test(statusText) && pocket) {
      // Main account → a myBCA pocket: one move between own money.
      const description = `Top Up Pocket ${pocket}`;
      return {
        kind: 'transfer_out', status, amount, reference, account_hint: source, description,
        suggested_category: null, confidence: amount ? 0.95 : 0.5,
        pair: { kind: 'transfer_in', account_hint: pocket.toLowerCase().slice(0, 40), description },
      };
    }
    // The same layout, but a transaction type not seen in a sample yet: read it, let the owner check.
    return { kind: kindOf(`${statusText} ${type}`, null), status, amount, reference, account_hint: source, description: type || statusText || null, confidence: 0.7 };
  },
};

// BTN Mobile QR payment email (Indonesian). Fixture: scripts/finance-fixtures/btn-email-qr-payment.txt
const BTN_LABELS = ['Tanggal/Waktu', 'Pembayaran Ke', 'Nominal', 'Tips', 'Total', 'Rekening Sumber Dana', 'ID Transaksi', 'Nomor Referensi', 'Terminal ID', 'Terima kasih'];
const btnEmail: ProviderParser = {
  name: 'btn-email@1',
  provider: 'btn',
  channel: 'email',
  parse(text) {
    if (!/BTN Mobile/i.test(text) || !/Pembayaran Ke/i.test(text) || !/Nominal/i.test(text)) return null;
    const f = (l: string) => fieldOf(text, l, BTN_LABELS);
    const amount = toDecimal(f('Total') ?? '') ?? toDecimal(f('Nominal') ?? '');
    const status: EventStatus = /\bgagal\b/i.test(text) ? 'failed' : /\bberhasil\b/i.test(text) ? 'success' : 'pending';
    const merchant = (f('Pembayaran Ke') ?? '').replace(/\s+-\s+\d+$/, '').slice(0, 80) || null;
    const reference = (f('Nomor Referensi') ?? f('ID Transaksi') ?? '').replace(/\s+/g, '').slice(0, 80) || null;
    const qr = /QR Payment/i.test(text);
    return {
      kind: 'expense', status, amount, merchant, reference, account_hint: null,
      description: qr ? `QR Payment ${merchant ?? ''}`.trim() : merchant,
      confidence: amount && merchant ? (qr ? 0.95 : 0.75) : 0.5,
    };
  },
};

// Jago "Kamu baru saja mengirimkan uang" email. Fixture: scripts/finance-fixtures/jago-email-send-qris.txt
// The sample is a QRIS payment (it names an acquirer and a terminal); without
// those it is money sent to someone, possibly an own account.
const JAGO_LABELS = ['Ringkasan transaksi', 'Dari', 'Ke', 'Jumlah', 'Tanggal Transaksi', 'Status Transaksi', 'Nama Acquirer', 'Lokasi Merchant', 'ID Terminal'];
const jagoEmailSend: ProviderParser = {
  name: 'jago-email-send@1',
  provider: 'jago',
  channel: 'email',
  parse(text) {
    if (!/mengirimkan uang/i.test(text) || !/Status Transaksi/i.test(text) || !/Jumlah\s+Rp/i.test(text)) return null;
    const f = (l: string) => fieldOf(text, l, JAGO_LABELS);
    const amount = toDecimal((f('Jumlah') ?? '').replace(/^Rp\s*/i, ''));
    const statusText = f('Status Transaksi') ?? '';
    const status: EventStatus = /\bgagal\b/i.test(statusText) ? 'failed'
      : /\b(?:diproses|tertunda|pending)\b/i.test(statusText) ? 'pending'
        : /\bberhasil\b/i.test(statusText) ? 'success' : 'pending';
    // "Ke" is the name, then the recipient's account or merchant number on its own line.
    const tokens = (f('Ke') ?? '').split(' ');
    while (tokens.length > 1 && /^[\dA-Z*•.-]{8,}$/i.test(tokens[tokens.length - 1]) && (tokens[tokens.length - 1].match(/\d/g)?.length ?? 0) >= 6) tokens.pop();
    const to = tokens.join(' ').slice(0, 80) || null;
    const qris = Boolean(f('Nama Acquirer') || f('ID Terminal'));
    return {
      kind: qris ? 'expense' : 'transfer_out', status, amount, merchant: to, reference: null,
      account_hint: lastDigits(f('Dari')),
      description: qris ? `QRIS ${to ?? ''}`.trim() : `Kirim uang ke ${to ?? ''}`.trim(),
      confidence: amount && to ? (qris ? 0.95 : 0.9) : 0.5,
    };
  },
};

// Jago debit card email: amount only (no merchant, no pocket). Fixture: scripts/finance-fixtures/jago-email-debit-card.txt
const jagoEmailDebit: ProviderParser = {
  name: 'jago-email-debit@1',
  provider: 'jago',
  channel: 'email',
  parse(text) {
    const m = /melakukan transaksi sebesar\s+Rp\s*([\d.,]+)\s+menggunakan kartu debit Jago/i.exec(text);
    if (!m) return null;
    const amount = toDecimal(m[1].replace(/[.,]$/, ''));
    return {
      kind: 'expense', status: 'success', amount, merchant: null, reference: null, account_hint: null,
      description: 'Kartu debit Jago', suggested_category: null,
      confidence: amount ? 0.85 : 0.5,
    };
  },
};

// myBCA "Financial Diary" notification. Fixture: scripts/finance-fixtures/bca-notif-financial-diary.txt
// "Payment" is what myBCA shows when it has no merchant name: kept out.
const bcaNotif: ProviderParser = {
  name: 'bca-notif@1',
  provider: 'bca',
  channel: 'notification',
  parse(text) {
    const m = /You spent IDR\s*([\d.,]*\d)\s+at\s+(.+?)\.?$/i.exec(text);
    if (!m) return null;
    const amount = toDecimal(m[1]);
    const merchant = /^(?:payment|pembayaran)$/i.test(m[2].trim()) ? null : m[2].trim().slice(0, 80);
    return {
      kind: 'expense', status: 'success', amount, merchant, reference: null, account_hint: null,
      description: merchant ? null : 'Pembayaran myBCA',
      confidence: amount ? (merchant ? 0.9 : 0.85) : 0.5,
    };
  },
};

// SeaBank QRIS payment notification. Fixture: scripts/finance-fixtures/seabank-notif-qris.txt
const seabankNotif: ProviderParser = {
  name: 'seabank-notif@1',
  provider: 'seabank',
  channel: 'notification',
  parse(text) {
    const m = /Pembayaran QRIS untuk\s+(.+?)\s+sebesar\s+(?:Rp\.?\s*)?([\d.,]*\d)\s+telah berhasil/i.exec(text);
    if (!m) return null;
    const amount = toDecimal(m[2]);
    const merchant = m[1].trim().slice(0, 80);
    return {
      kind: 'expense', status: 'success', amount, merchant, reference: null, account_hint: null,
      description: `QRIS ${merchant}`, confidence: amount ? 0.95 : 0.5,
    };
  },
};

// DANA Bisnis "Pembayaran Masuk": a customer (or the owner) paid the shop's QRIS.
// Recorded on the DANA account (provider dana). A rule "<shop name> → transfer
// to DANA" turns the owner's own payments into a transfer (migration 033).
// Fixture: scripts/finance-fixtures/dana-bisnis-notif-payment-in.txt
const danaBisnisNotif: ProviderParser = {
  name: 'dana-bisnis-notif@1',
  provider: 'dana',
  channel: 'notification',
  parse(text) {
    const m = /Pembayaran Masuk\s+Rp\.?\s*([\d.,]*\d)\s+diterima di\s+(.+?)\.?$/i.exec(text);
    if (!m) return null;
    const amount = toDecimal(m[1]);
    const shop = m[2].trim().slice(0, 80);
    return {
      kind: 'income', status: 'success', amount, merchant: null, reference: null, account_hint: null,
      description: `Pembayaran masuk ${shop}`, suggested_category: 'Bisnis',
      confidence: amount ? 0.9 : 0.5,
    };
  },
};

/**
 * Exact formats, one per provider and channel. Add one only from a real,
 * anonymized sample, with that sample as a fixture in
 * scripts/finance-fixtures/. See docs/finance-automation/PARSERS.md.
 */
export const PROVIDER_PARSERS: ProviderParser[] = [bcaEmail, btnEmail, jagoEmailSend, jagoEmailDebit, bcaNotif, seabankNotif, danaBisnisNotif];

/** When the sender is not recognised: who the email says it is from. Trusted less (see parseMessage). */
function providerFromContent(text: string): Provider | null {
  if (/PT Bank Central Asia Tbk|Halo BCA|\bmyBCA\b/i.test(text)) return PROVIDERS.find((p) => p.key === 'bca') ?? null;
  if (/BTN Mobile|Bank Tabungan Negara/i.test(text)) return PROVIDERS.find((p) => p.key === 'btn') ?? null;
  if (/bertransaksi dengan Jago|kartu debit Jago|Enaknya pakai Jago/i.test(text)) return PROVIDERS.find((p) => p.key === 'jago') ?? null;
  return null;
}

/** Text kept for review: no greeting with the owner's name, no security notices, numbers masked. */
function excerptOf(text: string): string {
  return mask(text)
    .replace(/\b(Hi|Hai|Halo|Dear|Yth\.?)\s+[^,\n]{1,60},/gi, '$1 •••,')
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !SENSITIVE.test(sentence))
    .join(' ')
    .slice(0, 500);
}

// ── Entry point ──────────────────────────────────────────────────────
export function parseMessage(raw: RawMessage, opts: { now?: Date; timeZone?: string } = {}): ParseResult {
  const now = opts.now ?? new Date();
  const timeZone = opts.timeZone ?? 'Asia/Jakarta';
  const title = clean(raw.title ?? '');
  const body = clean(raw.text ?? '');
  const full = clean(`${title}\n${body}`);
  if (!full) return { skip: 'empty' };
  if (raw.channel === 'notification' && raw.app && CHAT_APPS.test(raw.app)) return { skip: 'chat_app' };

  const byHeader = detectProvider(raw);
  const provider = byHeader ?? (raw.channel === 'email' ? providerFromContent(full) : null);
  const occurred = timeOf(raw, now);
  const base = {
    channel: raw.channel,
    provider: provider?.key ?? 'unknown',
    occurred_at: occurred,
    local_date: localDate(occurred, timeZone),
    excerpt: excerptOf(full),
    currency: 'IDR' as const,
  };

  // Exact formats first: a bank email with a "never share your PIN" footer is still a transaction.
  for (const p of PROVIDER_PARSERS) {
    if (p.provider !== base.provider || p.channel !== raw.channel) continue;
    const r = p.parse(full, raw);
    if (!r) continue;
    const kind = r.kind ?? 'unknown';
    // Only a verified sender address is trusted; anything else (a look-alike
    // display name, another address, or only the text naming the bank) is reviewed.
    const verified = raw.channel !== 'email' || (VERIFIED_SENDERS[p.provider] ?? []).includes(senderAddress(raw.sender));
    const confidence = Math.min(byHeader && verified ? 1 : 0.7, r.confidence ?? 0.9);
    const event = {
      ...base,
      parser: p.name,
      kind,
      status: r.status ?? 'success',
      amount: r.amount ?? null,
      fee: r.fee ?? '0.00',
      merchant: r.merchant ? mask(r.merchant) : null,
      description: r.description ? mask(r.description) : null,
      reference: r.reference ?? null,
      account_hint: r.account_hint ?? null,
      reported_balance: r.reported_balance ?? null,
      suggested_category: r.suggested_category === undefined ? suggestCategory(full, kind) : r.suggested_category,
      confidence,
    };
    const pair = r.pair
      ? { ...event, kind: r.pair.kind ?? 'unknown', account_hint: r.pair.account_hint ?? null, description: r.pair.description ? mask(r.pair.description) : event.description, fee: '0.00', reported_balance: null }
      : undefined;
    return { event, pair };
  }

  if (isSensitive(full)) return { skip: 'sensitive' };
  const money = moneyIn(full);
  const amount = money.find((h) => h.role === 'amount')?.value ?? null;
  if (!amount && PROMO.test(full)) return { skip: 'promo' };
  if (PROMO.test(full) && !DONE.test(full)) return { skip: 'promo' };
  if (!amount && !DONE.test(full)) return { skip: 'not_transaction' };
  const masked = mask(full);

  // Generic: keywords only, so never above 0.6 (always reviewed).
  const kind = kindOf(full, provider);
  const merchant = merchantOf(masked);
  let confidence = 0.2;
  if (amount) confidence += 0.2;
  if (kind !== 'unknown') confidence += 0.1;
  if (merchant) confidence += 0.05;
  if (provider) confidence += 0.05;
  return {
    event: {
      ...base,
      parser: 'generic@1',
      kind,
      status: statusOf(full),
      amount,
      fee: money.find((h) => h.role === 'fee')?.value ?? '0.00',
      merchant,
      description: (title ? mask(title) : masked).slice(0, 200) || null,
      reference: referenceOf(full),
      account_hint: accountHintOf(full),
      reported_balance: money.find((h) => h.role === 'balance')?.value ?? null,
      suggested_category: suggestCategory(full, kind),
      confidence: Math.min(0.6, Math.round(confidence * 100) / 100),
    },
  };
}
