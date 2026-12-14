# Google Calendar — Panduan Setup

Life OS hanya butuh **satu** variabel: `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
API key tidak lagi dipakai (`NEXT_PUBLIC_GOOGLE_API_KEY` boleh dihapus).

## 1. Project dan API

1. Buka [Google Cloud Console](https://console.cloud.google.com/), buat atau pilih project.
2. **APIs & Services → Library** → cari **Google Calendar API** → **Enable**.

## 2. OAuth consent screen

- User type: **External** (atau Internal jika memakai Workspace).
- Scope: cukup `https://www.googleapis.com/auth/calendar.events`.
  Scope `calendar.readonly` atau `calendar` penuh tidak diperlukan.
- Branding: home page `https://fatikhlife-os.vercel.app`, privacy policy
  `https://fatikhlife-os.vercel.app/privacy`, authorized domain `fatikhlife-os.vercel.app`.
- Publishing status: **In production**. Dalam status *Testing* izin Google kedaluwarsa
  tiap 7 hari, jadi perpanjangan token diam-diam gagal dan harus menyambung ulang.
- Verifikasi Google tidak diperlukan untuk pemakaian pribadi (di bawah 100 pengguna).
  Saat pertama menyambung muncul "Google hasn't verified this app": pilih
  **Advanced → Go to fatikhlife-os.vercel.app (unsafe)**, lalu centang izin kalender.

Project yang dipakai: **Life OS** di Google Cloud (khusus Life OS, terpisah dari
project Gemini), OAuth client **Life OS Web**.

## 3. OAuth Client ID

1. **Credentials → Create Credentials → OAuth Client ID → Web application**.
2. **Authorized JavaScript origins**:
   - `http://localhost:3000` (development)
   - `https://fatikhlife-os.vercel.app` (production)
3. Redirect URI tidak perlu: Life OS memakai popup Google Identity Services
   (mode *code*, `redirect_uri = postmessage`).
4. Isi `.env.local` dan Environment Variables di Vercel:

```env
NEXT_PUBLIC_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
# Tersambung di semua perangkat (migrasi 034). Tanpa dua baris ini Life OS
# memakai token per browser seperti dulu.
GOOGLE_CLIENT_SECRET=...           # client Life OS Web → Add secret
GOOGLE_TOKEN_KEY=...               # 32 byte acak, base64: openssl rand -base64 32
```

5. Terapkan `supabase/migrations/034_google_connections.sql` di Supabase › SQL Editor
   **sebelum** mengisi `GOOGLE_CLIENT_SECRET` di Vercel.

## 4. Cara kerja

| Hal | Perilaku |
| --- | --- |
| Sambungkan / putuskan | **Pengaturan → Google Calendar**, atau tombol di Kalender |
| Acara Google | Ditampilkan langsung dari Google di **Tugas → Kalender** (lencana "Google"). Tidak disalin ke database. Klik membuka acara di Google Calendar. |
| Kirim ke Google | Opsional per item: sakelar **Tampilkan di Google Calendar** di acara dan tugas yang punya tanggal + jam mulai. Event Google diberi tanda `extendedProperties.private.lifeosId`. |
| Ubah / hapus | Mengubah item mengubah event Google-nya; mematikan sakelar atau menghapus item menghapus event itu. Life OS hanya mengubah/menghapus event yang bertanda `lifeosId`-nya sendiri. |
| Gagal memuat | Muncul pesan "Google Calendar tidak bisa dimuat" + **Coba lagi**. Data lokal tidak pernah dihapus karena kegagalan ini. |
| Tersambung di semua perangkat | Saat menyambung, server menukar kode popup menjadi *refresh token*, mengenkripsinya (AES-256-GCM, kunci `GOOGLE_TOKEN_KEY`) dan menyimpannya di `google_connections`. Perangkat mana pun yang sudah masuk Life OS meminta token 1 jam ke `/api/google/token` tanpa popup. |
| Token habis | Diambil lagi dari server tanpa popup. Status "Perlu disambungkan ulang" hanya muncul jika akses dicabut di Google. |
| Menyambung pertama kali setelah versi lama | Google tidak memberi refresh token jika izin lama masih ada. Server mencabut izin lama itu dan meminta klik **Sambungkan** sekali lagi. |
| Izin kalender tidak dicentang | Ditolak dengan pesan "Izin kalender belum dicentang". |
| Mode lokal / tanpa `GOOGLE_CLIENT_SECRET` | Token per browser seperti dulu. |
| Offline | Perubahan diantrekan (`lifeos:gcal:pending`) dan dikirim saat tersambung lagi. |
| Acara seharian / beberapa hari | Didukung dua arah (tanggal akhir Google bersifat eksklusif, sudah ditangani). |
| Salinan lama | Acara yang dulu diimpor dari Google (`google_origin = 'google'`) disembunyikan selama aslinya tampil dari Google. |

Kode: `src/lib/google/calendar.ts` (API), `src/app/api/google/{connect,token}` dan
`src/lib/server/google.ts` (server, `npm run test:google`), `src/lib/google/sync.ts` (antrean kirim),
`src/lib/google/useGoogle.ts` (hook), `src/components/google/GoogleConnect.tsx` (UI).

## 5. Uji manual

1. Pengaturan → **Sambungkan Google** → izinkan → status "Tersambung".
2. Kalender → acara Google minggu ini tampil berlencana "Google".
3. Buat acara baru, nyalakan **Tampilkan di Google Calendar** → muncul di Google Calendar.
4. Ubah jam acara itu → berubah di Google. Matikan sakelar → hilang dari Google, tetap ada di Life OS.
5. Tugas dengan tanggal + jam, sakelar nyala → muncul di Google; tandai selesai → judul diawali "✓ ".
6. Hapus acara (lalu biarkan toast undo habis) → hilang dari Google.
7. Matikan jaringan, ubah acara bersinkron → "1 perubahan menunggu"; nyalakan jaringan → terkirim.
8. Acara seharian 3 hari di Google → tampil di ketiga hari.
9. **Putuskan** → acara Google hilang dari Kalender, data Life OS tetap utuh.
