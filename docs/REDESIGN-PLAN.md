# Rencana Redesign Life OS — Fase 2

Dasar: [AUDIT.md](AUDIT.md) dan jawaban Anda (2 Des 2026). Belum ada kode yang diubah. Dokumen ini menunggu persetujuan Anda sebelum Fase 3.

## Keputusan Anda yang menjadi dasar rencana

| # | Keputusan |
|---|---|
| 1 | Pilihan bahasa **dipertahankan** (Indonesia default, Inggris opsional). Setiap bahasa harus utuh: Indonesia 100% Indonesia, Inggris 100% Inggris. |
| 2 | Tema **terang default**, tema gelap tetap tersedia. Keduanya wajib lolos WCAG AA. |
| 3 | Semua sistem goal digabung menjadi **satu: Goals tahunan** (dengan target turunan kuartal → bulan → minggu → hari). |
| 4 | Agenda jenis "Tugas" **dilebur** ke Tugas. Agenda hanya untuk acara/blok waktu. |
| 5 | **Jurnal = harian, termasuk evaluasi harian** (review malam). Evaluasi = periodik. |
| 6 | Check-in pagi **dihapus**. Mode fokus **dihapus**. Cermin diri **dipertahankan** sebagai katalog "saya orangnya seperti apa". Google Calendar **diperbaiki** sampai bebas bug. AI pelacak kalori **dipertahankan**. AI review **dihapus**. |
| 7 | Bottom bar mobile: Beranda, Tugas, Habit, Jurnal, Lainnya + tombol tambah cepat global. |
| 8 | Semua migration 001–027 sudah dijalankan di Supabase produksi. |
| 9 | Tabel lama tidak dihapus di rilis ini, tetapi seluruh struktur ditata ulang. |

## Keputusan tambahan yang perlu Anda konfirmasi

Pertanyaan audit yang belum terjawab. Saya isi dengan usulan agar rencana bisa disetujui sekaligus. Tandai yang tidak setuju.

| # | Topik | Usulan saya |
|---|---|---|
| K1 | Target tabungan (`financial_goals`) | Tetap di Keuangan sebagai **"Tabungan"** (pos dana yang punya saldo, setoran dan akun), **bukan goal**. Setiap pos tabungan bisa ditautkan ke satu goal tahunan kategori Keuangan, dan progresnya tampil di goal itu. Jadi tetap satu sistem goal. |
| K2 | Prinsip & Log keputusan | Pindah ke modul **Diri** (bersama Cermin), karena sama-sama "siapa saya dan bagaimana saya memutuskan". Kepatuhan prinsip harian diisi di Jurnal. |
| K3 | Karier | Pelacak lamaran dipertahankan. Kunjungan lapangan, studi kasus, dan rapat digabung menjadi **satu halaman "Catatan kerja"** dengan filter jenis. Peta karier tetap. |
| K4 | Kategori transaksi | Satu daftar baku (§2.3.6). Kategori lama yang tidak ada di daftar dipetakan; yang tidak bisa dipetakan tetap tersimpan sebagai kategori kustom. |
| K5 | Transfer | Menjadi jenis transaksi ketiga, tidak dihitung sebagai pemasukan/pengeluaran. Pasangan transaksi transfer lama digabung. |
| K6 | Keamanan biaya AI | Anda mematikan pendaftaran publik di dashboard Supabase (saya beri langkahnya). Saya tambah daftar email yang diizinkan (`ALLOWED_EMAILS`) di API AI kalori. |
| K7 | Pemilih tanggal kerja global di Topbar | **Dihapus.** Halaman yang berbasis tanggal (Beranda, Tugas hari ini, Habit, Jurnal, Kesehatan) punya navigator tanggal sendiri dengan tombol "Hari ini" dan penanda jelas bila bukan hari ini. |
| K8 | Program workout (Push/Pull/Leg A/B) | Dipertahankan, tapi bisa diubah dari halaman Workout (sekarang hardcode di kode). |
| K9 | Editor jalur belajar (Quill) | Dipertahankan di rilis ini, diganti ke fork yang dirawat (`react-quill-new`, API sama) agar tidak rusak di React 19. Isi HTML lama tetap terbaca. |
| K10 | Jadwal belajar mingguan | Pindah menjadi satu kartu yang bisa diedit di Ringkasan Belajar (bukan halaman sendiri). |
| K11 | Jenis "Ide / Catatan" di Inbox | Satu jenis saja: **Catatan** di Inbox, bisa dijadikan tugas/proyek/goal. |
| K12 | Akun keuangan bawaan untuk akun baru | Tidak lagi dibuat otomatis. Akun Anda yang sudah ada tidak disentuh. |
| K13 | Data contoh (1 ide, 1 jurnal, 2 proyek, 3 habit) di mode lokal | Dihapus. Mode lokal dipertahankan hanya sebagai **mode demo/pengembangan** (tersimpan di localStorage) untuk tes dan screenshot. |
| K14 | Sapaan di microcopy | **Tanpa sapaan** sebisa mungkin ("Tambah tugas", "Belum ada tugas hari ini"). Bila perlu, pakai "Anda" (seperti sekarang). |
| K15 | `.claude/skills/` (7,4 MB) | Dibiarkan (perkakas pengembangan, tidak memengaruhi app). |
| K16 | `docs/STYLE_GUIDE.md`, `docs/ROADMAP.md` | STYLE_GUIDE **dihapus** dan diganti `docs/DESIGN-SYSTEM.md` + `CLAUDE.md`. ROADMAP **dipertahankan** dan diperbarui ke struktur baru. |
| K17 | `.vscode/settings.json`, `PR_DESCRIPTION.md` (perubahan lokal Anda) | Tidak saya sentuh dan tidak ikut di-commit. |
| K18 | Tabel tanpa UI: `sleep_logs`, `objectives`, `focus_sessions`, `daily_plans` | Datanya dicadangkan, dipindahkan bila ada isinya (§2.3), lalu tidak dipakai lagi. Dihapus di rilis berikutnya setelah Anda konfirmasi. |
| K19 | Library baru | Hanya dua: `zod` (validasi form dan file impor, ±13 kB) dan `@electric-sql/pglite` sebagai **devDependency** untuk menguji SQL migrasi tanpa menyentuh database Anda. Tidak ada library UI baru. |

---

## 2.1 Arsitektur informasi baru

### Modul final (16 → 12)

| Modul | Isi | Asal | Alasan |
|---|---|---|---|
| **Beranda** | Ringkasan hari ini; setiap kartu menuju modulnya | Dashboard | Tetap pusat harian, tapi hanya ringkasan (bukan fitur penuh). |
| **Tugas** | Daftar tugas, Kalender (hari/minggu/bulan + acara + Google Calendar), Proyek (+ milestone), Inbox | Projects + Planning + Capture + Focus (dihapus) | Satu tempat untuk "apa yang harus saya kerjakan dan kapan". Agenda jenis tugas dilebur (keputusan 4). Inbox adalah pintu masuk tugas. |
| **Habit** | Centang hari ini, Kalender, Statistik | Habits | Tetap; satu implementasi untuk desktop & mobile. |
| **Jurnal** | Entri harian (mood, energi, syukur, kemenangan, refleksi, energi & stres, air & sholat, **evaluasi harian**: nilai hari + kepatuhan prinsip), Arsip | Journal + Review malam + cek harian + review "harian" | Keputusan 5: satu entri per hari. |
| **Goals** | Tahun ini (prioritas per kategori + target turunan), Pustaka goal, Kompas (visi, misi, definisi sukses) | Goals tahunan + OKR + Growth goals + Objectives | Keputusan 3. |
| **Evaluasi** | Evaluasi periodik (mingguan, bulanan, kuartalan, tahunan) dengan statistik otomatis periode itu, Pelajaran & debrief, Riwayat | Reviews + Laporan + Evaluasi bulanan/kuartalan | Satu format; Laporan menjadi bagian statistik di dalam evaluasi. |
| **Keuangan** | Ringkasan, Transaksi, Anggaran, Akun & kekayaan (akun, saldo awal, aset, utang), Tabungan, Wishlist | Finance | Satu implementasi per fitur; satu form transaksi. |
| **Kesehatan** | Ringkasan hari ini, Nutrisi (+ AI kalori), Workout, Tubuh (berat, lingkar, foto, profil & TDEE) | Health | Berat badan hanya di satu halaman (Tubuh). |
| **Belajar** | Ringkasan (+ jadwal mingguan), Jalur belajar, Sesi, Catatan bacaan, Kamus & flashcard | Learning | Satu implementasi. |
| **Karier** | Lamaran, Peta karier, Catatan kerja (kunjungan, studi kasus, rapat) | Work | K3. |
| **Diri** | Profil diri (katalog: kekuatan, kelemahan, nilai, sifat, minat, pemicu, sumber energi), Penilaian berkala, Feedback 360, Prinsip, Log keputusan | Mirror + Rules | Keputusan 6 + K2: katalog self-awareness. |
| **Pengaturan** | Tampilan (tema), Bahasa, Akun, Integrasi (Google Calendar), Data (cadangkan, pulihkan), Tentang | Settings | Semua preferensi di satu tempat. |

