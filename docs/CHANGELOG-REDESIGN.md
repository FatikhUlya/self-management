# Changelog: redesign UI/UX (branch `redesign/ui-ux-overhaul`)

Isi redesign ini: satu sistem desain, satu pola interaksi, dan 12 modul (sebelumnya 16). Data lama dipindahkan, tidak dibuang. Dasar keputusannya ada di [REDESIGN-PLAN.md](REDESIGN-PLAN.md), aturan tampilannya di [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md), dan kondisi sebelum redesign di [AUDIT.md](AUDIT.md).

## Sebelum memakai versi ini di produksi

1. Unduh cadangan lengkap dari **Pengaturan › Data › Cadangkan sekarang**.
2. Di Supabase SQL Editor, jalankan berurutan:
   - `supabase/migrations/028_backup_before_v2.sql`: menyalin semua tabel ke skema `backup_20261202`.
   - `029_schema_v2.sql`: menambah tabel dan kolom baru.
   - `030_migrate_data_v2.sql`: memindahkan data lama ke struktur baru.
   - Ketiganya aman bila dijalankan ulang. Isinya sudah diuji di PGlite dengan `npm run test:migration`.
3. Bila ada yang salah, jalankan `supabase/restore/restore_20261202.sql` untuk mengembalikan semua tabel ke salinan langkah 2.
4. Data di browser (mode lokal) dipindahkan otomatis saat aplikasi dibuka. Kunci lama dicadangkan dulu ke `lifeos:backup:<waktu>`, dan salinan itu bisa diunduh dari Pengaturan › Data.

## Yang berubah untuk semua halaman

- **Tampilan:**
  - Token warna terang dan gelap (terang sebagai default), satu huruf (Inter), dan satu set komponen di `src/components/ui`.
  - Kontras memenuhi WCAG AA. Axe dijalankan di setiap halaman tanpa pelanggaran serius.
- **Navigasi:**
  - Sidebar di desktop, rail di tablet, dan bottom bar dengan tombol tambah cepat di mobile.
  - Tiap modul punya sub-navigasi berbasis route yang mengingat sub-halaman terakhir.
  - Tombol `N` di desktop membuka tambah cepat.
- **Pola yang sama di semua modul:**
  - Tambah dan edit memakai sheet yang sama.
  - Hapus langsung dengan "Urungkan" selama 6 detik.
  - Semua pesan lewat toast, bukan `alert()`.
  - Setiap halaman punya keadaan memuat, kosong, dan gagal (dengan "Coba lagi").
  - Form panjang menyimpan draf.
  - Filter dan tab diingat per halaman.
- **Bahasa:** Indonesia dan Inggris sama-sama lengkap, dengan satu glosarium (misalnya Evaluasi, bukan Review, Laporan, atau Rekap). Bahasa dan tema ikut akun di semua perangkat.
- **Data:**
  - Lapisan data baru (`src/lib/data`) menggantikan `useLifeOSState` yang berisi 3.600 baris dan memuat semua tabel sekaligus.
  - Tiap tabel kini dimuat saat dibutuhkan.
  - Simpan yang gagal dikembalikan otomatis.
  - Tanpa Supabase, aplikasi berjalan di mode lokal (data disimpan di browser).

## Per modul

