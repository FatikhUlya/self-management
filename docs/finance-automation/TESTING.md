# Laporan pengujian

Tanggal 10 Desember 2026. Semua uji memakai **data sintetis**. Tidak ada transaksi sungguhan, tidak ada akses ke Gmail pemilik, dan tidak ada koneksi ke Supabase produksi.

## 1. Mesin dan parser: `npm run test:automation`

Migrasi 001–032 dijalankan di PGlite (Postgres di dalam Node), lalu skenario dikirim ke `finance_ingest()`. Hasil: **semua lolos**.

| Skenario di prompt | Hasil |
|---|---|
| Transfer masuk BCA | Tercatat sebagai pemasukan ke akun BCA |
| Transfer keluar BTN | Tercatat sebagai pengeluaran BTN |
| Pembayaran DANA | Tercatat, dengan kategori dari aturan |
| Pembayaran ShopeePay, SeaBank, Jago | Lewat jalur yang sama (provider dan tautan berbeda). Penanda kantong Jago memilih akun yang tepat |
| Transfer antar rekening sendiri / top up e-wallet | Satu baris `transfer`. Diuji dalam dua urutan (BCA dulu, DANA dulu) |
| Biaya administrasi | Hanya biaya Rp1.000 yang menjadi pengeluaran |
| Cashback, refund, bunga | Arah masuk, dikenali parser |
| Transaksi gagal / pending | Masuk Cek, tidak dicatat |
| Transaksi duplikat (kiriman ulang) | `duplicate`, tidak ada baris baru |
| Email + notifikasi transaksi yang sama | Digabung; data email melengkapi event pertama |
| **Dua transaksi berbeda dengan nominal sama** | **Tetap dua** |
| Notifikasi terlambat (sisi transfer kedua datang setelah sisi pertama dicatat) | Baris lama diubah menjadi transfer |
| Hanya satu sisi transfer | Menunggu 2 jam, lalu menjadi pemasukan/pengeluaran |
| Format tidak dikenal | Parser umum, confidence ≤ 0,6 → Cek |
| Event rusak | Disimpan `failed` dengan alasan, tidak hilang |
| Akun tidak ditautkan | Cek dengan alasan "Akun belum ditautkan" |
| Aturan transfer + gema sisi lain | Satu transfer; sisi lain `transfer_other_side` |
| Aturan abaikan / kategori yang dipelajari | Berlaku |
| Isolasi pengguna | Token pengguna B tidak pernah menulis ke data A |
| OTP / chat / promo | Dibuang di parser, tidak disimpan |
| Tabel `transactions` | Kolomnya tidak berubah |

Suite yang sudah ada tetap lolos:

- **Contoh asli (dianonimkan)**, dari teks email sampai transaksi:
  - **myBCA Top Up Pocket Rp5.000:**
    - pocket sebagai akun sendiri → satu transfer BCA → pocket, tanpa pemasukan/pengeluaran;
    - pocket di akun yang sama → kedua sisi diabaikan;
    - pocket belum ditautkan → menunggu, lalu menjadi "Mungkin transfer" di Cek, bukan pengeluaran;
    - email yang sama dikirim ulang → tidak ada yang baru.
  - **BTN QR Payment Rp396.000** → satu pengeluaran "Archeikh Studio" di akun BTN.
  - Catatan kaki "jangan berikan PIN/OTP" tidak membuat email dibuang.
  - Pengirim tidak dikenal → masuk Cek.
  - Jenis transaksi BCA yang belum ada contohnya → masuk Cek.
- `npm run test:migration` (001–030, data lama selamat);
- `npm run test:shortcut` (031).

## 2. UI dan alur di browser (mode lokal, build produksi)

**Alur** (`flows`, 375 px), **19/19 lolos**:

- **Cek pembayaran ragu → Catat:**
  - satu pengeluaran Rp48.500 dengan kategori yang disarankan;
  - event menjadi `recorded` dan tertaut ke transaksi;
  - aturan "indomaret" dipelajari.
- **Kemungkinan transfer (BCA keluar + DANA/GoPay masuk) → Catat:** satu transfer BCA → GoPay, tanpa pemasukan/pengeluaran 100.000, dan kedua event tertaut ke transaksi yang sama.
- **Pesan Jago tanpa akun → Tautkan:** tautan `jago` + `kantong belanja` → Tunai.
- **Selisih saldo → Sesuaikan:**
  - penyesuaian ditulis pada tanggal laporan bank, ditambah event audit;
  - selisihnya hilang;
  - penyesuaian tidak masuk total pemasukan/pengeluaran.
- **Aturan baru:** "Netflix" → Hiburan & Hobi, disimpan dalam huruf kecil.
- **Abaikan:** event tetap tersimpan dengan status `ignored`, dan Cek menampilkan state kosong "Semua beres".
- **Halaman lain:** lencana "Otomatis" muncul di Transaksi. Baris "n transaksi otomatis perlu dicek" di Ringkasan muncul hanya saat ada yang perlu dicek.
- Tidak ada error di halaman.

**Responsif dan aksesibilitas:**

- Halaman Otomatis (5 tab), Ringkasan, dan Transaksi.
- Diuji di 375 dan 1280 px, terang dan gelap: **28 kombinasi**.
- Hasil: tanpa scroll horizontal, **tanpa pelanggaran axe serius/kritis**, tanpa error konsol.
- Screenshot ada di [screens/](screens/), alur di [screens/flows/](screens/flows/).

**Route `/api/finance/ingest` di mode lokal:** `POST` dan `GET` menjawab `503 not_configured` dan tidak menyimpan apa pun.

**Pemeriksaan statis:** `npm run check` (lint, typecheck, build) lolos.

## 3. Belum diuji (butuh akses sungguhan)

- [ ] Migrasi 032 di Supabase produksi, dan route dengan Supabase sungguhan (token, RLS lewat PostgREST).
- [ ] Apps Script di akun Google pemilik: izin, pemicu 5 menit, `syncHistory`, email error dari Google.
- [ ] MacroDroid di HP pemilik: nama Magic Text, `text/plain`, perilaku saat offline.
- [x] Format email myBCA Top Up Pocket dan BTN Mobile QR Payment (parser khusus sudah ada).
- [ ] Jenis transaksi lain di BCA/BTN (transfer, terima dana, top up e-wallet, debit), serta notifikasi DANA, ShopeePay, SeaBank, Jago. Selama belum ada contohnya, transaksi ini masuk Cek.
- [x] Alamat pengirim email BCA (`bca@bca.co.id`) dan BTN (`balebybtn@btn.co.id`).
- [x] Alamat pengirim Jago (`noreply@jago.com`).
- [ ] Alamat pengirim SeaBank.
- [ ] Pintasan iPhone (iOS 27) di perangkat nyata: nama variabel notifikasi, jalan tanpa bertanya, perilaku saat terkunci/offline.
- [x] Contoh notifikasi iPhone: myBCA, SeaBank (QRIS), DANA Bisnis (Pembayaran Masuk).
- [ ] Contoh notifikasi iPhone: DANA pribadi, ShopeePay, Jago.
- [ ] Migrasi 033 diterapkan di Supabase produksi.
- [ ] Contoh email Jago (belum ada parser khusus; email Jago masih dibaca parser umum dan masuk Cek).
- [ ] Uji pembaca layar manual.