**Dihapus sebagai fitur:** Check-in pagi, Mode fokus, AI review, mode tampilan auto/desktop/mobile, efek "Serendipity", tab Trait lokal (dipindah ke Profil diri), pemilih tanggal global (K7), Laporan sebagai halaman sendiri (masuk Evaluasi), OKR/Objectives/Growth goals sebagai sistem sendiri.

### Navigasi

**Desktop ≥ 1024 px — sidebar 240 px**

```
Life OS
  Beranda
  Tugas
  Habit
  Jurnal
  ─ Rencana & refleksi
  Goals
  Evaluasi
  ─ Hidup
  Keuangan
  Kesehatan
  Belajar
  Karier
  Diri
  ─
  Pengaturan
  [avatar · email · Keluar]
```

**Tablet 768–1023 px — rail ikon 72 px** (ikon + label kecil), item sama dengan sidebar. Ini menghapus overflow di 768 px yang ditemukan di 12 halaman (sidebar 248 px sekarang muncul sejak 768 px).

**Mobile < 768 px — bottom bar 5 item + tombol tambah cepat**

```
┌──────────────────────────────────────────┐
│ [Beranda] [Tugas] [Habit] [Jurnal] [Lain]│
└──────────────────────────────────────────┘
                                   (＋)  ← tambah cepat, di atas bar kanan
```

"Lainnya" membuka sheet berisi: Goals, Evaluasi, Keuangan, Kesehatan, Belajar, Karier, Diri, Pengaturan (grid ikon berlabel, sama urutannya dengan sidebar).

**Tambah cepat (global, semua ukuran layar):** satu tombol "＋" (mobile: melayang; desktop: tombol di sidebar atas + pintasan keyboard `N`). Membuka sheet pilihan:

| Pilihan | Hasil | Jumlah tap dari mana saja |
|---|---|---|
| Tugas | Sheet tugas (judul, tanggal default hari ini) | 2 lalu ketik |
| Transaksi | Sheet transaksi | 2 lalu ketik |
| Jurnal hari ini | Buka entri jurnal hari ini | 2 |
| Catatan (Inbox) | Sheet catatan | 2 lalu ketik |
| Makan | Sheet makan (+ pindai foto) | 2 lalu ketik |

Centang habit: bar → Habit → centang = **2 tap**. Di Beranda, kartu Habit juga bisa dicentang langsung.

### Sub-navigasi (satu pola untuk semua modul)

- Komponen `SubNav`: deretan tab **berbasis route** (setiap tab = URL), tepat di bawah `PageHeader`. Sama di desktop & mobile (bisa digeser horizontal di mobile). Tidak ada lagi "tab hanya di desktop, sub-halaman hanya di mobile".
- Filter/tampilan di dalam halaman (mis. Kanban/Daftar, jenis transaksi) memakai `SegmentedControl` dan **diingat** per halaman (localStorage `lifeos:ui:<route>`).
- Tab terakhir yang dibuka di setiap modul diingat: membuka "Keuangan" dari menu kembali ke sub-halaman terakhir.
- Breadcrumb desktop tiga tingkat: `Keuangan › Transaksi`. App bar mobile: judul sub-halaman + tombol kembali bila di tingkat ≥ 2.

### Sitemap baru

```
/                               Beranda
/tasks                          Tugas › Daftar (Hari ini · Mendatang · Semua · Selesai)
/tasks/calendar                 Tugas › Kalender (Hari · Minggu · Bulan; tugas + acara + Google)
/tasks/projects                 Tugas › Proyek
/tasks/projects/[id]            Detail proyek (tugas + milestone)
/tasks/inbox                    Tugas › Inbox
/habits                         Habit › Hari ini
/habits/calendar                Habit › Kalender
/habits/stats                   Habit › Statistik
/journal                        Jurnal › Entri (tanggal dipilih, default hari ini)
/journal/archive                Jurnal › Arsip
/goals                          Goals › Tahun ini
/goals/library                  Goals › Pustaka
/goals/compass                  Goals › Kompas
/goals/[id]                     Detail goal (metrik, target turunan, tugas & habit tertaut, tabungan tertaut)
/reviews                        Evaluasi › Periode ini (pilih: minggu · bulan · kuartal · tahun)
/reviews/lessons                Evaluasi › Pelajaran & debrief
/reviews/history                Evaluasi › Riwayat
/finance                        Keuangan › Ringkasan
/finance/transactions           Keuangan › Transaksi
/finance/budget                 Keuangan › Anggaran
/finance/accounts               Keuangan › Akun & kekayaan
/finance/savings                Keuangan › Tabungan
/finance/wishlist               Keuangan › Wishlist
/health                         Kesehatan › Hari ini
/health/nutrition               Kesehatan › Nutrisi
/health/workout                 Kesehatan › Workout
/health/body                    Kesehatan › Tubuh
/learning                       Belajar › Ringkasan
/learning/paths                 Belajar › Jalur
/learning/paths/[id]            Detail jalur
/learning/paths/[id]/modules/[moduleId]   Modul
/learning/sessions              Belajar › Sesi
/learning/reading               Belajar › Bacaan
/learning/dictionary            Belajar › Kamus
/work                           Karier › Lamaran
/work/roadmap                   Karier › Peta karier
/work/notes                     Karier › Catatan kerja
/self                           Diri › Profil
/self/assessments               Diri › Penilaian
/self/assessments/new           Penilaian baru
/self/feedback                  Diri › Feedback
/self/principles                Diri › Prinsip
/self/decisions                 Diri › Keputusan
/settings                       Pengaturan
/f/[token]                      Form feedback publik (tanpa kerangka app)
```

Nama route tetap bahasa Inggris (bukan teks UI; tidak ikut berganti saat ganti bahasa).

### Mapping route lama → baru

Semua route lama diarahkan (redirect sementara 307 di `next.config.mjs`) agar bookmark lama tetap jalan.

| Route lama | Route baru | Catatan |
|---|---|---|
| `/` | `/` | Isi diringkas |
| `/capture` | `/tasks/inbox` | |
| `/planning` | `/tasks/calendar?view=day` | |
| `/planning/add` | `/tasks/calendar` (sheet tambah acara) | |
| `/planning/month` | `/tasks/calendar?view=month` | |
| `/planning/timeline` | `/tasks/calendar?view=day` | |
| `/projects` | `/tasks` | |
| `/projects/tasks` | `/tasks` | Field detail tugas masuk sheet tugas |
| `/projects/manage` | `/tasks/projects` | |
| `/projects/milestones` | `/tasks/projects` | Milestone tampil di detail proyek |
| `/focus` | `/tasks` | Fitur dihapus |
| `/goals` | `/goals` | Isi = Goals tahunan |
| `/goals/annual` | `/goals` | |
| `/goals/manage` | `/goals` | |
| `/habits` | `/habits` | |
| `/habits/calendar` | `/habits/calendar` | |
| `/habits/analytics` | `/habits/stats` | |
| `/habits/manage` | `/habits` | Tambah/edit lewat sheet |
| `/health` | `/health` | |
| `/health/nutrition` | `/health/nutrition` | |
| `/health/workout` | `/health/workout` | |
| `/health/metrics` | `/health/body` | |
| `/health/body` | `/health/body` | |
| `/journal`, `/journal/today` | `/journal` | |
| `/journal/write` | `/reviews` | Duplikat lama |
| `/journal/entries` | `/reviews/history` | Duplikat lama |
| `/learning` | `/learning` | |
| `/learning/schedule` | `/learning` | Kartu jadwal |
| `/learning/sessions`, `/learning/reading`, `/learning/dictionary`, `/learning/paths/*` | sama | |
| `/rules` | `/self/principles` | |
| `/rules/decisions` | `/self/decisions` | |
| `/mirror` | `/self` | |
| `/mirror/new` | `/self/assessments/new` | |
| `/mirror/goals` | `/goals` | Growth goals menjadi goal tahunan |
| `/mirror/feedback` | `/self/feedback` | |
| `/finance` | `/finance` | |
| `/finance/record` | `/finance/transactions` (sheet tambah terbuka) | |
| `/finance/ledger` | `/finance/transactions` | |
| `/finance/budget` | `/finance/budget` | |
| `/finance/wealth` | `/finance/accounts` | |
| `/finance/goals` | `/finance/savings` | |
| `/finance/wishlist` | `/finance/wishlist` | |
| `/work` | `/work` | |
| `/work/applications` | `/work` | |
| `/work/roadmap` | `/work/roadmap` | |
| `/work/visits`, `/work/portfolio`, `/work/meetings` | `/work/notes?type=…` | |
| `/reviews`, `/reviews/write`, `/reviews/period` | `/reviews` | |
| `/reviews/history` | `/reviews/history` | |
| `/reviews/lessons` | `/reviews/lessons` | |
| `/reports` | `/reviews` | Statistik periode ada di Evaluasi |
| `/settings` | `/settings` | |
| `/f/[token]` | `/f/[token]` | Tidak berubah (tautan yang sudah dibagikan tetap jalan) |

