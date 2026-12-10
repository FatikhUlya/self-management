# Keuangan otomatis

Fitur ini mencatat transaksi secara otomatis dari email bank dan notifikasi Android, dengan biaya Rp0 per bulan. Tidak ada PIN, kata sandi, OTP, atau API bank tidak resmi yang dipakai.

| Dokumen | Isi |
|---|---|
| [RESEARCH.md](RESEARCH.md) | Riset kelayakan, matriks per penyedia, perbandingan metode Gmail dan Android, cara kerja Moni, sumber |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Arsitektur, skema database, mesin (duplikat, transfer, kategori, rekonsiliasi), keamanan, keandalan, biaya |
| [SETUP.md](SETUP.md) | Deployment, panduan Gmail (Apps Script), panduan MacroDroid, iPhone, API, troubleshooting |
| [PARSERS.md](PARSERS.md) | Cara menambah dan memperbarui parser dari contoh pesan asli |
| [ANDROID-COMPANION.md](ANDROID-COMPANION.md) | Desain aplikasi pendamping Android (fase 6) |
| [TESTING.md](TESTING.md) | Hasil uji dan yang belum diuji |

## Status per fase

| Fase | Status |
|---|---|
| 1. Riset dan arsitektur | Selesai |
| 2. Otomasi Gmail | Selesai di sisi kode: Apps Script, endpoint, mesin. Parser khusus: myBCA Top Up Pocket, BTN QR Payment. **Jenis transaksi lain menunggu contoh.** |
| 3. Notifikasi mobile | Selesai di sisi kode: webhook, panduan MacroDroid. **Parser DANA/ShopeePay/SeaBank/Jago khusus menunggu contoh.** |
| 4. Mesin pintar | Selesai: duplikat, transfer, kategori + belajar, confidence, rekonsiliasi |
| 5. UX | Selesai: Keuangan › Otomatis (Cek, Akun terhubung, Sumber, Aturan, Aktivitas), baris di Ringkasan, lencana di Transaksi |
| 6. Native Android | Didesain, belum dibangun (dibangun bila MVP terbukti kurang) |
| 7. Pengujian | Uji mesin, alur UI, responsif, dan axe sudah selesai. Uji dengan akun sungguhan menunggu deploy. |

## File

- `supabase/migrations/032_finance_automation.sql`: tabel dan fungsi; hanya menambah.
- `src/app/api/finance/ingest/route.ts`: webhook.
- `src/lib/finance-automation/parse.ts`: parser deterministik.
- `src/lib/finance-automation/appsScript.ts`: kode Apps Script yang dibuat per sumber.
- `src/lib/data/tables/automation.ts`: store, cek manual, belajar aturan, penyesuaian saldo.
- `src/app/finance/automation/page.tsx` dan `src/components/finance/automation/*`: UI.
- `scripts/test-finance-automation.mjs` (`npm run test:automation`).
