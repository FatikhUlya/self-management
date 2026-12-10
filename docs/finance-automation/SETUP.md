# Pemasangan dan panduan

## 1. Deployment (sekali)

1. **Terapkan migrasi 032 di Supabase.** Buka Supabase › SQL Editor, tempel isi `supabase/migrations/032_finance_automation.sql`, lalu Run.
   - Migrasi ini hanya menambah tabel dan fungsi. Tidak ada tabel lama yang diubah.
   - Jika ingin cadangan dulu, jalankan pola `028_backup_before_v2.sql` atau ekspor tabel `transactions`.
   - Lalu jalankan juga `033_finance_rule_transfer_pair.sql`. Isinya hanya `CREATE OR REPLACE` dua fungsi mesin (tanpa perubahan tabel atau data), jadi aman dijalankan ulang dan sekaligus memastikan fungsi di produksi versi terbaru.
2. **Deploy aplikasi** (merge ke `main` → Vercel). Tidak ada variabel lingkungan baru: route memakai `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` yang sudah ada.
3. **Cek kesehatan.**
   - `GET https://<domain>/api/finance/ingest` dengan header `Authorization: Bearer <token>` menjawab `{ ok: true, … }`.
   - Tanpa token yang benar, jawabannya 401.
4. Buka **Keuangan › Otomatis › Sumber**, lalu hubungkan Gmail dan/atau Android. Token ditampilkan sekali di layar itu.
5. Buka **Keuangan › Otomatis › Akun** dan **tautkan penyedia ke akun**, misalnya DANA → akun "DANA" dan BCA → "BCA".
   - **Pocket myBCA:** jika pocket (misalnya "Dana Darurat") dicatat sebagai akun tersendiri, tambahkan tautan `bca` + penanda `dana darurat` ke akun itu. Top up pocket lalu menjadi transfer. Tanpa tautan itu, top up pocket dianggap perpindahan di dalam akun BCA yang sama dan tidak dicatat.
   - **DANA Bisnis:** notifikasinya dibaca sebagai penyedia `dana`, jadi cukup tautan `dana` ke akun "DANA".
   - **Toko sendiri (mis. Archeikh Studio):** buat aturan di **Aturan**: teks `Archeikh Studio` → *transfer* ke akun "DANA". Hasilnya:
     - bayar QRIS toko sendiri dari bank yang menyebut nama toko (SeaBank, BTN, Jago) → satu transfer bank → DANA, apa pun urutan notifikasinya;
     - bayar dari myBCA, yang hanya menulis "at Payment" → sisi DANA (atau BCA) masuk **Cek** sebagai "Mungkin transfer"; satu ketukan **Catat** menjadikannya transfer;
     - pembayaran pelanggan → pemasukan kategori Bisnis di DANA.
   - Untuk beberapa kantong Bank Jago, buat satu tautan per kantong dengan penanda nama kantong. Contoh: `jago` + `kantong belanja` → akun "Jago Belanja".

## 2. Gmail: Google Apps Script

Langkah yang sama juga tampil di aplikasi, lengkap dengan kode yang sudah berisi alamat dan token.

