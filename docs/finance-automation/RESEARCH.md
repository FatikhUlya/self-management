# Riset: pencatatan keuangan otomatis

Ditulis 10 Desember 2026. Setiap temuan diberi label:

- **[V]** terverifikasi dari sumber yang dibuka saat riset;
- **[A]** asumsi atau kesimpulan dari temuan lain;
- **[U]** belum bisa diverifikasi, perlu diuji dengan akun atau perangkat sungguhan.

## 1. Kesimpulan

1. **Tidak ada API resmi untuk rekening pribadi.** Bank-bank yang diriset tidak menyediakan API publik untuk nasabah perorangan.
   - Portal developer BCA ditujukan untuk kemitraan bisnis **[V]**.
   - SNAP (Standar Nasional Open API Pembayaran, BI/ASPI) hanya untuk pihak ketiga yang terdaftar dan tersertifikasi, bukan perorangan **[V]**.
   - Agregator seperti Brick dan Brankas adalah produk B2B berbayar untuk badan usaha **[V]**.

   Karena itu jalur yang legal dan realistis adalah **pesan yang memang dikirim bank kepada pemilik rekening**: email notifikasi dan notifikasi aplikasi di HP.
2. **Email bank (BCA, BTN, dan bank lain yang mengirim email transaksi).** Pilihan terbaik adalah **Google Apps Script di akun Google pemilik**.
   - Gratis.
   - Tidak memerlukan verifikasi aplikasi OAuth oleh Google.
   - Token Google tidak pernah keluar dari akun Google.
   - Bisa berjalan tiap 5 menit tanpa server sendiri.
3. **DANA, ShopeePay, SeaBank, Bank Jago (Android).** Pilihan terbaik adalah **MacroDroid** dengan pemicu Notification Received dan aksi HTTP Request ke webhook aplikasi.
   - Untuk jangka panjang: aplikasi pendamping Android dengan `NotificationListenerService` (desain di [ANDROID-COMPANION.md](ANDROID-COMPANION.md)).
4. **iPhone: lewat Pintasan mulai iOS 27.** Aplikasi biasa tetap tidak bisa membaca notifikasi aplikasi lain, tetapi pemicu Notifikasi di app Pintasan iOS 27 bisa meneruskan notifikasi dari aplikasi yang dipilih **[V: MacStories, Beard.fm; Moni memakai jalur ini]**. Di iOS lama, hanya email bank.
5. **Format pesan produksi belum tersedia.** Parser khusus per bank belum ditulis karena format pesan aslinya belum ada di tangan.
   - Prompt melarang mengarang format.
   - Sementara itu, parser umum (aturan bahasa Indonesia untuk nominal, arah uang, referensi, saldo) bekerja dengan confidence maksimal 0,6. Semua hasilnya masuk kotak **Cek** dan **tidak pernah dicatat diam-diam**.
   - Begitu contoh asli dikirim, parser khusus ditambahkan dengan confidence ≥ 0,9 agar tercatat otomatis (lihat [PARSERS.md](PARSERS.md)).

## 2. Matriks integrasi per penyedia

Kolom "Moni" diambil dari halaman `moni.id/catat-otomatis/<bank>` **[V]**. Moni dipakai sebagai patokan karena ia aplikasi Indonesia yang sudah melakukan hal ini.

| Penyedia | API resmi pribadi | Email transaksi | Notifikasi Android | E-statement | Jalur utama di sini | Cadangan |
|---|---|---|---|---|---|---|
| **BCA** | Tidak (portal bisnis) **[V]** | Ada; Moni membaca pengirim "BCA Debit", "Kartu Kredit BCA", "myBCA" **[V]** | Ada (myBCA) **[V via Moni]** | Ada (Moni membaca otomatis) **[V]** | Gmail → Apps Script | MacroDroid (myBCA) |
| **BTN** | Tidak ditemukan **[U]** (btn.co.id tidak bisa dibaca saat riset) | Ada, dari `balebybtn@btn.co.id` (BTN Mobile) **[V: email asli pemilik]** | Belum diketahui **[U]** | Belum diketahui **[U]** | Gmail → Apps Script | MacroDroid jika aplikasinya bernotifikasi |
| **Bank Jago** | Tidak **[A]** | Ada, dari `noreply@jago.com` **[V: email asli pemilik]** | Ada **[V via Moni]** | Ada (Moni membaca otomatis) **[V]** | MacroDroid | Gmail |
| **SeaBank** | Tidak **[A]** | Ada; Moni membaca pengirim "SeaBank" **[V]** | Ada **[V via Moni]** | Ada; di Moni dibaca dengan AI **[V]** | MacroDroid | Gmail |
| **DANA** | Tidak (DANA punya API merchant, bukan untuk pengguna) **[A]** | Moni tidak mendukung email DANA **[V]** | Ada; satu-satunya jalur di Moni **[V]** | Tidak ada di Moni **[V]** | MacroDroid | Riwayat transaksi di aplikasi (manual) |
| **ShopeePay** | Tidak **[A]** | Email yang dibaca Moni adalah laporan CSV "ShopeePay Merchant", bukan dompet pribadi **[V]** | Ada **[V via Moni]** | Tidak ada di Moni **[V]** | MacroDroid | Riwayat di aplikasi Shopee (manual) |