---

## 2.2 Design system

Satu sumber: token di `src/styles/tokens.css` (CSS variable, terang & gelap) dipetakan di `tailwind.config.ts`. **Kelas warna Tailwind mentah (`amber-500`, `teal-600`, …) dilarang**; hanya token semantik. Ditegakkan lewat aturan ESLint (`no-restricted-syntax` pada pola kelas) dan pengecekan `grep` di CI lokal.

### Token warna

Semua pasangan sudah dihitung (skrip kontras): teks utama ≥ 15:1, teks sekunder ≥ 5,5:1, warna status di atas latar ≥ 4,6:1, garis tegas ≥ 3:1.

| Token | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `--bg` | `#F6F7F9` | `#0F1217` | Latar halaman |
| `--surface` | `#FFFFFF` | `#171B22` | Kartu, sheet, input |
| `--surface-2` | `#EEF0F3` | `#1F242D` | Latar sekunder (baris hover, segmented, well) |
| `--border` | `#D9DDE3` | `#2C333E` | Garis kartu & pemisah |
| `--border-strong` | `#8A93A0` | `#6B7584` | Garis input, checkbox (kontras UI 3,1 / 3,7) |
| `--text` | `#14181F` | `#E9ECF1` | Teks utama (17,8 / 14,6) |
| `--text-muted` | `#576070` | `#A1AAB8` | Teks sekunder (6,3 / 7,4) |
| `--accent` | `#1F5FCC` | `#7AAEFF` | Tombol utama, tab aktif, fokus |
| `--accent-fg` | `#FFFFFF` | `#0B1A33` | Teks di atas aksen (5,9 / 7,7) |
| `--accent-soft` | `#E6EEFB` | `#1A2A45` | Latar terpilih |
| `--accent-text` | `#1A4FAA` | `#9CC2FF` | Tautan & teks beraksen (7,7 / 9,5) |
| `--success` / `--success-soft` | `#1B7A3D` / `#E7F4EC` | `#5CCB86` / `#16291F` | Selesai, pemasukan |
| `--warning` / `--warning-soft` | `#A35A00` / `#FCF1E3` | `#F2B75B` / `#2E2414` | Mendekati batas, tenggat |
| `--danger` / `--danger-soft` | `#C2261D` / `#FCEBEA` | `#FF8A80` / `#331B1A` | Hapus, pengeluaran berlebih, error |
| `--info` | = accent | = accent | Informasi |
| `--focus-ring` | `#1F5FCC` | `#7AAEFF` | Cincin fokus 2 px + offset 2 px |
| `--chart-1..5` | 5 warna kategori yang lolos 3:1 terhadap surface (ditetapkan saat membuat grafik, divalidasi skrip) | | Grafik |

Tema: kelas `.dark` di `<html>`, disetel oleh **skrip kecil di `<head>` sebelum render** (tidak ada kedip). Pilihan disimpan di akun (`users.theme`) + localStorage, jadi sama di semua perangkat. Pilihan: Terang (default), Gelap, Ikuti sistem.

### Tipografi

Satu keluarga: **Inter** (dengan `font-variant-numeric: tabular-nums` untuk angka). Outfit dan JetBrains Mono dihapus.

| Token | Ukuran / tinggi baris / bobot | Dipakai |
|---|---|---|
| `text-caption` | 12 / 16 / 400 | Keterangan kecil, label badge. **Minimum mutlak.** |
| `text-sm` | 14 / 20 / 400 | Teks sekunder, label form, isi tabel |
| `text-base` | 16 / 24 / 400 | Teks isi, input (16 px mencegah zoom otomatis di iOS) |
| `text-title-sm` | 16 / 24 / 600 | Judul kartu, judul item |
| `text-title` | 20 / 28 / 600 | Judul bagian |
| `text-h1` | 24 / 32 / 600 (mobile) · 28 / 36 (desktop) | Judul halaman |
| `text-figure` | 32 / 40 / 600, tabular | Angka besar di kartu ringkasan |

Ukuran arbitrer (`text-[13px]` dst.) dilarang.

### Spasi, radius, bayangan, breakpoint, gerak

| Kelompok | Nilai |
|---|---|
| Spasi (kelipatan 4) | 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Jarak antar kartu 16 (mobile) / 24 (desktop). Padding kartu 16 / 20. Padding halaman 16 / 32. |
| Radius | `sm` 6 (badge, checkbox) · `md` 10 (tombol, input, segmented) · `lg` 14 (kartu) · `xl` 20 (sheet, modal) · `full` (avatar, toggle). Tombol **tidak lagi pil**. |
| Bayangan | `shadow-sm` (kartu di tema terang) · `shadow-md` (popover, tombol melayang) · `shadow-lg` (modal/sheet). Tema gelap memakai border, bayangan minimal. |
| Breakpoint | `sm` 640 · `md` 768 (rail) · `lg` 1024 (sidebar) · `xl` 1280. Lebar konten maks 1120 px. |
| Gerak | `fast` 120 ms (hover, tekan) · `base` 200 ms (tab, toast) · `slow` 300 ms (sheet, modal). Easing `cubic-bezier(0.2, 0, 0, 1)`. `prefers-reduced-motion` mematikan animasi geser. |
| Z-index | konten 0 · sticky header 20 · nav 30 · FAB 40 · sheet/modal 50 · toast 60 |
| Target sentuh | ≥ 44 × 44 px di perangkat sentuh (`pointer: coarse`); ≥ 36 px boleh di desktop. |

### Komponen inti — satu versi untuk tiap jenis

Semua di `src/components/ui/`. Komponen lama yang setara dihapus pada fase yang sama (tidak ada versi ganda yang hidup bersamaan).

| Komponen | Varian / props | Aturan |
|---|---|---|
| `PageHeader` | `title`, `description?`, `back?`, `primaryAction?`, `secondaryActions?` | Satu per halaman. Aksi utama **selalu di kanan atas** (desktop) / di kanan judul (mobile, ikon+label pendek). |
| `SubNav` | daftar `{href, label, count?}` | Satu-satunya sub-navigasi modul; berbasis route. |
| `SegmentedControl` | `options`, `value`, `persistKey?` | Filter/tampilan di dalam halaman (2–4 opsi). |
| `Button` | `variant`: `primary` · `secondary` · `ghost` · `danger`; `size`: `sm` (32/44 sentuh) · `md` (40/44) · `lg` (48); `icon?`, `iconRight?`, `loading?`, `href?` | Maks satu `primary` per area. Hapus selalu `danger`. Label kata kerja ("Simpan", "Tambah tugas"). |
| `IconButton` | `icon`, `label` (wajib, jadi `aria-label` + tooltip), `variant`: `ghost` · `secondary` · `danger` | Tidak ada tombol ikon tanpa nama. |
| `Card` | `as?`, `href?` (seluruh kartu bisa diklik), `padding` | Satu gaya kartu. |
| `StatCard` | `label`, `value`, `unit?`, `hint?`, `href?` | Menggantikan MetricCard, DashboardCard, Stat. Label tidak dipotong (2 baris boleh). |
| `ListItem` | `title`, `meta?`, `leading?` (checkbox/ikon), `trailing?` (aksi), `onClick?` | Semua daftar (tugas, transaksi, catatan). Aksi baris: menu `⋯` (Edit, Hapus) — tidak ada aksi yang hanya muncul saat hover. |
| `Field` | `label`, `hint?`, `error?`, `required?` | Pembungkus label + pesan untuk semua input. |
| `Input` | `type` text/email/password/search; `inputMode` otomatis | 16 px, tinggi 44. |
| `NumberInput` | `inputMode="decimal"`, `min`, `max`, `step`, `unit?` | Keyboard numerik di mobile. |
| `MoneyInput` | format Rupiah otomatis (`Rp 1.250.000`), menyimpan angka | Satu-satunya input uang. |
| `Textarea` | `autoGrow` | |
| `Select` | native `<select>` bergaya (aksesibel di mobile) | Wajib berlabel. |
| `DatePicker` | native `type="date"` bergaya + tombol "Hari ini"; default **hari ini** | Juga `TimeInput`. |
| `Checkbox`, `Switch` | | Checkbox untuk centang item; Switch untuk pengaturan. |
| `Sheet` | bottom sheet di mobile, dialog tengah di desktop (satu komponen, berbasis Radix Dialog) | Menggantikan `Modal` dan `dialog.tsx`. Judul wajib; tombol utama di bawah kanan; fokus terkunci; Esc menutup. |
| `ConfirmDialog` | `title`, `description`, `confirmLabel`, `tone="danger"` | Hanya untuk aksi yang menghapus data turunan (habit + riwayatnya, proyek + tugasnya, akun + transaksinya, goal + target). |
| `Toast` | `success` · `error` · `info`; `action?` (mis. "Urungkan") | Satu provider. Menggantikan semua `alert()`. |
| `EmptyState` | `icon`, `title`, `description`, `action?` | Setiap daftar wajib punya. |
| `Skeleton` | baris, kartu | Setiap halaman punya keadaan memuat. |
| `ErrorState` | `title`, `retry` | Gagal memuat data. |
| `Badge` | `tone`: neutral · accent · success · warning · danger | |
| `ProgressBar` | `value`, `max`, `tone?`, `label` | Satu-satunya progres. |
| `QuickAddButton` + `QuickAddSheet` | | Tambah cepat global. |
| `DateNavigator` / `PeriodNavigator` | ‹ tanggal › + "Hari ini"; minggu/bulan/kuartal/tahun | Penanda "Bukan hari ini" bila tanggal ≠ hari ini. |
| `Icon` | satu kamus ikon (garis 1,75 px, 20 px default) | `lucide-react` dan `<svg>` inline dihapus. |
| `Chart` (Line, Bar) | | Satu gaya grafik, warna `--chart-*`. |

