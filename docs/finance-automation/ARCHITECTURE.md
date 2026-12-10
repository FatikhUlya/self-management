# Arsitektur pencatatan otomatis

Stack yang dipakai tetap sama: Next.js 14 di Vercel dan Supabase (Postgres + RLS). Tidak ada server, antrean, atau layanan berbayar baru.

```text
Sumber                      Lapisan integrasi                Mesin (Postgres)                 Aplikasi
──────────────────────────  ───────────────────────────────  ───────────────────────────────  ─────────────────────────
Email BCA/BTN/Jago/SeaBank → Apps Script di akun Google     ┐
                              (pengirim disaring, 5 menit)   │
Notifikasi DANA/ShopeePay/ → MacroDroid (1 makro per app)    ├→ POST /api/finance/ingest  →  finance_ingest()          →  Keuangan › Otomatis
SeaBank/Jago                                                 │   · token per sumber            · idempotensi                · Cek (inbox)
(nanti) aplikasi pendamping → NotificationListenerService   ┘   · buang OTP/chat/promo        · duplikat lintas kanal      · Akun terhubung
                                                                  · samarkan nomor              · pasangan transfer          · Sumber, Aturan
                                                                  · parser deterministik        · aturan & kategori          · Aktivitas
                                                                                                 · confidence → catat / cek   Ringkasan, Transaksi
                                                                                                 · log sinkron, housekeeping   (lencana "Otomatis")
```

## 1. Alur satu pesan

1. **Sumber mengirim pesan** ke `POST /api/finance/ingest` dengan `Authorization: Bearer lfa_…`.
   - Apps Script mengirim JSON `{events:[…]}`.
   - MacroDroid mengirim `text/plain` dengan `?app=dana`.
2. **Route menyaring dan memparse** ([route.ts](../../src/app/api/finance/ingest/route.ts)):
   - Membatasi ukuran: maksimal 256 KB dan 100 pesan.
   - Memvalidasi tiap pesan dengan zod.
   - Memparse ([parse.ts](../../src/lib/finance-automation/parse.ts)):
     - OTP, PIN, kode verifikasi, aplikasi chat, dan promo **dibuang sebelum apa pun disimpan**;
     - nomor rekening, nomor HP, dan email disamarkan (`••••1234`, `•••@domain`);
     - nominal dihitung sebagai string desimal, bukan float.
   - Membuat `source_event_id`:
     - email: id pesan Gmail;
     - notifikasi: `h_` + SHA-256 dari isi + waktu (atau ember 2 menit).
3. **Mesin memutuskan** di `finance_ingest(token, events)` (SQL, `SECURITY DEFINER`) di bawah *advisory lock* per pengguna:
   1. Token dicocokkan dengan `finance_sources.token_hash` (SHA-256). Token mentah tidak pernah disimpan.
   2. Batas laju: lebih dari 300 event per menit per sumber → 429.
   3. Idempotensi: `UNIQUE (user_id, channel, source_event_id)`. Kiriman ulang dihitung `duplicate` dan tidak menulis apa pun.
   4. Status bukan *berhasil* (pending, gagal, dibatalkan, reversal) → masuk **Cek**.
   5. Duplikat lintas sumber: lihat §3.
   6. Akun ditentukan lewat `finance_account_links` (provider + penanda; penanda yang cocok persis menang, lalu penanda kosong).
   7. Aturan dijalankan: aturan pemilik dulu, lalu yang dipelajari; pola terpanjang menang. Aksinya kategori, transfer, atau abaikan.
   8. Pasangan transfer: lihat §4.
   9. Confidence ≥ 0,80 dan akun diketahui → baris `transactions` biasa ditulis. Selain itu → **Cek** dengan alasan.
   10. Setiap panggilan menulis `finance_sync_log` dan memperbarui `last_seen_at` sumber.
4. **Aplikasi membaca** tabel event lewat RLS. Pemilik mengecek yang ragu di **Keuangan › Otomatis › Cek**. Pilihannya bisa dipelajari menjadi aturan.