Detail lain per penyedia:

- **Jenis transaksi yang terdeteksi.** Bergantung pada isi pesan. Parser mengenali:
  - masuk, keluar, transfer masuk/keluar, top up masuk/keluar;
  - biaya admin, refund, cashback, bunga;
  - status berhasil, pending, gagal, dibatalkan, reversal.

  Mana yang benar-benar muncul pada tiap bank **[U]** sampai contoh asli dicek.
- **Real-time.**
  - Notifikasi Android: seketika, selama MacroDroid tidak dimatikan oleh penghemat baterai **[A]**.
  - Email lewat Apps Script: paling lambat ±5 menit setelah email masuk **[V: pemicu waktu bisa tiap 1 menit]**. 5 menit dipilih agar kuota harian aman **[A]**.
- **Akurasi.**
  - Notifikasi sering memotong teks panjang, sehingga merchant bisa hilang **[A]**.
  - Email biasanya lebih lengkap (nomor referensi, saldo) **[A]**.
  - Jika keduanya masuk, sistem menggabungkannya menjadi satu transaksi (lihat deduplikasi di [ARCHITECTURE.md](ARCHITECTURE.md)).
- **Kompatibilitas iOS.** iOS 27+: pemicu Notifikasi di Pintasan → endpoint yang sama **[V]**; perilaku di perangkat nyata belum diuji **[U]**. iOS lama: hanya email.

## 3. Perbandingan metode untuk Gmail

| Metode | Biaya | Keamanan / privasi | Keandalan | Kompleksitas | Catatan |
|---|---|---|---|---|---|
| **Gmail API + Pub/Sub (push)** | Pub/Sub ada kuota gratis; butuh proyek Google Cloud **[A]** | Server menyimpan refresh token Google pemilik | `watch` harus diperbarui ≤ 7 hari; notifikasi bisa hilang sehingga tetap perlu `history.list` **[V]** | Tinggi | `gmail.readonly` adalah scope **Restricted** **[V]**. Aplikasi berstatus *Testing* mendapat refresh token yang kedaluwarsa dalam 7 hari **[V]**. Status *Production* dengan scope restricted yang menyimpan data di server butuh verifikasi dan *security assessment* **[V]**. Tidak cocok untuk aplikasi pribadi. |
| **Gmail API + polling dari server** | Gratis | Sama seperti di atas | Baik | Sedang | Masalah token 7 hari dan verifikasi sama persis. |
| **Google Apps Script (dipilih)** | Gratis | Skrip berjalan di akun Google pemilik. Scope `gmail.readonly` + `script.external_request` + `script.scriptapp`. **Token Google tidak keluar dari Google**; server hanya menerima teks email transaksi | Pemicu waktu tiap 1–5 menit **[V]**. Kuota akun konsumen: 90 menit/hari waktu pemicu, 6 menit per eksekusi, 20.000 UrlFetch/hari, 20.000 baca Gmail/hari **[V]**. Kegagalan dikirim Google ke email pemilik **[V]** | Rendah | Skrip milik sendiri tidak perlu verifikasi aplikasi. Saat pertama dijalankan muncul layar "Google belum memverifikasi aplikasi ini" yang bisa dilewati pemilik **[A, umum terjadi]**. |
| **n8n** | Self-host butuh server; cloud berbayar **[A]** | Menyimpan refresh token Google | Pengguna forum n8n melaporkan harus login ulang Google secara berkala **[V: forum]** | Sedang | Menambah satu layanan lagi untuk dirawat. |

**Keputusan:** Apps Script.
- Tidak ada biaya, tidak ada server tambahan, tidak ada verifikasi Google, dan tidak ada token Google yang disimpan.
- Server tidak pernah memegang akses ke Gmail. Ia hanya menerima email yang sudah disaring oleh daftar pengirim.

## 4. Android: perbandingan