### Layout halaman standar

```
┌───────────────────────────────────────────────────────────┐
│ PageHeader:  Judul                         [Aksi utama]   │
│              deskripsi singkat (opsional)                 │
├───────────────────────────────────────────────────────────┤
│ SubNav:  Tab 1 · Tab 2 · Tab 3                            │
├───────────────────────────────────────────────────────────┤
│ Baris filter: [SegmentedControl] [Cari…]  [DateNavigator] │
├───────────────────────────────────────────────────────────┤
│ Konten (kartu / daftar)                                   │
│   … atau EmptyState (ikon, judul, penjelasan, [Tambah])   │
│   … atau Skeleton saat memuat / ErrorState bila gagal     │
└───────────────────────────────────────────────────────────┘
```

### Aturan pola interaksi

1. **Tambah**: selalu tombol aksi utama di `PageHeader` ("Tambah …") atau tombol tambah cepat global; keduanya membuka `Sheet` yang sama. Tidak ada form inline ganda di halaman yang sama (kecuali satu baris "tambah cepat" di daftar Tugas dan Inbox, yang hanya meminta judul).
2. **Edit**: klik item membuka `Sheet` edit dengan form yang sama persis dengan form tambah. Menu `⋯` berisi Edit dan Hapus.
3. **Hapus**: item hilang segera + toast "Dihapus · **Urungkan**" (6 detik). Penghapusan benar-benar dikirim ke database setelah toast hilang. Bila menghapus data turunan, `ConfirmDialog` dulu, lalu tetap ada Urungkan.
4. **Feedback**: setiap simpan/hapus/gagal memakai toast yang sama. Gagal simpan → state dikembalikan + toast error dengan "Coba lagi". Tidak ada `alert()`/`confirm()` bawaan browser.
5. **Validasi**: pesan di bawah field yang salah, saat submit dan saat keluar dari field. Tombol simpan tidak dinonaktifkan diam-diam.
6. **Default**: tanggal = hari ini; akun transaksi = akun terakhir dipakai; kategori = terakhir dipakai untuk jenis itu.
7. **Ingat**: tab, filter, tampilan (kanban/daftar), periode terakhir per halaman.
8. **Tidak ada jalan buntu**: setiap halaman punya navigasi utama + kembali; setiap tombol punya fungsi (tombol tanpa fungsi dihapus).
9. **Draft**: form panjang (jurnal, evaluasi, catatan) menyimpan draft otomatis per item dan menampilkan "Draft dipulihkan · Buang".

### Glosarium (satu konsep = satu kata)

| Konsep | Indonesia | English | Jangan dipakai |
|---|---|---|---|
| Ringkasan harian | Beranda | Home | Dashboard, Cockpit |
| Pekerjaan yang harus diselesaikan | Tugas | Task | To-do, Action |
| Wadah tugas | Proyek | Project | |
| Penampung cepat | Inbox; isinya **Catatan** | Inbox; Note | Capture, Tangkap, Ide |
| Acara berjam di kalender | Acara | Event | Agenda, Blok waktu, Plan |
| Tampilan waktu | Kalender | Calendar | Timeline, Planner |
| Kebiasaan | Habit | Habit | Kebiasaan, Rutinitas |
| Tujuan | Goal | Goal | Target (untuk goal), Sasaran, OKR, Objective |
| Turunan goal per periode | Target | Target | Key result, Milestone (untuk goal) |
| Tahapan proyek | Milestone | Milestone | |
| Catatan harian | Jurnal | Journal | Refleksi (sebagai nama fitur) |
| Penilaian hari di jurnal | Evaluasi harian | Daily review | Review malam |
| Penilaian periodik | Evaluasi | Review | Review, Laporan, Rekap |
| Angka periode | Statistik | Statistics | Laporan, Analitik, Metrik |
| Pelajaran dari kejadian | Pelajaran | Lesson | Debrief (boleh sebagai subjudul) |
| Aturan pribadi | Prinsip | Principle | Rules, Kompas, Kredo |
| Arah hidup | Kompas (visi, misi) | Compass | |
| Katalog diri | Diri › Profil | Self › Profile | Cermin, Mirror, Trait |
| Uang keluar/masuk | Pengeluaran / Pemasukan / Transfer | Expense / Income / Transfer | |
| Pos dana | Tabungan | Savings | Target keuangan |
| Batas belanja | Anggaran | Budget | |
| Tempat uang | Akun | Account | Dompet, Rekening (kecuali nama akun) |
| Barang incaran | Wishlist | Wishlist | |
| Hapus | Hapus · Urungkan | Delete · Undo | Buang, Remove |
| Simpan | Simpan | Save | Submit, Update |
| Batal | Batal | Cancel | Tutup (untuk batal) |
| Tambah | Tambah … | Add … | Buat, Catat (kecuali "Catat transaksi") |
| Selesai (status) | Selesai | Done | Completed, Beres |
| Prioritas | Tinggi / Sedang / Rendah | High / Medium / Low | P1/P2/P3 |
| Status tugas | Belum · Dikerjakan · Selesai | To do · In progress · Done | Todo, Doing |

Aturan microcopy: kalimat pendek, tanpa tanda seru, tanpa campuran bahasa dalam satu teks, tanpa terjemahan dalam kurung ("Kesehatan (Health)" dilarang), angka dengan format lokal (`1.250.000` di ID, `1,250,000` di EN), tanggal lokal ("Rab, 2 Des 2026" / "Wed, 2 Dec 2026"). Semua teks UI lewat `t()`; ternary `locale === 'id'` dilarang (lint).

### Wireframe

**Desktop — layout + sidebar (≥ 1024 px)**

```
┌────────────┬──────────────────────────────────────────────────────┐
│ ● Life OS  │ Keuangan › Transaksi                       ○ Tersinkron│
│ [＋ Tambah]│ ┌──────────────────────────────────────────────────┐ │
│            │ │ Transaksi                        [＋ Catat transaksi]│
│ Beranda    │ │ Tab: Ringkasan · Transaksi · Anggaran · Akun · …  │ │
│ Tugas    3 │ │ [Semua|Keluar|Masuk|Transfer] [Cari…] ‹ Des 2026 ›│ │
│ Habit  2/5 │ │ ─────────────────────────────────────────────────│ │
│ Jurnal   ✓ │ │ Rab, 2 Des                              −Rp 85.000 │
│ ─          │ │  ○ Makan siang · Makanan · Tunai    −Rp 35.000  ⋯ │ │
│ Goals      │ │  ○ Bensin · Transportasi · BCA      −Rp 50.000  ⋯ │ │
│ Evaluasi   │ │ Sel, 1 Des                            +Rp 7.500.000│ │
│ ─          │ │  ○ Gaji · Gaji · BCA              +Rp 7.500.000 ⋯ │ │
│ Keuangan   │ └──────────────────────────────────────────────────┘ │
│ Kesehatan  │                                                      │
│ Belajar    │                                                      │
│ Karier     │                                                      │
│ Diri       │                                                      │
│ ─          │                                                      │
│ Pengaturan │                                                      │
│ (F) fatikh │                                                      │
└────────────┴──────────────────────────────────────────────────────┘
```

**Mobile — layout + bottom bar (< 768 px)**