## 2. Skema database (migrasi `032_finance_automation.sql`)

Migrasi ini hanya **menambah**: lima tabel baru dan fungsinya. Tabel `transactions` dan `financial_accounts` tidak diubah. Transaksi otomatis adalah baris biasa, dihubungkan lewat `finance_events.transaction_id`.

| Tabel | Isi | RLS |
|---|---|---|
| `finance_sources` | Sumber (gmail/android/webhook), nama, `token_hash` UNIQUE, `last_seen_at`, `last_error` | lihat/ubah/hapus milik sendiri; dibuat hanya lewat `create_finance_source()` |
| `finance_account_links` | provider + `hint` (4 digit / nama kantong; `''` = semua) → `account_id` | semua operasi milik sendiri |
| `finance_rules` | `pattern`, provider opsional, `action` (category, transfer, ignore), `category` / `to_account_id`, `origin` (user, learned), `hits` | semua operasi milik sendiri |
| `finance_events` | Satu pesan yang sudah dinormalisasi (lihat di bawah) | semua operasi milik sendiri |
| `finance_sync_log` | Hitungan per panggilan: diterima, dicatat, dicek, ganda, diabaikan, gagal, dilewati | hanya lihat |

Kolom `finance_events`: `channel`, `source_event_id`, `provider`, `parser`, `kind` (income, expense, transfer_in/out, topup_in/out, fee, refund, cashback, interest, adjustment, unknown), `status`, `amount`/`fee` `NUMERIC(14,2)`, `currency`, `occurred_at`, `local_date`, `merchant`, `description`, `reference`, `account_hint`, `reported_balance`, `suggested_category`, `confidence` 0–1, `state` (recorded, review, duplicate, ignored, pending_pair, failed), `reason`, `account_id`, `transaction_id`, `linked_event_id`, `excerpt` (≤600 karakter, sudah disamarkan), `pair_deadline`, `created_at`/`updated_at`.

Pemetaan ke daftar field di prompt:

| Field di prompt | Kolom |
|---|---|
| Transaction ID | `id` |
| Account ID | `account_id` |
| Financial provider | `provider` |
| Transaction type | `kind` |
| Amount, Currency, Transaction date | `amount`, `currency`, `occurred_at` / `local_date` |
| Merchant, Description | `merchant`, `description` |
| Category | `suggested_category` → `transactions.category` |
| Reference number | `reference` |
| Administrative fee | `fee` |
| Source / Destination account | `account_id` + transaksi transfer (`account_id` → `to_account_id`) |
| Transaction source | `channel` + `source_id` |
| Transaction status | `status` |
| Confidence score | `confidence` |
| Synchronization status | `state` + `reason` |

Fungsi:

- **`create_finance_source(kind, name)`**: membuat token `lfa_` + 64 hex. Token ditampilkan sekali; yang disimpan hanya hash-nya. Maksimal 10 sumber per pengguna.
- **`finance_ingest(token, events, skipped)`**: satu-satunya pintu masuk dari luar. Bisa dipanggil `anon` karena token adalah kuncinya.
- **`finance_process_event`**, **`finance_write_tx`**, **`finance_resolve_account`**, **`finance_direction`**, **`finance_is_transfer_kind`**: fungsi internal. Tidak bisa dipanggil langsung dari luar (`REVOKE … FROM PUBLIC`).
- **`finance_maintain(user)`**: berjalan pada setiap panggilan. Ia:
  - menyelesaikan transfer yang menunggu lebih dari 2 jam;
  - menghapus `excerpt` yang lebih tua dari 30 hari (kecuali yang masih di Cek);
  - menghapus log sinkron yang lebih tua dari 90 hari.

## 3. Duplikat

