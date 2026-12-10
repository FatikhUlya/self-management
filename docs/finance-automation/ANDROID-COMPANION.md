# Aplikasi pendamping Android (fase 6, desain; belum dibangun)

MacroDroid sudah cukup untuk mulai. Aplikasi pendamping baru layak dibuat jika salah satu masalah berikut benar-benar terjadi:

- transaksi hilang saat HP offline;
- batas jumlah makro di MacroDroid;
- penghemat baterai mematikan MacroDroid.

Aplikasi saat ini adalah web app Next.js. Karena itu pendamping ini berupa aplikasi Android native kecil yang terpisah (Kotlin), bukan bagian dari web app.

## Komponen

| Komponen | Isi |
|---|---|
| `NotificationListenerService` | Menerima `onNotificationPosted`. Hanya membaca `packageName`, `EXTRA_TITLE`, `EXTRA_TEXT`/`EXTRA_BIG_TEXT`, dan `postTime`. |
| Daftar izin (whitelist) | Paket aplikasi yang dipilih pemilik. Bawaannya DANA, ShopeePay/Shopee, SeaBank, Jago, myBCA. **Notifikasi dari paket lain dibuang di perangkat** tanpa dibaca isinya. |
| Filter di perangkat | Aturan yang sama dengan server: buang OTP/PIN/kode verifikasi/"jangan berikan", promo, dan teks tanpa nominal. Sebelum dikirim, nomor rekening dan HP disamarkan. |
| Pairing aman | QR dari Keuangan › Otomatis › Sumber › Android, berisi alamat + token sumber. Token disimpan di **Android Keystore** (EncryptedSharedPreferences) dan bisa dicabut dari web. |
| Antrean offline | Room/SQLite: `(id = sha256(paket+teks+postTime), payload, attempts, next_try_at)`. Data dihapus setelah server menjawab 200. |
| Sinkron dan retry | WorkManager dengan `NetworkType.CONNECTED`, *exponential backoff* 30 detik → 6 jam. `id` dipakai sebagai `source_event_id`, jadi kiriman ulang tidak menggandakan. |
| Dead letter | Setelah 20 percobaan atau umur 7 hari, item ditandai gagal dan ditampilkan di aplikasi. Tidak dihapus diam-diam. |
| Pemantauan koneksi | Status listener (izin masih aktif?), waktu kiriman terakhir, panjang antrean. Heartbeat ke server tiap 15 menit (POST kosong), sehingga status "Aktif" di web akurat. |
| Baterai | Meminta pengecualian optimasi baterai sekali, dengan penjelasan. Tidak ada wakelock terus-menerus; listener dipanggil sistem. |
| Izin | Akses notifikasi (pengaturan sistem), internet. **Tidak** butuh SMS, kontak, aksesibilitas, atau lokasi. |

## Kontrak dengan server

Endpoint dan bentuknya sama dengan MacroDroid:

```http
POST /api/finance/ingest
Authorization: Bearer lfa_…
Content-Type: application/json

{ "events": [ { "channel": "notification", "id": "<sha256>", "app": "id.dana", "title": "…", "text": "…", "time": "<postTime ms>" } ] }
```

Server tidak perlu diubah. Satu-satunya tambahan yang mungkin diperlukan adalah `kind = 'android'` (sudah ada) dan nama perangkat di `finance_sources.name`.

## iOS

Aplikasi pendamping seperti ini tidak bisa dibuat di iOS, karena iOS tidak menyediakan API bagi aplikasi untuk membaca notifikasi aplikasi lain. Mulai iOS 27, app Pintasan punya pemicu Notifikasi yang bisa mengirim notifikasi dari aplikasi yang dipilih ke endpoint yang sama (lihat [SETUP.md](SETUP.md) bagian 4). Di iOS lama, jalurnya email bank (Apps Script).