```
┌─────────────────────────────┐
│ ‹  Transaksi                │  ← app bar: kembali + judul sub-halaman
├─────────────────────────────┤
│ Ringkasan  Transaksi  Angg… │  ← SubNav (geser)
│ [Semua|Keluar|Masuk|Trf]    │
│ ‹  Desember 2026  ›         │
│ ─────────────────────────── │
│ Makan siang       −35.000   │
│ Makanan · Tunai             │
│ Bensin            −50.000   │
│ Transportasi · BCA          │
│                             │
│                        (＋) │
├─────────────────────────────┤
│ Beranda Tugas Habit Jurnal ⋯│
└─────────────────────────────┘
```

**Beranda (mobile, satu kolom; desktop dua kolom)**

```
Rab, 2 Desember 2026                     ‹ Hari ini ›
Selamat pagi

┌ Tugas hari ini ─────────── 3 tersisa ›┐
│ ☐ Kirim laporan            Tinggi      │
│ ☐ Bayar listrik            hari ini    │
│ ☐ Telepon Ibu                          │
└────────────────────────────────────────┘
┌ Habit ───────────────────── 2/5 ›┐
│ ☑ Sholat tepat waktu  ☐ Baca 20 mnt │
│ ☑ Jurnal              ☐ Olahraga    │
└──────────────────────────────────────┘
┌ Acara hari ini ──────────────── ›┐  ┌ Jurnal ─────────── ›┐
│ 09.00  Rapat tim (Google)         │  │ Belum diisi          │
│ 15.30  Dokter gigi                │  │ [Tulis jurnal]       │
└───────────────────────────────────┘  └──────────────────────┘
┌ Keuangan hari ini ──────────── ›┐  ┌ Kesehatan ──────── ›┐
│ Keluar Rp 85.000                │  │ 1.240 / 2.000 kkal   │
│ Anggaran Des 62% terpakai       │  │ Air 5/8 gelas  [＋]  │
└─────────────────────────────────┘  └──────────────────────┘
┌ Goals: target minggu ini ───── ›┐
│ ☐ Lari 3×  (Kesehatan)          │
│ ☑ Tabung Rp 500rb (Keuangan)    │
└─────────────────────────────────┘
```

Setiap kartu bisa diklik menuju modulnya. Centang (tugas, habit, target) dan "+1 gelas air" boleh langsung di kartu; tidak ada form lain di Beranda. Sholat 5 waktu menjadi bagian kartu Habit bila Anda membuatnya sebagai habit, atau tetap di kartu Jurnal/Kesehatan (lihat §2.3.4 — dipindah ke entri jurnal harian).

**Tugas › Daftar**

```
Tugas                                        [＋ Tambah tugas]
Daftar · Kalender · Proyek · Inbox (4)
[Hari ini | Mendatang | Semua | Selesai]   [Proyek ▾] [Cari…]
┌ Tambah tugas cepat… (Enter) ─────────────────────────────┐
Terlambat
  ☐ Revisi proposal          Proyek A · 30 Nov   Tinggi  ⋯
Hari ini
  ☐ Kirim laporan            Proyek A · 09.00    Tinggi  ⋯
  ☐ Bayar listrik            —                           ⋯
Tanpa tanggal
  ☐ Riset laptop baru                                    ⋯
```

**Jurnal › Entri**

```
Jurnal                                   ‹ Rab, 2 Des 2026 ›
Entri · Arsip
Mood      ○ ○ ○ ● ○          Energi  ○ ○ ● ○ ○
Syukur    1. …   2. …   3. …
Kemenangan hari ini   [ … ]
Refleksi              [ … ]
Energi & stres        Yang menguras · Pemicu stres · Yang membantu
Cek harian            Air 5/8   Sholat ☑☑☑☐☐
Evaluasi harian       Nilai hari ★★★★☆   Catatan [ … ]
                      Prinsip hari ini: ☑ Tidur 7 jam  ☒ Tanpa medsos pagi …
                                                           [Simpan]  (draft otomatis)
```

---

## 2.3 Rencana data

### 2.3.1 Konvensi baru

| Aturan | Detail |
|---|---|
| Penamaan | Database: `snake_case`. App: `camelCase`. Satu fungsi pemetaan per tabel (tidak ada field `snake_case` di state seperti `rule_text`, `gratitude_1`). |
| ID | `uuid` (dibuat klien dengan `crypto.randomUUID`, default DB `gen_random_uuid()`). |
| Waktu | Setiap tabel: `created_at timestamptz default now()`, `updated_at timestamptz default now()` diisi **trigger DB** `set_updated_at` (bukan klien). |
| Tanggal | Tanggal kalender = kolom `date` dengan string `YYYY-MM-DD` **waktu lokal**. Momen = `timestamptz` ISO UTC. Satu modul util `src/lib/date.ts`; `toISOString().slice(0,10)` dilarang (lint). |
| Uang | `numeric(14,2)`, di app sebagai `number` rupiah utuh. |
| Enum | Nilai baku dalam bahasa Inggris huruf kecil (`todo`, `high`, `expense`), label lewat `t()`. |
| Relasi | Selalu lewat id ber-FK (bukan nama). |
| Versi skema | `users.schema_version int` (versi data per akun) + tabel `app_migrations` (catatan migrasi yang sudah jalan). File ekspor membawa `schemaVersion`. Versi skema baru = **2**. |
| Data lama | Kolom `legacy jsonb` di tabel tujuan menyimpan nilai asli yang tidak punya tempat (tidak ada data yang dibuang). Tabel `legacy_id_map(user_id, old_table, old_id, new_table, new_id)` menyimpan jejak setiap baris yang dipindah. |
| Validasi | Skema `zod` per entitas dipakai di form, sebelum tulis ke DB, dan saat impor. CHECK constraint DB tetap. |

### 2.3.2 Lapisan data di app

`useLifeOSState.tsx` (3.702 baris, satu context) diganti `src/lib/data/`:

- `tables/*.ts` — satu file per entitas: nama tabel, pemetaan, skema `zod`, nilai default.
- `store.ts` — store per tabel (`useSyncExternalStore`), dimuat **saat modul dibuka** (bukan semua 39 tabel saat app dibuka), di-cache di memori selama sesi. Komponen hanya render ulang bila tabel yang dipakainya berubah.
- Penulisan optimistis **dengan rollback**: bila Supabase gagal, perubahan dibatalkan + toast error "Gagal menyimpan · Coba lagi".
- Hapus tertunda 6 detik untuk Urungkan (§2.2).
- Dua adapter dengan antarmuka sama: `SupabaseAdapter` (login) dan `LocalAdapter` (mode demo, localStorage).
- `types.ts` Supabase diperbarui untuk semua tabel (tidak ada lagi `supabase as any`).

### 2.3.3 Skema baru per entitas

Perubahan ditulis sebagai migration baru (aditif; tidak ada `DROP` di rilis ini).