| Kasus | Keputusan |
|---|---|
| Pesan yang sama dikirim ulang (retry Apps Script/MacroDroid) | Ditolak oleh kunci unik `(channel, source_event_id)` → `duplicate` |
| Email dan notifikasi untuk transaksi yang sama | **Kanal berbeda**, provider sama, arah sama, nominal sama, selisih ≤ 15 menit, dan sisi lain belum punya pasangan dari kanal ini → `duplicate (other_channel)`. Data yang lebih lengkap (merchant, referensi, saldo) ditambahkan ke event pertama. |
| Nomor referensi sama di provider yang sama | `duplicate (same_reference)` |
| **Dua pembayaran berbeda dengan nominal sama dari kanal yang sama** | **Tidak pernah digabung.** Keduanya tercatat (diuji). |
| Sisi kedua dari transfer yang sudah dicatat sebagai transfer oleh aturan | `duplicate (transfer_other_side)` |

## 4. Transfer antar akun sendiri

Contoh: top up DANA Rp100.000 dari BCA dengan biaya Rp1.000.

- **Kedua sisi datang** (arah berlawanan, jenis transfer/top up, nominal sama, akun berbeda, ≤ 30 menit):
  - Hasilnya satu baris `transfer` BCA → DANA.
  - Biaya ditulis sebagai satu pengeluaran "Biaya Admin". **Hanya biaya ini yang masuk pengeluaran.**
  - Jika sisi pertama sudah ditulis sebagai pemasukan/pengeluaran, baris itu **diubah** menjadi transfer, jadi tidak ada hitungan ganda.
- **Hanya satu sisi yang datang:** event menunggu sebagai `pending_pair` selama 2 jam.
  - Lewat batas itu, ia ditulis sebagai pemasukan/pengeluaran biasa, atau masuk Cek jika confidence rendah.
  - Jika sisi lain datang terlambat, baris tersebut tetap diubah menjadi transfer.
- **Salah satu sisi ragu:** keduanya masuk Cek dengan alasan "Mungkin transfer antar akun sendiri". Satu ketukan *Catat* menulis satu transfer untuk kedua sisi.
- **Aturan transfer** (misalnya "top up dana" → transfer dengan DANA): transfer langsung ditulis walaupun sisi lain tidak pernah terdeteksi.

Transfer tidak memengaruhi total pemasukan dan pengeluaran, karena `cashflow()` hanya menghitung `income`/`expense`. Penyesuaian saldo juga dikeluarkan dari total.

## 5. Kategori pintar

1. Aturan pemilik (pola yang memuat teks, provider opsional).
2. Aturan yang dipelajari: saat pemilik mencatat dari Cek dengan "Ingat untuk …" tercentang, merchant menjadi pola untuk kategori atau transfer tersebut.
3. Saran parser dari kata kunci, misalnya:
   - Indomaret/Alfamart → Belanja & Kebutuhan;
   - GoFood/GrabFood → Makanan & Minuman;
   - SPBU/Pertamina → Transportasi;
   - Netflix/Spotify → Hiburan & Hobi;
   - PLN/PDAM/Telkom → Tagihan & Utilitas;
   - bunga → Pendapatan;
   - gaji → Gaji.

   Nama kategori memakai kategori aplikasi yang sudah ada; tidak ada kategori baru selain "Penyesuaian Saldo".

## 6. Rekonsiliasi saldo

- **Saldo tercatat** = saldo awal akun + transaksi (cara lama, tidak diubah).
- **Saldo dari bank** = `reported_balance` dari pesan terakhir yang menyebut saldo. Ia dibandingkan dengan saldo tercatat **sampai akhir hari pesan itu**, bukan hari ini.
- Jika ada selisih, tombol **Sesuaikan** menulis satu transaksi "Penyesuaian Saldo" pada tanggal laporan bank, ditambah event `adjustment` (kanal `manual`) sebagai jejak audit. Penyesuaian tidak dihitung sebagai pemasukan atau pengeluaran.
- UI menyatakan bahwa saldo tercatat **bukan** saldo bank saat ini, dan bahwa transaksi lain di hari yang sama bisa menimbulkan selisih sementara.

## 7. Keamanan dan privasi