| Modul | Isi sekarang | Asal |
|---|---|---|
| **Beranda** `/` | Ringkasan satu hari: tugas hari ini dan yang terlambat, habit, acara, jurnal dan prinsip, uang, kalori dan air, target goal. Ada "Perlu perhatian" (anggaran ≥ 90%, cicilan ≤ 3 hari, tenggat goal dan lamaran, keputusan yang perlu ditinjau). Tiap kartu membuka modulnya. | Daily command (check-in pagi, hari aktif, review malam), Smart alerts, Notification banner |
| **Tugas** `/tasks` | Daftar, kalender (hari/minggu/bulan, termasuk acara Google), proyek dengan milestone, Inbox catatan | Projects, Planning, Capture, Focus |
| **Habit** `/habits` | Hari ini, kalender, statistik | Habits (+ analytics, manage) |
| **Jurnal** `/journal` | Entri harian dengan evaluasi harian dan cek prinsip, arsip | Journal, review malam |
| **Goals** `/goals` | Goal tahun ini dengan target per periode, pustaka, kompas (visi, misi), tinjauan goal pindahan | OKR, growth goals, annual goals, Mirror goals |
| **Evaluasi** `/reviews` | Satu format evaluasi (mingguan sampai tahunan), pelajaran, riwayat | Reviews, Reports, AI review (dihapus) |
| **Keuangan** `/finance` | Satu form transaksi (pengeluaran, pemasukan, transfer), akun dengan aset dan utang, anggaran, tabungan, wishlist | Finance (+ ledger, record, wealth, goals) |
| **Kesehatan** `/health` | Hari ini, nutrisi (dengan foto AI), latihan (program, sesi, set), tubuh | Health (+ metrics) |
| **Belajar** `/learning` | Ringkasan dengan jadwal mingguan, jalur dan modul, sesi, bacaan, kamus dengan flashcard | Learning (+ schedule) |
| **Karier** `/work` | Papan lamaran, roadmap, satu halaman catatan kerja (kunjungan, studi kasus, rapat) | Work (applications, visits, portfolio, meetings) |
| **Diri** `/self` | Profil diri (8 jenis), penilaian diri, feedback 360 lewat tautan `/f/[token]`, prinsip, keputusan | Mirror, Rules |
| **Pengaturan** `/settings` | Tampilan, bahasa, akun, integrasi Google, cadangkan dan pulihkan, ekspor CSV transaksi, info diagnostik | Settings |

Alamat lama tetap bisa dibuka karena dialihkan ke alamat baru (`next.config.mjs`). Contohnya `/capture` → `/tasks/inbox`, `/mirror` → `/self`, `/rules` → `/self/principles`, `/finance/ledger` → `/finance/transactions`, dan `/planning` → `/tasks/calendar`.

## Fitur yang dihapus atau digabung (sesuai daftar yang disetujui)

- Check-in pagi, mode fokus, AI review, mode tampilan auto/desktop/mobile, pemilih tanggal kerja global, efek Serendipity, data contoh, dan halaman ganda hub vs mobile.
- Data yang terdampak dipindahkan, bukan dihapus:
  - Check-in diarsipkan di `journals.legacy`.
  - OKR dan growth goal pindah ke `life_goals`.
  - Agenda jenis tugas pindah ke `tasks`.
  - Trait lokal pindah ke Profil diri.
  - Teks AI review diarsipkan.
- Fitur yang tidak ada di daftar tetap dipertahankan dengan cara digabung:
  - Kredo dan rekomendasi prinsip lama menjadi "Contoh prinsip".
  - Peringatan pintar menjadi "Perlu perhatian" di Beranda.
  - Ekspor CSV transaksi pindah ke Pengaturan.

## Perbaikan bug yang ikut

- Google Calendar: acara dibaca langsung, kirim ke Google hanya bila dipilih, dan tidak ada data hilang saat terjadi error.
- Jurnal tidak lagi mengisi mood dan energi palsu.
- Edit di halaman prinsip lama tidak pernah tersimpan. Sekarang tersimpan.
- Kegagalan menyiapkan akun menampilkan layar "Coba lagi", bukan `alert()`.

## Catatan teknis

- Komponen, file, dan dependensi yang tidak terpakai dihapus: `framer-motion`, `lucide-react`, `class-variance-authority`, dan tiga paket Radix. Begitu juga 445 kunci terjemahan yang tidak terpakai, kelas CSS lama, dan alias warna Tailwind.
- ESLint kini menolak `alert`/`confirm`, warna Tailwind mentah, ukuran teks arbitrer, ternary bahasa, dan `toISOString().slice`.
- `npm run check` menjalankan lint, typecheck, dan build.