| Entitas | Tabel | Perubahan |
|---|---|---|
| Pengguna | `users` | + `theme` (`light`/`dark`/`system`, default `light`), + `schema_version` (default 1 → 2 setelah migrasi). `display_mode` tidak dipakai. `locale` sudah ada, mulai dipakai untuk sinkron bahasa. |
| Tugas | `tasks` | Semua kolom 020 **mulai dipakai** (deskripsi, estimasi menit, definisi selesai, output, energi, konteks, kategori kerja). + `start_time time`, `end_time time` (untuk tugas berjam dari agenda), + `life_goal_id` FK, + `google_event_id` dipertahankan, + `google_sync bool default false`, + `legacy jsonb`. Status baku: `todo`, `doing`, `done`, `cancelled`. Prioritas baku: `low`, `medium`, `high`. |
| Acara | `next_day_plans` (nama tabel dipertahankan, di app disebut `events`) | Hanya `kind='event'` yang dipakai. + `migrated_task_id uuid` (penanda baris jenis "task" yang sudah dipindah), + `all_day bool`, + `end_date date` (acara lintas hari), + `google_origin` (`lifeos`/`google`). |
| Proyek | `projects` | + `life_goal_id` FK, + `description`, + `legacy`. |
| Inbox | `ideas` | Satu jenis "catatan". + `converted_to` (`task`/`project`/`goal` + id). `priority` & `area` dipertahankan (opsional). |
| Goal | `life_goals` | + `metric_unit`, `metric_start`, `metric_target`, `metric_current` (opsional; untuk goal terukur seperti OKR lama), + `target_date date`, + `self_domain_key` (dari growth goal), + `needs_review bool` (penanda goal hasil migrasi yang perlu Anda tinjau), + `legacy jsonb`. Kategori tetap 8: finance, health, career, business, relationship, spiritual, learning, lifestyle. |
| Target goal | `goal_targets` | `period_type` + `year` dan `none` (checklist tanpa periode). + `target_value`, `current_value`, `unit` (untuk key result), + `sort_order`, + `updated_at`, + `legacy`. `task_id` diubah ke `uuid` ber-FK (ON DELETE SET NULL). |
| Habit | `habits` | + `life_goal_id` FK, + `sort_order`, + `archived_at` (arsip, bukan hapus, agar riwayat aman). `is_core` dihapus dari UI (tidak dipakai). |
| Jurnal (harian) | `journals` | + `day_score int 1–5` (evaluasi harian), + `day_note text`, + `checks jsonb` (`{water: n, prayers: {subuh: true…}}`), + `wellbeing jsonb` (yang menguras, pemicu stres, yang membantu — dari `life_records(daily)`), + `legacy jsonb`. Tetap unik per (user, tanggal). |
| Kepatuhan prinsip | `rule_compliance_logs` | + unik per (user, rule, tanggal) — sekarang setiap klik menambah baris baru. **Mulai dimuat.** |
| Evaluasi periodik | `reviews` | + `period_start date`, `period_end date`, + `answers jsonb` (jawaban terstruktur: kemenangan, pelajaran, tantangan, fokus berikutnya, hentikan/lanjutkan/mulai, catatan), + `updated_at`, + `legacy`. `period` baku: `weekly`, `monthly`, `quarterly`, `yearly` (`daily` dipindah ke jurnal). Unik per (user, period, period_start). `ai_summary` lama disimpan di `legacy` dan ditampilkan di riwayat sebagai "Catatan AI (arsip)". |
| Catatan berformat | `life_records` | Tetap untuk: decision, lesson, body, career, site_visit, case_study, meeting, milestone, reading, profile (kompas). `daily` → jurnal, `period_review` → `reviews` (baris asli ditandai `data.migrated_to`). |
| Transaksi | `transactions` | `type` + `transfer`. + `account_id uuid` FK, + `to_account_id uuid` FK (transfer), + `fee numeric` (biaya admin transfer), + `legacy`. Kolom teks `account` dipertahankan sebagai arsip. |
| Akun | `financial_accounts` | + `archived_at` (akun yang punya transaksi tidak bisa dihapus, hanya diarsipkan), + `sort_order`. |
| Tabungan | `financial_goals` | + `life_goal_id` FK (K1), + `account_id` FK (menggantikan `linked_account_name`). |
| Anggaran | `budgets` | Kategori ikut daftar baku. Unik per (user, category, period). |
| Profil diri (baru) | `self_profile_items` | `id, user_id, kind` (`strength`, `weakness`, `value`, `trait`, `interest`, `trigger`, `energizer`, `other`), `title`, `description`, `evidence` (contoh nyata), `rating` 1–5 opsional, `domain_key` opsional, `sort_order`, `created_at`, `updated_at`. |
| Penilaian & feedback | `self_assessment_*`, `feedback_*` | Dipertahankan. + edit & hapus penilaian di UI. |
| Prinsip | `self_rules` | Dipakai: `rule_text`→ di app `text`, `section`, `order_index`, `is_active`, `description` (alasan). Kolom 020 lain tidak dipakai. |
| Lainnya (belajar, kesehatan, karier, kamus, wishlist) | sama | + `updated_at` trigger; kamus cadangan localStorage dipindah ke tabel. |
| Tidak dipakai lagi | `goals`, `objectives`, `growth_goals`, `growth_goal_milestones`, `daily_plans`, `focus_sessions`, `sleep_logs` | Dicadangkan, isinya dipindah (lihat bawah), lalu dibiarkan. Dihapus di rilis berikutnya setelah Anda konfirmasi. |

### 2.3.4 Rencana migrasi per struktur lama

Urutan wajib: **(1) cadangkan → (2) migration aditif → (3) migrasi data → (4) deploy app baru.** App lama tetap berjalan normal sampai langkah 4 karena tidak ada kolom/tabel yang dihapus.

**Cadangan berlapis sebelum migrasi pertama**

1. **Ekspor dari app** (fitur baru di Pengaturan, dikerjakan dan di-deploy **paling awal**, di atas app lama): unduh JSON berisi semua tabel milik Anda + data localStorage relevan. Anda menyimpannya sebelum menjalankan SQL apa pun.
2. **Cadangan di database**: migration `028_backup.sql` menyalin setiap tabel ke skema `backup_20261202` (`CREATE TABLE backup_20261202.x AS TABLE public.x`). Bisa dipulihkan dengan satu skrip yang saya sertakan (`supabase/restore/restore_20261202.sql`).
3. **Cadangan lokal otomatis**: saat app baru pertama kali dibuka dan menemukan data localStorage lama, app menyimpan salinan semua kunci `lifeos*`/`draft_*`/`personal_traits_evaluation` ke `lifeos:backup:<waktu>` dan menawarkan unduhan, **sebelum** memindahkannya.

**SQL migrasi data (`030_migrate_data.sql`)** — dijalankan Anda di SQL Editor, dalam satu transaksi, idempoten (aman dijalankan ulang; setiap langkah mengecek `legacy_id_map`).

| Dari | Ke | Aturan |
|---|---|---|
| `next_day_plans` kind `task` | `tasks` | judul, `date`→`due`, jam mulai/selesai, prioritas (dinormalkan), catatan→deskripsi, status `done`→`done`, `google_event_id` ikut. Baris asal diberi `migrated_task_id`. |
| `tasks` status & prioritas | `tasks` | `completed`→`done`; `inbox`/`planned`/`today`/`blocked`→`todo`; `in_progress`/`doing`→`doing`; `cancelled` tetap. `P1`/`High`→`high`, `P2`/`Medium`→`medium`, `P3`/`Low`→`low`. Nilai asli di `legacy`. |
| `goals` (OKR) | `life_goals` (+ `goal_targets` tahun untuk tiap key result) | Kategori: Career & Work→career, Finance & Wealth→finance, Health & Fitness→health, Learning & Skills→learning, Personal Growth→learning, Mindfulness & Spiritual→spiritual, lainnya→lifestyle. Nilai saat ini/target/satuan → metrik goal. `progress 100`→`achieved`, lainnya `active`. `priority_year` dikosongkan + `needs_review=true` (karena aturan satu prioritas per kategori per tahun; Anda memilih prioritasnya sekali di layar tinjauan). |
| `projects.goal_id`, `tasks.goal_id` | `life_goal_id` | Lewat `legacy_id_map`. |
| `growth_goals` + milestone | `life_goals` kategori learning (+ `self_domain_key`) + `goal_targets` `period_type='none'` | SMART (spesifik…berbatas waktu) dan keadaan sekarang/target masuk `notes` terstruktur; status not_started/in_progress→active, achieved→achieved, stopped→dropped. |
| `objectives` | `life_goals` (bila ada isinya) | Kemungkinan kosong (tidak pernah ada UI). |
| `daily_plans` | `journals` | `daily_review.rating`→`day_score`, `daily_review.note`→`day_note`; MIT, mode hari, niat pagi → `legacy` (fitur check-in dihapus). Bila belum ada jurnal di tanggal itu, dibuat entri baru. |
| `reviews` period `daily` | `journals` tanggal sama | wins→kemenangan (digabung bila sudah ada, dipisah baris "— dari evaluasi harian —"), lessons/challenges/focus→`day_note`, score→`day_score` (diskalakan bila skala beda). Baris asal ditandai di `legacy_id_map`. |
| `reviews` weekly/monthly/yearly | `reviews` | Isi `period_start`/`period_end` dari tanggal; field lama → `answers`. |
| `life_records` `period_review` | `reviews` monthly/quarterly | Hentikan/Lanjutkan/Mulai → `answers`. Bila sudah ada evaluasi periode yang sama, jawaban digabung (tidak ada yang tertimpa). |
| `life_records` `daily` | `journals.checks` + `journals.wellbeing` | Per tanggal. |
| `rule_compliance_logs` duplikat | satu baris per (prinsip, tanggal) | Baris terbaru dipakai; semua baris lama tersimpan di cadangan. |
| `transactions.account` (nama) | `account_id` | Dicocokkan dengan `financial_accounts.name`. Nama tanpa akun → akun baru dibuat dengan status arsip (agar saldo tidak berubah). |
| Pasangan transfer lama | satu transaksi `transfer` | Pasangan dikenali: kategori "Transfer", tanggal & nominal sama, judul "Transfer ke X: …" / "Transfer dari Y: …". Biaya admin di tanggal sama dengan judul "Biaya Admin Transfer: …" → `fee`. Yang tidak berpasangan dibiarkan dan **dilaporkan** (query daftar sisa disertakan). |
| Kategori transaksi | daftar baku | Lihat §2.3.6. |
| `financial_goals.linked_account_name` | `account_id` | |
| `next_day_plans` hasil impor Google (`area='Google Calendar'`) | ditandai `google_origin='google'` | Tidak dihapus; app baru menampilkan event Google langsung dari Google, jadi salinan lama disembunyikan bila event aslinya masih ada. |

**Migrasi data lokal di browser (sekali per perangkat, setelah cadangan lokal)**