| Kebutuhan | Implementasi |
|---|---|
| OAuth 2.0 | Hanya di dalam Google (Apps Script). Scope: `gmail.readonly`, `script.external_request`, `script.scriptapp`. Aplikasi tidak memegang token Google. |
| Token aman | Token sumber dari dua UUID v4 acak (±244 bit acak). Disimpan hanya sebagai SHA-256, ditampilkan sekali, bisa dicabut (hapus sumber = token mati seketika). |
| Enkripsi | In transit: HTTPS (Vercel, Supabase). At rest: enkripsi disk bawaan Supabase **[A: fitur platform]**. |
| Webhook terautentikasi | Bearer token per sumber. Tanpa token yang cocok → 401. |
| Replay | Kunci unik `source_event_id`. Kiriman ulang tidak menulis apa pun. |
| Rate limit | 300 event/menit/sumber di database, ditambah batas ukuran body dan jumlah pesan di route. |
| Validasi input | zod di route; CHECK constraint di setiap kolom. |
| Isolasi data | RLS `user_id = auth.uid()` di semua tabel baru. Fungsi ingest mengambil `user_id` dari token, bukan dari body. |
| Audit | `finance_events` (setiap keputusan beserta alasannya), `finance_sync_log`, event `adjustment` untuk koreksi saldo. |
| Penyamaran | Nomor rekening, HP, dan email disamarkan sebelum disimpan. Potongan teks dihapus setelah 30 hari. |
| Tidak pernah | Meminta PIN/kata sandi, menyimpan OTP (dibuang di route), memakai API tidak resmi, login bank otomatis, atau mengirim data ke AI. Fallback AI **belum** diaktifkan; pesan yang tidak dikenali masuk Cek. |
| Rahasia | Tidak ada kredensial di kode. Route memakai `NEXT_PUBLIC_SUPABASE_URL` dan anon key yang sudah ada; tidak perlu service role key. |

## 8. Keandalan

| Kondisi | Perilaku |
|---|---|
| Internet putus / server mati | Apps Script melempar error jika status ≠ 200. Email belum ditandai terkirim, jadi dicoba lagi 5 menit kemudian. `newer_than:3d` memberi ruang 3 hari. MacroDroid tidak mengantre ulang **[A]**; inilah alasan aplikasi pendamping (fase 6) punya antrean offline. |
| Pesan dikirim dua kali | Idempotensi (§3). |
| Notifikasi terlambat | Waktu dari pesan atau kiriman dipakai. Pasangan transfer tetap dicari dalam ±30 menit dari waktu transaksi, dan sisi yang terlambat tetap mengubah baris lama menjadi transfer. |
| Notifikasi tidak muncul | Email sebagai sumber kedua. Rekonsiliasi saldo memperlihatkan selisih. |
| Format berubah | Parser khusus gagal mengenali → jatuh ke parser umum (confidence ≤ 0,6) → masuk Cek, tidak hilang. |
| Event rusak | Disimpan sebagai `failed` dengan alasan dan tampil di Cek. Tidak ada yang hilang diam-diam. |
| Sumber diam | Status "Sepi" jika tidak ada kontak 30 menit. Apps Script mengirim *heartbeat* kosong tiap 5 menit. |
| Kegagalan Apps Script | Google mengirim email ringkasan error kepada pemilik. |

## 9. Biaya operasional bulanan

| Komponen | Biaya | Catatan |
|---|---|---|
| Supabase | Rp0 di paket gratis **[A: selama kuota paket gratis cukup]** | Lima tabel kecil; potongan teks dan log dibersihkan otomatis. |
| Vercel | Rp0 di paket Hobby **[A]** | Satu route serverless. Sekitar 8.640 panggilan heartbeat per bulan dari Apps Script, ditambah transaksi. |
| Google Apps Script | Rp0 | Kuota akun konsumen cukup: 288 eksekusi/hari × beberapa detik. |
| MacroDroid | Rp0 untuk versi gratis (batas makro **[U]**); versi Pro sekali beli **[U: harga tidak diverifikasi]** | 4–6 makro diperlukan (satu per aplikasi). |
| AI | Rp0 | Tidak dipakai. |
| **Total** | **Rp0/bulan** jika tetap dalam paket gratis | |