1. Buka [script.google.com](https://script.google.com) dan pilih **Proyek baru**. Beri nama "Life OS Keuangan".
2. Hapus isi `Code.gs`, lalu tempel **Kode skrip** dari aplikasi. Kodenya dibuat oleh [appsScript.ts](../../src/lib/finance-automation/appsScript.ts).
3. Buka **Setelan proyek** dan centang **Tampilkan file manifes "appsscript.json"**. Ganti isi `appsscript.json` dengan **Manifes**. Manifes ini:
   - menyalakan layanan lanjutan Gmail;
   - membatasi scope ke `gmail.readonly`, `script.external_request`, dan `script.scriptapp`.
4. Cocokkan `SENDERS` dengan alamat pengirim email transaksi yang benar-benar diterima.
   - Bawaannya `bca@bca.co.id`, `balebybtn@btn.co.id` dan `noreply@jago.com` (sudah dicocokkan dengan email asli pemilik), serta domain `seabank.co.id` (belum diverifikasi).
   - Email BCA/BTN dari alamat lain tetap dibaca jika ditambahkan ke `SENDERS`, tetapi selalu masuk Cek sampai alamatnya ditambahkan ke `VERIFIED_SENDERS` di [parse.ts](../../src/lib/finance-automation/parse.ts).
   - Buka satu email transaksi di Gmail dan lihat alamat "Dari".
5. Pilih fungsi **install**, lalu **Jalankan**, dan izinkan aksesnya.
   - Jika muncul "Google belum memverifikasi aplikasi ini", pilih **Lanjutan** lalu **Buka Life OS Keuangan (tidak aman)**. Peringatan ini muncul karena skrip milik sendiri tidak diverifikasi Google.
6. Opsional: jalankan **syncHistory** sekali untuk mengambil email 30 hari terakhir. Duplikat aman: email yang sama tidak dicatat dua kali.
7. Pastikan di tab **Sumber** status sumber berubah menjadi "Aktif" dalam 5 menit (lewat heartbeat).

Cara kerja skrip:

- Tiap 5 menit, skrip mencari email `from:(pengirim…) newer_than:3d` dan melewati id yang sudah terkirim (disimpan di PropertiesService).
- Email baru dikirim sebagai JSON.
- Jika server tidak menjawab 200, skrip melempar error. Email belum ditandai terkirim, jadi dicoba lagi 5 menit kemudian, dan Google mengirim ringkasan error ke email pemilik.
- Untuk berhenti: hapus pemicu di Apps Script › Pemicu, atau cabut sumbernya di aplikasi (token langsung tidak berlaku).

## 3. Android: MacroDroid

1. Pasang **MacroDroid** dari Play Store. Izinkan **Akses notifikasi**.
2. Di aplikasi Life OS, buka **Hubungkan › Notifikasi Android** dan buat token. Salin **Header Authorization** dan **alamat** untuk tiap aplikasi.
3. Buat **satu makro per aplikasi** (DANA, ShopeePay, SeaBank, Jago, …):
   - **Pemicu:** *Notifikasi* › *Notifikasi Diterima* › pilih aplikasinya.
     - Pemilihan aplikasi inilah daftar izin di perangkat: notifikasi aplikasi lain tidak pernah dikirim.
     - Jika ada opsi teks yang "tidak mengandung", isi `OTP`. Server tetap membuang OTP walaupun opsi ini tidak diisi.
   - **Aksi:** *Konektivitas* › *HTTP Request*.
     - Metode **POST**. URL `https://<domain>/api/finance/ingest?app=dana`; ganti `dana` sesuai aplikasi.
     - Header: `Authorization` = `Bearer lfa_…`.
     - Body tipe `text/plain`: judul notifikasi, baris baru, lalu teks notifikasi. Pilih keduanya dari tombol **Magic Text**. Nama variabelnya tidak dicantumkan di sini karena belum diverifikasi.
4. Di **Setelan › Baterai › MacroDroid**, pilih **Tidak dibatasi**. Tanpa ini, Android bisa mematikan MacroDroid di latar belakang.
5. Pengujian: transaksi berikutnya akan muncul di **Otomatis › Aktivitas**.
   - Tidak perlu membuat transaksi sungguhan khusus untuk tes.
   - Alternatifnya, kirim teks contoh dengan aksi *HTTP Request* yang sama lewat tombol uji makro.

Keterbatasan MVP:

- MacroDroid tidak mengantre ulang saat offline **[A]**. Jika HP tidak ada internet ketika notifikasi muncul, transaksi itu bisa terlewat. Email (jika bank mengirimnya) dan rekonsiliasi saldo menjadi jaring pengamannya.
- Versi gratis membatasi jumlah makro **[U]**.

## 4. iPhone (Pintasan, iOS 27+)

Aplikasi biasa di iOS tetap tidak bisa membaca notifikasi aplikasi lain. Mulai iOS 27, app **Pintasan** (Shortcuts) punya pemicu otomatisasi **Notifikasi**: pintasan berjalan saat notifikasi dari aplikasi yang dipilih masuk, dan bisa memakai judul, subjudul, dan isi notifikasi itu **[V: [MacStories](https://www.macstories.net/stories/ios-and-ipados-27-review/13/), [Beard.fm](https://wiki.beard.fm/how-tos/how-to-create-automations-that-trigger-from-app-notification)]**. Moni memakai jalur yang sama ("Catat ke Moni", iOS 27) **[V: [Moni DANA](https://moni.id/catat-otomatis/dana)]**.

Langkah (juga tampil di Keuangan › Otomatis › Sumber › **Notifikasi iPhone**, lengkap dengan token):

1. Buat sumber **Notifikasi iPhone** di aplikasi. Token tampil sekali. Sumber ini disimpan dengan `kind = 'webhook'`.
2. Di app Pintasan, buat pintasan baru, lalu tambahkan pemicu **Notifikasi** ("Saat saya menerima notifikasi"). Pilih aplikasinya: DANA, Shopee, SeaBank, Jago, dan seterusnya. Hanya aplikasi yang dipilih yang dikirim.
3. Tambahkan aksi **Dapatkan Isi URL** (Get Contents of URL):
   - URL: `https://<domain-app>/api/finance/ingest`
   - Metode: `POST`
   - Header: `Authorization: Bearer lfa_…`
   - Isi permintaan: JSON
     ```json
     { "app": "<Aplikasi>", "title": "<Judul>", "text": "<Isi>", "time": "<Tanggal Saat Ini, ISO 8601>" }
     ```
     Kolom diisi dari variabel notifikasi pemicu. `time` membuat dua transaksi kembar (nominal dan teks sama) tetap tercatat dua kali.
4. Jika ada pilihan menjalankan tanpa bertanya, nyalakan.

**Belum diuji [U]:**
- Nama persis variabel notifikasi dan pilihan "jalankan tanpa bertanya" belum diverifikasi di perangkat. Sumber di atas tidak menyebutkannya.
- Perilaku saat HP terkunci atau offline belum diverifikasi. Jika pintasan gagal mengirim, notifikasi itu terlewat (tidak ada antrean). Email bank dan rekonsiliasi saldo menjadi jaring pengamannya.
- Contoh notifikasi asli yang sudah ada parsernya: myBCA "Financial Diary", SeaBank "Pembayaran QRIS berhasil", DANA Bisnis "Pembayaran Masuk". DANA (pribadi), ShopeePay, dan Jago belum ada contohnya, jadi transaksinya dibaca parser umum dan masuk Cek sampai ada contoh nyata.

Di iOS sebelum 27, jalur yang tersedia hanya **email bank** (bagian 2).

## 5. API

`POST /api/finance/ingest?tz=Asia/Jakarta`

**Autentikasi:** `Authorization: Bearer lfa_…`, atau field `token` di body form.

**Body** (salah satu):

```jsonc
{ "events": [ { "channel": "email", "id": "18c…", "sender": "BCA <…@bca.co.id>", "title": "…", "text": "…", "time": "1733800000000" } ] }
{ "channel": "notification", "app": "dana", "title": "…", "text": "…" }
```

- `application/x-www-form-urlencoded`: field yang sama.
- `text/plain`: isi = teks notifikasi; `app`, `title`, dan `channel` diambil dari query string.

**Jawaban 200:**

```json
{ "ok": true, "received": 3, "recorded": 1, "review": 1, "duplicate": 1, "ignored": 0, "failed": 0, "invalid": 0, "skipped": 2 }
```

**Error:**

| Kode | Arti |
|---|---|
| 401 `invalid_token` | Token salah atau sudah dicabut |
| 400 `bad_request` | Body tidak terbaca |
| 413 `too_large` | Lebih dari 256 KB |
| 400 `bad_request` (jumlah) | Lebih dari 50 pesan dalam satu kiriman (satu pesan bisa menjadi dua event) |
| 429 `rate_limited` | Lebih dari 300 event per menit |
| 503 `not_configured` | Supabase belum dikonfigurasi |
| 500 `failed` | Kesalahan lain; aman untuk dicoba ulang (idempoten) |

`GET` dengan token yang sama berfungsi sebagai heartbeat atau cek kesehatan.

`skipped` adalah pesan yang dibuang sebelum disimpan: OTP, chat, promo, atau bukan transaksi.

## 6. Troubleshooting

| Gejala | Penyebab dan solusi |
|---|---|
| Sumber "Belum pernah terhubung" | Apps Script belum menjalankan `install`, atau token salah. Lihat Apps Script › Eksekusi. |
| Status "Bermasalah" | `last_error` tampil di tab Sumber. Biasanya karena migrasi belum diterapkan atau ada pesan rusak. |
| Status "Sepi" | Tidak ada kontak 30 menit. Apps Script: cek kuota atau pemicu. MacroDroid: tidak ada heartbeat, jadi status "Sepi" itu normal. |
| Semua transaksi masuk Cek | Belum ada parser khusus untuk bank itu (lihat [PARSERS.md](PARSERS.md)), atau akun belum ditautkan ("Akun belum ditautkan"). |
| Transaksi tercatat dua kali | Kemungkinan dari input manual + otomatis. Hapus satu (ada Undo). Kirim contohnya agar aturan dedup bisa diperbaiki. |
| Top up tercatat sebagai pengeluaran | Sisi lain tidak terdeteksi dalam 2 jam. Buat aturan "top up dana" → Transfer dengan DANA. |
| 401 dari Apps Script | Sumber dicabut. Buat sumber baru dan ganti `TOKEN` di skrip. |
| Selisih saldo | Ada transaksi yang tidak terdeteksi. Cek riwayat di aplikasi bank, catat yang hilang, atau tekan **Sesuaikan**. |
| Format email berubah | Transaksi masuk Cek dengan alasan "Format belum dikenal pasti". Kirim contoh baru (anonim) untuk memperbarui parser. |