| Kunci localStorage | Ke |
|---|---|
| `personal_traits_evaluation` (tab Trait Cermin) | `self_profile_items` kind `trait` |
| `lifeos_dictionary` (kamus cadangan, bila ada entri yang tidak ada di DB) | `dictionary` |
| Visi/misi lama | `life_records` profile (bila belum ada) |
| `dismissed_gcal_ids`, `gcal_access_token`, `draft_*` | Dibersihkan setelah dicadangkan |
| `lifeos-locale`, `lifeos_theme` | `users.locale`, `users.theme` |

**Pengujian migrasi sebelum Anda menjalankannya**

- `tests/fixtures/legacy-v1.sql`: data contoh format lama yang mencakup setiap kasus di atas (OKR dengan key result, growth goal + milestone, agenda jenis tugas, pasangan transfer + biaya admin, transfer tanpa pasangan, review harian bertabrakan dengan jurnal, period_review bertabrakan, prioritas P1–P3, status `completed`, akun yang dihapus, dll.).
- `scripts/test-migration.mjs`: menjalankan migration 001–027 + fixture + 028–030 di **PGlite** (Postgres di memori) dua kali (uji idempoten), lalu memeriksa jumlah baris, saldo per akun sebelum = sesudah, total pemasukan/pengeluaran tanpa transfer, dan tidak ada baris yang hilang.
- Hasil tes saya lampirkan sebelum meminta Anda menjalankan SQL di produksi.

### 2.3.5 Cadangkan & pulihkan (Pengaturan › Data)

- **Cadangkan sekarang**: JSON `lifeos-backup-YYYYMMDD-HHmm.json` berisi `{ app: "lifeos", schemaVersion, exportedAt, tables: {…semua tabel milik Anda…}, local: {…preferensi lokal…} }`. Diambil per halaman (tidak terbatas 1.000 baris). Juga ekspor CSV transaksi (sudah ada, dipindah ke sini).
- **Pulihkan dari file**: validasi format & versi dengan `zod` → pratinjau jumlah baris per tabel → pilih **"Gabungkan"** (tambah/timpa berdasarkan id, tidak menghapus apa pun). Berkas versi lama (schemaVersion 1) dipulihkan ke tabel lama lalu migrasi data dijalankan ulang (idempoten).
- Pengingat cadangan bulanan di Pengaturan ("Cadangan terakhir: 12 hari lalu").

### 2.3.6 Kategori transaksi baku (K4 — mohon dicek)

Pengeluaran: Makanan & Minuman · Transportasi · Belanja & Kebutuhan · Tagihan & Utilitas · Kesehatan · Pendidikan · Hiburan & Hobi · Keluarga & Sosial · Ibadah & Donasi · Investasi · Biaya Admin · Lainnya.
Pemasukan: Gaji · Bisnis · Investasi · Hadiah · Lainnya.

Pemetaan lama: "Belanja & Hiburan"→Belanja & Kebutuhan (bila tidak jelas, saya laporkan untuk Anda pilih), "Pendidikan & Skill"→Pendidikan, "Bisnis / Side Hustle"→Bisnis, "Hadiah / Pemberian"→Hadiah, "Transfer"→jenis transfer. Kategori lain yang tidak dikenal tetap disimpan apa adanya dan muncul sebagai kategori kustom.

### 2.3.7 Perbaikan Google Calendar

Bug yang ditemukan di kode sekarang:

| # | Bug | Akibat |
|---|---|---|
| G1 | `fetchCalendarEvents` mengembalikan `[]` saat error/timeout; Timeline dan halaman Tugas lalu **menghapus agenda/tugas lokal** yang event Google-nya "tidak ditemukan" | Kehilangan data saat jaringan lambat |
| G2 | Timeline otomatis menghapus agenda lokal yang judul+jamnya sama ("dedup") | Agenda berulang yang sah ikut terhapus |
| G3 | Menghapus salinan agenda hasil impor juga menghapus **event asli di Google Calendar**, termasuk event dari undangan orang lain; daftar "event yang diabaikan" hanya di satu perangkat dan terus dicoba dihapus | Event Google hilang |
| G4 | Setiap tugas bertanggal otomatis dikirim ke Google sebagai event jam 09.00–10.00 | Kalender penuh event palsu |
| G5 | Token hanya 1 jam, selalu minta izin ulang (`prompt: 'consent'`), tidak ada tombol putuskan | Harus login Google berulang |
| G6 | Edit agenda/tugas tidak memperbarui event Google; centang selesai tidak tercermin | Data tidak sinkron |
| G7 | Event sepanjang hari & lintas tengah malam dipaksa 08.00–09.00; maksimal 100 event tanpa halaman berikutnya | Jam salah, event hilang |
| G8 | Pembuatan event diam-diam dilewati bila skrip Google belum termuat | Tidak sinkron tanpa tanda |

Rancangan baru:
1. **Event Google ditampilkan langsung dari Google** di Kalender (dibaca per rentang yang terlihat, tidak disalin ke database). Tidak ada lagi duplikasi, dedup, atau penghapusan berdasarkan hasil fetch. Gagal ambil → pesan "Google Calendar tidak bisa dimuat · Coba lagi", data lokal tidak disentuh.
2. **Kirim ke Google bersifat opsional per item**: acara dan tugas berjam punya sakelar "Tampilkan di Google Calendar". Event yang dibuat Life OS ditandai `extendedProperties.private.lifeosId`; hanya event bertanda ini yang boleh diubah/dihapus oleh Life OS.
3. Buat/ubah/hapus item → buat/ubah/hapus event Google yang bertanda. Bila sedang tidak terhubung, item ditandai "menunggu sinkron" dan dikirim saat terhubung.
4. Mendukung acara sepanjang hari, lintas hari, zona waktu perangkat, dan paging (`nextPageToken`).
5. Koneksi: token diperbarui diam-diam (`prompt: ''`) sebelum kedaluwarsa; status & tombol **Hubungkan / Putuskan** di Pengaturan › Integrasi; scope hanya `calendar.events`.
6. Tes manual terdokumentasi: hubungkan, tampil, buat, ubah, hapus, offline, token kedaluwarsa, event undangan orang lain (tidak bisa dihapus dari Life OS).

### 2.3.8 AI kalori (dipertahankan) & AI review (dihapus)

- `/api/analyze-food` dipertahankan; rantai model diperbarui ke model Gemini yang masih aktif (dicek dengan kunci API Anda saat Fase 3), + `ALLOWED_EMAILS` (K6). Hasil pindai selalu bisa diedit sebelum disimpan.
- Dihapus: `/api/ai-review`, `components/ui/AiReviewer.tsx`, fungsi review di `lib/gemini.ts`, kunci terjemahan terkait. Teks ringkasan AI lama tetap tersimpan (arsip).

---

## 2.4 Daftar penghapusan

### Fitur (data dipindah sesuai §2.3.4 sebelum UI dihapus)

| Fitur | Alasan | Data |
|---|---|---|
| Check-in pagi (MIT, mode hari, tugas pendukung, niat) | Keputusan 6 | Arsip di `journals.legacy` |
| Review malam sebagai modal terpisah | Jadi evaluasi harian di Jurnal | `daily_plans` → `journals` |
| Mode fokus `/focus` | Keputusan 6 | `focus_sessions` dibiarkan (dicadangkan) |
| AI review | Keputusan 6 | Teks lama diarsipkan |
| OKR `/goals` lama, Growth goals, Objectives | Keputusan 3 | → `life_goals` |
| Agenda jenis "Tugas" | Keputusan 4 | → `tasks` |
| Laporan `/reports` sebagai halaman sendiri | Masuk Evaluasi | — |
| Tab Trait lokal di Cermin | Masuk Profil diri | localStorage → `self_profile_items` |
| Mode tampilan auto/desktop/mobile | Tidak berfungsi | — |
| Pemilih tanggal kerja global | K7 | — |
| Efek Serendipity | Kode mati | — |
| Data contoh & akun bawaan otomatis | K12, K13 | Akun Anda yang ada tidak disentuh |
| Halaman ganda hub-vs-mobile (12 pasang, §1.3 A AUDIT) | Satu implementasi | — |
| `/journal/write`, `/journal/entries`, `/projects/tasks`, `/planning/add`, `/projects/manage`, `/habits/manage`, `/learning/schedule`, `/finance/record`, `/finance/ledger` (digabung), `/goals/manage`, `/work/applications` | Duplikat/yatim/redirect | Diganti redirect |
| Tab "Ide/Catatan" palsu di Beranda, kartu "Kompas harian" acak, kartu tangkap cepat | Duplikat | — |
| Tombol bahasa & tema di Topbar dan menu mobile | Pindah ke Pengaturan (tema tetap ada pintasan di menu akun) | — |

### File & komponen