| Metode | Biaya | Catatan |
|---|---|---|
| **MacroDroid (MVP, dipilih)** | Versi gratis membatasi jumlah makro **[U: angka pastinya tidak bisa dibaca karena wiki menolak akses]** | Pemicu *Notification Received* per aplikasi berfungsi sebagai daftar izin di perangkat. Aksi *HTTP Request* mengirim ke webhook. Nama *Magic Text* tidak diverifikasi, jadi panduan meminta pemilik memilihnya lewat tombol Magic Text di aplikasi. |
| Tasker | Berbayar sekali beli **[A]** | Bisa melakukan hal yang sama; konfigurasinya lebih rumit. |
| SMS | — | Banyak bank kini memakai notifikasi aplikasi, bukan SMS **[A]**. SMS juga membawa OTP; tidak dipakai. |
| Aplikasi pendamping (`NotificationListenerService`) | Gratis, tetapi harus dibuat dan dirawat | Kontrol penuh: antrean offline, retry, pairing. Didesain di [ANDROID-COMPANION.md](ANDROID-COMPANION.md), belum dibangun (fase 6). |

## 5. Cara Moni bekerja (patokan otomatisasi)

Dari situs Moni **[V]**:

- **Tiga jalur:**
  - notifikasi Android dari aplikasi yang dipilih pengguna (chat, OTP, dan promo diabaikan);
  - Gmail dengan daftar pengirim. Lewat mitra Composio, dengan scope yang luas;
  - impor e-statement di web (PDF/CSV). Dibaca otomatis untuk BCA, Mandiri, BRI, BSI, dan Jago; bank lain dibaca dengan AI.
- Moni menggabungkan notifikasi dan email yang sama sebelum disimpan.
- Teks notifikasi dihapus setelah 7 hari; isi email dihapus setelah dibaca.
- iOS baru didukung mulai iOS 27 lewat Shortcut.
- Gratis 30 notifikasi per bulan; Premium Rp159 ribu per tahun.

Yang diadaptasi di sini:

- daftar aplikasi dan pengirim yang diizinkan;
- pembuangan OTP, chat, dan promo;
- penggabungan email + notifikasi;
- penyimpanan potongan teks terbatas (dihapus setelah 30 hari).

Yang **tidak** ditiru:

- akses Gmail lewat pihak ketiga;
- pembacaan e-statement dengan AI. Prompt meminta AI hanya sebagai cadangan, dan data keuangan tidak dikirim ke luar tanpa izin.

## 6. Yang dilarang dan tidak dilakukan

Tidak ada permintaan PIN, kata sandi, atau OTP. Tidak ada API tidak resmi, rekayasa balik aplikasi bank, atau login otomatis lewat browser. Sistem ini hanya **membaca pesan yang sudah dikirim bank kepada pemilik** dan mencatatnya; ia tidak bisa mentransfer atau mengubah apa pun di rekening.

## 7. Sumber

- Moni: [catat otomatis](https://moni.id/catat-otomatis) · [BCA](https://moni.id/catat-otomatis/bca) · [BTN (404)](https://moni.id/catat-otomatis/btn) · [Jago](https://moni.id/catat-otomatis/jago) · [SeaBank](https://moni.id/catat-otomatis/seabank) · [DANA](https://moni.id/catat-otomatis/dana) · [ShopeePay](https://moni.id/catat-otomatis/shopeepay) · [keamanan](https://moni.id/keamanan) · [kebijakan privasi](https://moni.id/kebijakan-privasi) · [App Store](https://apps.apple.com/id/app/moni-catatan-keuangan-otomatis/id1610423945)
- Bank dan SNAP: [BCA Developer](https://developer.bca.co.id/) · [ASPI API Dev Portal (SNAP)](https://apidevportal.aspi-indonesia.or.id/) · [SNAP riwayat transaksi](https://apidevportal.aspi-indonesia.or.id/api-services/riwayat-transaksi) · [Brick](https://www.onebrick.io/) · [Brankas](https://docs.brankas.com/docs/product-overview)
- Google:
  - [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)
  - [Gmail push (watch, Pub/Sub)](https://developers.google.com/workspace/gmail/api/guides/push)
  - [Restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
  - [OAuth: masa berlaku token untuk aplikasi Testing](https://support.google.com/cloud/answer/13463817)
  - [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
  - [Apps Script installable triggers](https://developers.google.com/apps-script/guides/triggers/installable)
- n8n: [laporan login ulang Google OAuth](https://community.n8n.io/t/google-oauth-re-authentication-issue-cloud-vs-self-hosted/215606)
- MacroDroid: [situs](https://www.macrodroid.com/) (wiki menolak akses saat riset)
- Android: [NotificationListenerService](https://developer.android.com/reference/android/service/notification/NotificationListenerService) (referensi resmi; tidak dibuka ulang saat riset ini)
- Situs yang tidak bisa dibaca saat riset: btn.co.id (kosong), dana.id (timeout), jago.com (403), help.shopee.co.id (hanya JavaScript).