| Kelompok | Path |
|---|---|
| Versi lama & scaffold | `app.js`, `index.html`, `styles.css`, `desktop.ini`, `src/backend.js`, `lifeos-next/` |
| Skrip & artefak | `update_state.js`, `update_state.py`, `scratch/*` yang ter-commit, `.server.err.log`, `.server.out.log`, `tsconfig.tsbuildinfo` (dikeluarkan dari git; sudah di `.gitignore`) |
| Komponen mati | `daily-command/ActiveDay.tsx`, `ui/ProgressRing.tsx`, `ui/card.tsx`, `ui/input.tsx`, `ui/table.tsx`, `ui/tabs.tsx`, `ui/separator.tsx`, `ui/dropdown-menu.tsx`, `providers/ConfettiProvider.tsx`, `providers/FloatingTextProvider.tsx`, `ui/QuickNavGrid.tsx` |
| Komponen yang diganti versi tunggal | `ui/Modal.tsx` + `ui/dialog.tsx` → `Sheet`; `ui/MetricCard.tsx` + `ui/DashboardCard.tsx` + `ui/MiniChart.tsx` → `StatCard` + `Chart`; `ui/Surface.tsx` → `Card`; `ui/SegmentedTabs.tsx` + markup `seg` → `SubNav`/`SegmentedControl`; `ui/SubpageLinks.tsx` → `SubNav`; `layout/Topbar.tsx` (dirombak); `ui/NotificationBanner.tsx` + `ui/SmartAlerts.tsx` → kartu Beranda; `ui/AiReviewer.tsx`; `daily-command/*`; `lib/animations.tsx` (stagger dihapus, cukup transisi CSS) |
| State & util | `lib/hooks/useLifeOSState.tsx` → `lib/data/*`; `lib/hooks/useLocalStorageState.ts` → draft per item; `lib/utils.ts` (bagian tanggal) + `lib/period.ts` → `lib/date.ts`; ekspor mati di `lib/constants.ts`; `lib/i18n/*.ts` kunci tak terpakai (±298) |
| Gaya | Kelas `glass*`, `seg*`, `chip`, `btn-*`, `duo-*`, `card-hero/soft/ink`, `has-deadline`, `status` di `globals.css`; alias warna `duo`, `life`, `brand`, `ink`, `moss`, `brick`, `ochre` dan alias keluarga warna Tailwind di `tailwind.config.ts`; font Outfit & JetBrains Mono |
| API | `src/app/api/ai-review/` |
| Dokumen/konfigurasi | `docs/STYLE_GUIDE.md` (K16), `components.json` (shadcn CLI) |

### Dependency

Dihapus: `@radix-ui/react-dropdown-menu`, `@radix-ui/react-separator`, `@radix-ui/react-tabs`, `lucide-react`, `react-quill` (diganti `react-quill-new`, K9), `class-variance-authority` (bila varian komponen cukup ditulis manual — diputuskan saat fondasi; tidak wajib).
Dipertahankan: `@radix-ui/react-dialog`, `@radix-ui/react-slot`, `@supabase/supabase-js`, `clsx`, `tailwind-merge`, `dompurify`, `framer-motion` (hanya untuk sheet yang bisa diseret; dicek ukurannya — bila bisa diganti CSS, dihapus), `tailwindcss-animate`, `@tailwindcss/typography`.
Ditambah: `zod`, `react-quill-new`, dev: `@electric-sql/pglite`.

### Konfigurasi

- Tambah `.eslintrc.json` (next/core-web-vitals + aturan: larang `alert`/`confirm`, kelas warna mentah, ukuran teks arbitrer, `toISOString().slice`, ternary locale, import komponen di luar `components/ui` untuk elemen dasar).
- Tambah skrip `npm run typecheck`, `npm run check` (lint + typecheck + build).
- `tsconfig.json` tidak lagi menyertakan folder di luar `src/`.
- Tidak ada file instruksi agen lama di root yang bertentangan; `CLAUDE.md` baru dibuat di Fase 4.

---

## 2.5 Urutan implementasi (Fase 3)

Setiap langkah = satu atau beberapa commit kecil di `redesign/ui-ux-overhaul`. Setelah **setiap** langkah: `npm run lint`, `npm run typecheck`, `npm run build` harus lolos. Langkah bertanda ⚠ menunggu tindakan Anda.

| # | Langkah | Isi | Hasil yang bisa dites |
|---|---|---|---|
| 3.0 | Perkakas | ESLint, skrip `typecheck`/`check`, keluarkan artefak dari git, hapus `lifeos-next/` & file legacy root | Lint benar-benar jalan |
| 3.1 | **Cadangan dulu** | Fitur Cadangkan & Pulihkan lengkap di Pengaturan, dibuat agar bisa jalan di app **lama**. Saya siapkan sebagai PR kecil terpisah ke `main`. | ⚠ Anda deploy, lalu unduh cadangan dari produksi |
| 3.2 | Fondasi | `tokens.css`, konfigurasi Tailwind baru, `lib/date.ts`, semua komponen inti §2.2, `Toast`, `ConfirmDialog`, halaman katalog komponen `/dev/ui` (hanya mode pengembangan) | Semua komponen terlihat di terang & gelap |
| 3.3 | Kerangka & navigasi | Sidebar/rail/bottom bar, "Lainnya", tambah cepat, breadcrumb, skrip tema anti-kedip, redirect route lama | Navigasi lengkap di 375/768/1280 |
| 3.4 | Lapisan data | `lib/data/*` (store per tabel, rollback, hapus tertunda + urungkan), `types.ts` lengkap, migration `028_backup`, `029_schema_v2`, `030_migrate_data`, restore script, fixture + tes PGlite, migrasi localStorage | Tes migrasi lolos ⚠ Anda menjalankan 028–030 di SQL Editor setelah cadangan |
| 3.5 | Modul — satu commit per modul, urutan: | | |
| 3.5a | Tugas | Daftar, Kalender (tugas + acara), Proyek + milestone, Inbox; sheet tugas lengkap (semua field tersimpan) | Tambah/edit/hapus/urungkan/refresh |
| 3.5b | Google Calendar | Perbaikan G1–G8 di Kalender + Pengaturan › Integrasi | Daftar tes manual §2.3.7 |
| 3.5c | Habit | | |
| 3.5d | Jurnal | Termasuk evaluasi harian, cek harian, kepatuhan prinsip | |
| 3.5e | Goals | Tahun ini, Pustaka, Kompas, detail; layar "Tinjau goal hasil migrasi" | |
| 3.5f | Evaluasi | Periodik + statistik (menggantikan Laporan), Pelajaran, Riwayat | |
| 3.5g | Keuangan | Satu form transaksi (termasuk transfer), Transaksi + edit, Anggaran, Akun & kekayaan, Tabungan, Wishlist | Saldo per akun sama dengan sebelum migrasi |
| 3.5h | Kesehatan | Nutrisi + AI kalori, Workout (program bisa diubah), Tubuh | |
| 3.5i | Belajar | | |
| 3.5j | Karier | | |
| 3.5k | Diri | Profil diri, Penilaian (bisa edit/hapus), Feedback, Prinsip (edit tersimpan), Keputusan | |
| 3.5l | Pengaturan | Tampilan, Bahasa (sinkron akun), Akun, Integrasi, Data | |
| 3.5m | Beranda | Terakhir, karena merangkum semua modul | |
| 3.6 | Pembersihan | Hapus semua sisa di §2.4, jalankan ulang knip sampai bersih, terjemahan EN lengkap untuk semua teks | knip: 0 file/ekspor/dependency mati |
| 3.7 | Polishing | Empty/loading/error state di semua halaman, fokus keyboard & navigasi panah di tab, animasi halus, audit microcopy dengan glosarium, cek kontras axe 0 pelanggaran serius | |
| 4 | Verifikasi & serah terima | Sesuai brief Fase 4: tes alur per modul (Playwright), screenshot `docs/after-screenshots/`, `CHANGELOG-REDESIGN.md`, `CLAUDE.md`, `DESIGN-SYSTEM.md`, README | ⚠ Anda tes di HP & redeploy |

Catatan risiko:
- Branch ini akan besar. Agar produksi tidak terganggu, `main` tetap app lama sampai Fase 4 selesai; satu-satunya yang masuk lebih dulu adalah fitur cadangan (3.1).
- SQL 028–030 aditif: bila dijalankan sebelum app baru dideploy, app lama tetap berfungsi (hanya tidak memakai kolom baru). Data yang Anda isi di app lama **setelah** migrasi dan **sebelum** deploy akan ikut terbawa karena skrip migrasi idempoten — saya akan minta Anda menjalankannya sekali lagi tepat sebelum deploy.

---

Mohon tinjau, terutama **K1–K19** dan **daftar kategori §2.3.6**. Setelah Anda setuju (atau memberi koreksi), saya mulai Fase 3 dari langkah 3.0.
