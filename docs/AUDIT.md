# Audit Life OS — Fase 1

Tanggal audit: 2 Desember 2026 · Branch: `redesign/ui-ux-overhaul` (dibuat dari `origin/main` @ `3600e42`, sudah berisi PR #7 flashcard) · Belum ada kode yang diubah.

## 0. Cara audit dan batasannya

**Yang dikerjakan**

- Membaca seluruh kode di `src/` (≈40.000 baris, 64 route), 27 file migration Supabase, konfigurasi, dan dokumen di `docs/`.
- Menjalankan `npx tsc --noEmit`, `next build`, `next lint`, dan `npx knip` (alat pencari file/export/dependency mati), lalu memverifikasi hasilnya dengan `grep` manual.
- Menjalankan app secara lokal **dalam mode lokal** (variabel Supabase dikosongkan, jadi database asli Anda tidak disentuh sama sekali) dan memotret setiap halaman dengan Playwright di lebar 375 px (mobile), 768 px (tablet, hanya diukur) dan 1280 px (desktop, tema terang dan gelap). Di setiap halaman juga diukur: overflow horizontal, jumlah target sentuh < 44 px, teks < 12 px, error console, dan pelanggaran WCAG 2 A/AA lewat axe-core. Hasil mentah: `docs/audit-screenshots/_report.json`.

**Batasan (penting dibaca)**

1. Screenshot memakai **data contoh bawaan app** (mode lokal), bukan data Anda. Halaman yang isinya bergantung pada data (grafik, daftar panjang) akan terlihat lebih kosong daripada di akun Anda.
2. Saya **tidak login** ke Supabase produksi, jadi tidak bisa memastikan migration mana yang sudah dijalankan di database Anda, berapa baris data yang ada, atau apakah ada kolom/tabel yang sudah tidak sinkron dengan file migration. Ini masuk daftar pertanyaan.
3. Halaman dinamis `/learning/paths/[id]` dan `/learning/paths/[id]/modules/[moduleId]` tidak bisa dipotret karena data contoh tidak punya jalur belajar. `/f/[token]` dipotret dengan token palsu (menampilkan keadaan "tautan tidak valid").
4. Deploy Vercel tidak saya cek (tidak ada akses). Build lokal lolos, jadi tidak ada indikasi build gagal di Vercel.

---

## 1.1 Peta teknis

### Stack

| Lapisan | Yang dipakai | Catatan |
|---|---|---|
| Framework | Next.js **14.2.35** (App Router), React 18, TypeScript 5 (`strict: true`) | Semua halaman `'use client'`; tidak ada Server Component yang mengambil data. |
| Styling | Tailwind 3.4 + `tailwindcss-animate` + `@tailwindcss/typography`, CSS variable (shadcn) di `globals.css`, kelas komponen buatan sendiri di `globals.css` (`glass`, `seg`, `chip`, `icon-btn`, `glass-input`, `btn-*`, `duo-*`, `card-*`) | **Tiga lapis pola styling hidup bersamaan** (lihat bawah). |
| Komponen UI | Campuran: shadcn/Radix (`dialog`, `dropdown-menu`, `tabs`, `card`, `input`, `table`, `separator`, `skeleton`) + komponen buatan sendiri (`Button`, `Badge`, `Surface`, `Modal`, `SegmentedTabs`, `MetricCard`, `DashboardCard`, `EmptyState`, `ProgressBar`, `ProgressRing`, `QuickNavGrid`, `SubpageLinks`, dll.) | Banyak duplikat, lihat §1.5 dan §1.6. |
| Animasi | `framer-motion` (stagger, sheet), `tailwindcss-animate`, CSS transition | |
| Ikon | **Dua sistem**: `Icon.tsx` (kamus SVG buatan sendiri, ±120 ikon) dan `lucide-react` (hanya di `dialog.tsx` & `dropdown-menu.tsx`) + 7 `<svg>` inline | |
| Font | Inter (sans), Outfit (display), JetBrains Mono | **Bug**: JetBrains Mono didaftarkan ke variabel `--tabular-nums`, sedangkan Tailwind membaca `--font-mono`, jadi font mono tidak pernah terpakai. |
| State | Satu React Context raksasa `useLifeOSState.tsx` (3.702 baris, 39 entitas, ±100 fungsi CRUD) + hook `useCollection` (tabel baru) + `useLocalStorageState` (draft form) + `localStorage` langsung di beberapa komponen + context i18n + hook tema | **Empat cara menyimpan state**. |
| Data | Supabase (Postgres + Auth + RLS) via `@supabase/supabase-js` di browser; `localStorage` | Lihat §1.4. |
| Routing | App Router berbasis folder, tanpa middleware; proteksi login di `AppProviders` (client-side) | |
| i18n | Kamus `id.ts`/`en.ts` (453 kunci) **dan** 196 ternary `locale === 'id' ? … : …` langsung di JSX | Dua cara menerjemahkan. |
| Tanggal | `lib/utils.ts` (`todayISO`, `addDays`, `toISODate`, `shiftDateStr`, …) **dan** `lib/period.ts` (`toISO`, `weekStart`, `getPeriod`, …) + `toISOString().slice(0,10)` mentah di 6 file | Tidak ada library tanggal; dua util berbeda + pola mentah yang rawan zona waktu. |
| Editor teks | `react-quill` 2.0 (hanya di editor modul jalur belajar) + `dompurify` | `react-quill` sudah tidak dirawat dan memakai API React yang deprecated. |
| AI | Gemini via `fetch` di `/api/ai-review` dan `/api/analyze-food` | Rantai model berisi `gemini-2.5-flash-lite-preview-06-17` dan `gemini-2.0-flash` yang kemungkinan sudah dipensiunkan (perlu dicek). |
| Integrasi | Google Calendar (gapi + GIS di browser, token di `localStorage`) | |
| Lint | `eslint` + `eslint-config-next` terpasang, **tapi tidak ada `.eslintrc` di root** → `next lint` hanya menampilkan wizard, `next build` melewati lint. Satu-satunya `.eslintrc.json` ada di folder sisa `lifeos-next/`. | |
| Package manager | npm (`package-lock.json`). Ada lockfile kedua di `lifeos-next/package-lock.json`. | |

### Struktur folder

```
/                      root Next.js app + sisa versi vanilla JS (index.html, app.js, styles.css) + skrip lepas
├─ src/app/            64 route (1 folder per modul, sub-halaman di dalamnya), 2 API route
├─ src/components/     ui/ (33 file), layout/ (6), dan folder per fitur: daily-command, daily, finance, goals, health,
│                      journal, learning, mirror, records, auth
├─ src/lib/            hooks/ (useLifeOSState, useCollection, useLocalStorageState, useLinks, useLifeProfile, useTheme),
│                      i18n/, supabase/, server/, finance/, utils, period, periodSummary, recordKinds, lifeGoals,
│                      nutritionEngine, gemini, google-calendar, constants, animations
├─ src/providers/      AppProviders (dipakai), ConfettiProvider & FloatingTextProvider (tidak dipakai)
├─ supabase/migrations 001–027
├─ docs/               ROADMAP.md, STYLE_GUIDE.md, panduan setup Supabase & Google Calendar
├─ lifeos-next/        scaffold create-next-app lama (punya package.json, lockfile, eslintrc, src sendiri)
├─ scratch/            skrip sekali pakai (diabaikan .gitignore, tapi 5 file sudah terlanjur ter-commit)
└─ .claude/skills/     28 skill agen (7,4 MB) ter-commit
```

### Tempat ada dua pola atau lebih untuk hal yang sama

| Hal | Pola yang hidup bersamaan | Bukti |
|---|---|---|
| Modal | `ui/dialog.tsx` (Radix/shadcn) **dan** `ui/Modal.tsx` (buatan sendiri, bottom sheet di mobile) | 11 halaman pakai `Dialog`, 18 halaman pakai `Modal`. |
| Tab | `SegmentedTabs` (komponen) vs markup mentah `role="tablist" className="seg"` vs `ui/tabs.tsx` (Radix, tidak dipakai) vs halaman terpisah + `SubpageLinks` | `SegmentedTabs` hanya di 2 halaman; markup mentah di 16 file. |
| Kartu | `Surface` (varian default/hero/soft/ink + prop `glow` "legacy") vs `ui/card.tsx` (shadcn, tidak dipakai) vs `div` dengan `rounded-xl border bg-card` langsung | |
| Kartu angka | `MetricCard` vs `DashboardCard` (hanya di /reviews) vs `Stat` lokal di /reports | |
| Tombol | Komponen `Button` (9 nama varian: default/primary/success → sama; destructive/danger → sama; outline/secondary → sama; ghost; link) vs kelas CSS `btn-primary`/`btn-secondary`/`btn-danger` vs `icon-btn` vs 288 `<button>` mentah dengan kelas ad-hoc | 252 `<Button>` vs 288 `<button>`. |
| Input | `glass-input`/`glass-select` (278×) vs `ui/input.tsx` (tidak dipakai) vs `MoneyInput` | Tidak ada komponen `Input`, `Select`, `Textarea`, `DatePicker` yang dipakai. |
| Header halaman | `PageHeader` (10 halaman) vs markup mentah `page-header` + `DateStamp` (±40 halaman) vs header custom di halaman detail jalur belajar | |
| Warna | Token semantik (`primary`, `success`, …) vs 16 keluarga warna Tailwind mentah (`amber`, `emerald`, `teal`, `indigo`, `rose`, … ≈ 950 pemakaian) yang di-alias ke 4 ramp di `tailwind.config.ts` vs ramp `ink/moss/brick/ochre` vs alias `duo-*` (sisa tema "Duolingo") vs `life-*` vs `brand` | Komentar di config menyebut tiga nama tema berbeda: "Executive Monolith", "Scarlet", "Option 1". |
| Penyimpanan | `useLifeOSState` (Supabase, tanpa cache lokal) vs `useCollection` (Supabase atau localStorage) vs `localStorage` langsung (trait Cermin, workout aktif, kamus cadangan) vs `useLocalStorageState` (draft form) | Lihat §1.4. |
| Terjemahan | `t('kunci')` (202×) vs ternary inline (196×) | |
| Utilitas tanggal | `lib/utils.ts` vs `lib/period.ts` vs `toISOString().slice(0,10)` mentah | |
| Ikon | `Icon.tsx` vs `lucide-react` vs `<svg>` inline | |
| Konfirmasi hapus | `confirm()` bawaan browser (22×) vs tanpa konfirmasi (±40 tombol hapus) vs modal | Tidak ada ConfirmDialog. |
| Feedback | `alert()` bawaan browser (27×, termasuk untuk error DB) vs teks "Tersimpan" sementara vs tidak ada | **Tidak ada sistem toast sama sekali.** |
| Implementasi fitur | "Hub" berisi tab (hanya tampil di desktop) **dan** sub-halaman terpisah (untuk mobile) untuk fitur yang sama — dua kode berbeda | Lihat §1.3 kelompok A. |

---

## 1.2 Inventaris fitur

Status: **Berfungsi** · **Rusak** (data tidak tersimpan/terbaca setelah refresh, atau aksi gagal) · **Setengah jadi** · **Yatim** (ada di kode tapi tidak bisa dicapai dari navigasi) · **Redirect**.

Singkatan data: `S:` = state Supabase lewat `useLifeOSState`, `C:` = `useCollection` (Supabase/localStorage), `L:` = localStorage saja.

### Navigasi global & kerangka

| Fitur | Lokasi | File utama | Fungsi | Data | Status |
|---|---|---|---|---|---|
| Sidebar desktop | semua halaman ≥768 px | `components/layout/Sidebar.tsx`, `navBadges.ts` | 16 menu dalam 5 grup + lencana angka + profil/keluar | membaca banyak entitas untuk lencana | Berfungsi; 16 item terlalu banyak (lihat §1.6) |
| Bottom bar mobile | <768 px | `MobileNav.tsx` | 4 item (Beranda, Planning, Projects, Keuangan) + "Menu" berisi semua modul, tema, bahasa, keluar | — | Berfungsi; **Habit & Jurnal tidak ada di bar** |
| Topbar | semua | `Topbar.tsx` | Breadcrumb, status Tersinkron/Lokal, pemilih tanggal kerja global, tema, bahasa | `selectedDate` (tidak disimpan) | Berfungsi; tanggal kerja kembali ke hari ini setiap refresh |
| Tombol "+" melayang | semua halaman | `components/finance/QuickAddTransaction.tsx` | Sheet tambah transaksi | `S:transactions` | Berfungsi, tapi ikon "+" generik di semua halaman ternyata **hanya** untuk transaksi |
| Banner notifikasi | semua | `ui/NotificationBanner.tsx` | Peringatan mendesak | — | Berfungsi |
| Sinkron target↔tugas | tak terlihat | `lib/hooks/useLinks.ts` (`LinkSync`) | Menyamakan status centang target tahunan dan tugas | `C:goal_targets`, `S:tasks` | Berfungsi |
| Login | saat belum login | `components/auth/LoginPage.tsx`, `AppProviders.tsx` | Masuk/daftar email+password | Supabase Auth | Berfungsi; pendaftaran publik masih terbuka |
| Skeleton loading | saat memuat | `AppProviders.tsx` | — | — | Berfungsi |

### Modul

| Fitur | Route | File utama | Fungsi | Data | Status |
|---|---|---|---|---|---|
| Beranda ("Hari ini") | `/` | `app/page.tsx` (788 baris) | Metrik hari ini, Check-in pagi & Review malam, SmartAlerts, target tahunan hari ini, daftar tugas + tambah cepat + filter, centang habit, agenda, air & sholat, tangkap cepat (ide/catatan), ringkasan kesehatan, prinsip harian, ringkasan jurnal | `S:` tasks, habits, habitLogs, nextDayPlans, dailyPlans, meals, workouts, journals, selfRules, goals; `C:` goal_targets, life_records(daily); `L:` draft tangkap cepat | **Sebagian rusak**: Check-in pagi & Review malam menulis `daily_plans` + `rule_compliance_logs` yang **tidak pernah dibaca ulang** dari database → status hari & MIT hilang saat refresh |
| Check-in pagi | modal di `/` | `daily-command/MorningCheckIn.tsx` | Pilih mode hari, MIT, 3 tugas pendukung, niat | `daily_plans` | **Rusak** (lihat atas) |
| Review malam | modal di `/` | `daily-command/EveningReview.tsx` | Nilai hari, catatan, kepatuhan prinsip | `daily_plans`, `rule_compliance_logs` | **Rusak** (lihat atas) |
| Hari aktif | — | `daily-command/ActiveDay.tsx` | Kartu MIT + tombol Fokus | — | **Mati** (tidak diimpor di mana pun) |
| Tangkap / Inbox ide | `/capture` | `app/capture/page.tsx` | Tambah ide (cepat & modal), cari, arsip, jadikan tugas/proyek, hapus | `S:ideas` | Berfungsi; field `captureType` tidak disimpan ke DB |
| Rencana (agenda harian) | `/planning` | `app/planning/page.tsx` (717) | Agenda per tanggal (jenis "task"/"event"), tambah cepat & modal, sinkron Google Calendar, daftar tugas | `S:nextDayPlans`, `tasks` | Berfungsi |
| Tambah agenda (halaman) | `/planning/add` | `app/planning/add/page.tsx` | Form agenda versi halaman | `S:nextDayPlans` | Berfungsi; hanya bisa dicapai dari Timeline (duplikat modal di `/planning`) |
| Planner bulanan/mingguan | `/planning/month` | `app/planning/month/page.tsx` | Tulis tugas langsung di tanggal | `S:tasks` | Berfungsi; hapus tanpa konfirmasi |
| Timeline agenda | `/planning/timeline` | `app/planning/timeline/page.tsx` (590) | Timeline per jam + impor/abaikan event Google | `S:nextDayPlans`, `L:dismissed_gcal_ids` | Berfungsi |
| Proyek & Tugas (hub) | `/projects` | `app/projects/page.tsx` (1003) | Tab Tugas (kanban/list) & Proyek (desktop); di mobile hanya menu | `S:tasks, projects, goals`; `L:` draft | Berfungsi; tab utama disembunyikan di mobile |
| Daftar proyek | `/projects/manage` | `app/projects/manage/page.tsx` | CRUD proyek (versi mobile) | `S:projects` | Berfungsi; **duplikat** tab Proyek; hapus tanpa konfirmasi |
| Kelola tugas | `/projects/tasks` | `app/projects/tasks/page.tsx` (924) | Kanban/list tugas lengkap dengan deskripsi, DoD, estimasi, energi, konteks, kategori, sinkron GCal | `S:tasks`; `L:` 11 draft | **Yatim** (tidak ada tautan ke halaman ini) **dan rusak sebagian**: deskripsi, DoD, output, estimasi, energi, konteks, kategori **tidak pernah dikirim ke database** |
| Milestone proyek | `/projects/milestones` | `RecordBook kind="milestone"` | Catatan milestone + tindak lanjut jadi tugas | `C:life_records` | Berfungsi |
| Mode fokus | `/focus` | `app/focus/page.tsx` | Timer pomodoro untuk satu tugas | `focus_sessions` | **Rusak**: sesi ditulis ke DB tapi **tidak pernah dibaca ulang** → menit fokus di Laporan selalu 0 setelah refresh. Hanya bisa dicapai dari Laporan (dan dari `ActiveDay` yang mati) |
| Target / OKR | `/goals` | `app/goals/page.tsx` (1190) | Goal + key result, progres otomatis dari tugas/habit tertaut, tab Kompas (visi, misi, nilai), arsip | `S:goals`; `C:life_records(profile)`; `L:` visi/misi lama | Berfungsi; progres manual ditimpa progres otomatis bila ada tugas/habit tertaut |
| Goals tahunan | `/goals/annual` | `app/goals/annual/page.tsx` | Pustaka goal per 8 kategori, prioritas tahunan, turunan target kuartal→bulan→minggu→hari | `C:life_goals, goal_targets` | Berfungsi (butuh migration 024/026) |
| Redirect | `/goals/manage` | — | ke `/goals` | — | Redirect (sisa) |
| Habit (hub) | `/habits` | `app/habits/page.tsx` (874) | Tab Matriks/Kalender/Kelola (desktop); kartu bertumpuk (mobile) | `S:habits, habitLogs` | Berfungsi; **hapus habit tanpa konfirmasi menghapus seluruh riwayat log**; `goalId` & `isCore` tidak disimpan |
| Kalender habit | `/habits/calendar` | `app/habits/calendar/page.tsx` | Kalender bulanan per habit | `S:`; `L:` bulan/tahun terakhir | Berfungsi |
| Analitik habit | `/habits/analytics` | `app/habits/analytics/page.tsx` | Tingkat penyelesaian per periode | `S:` | Berfungsi |
| Kelola habit | `/habits/manage` | `app/habits/manage/page.tsx` | CRUD habit (versi mobile) | `S:habits` | Berfungsi; **duplikat** tab Kelola |
| Kesehatan (hub) | `/health` | `app/health/page.tsx` (844) | Tab Nutrisi/Workout/Metrik (desktop) + air & sholat | `S:meals, workouts, weightLogs, healthProfile`; `C:daily` | Berfungsi |
| Nutrisi | `/health/nutrition` | `app/health/nutrition/page.tsx` | Log makan, target makro, pindai foto makanan (AI), analitik mingguan | `S:meals`; API Gemini | Berfungsi; **duplikat** tab Nutrisi |
| Workout | `/health/workout` | `app/health/workout/page.tsx` (831) | Sesi latihan aktif (set/reps/beban), program Push/Pull/Leg, riwayat | `S:workouts`; `L:lifeos_active_workout` | Berfungsi; **duplikat** tab Workout dengan form berbeda |
| Metrik tubuh | `/health/metrics` | `app/health/metrics/page.tsx` | Profil (tinggi, umur, aktivitas), TDEE, log berat + grafik | `S:weightLogs, healthProfile` | Berfungsi; **duplikat** tab Metrik |
| Progres tubuh | `/health/body` | `RecordBook kind="body"` | Lingkar tubuh + foto; berat ikut ke log berat | `C:life_records`, `S:weightLogs` | Berfungsi; berat tercatat di dua tempat |
| Jurnal (hub) | `/journal` | `components/journal/JournalWorkspace.tsx` (1207) | Tab Hari ini (mood, energi, syukur, kemenangan, refleksi, energi & stres), Arsip, **Evaluasi** | `S:journals, reviews`; `C:daily` | Berfungsi |
| Refleksi hari ini | `/journal/today` | sama | Form refleksi versi mobile | sama | Berfungsi |
| Tulis evaluasi (lama) | `/journal/write` | `app/journal/write/page.tsx` | Judulnya "Tulis Evaluasi (Review)" | `S:reviews` | **Yatim**, duplikat `/reviews/write` |
| Riwayat evaluasi (lama) | `/journal/entries` | `app/journal/entries/page.tsx` | Judulnya "Riwayat Evaluasi (Reviews)" | `S:reviews` | **Yatim**, duplikat `/reviews/history` |
| Belajar (hub) | `/learning` | `app/learning/page.tsx` (891) | Tab Jalur belajar / Sesi / Kamus + flashcard | `S:learning*, dictionary` | Berfungsi |
| Detail jalur | `/learning/paths/[id]` | `app/learning/paths/[id]/page.tsx` | Modul, editor teks kaya (Quill) | `S:learningModules` | Berfungsi; tidak pakai komponen layout standar |
| Baca modul | `/learning/paths/[id]/modules/[moduleId]` | idem | Tampilan baca modul | `S:` | Berfungsi; tanpa header standar |
| Sesi belajar | `/learning/sessions` | `app/learning/sessions/page.tsx` | Log sesi + catatan Cornell | `S:learning`; `L:` draft | Berfungsi; **duplikat** tab Sesi |
| Jadwal belajar | `/learning/schedule` | `app/learning/schedule/page.tsx` | Topik per hari Senin–Minggu | `S:learningSchedule` | Berfungsi |
| Kamus | `/learning/dictionary` | `app/learning/dictionary/page.tsx` | Kosakata + flashcard | `S:dictionary` (+ cadangan `L:lifeos_dictionary`) | Berfungsi; **duplikat** tab Kamus; hapus tanpa konfirmasi (versi hub pakai konfirmasi) |
| Catatan bacaan | `/learning/reading` | `RecordBook kind="reading"` | Catatan buku + menit → sesi belajar | `C:life_records`, `S:learning` | Berfungsi |
| Prinsip (Rules) | `/rules` | `app/rules/page.tsx` (751) | Tab Kepatuhan harian / Daftar prinsip / "Etos" (kredo bawaan) | `S:selfRules, ruleComplianceLogs` | **Sebagian rusak**: (1) mengedit teks prinsip memanggil `reorderSelfRules` yang hanya menyimpan urutan & seksi → **teks yang diedit hilang setelah refresh**; (2) log kepatuhan tidak pernah dibaca ulang |
| Log keputusan | `/rules/decisions` | `RecordBook kind="decision"` | Catatan keputusan dengan prinsip terkait | `C:life_records` | Berfungsi |
| Cermin diri (hub) | `/mirror` | `app/mirror/page.tsx` (582) | Tab Snapshot penilaian diri / Feedback / Growth goals / **Trait** | `S:selfAssessment*, feedback*, growthGoals*`; `L:personal_traits_evaluation` | Berfungsi; tab Trait **hanya di localStorage** (tidak ikut akun, hilang bila ganti perangkat) |
| Penilaian diri baru | `/mirror/new` | `app/mirror/new/page.tsx` | Wizard rating 7 domain | `S:` | Berfungsi; tidak bisa diedit/dihapus setelah disimpan |
| Growth goals | `/mirror/goals` | `app/mirror/goals/page.tsx` | Goal SMART + milestone | `S:growthGoals` | Berfungsi; tidak bisa dihapus |
| Feedback kolega | `/mirror/feedback` | `app/mirror/feedback/page.tsx` | Buat tautan feedback anonim, tutup, lihat hasil | `S:feedback*` | Berfungsi |
| Form feedback publik | `/f/[token]` | `app/f/[token]/page.tsx` | Diisi orang lain tanpa login | RPC Supabase | Berfungsi |
| Keuangan (hub) | `/finance` | `app/finance/page.tsx` (**1784**) | Ringkasan saldo, arus kas, tab Buku kas / Kekayaan / Target (desktop); tambah transaksi cepat + modal; akun & saldo awal; aset, utang, target tabungan | `S:transactions, financialAccounts, assets, debts, financialGoals, budgets` | Berfungsi; daftar kategori **berbeda** dengan form transaksi lain |
| Catat transaksi | `/finance/record` | `app/finance/record/page.tsx` | Form transaksi + transfer antar akun + biaya admin | `S:transactions`; `L:` 9 draft | Berfungsi; transfer disimpan sebagai 2 transaksi biasa (lihat §1.4) |
| Buku kas | `/finance/ledger` | `app/finance/ledger/page.tsx` (726) | Daftar transaksi, filter, ekspor CSV, anggaran | `S:transactions, budgets` | Berfungsi; **tidak ada edit transaksi** di mana pun; hapus tanpa konfirmasi |
| Anggaran bulanan | `/finance/budget` | `app/finance/budget/page.tsx` | Batas per kategori + realisasi | `S:budgets` | Berfungsi; anggaran juga bisa diatur di Buku kas (dua tempat) |
| Kekayaan | `/finance/wealth` | `app/finance/wealth/page.tsx` | Aset & utang | `S:assets, debts` | Berfungsi; **duplikat** tab Kekayaan |
| Target tabungan | `/finance/goals` | `app/finance/goals/page.tsx` | Target + setoran | `S:financialGoals`; `L:` draft | Berfungsi; **duplikat** tab Target; hapus tanpa konfirmasi |
| Wishlist | `/finance/wishlist` | `app/finance/wishlist/page.tsx` | Barang incaran, keputusan beli → transaksi | `C:wishlist_items`, `S:transactions` | Berfungsi |
| Karier (hub) | `/work` | `app/work/page.tsx` (1231) | Lamaran kerja: kanban/list/kalender | `S:workApplications` | Berfungsi |
| Redirect | `/work/applications` | — | ke `/work` | — | Redirect (sisa) |
| Peta karier | `/work/roadmap` | `RecordBook kind="career"` | Milestone karier ↔ goal tahunan | `C:life_records` | Berfungsi |
| Kunjungan lapangan | `/work/visits` | `RecordBook kind="site_visit"` | | `C:` | Berfungsi |
| Studi kasus | `/work/portfolio` | `RecordBook kind="case_study"` | | `C:` | Berfungsi |
| Rapat & feedback | `/work/meetings` | `RecordBook kind="meeting"` | | `C:` | Berfungsi |
| Evaluasi (hub) | `/reviews` | `app/reviews/page.tsx` | Ringkasan + AI reviewer + menu | `S:reviews`; API Gemini | Berfungsi; mengimpor `QuickNavGrid` tapi tidak memakainya |
| Tulis evaluasi | `/reviews/write` | `app/reviews/write/page.tsx` | Evaluasi harian/mingguan/bulanan/tahunan dengan metrik otomatis | `S:reviews` | Berfungsi; field `mitCompleted`, `outputs`, `selfMirror`, dll. tidak disimpan |
| Evaluasi bulanan & kuartalan | `/reviews/period` | `app/reviews/period/page.tsx` | Hentikan/Lanjutkan/Mulai per periode | `C:life_records(period_review)` | Berfungsi; **tabel berbeda** dari `/reviews/write` untuk konsep yang sama |
| Pelajaran & debrief | `/reviews/lessons` | `RecordBook kind="lesson"` | | `C:` | Berfungsi |
| Riwayat evaluasi | `/reviews/history` | `app/reviews/history/page.tsx` | Daftar evaluasi | `S:reviews` | Berfungsi; hapus tanpa konfirmasi |
| Laporan | `/reports` | `app/reports/page.tsx` | Angka lintas modul per periode | `S:` hampir semua, `C:` targets & records | Berfungsi, tapi **angka fokus & tidur selalu 0** (data tidak dimuat) dan pemasukan/pengeluaran **ikut menghitung transfer** |
| Pengaturan | `/settings` | `app/settings/page.tsx` | Status koneksi, mode tampilan, bahasa, ekspor JSON, salin diagnostik | — | **Setengah jadi**: "Mode tampilan" (auto/desktop/mobile) **tidak berefek apa pun** dan tidak disimpan; ekspor JSON **tidak lengkap**; tidak ada impor; tema tidak ada di sini |

### Fitur "tersembunyi" (ada di kode, tidak ada di menu)

- `/projects/tasks`, `/journal/write`, `/journal/entries` — tidak ada tautan sama sekali.
- `/focus` — hanya dari kartu "Fokus" di Laporan.
- `/planning/add` — hanya dari tombol di Timeline.
- `/goals/manage`, `/work/applications` — redirect sisa.
- Pemilih tanggal kerja global di Topbar — mengubah "hari ini" untuk semua modul, tidak dijelaskan di UI dan kembali ke hari ini setiap refresh.
- Efek "Serendipity" (kutipan acak 10–15% saat centang tugas/habit) masih dihitung di state, tapi komponen tampilannya sudah dihapus → kode mati.
- Data contoh otomatis (1 ide, 1 jurnal, 2 proyek, 3 habit, 6 akun) muncul di mode lokal; 6 akun bank juga **otomatis dibuat di Supabase** untuk akun baru.

---

## 1.3 Fitur yang tumpang tindih

### A. Hub bertab (desktop) vs sub-halaman (mobile) — pola paling besar

Ronde "cockpit" (Antigravity) membuat hub berisi tab lengkap. Ronde berikutnya (Claude, ROADMAP Fase 2) menyembunyikan tab itu di mobile dan menambah sub-halaman terpisah. Hasilnya **setiap fitur di bawah ini ditulis dua kali**, dengan form, validasi, kategori, dan konfirmasi hapus yang sudah mulai berbeda:

| Hub (tab desktop) | Sub-halaman (mobile) | Perbedaan nyata yang sudah muncul |
|---|---|---|
| `/finance` tab Buku kas / Kekayaan / Target | `/finance/ledger`, `/finance/wealth`, `/finance/goals` | Daftar kategori pengeluaran berbeda (hub: 11 kategori termasuk "Belanja & Kebutuhan", "Hiburan & Hobi"; sub-halaman: 10 kategori "Belanja & Hiburan", "Transfer"). Anggaran yang dibuat dengan kategori hub tidak cocok dengan transaksi dari form lain. |
| `/health` tab Nutrisi / Workout / Metrik | `/health/nutrition`, `/health/workout`, `/health/metrics` | Workout di hub = form sederhana; di sub-halaman = sesi aktif per set. |
| `/learning` tab Sesi / Kamus | `/learning/sessions`, `/learning/dictionary` | Hub minta konfirmasi sebelum hapus kata; sub-halaman langsung hapus. |
| `/habits` tab Kalender / Kelola | `/habits/calendar`, `/habits/manage` | Dua form tambah/edit habit. |
| `/projects` tab Proyek, tab Tugas | `/projects/manage`, `/projects/tasks` (yatim) | `/projects/tasks` punya field yang tidak ada di hub (dan tidak tersimpan). Kunci draft `localStorage` sama tapi default berbeda (`'Career'` vs `'Karir'`). |
| `/journal` tab Hari ini | `/journal/today` | Komponen sama (baik), tapi dibungkus dua layout. |

**Rekomendasi:** satu implementasi per fitur. Hub menjadi ringkasan + sub-navigasi; setiap fitur hidup di satu route yang sama di desktop dan mobile.
**Data:** tidak ada pemindahan data (semua menulis ke tabel yang sama), kecuali menyatukan kategori transaksi (lihat §1.4).

### B. Inbox ide vs tangkap cepat di Beranda vs catatan

| | `/capture` | Kartu "Tangkap cepat" di `/` |
|---|---|---|
| Sama | Menulis ke tabel `ideas` | |
| Beda | Ada arsip, cari, jadikan tugas/proyek | Ada tab "Ide"/"Catatan" yang **tidak dibedakan saat disimpan** (field `captureType` tidak dikirim) |

**Rekomendasi:** pertahankan `/capture` sebagai satu-satunya Inbox; tangkap cepat global lewat tombol tambah cepat. Hapus tab Ide/Catatan palsu di Beranda.
**Data:** tidak perlu dipindah.

### C. Tugas vs Agenda vs Planner vs MIT

| Konsep | Tabel | Tempat |
|---|---|---|
| Tugas | `tasks` | `/projects`, `/projects/tasks`, `/planning/month`, Beranda, Check-in pagi (MIT), target tahunan, catatan RecordBook |
| Agenda jenis "task" | `next_day_plans` (kind = `task`) | `/planning`, `/planning/add`, `/planning/timeline`, Beranda |
| Agenda jenis "event" | `next_day_plans` (kind = `event`) | idem + Google Calendar |

Agenda jenis "task" adalah tugas kedua yang tidak terhubung ke tabel tugas: tidak muncul di daftar tugas, tidak ikut laporan tugas, tidak bisa masuk proyek.
**Rekomendasi:** `next_day_plans` hanya untuk blok waktu/acara; "agenda jenis tugas" dilebur ke `tasks` (dengan jam mulai/selesai opsional).
**Data:** migrasi baris `next_day_plans` ber-`kind='task'` menjadi baris `tasks` (judul, tanggal → `due`, prioritas, catatan → deskripsi, status `done` → `done`), simpan id lama untuk jejak; baris aslinya diarsipkan, bukan dihapus.
**Pertanyaan:** apakah Anda memang memakai agenda jenis "task" secara berbeda dari tugas?

### D. Lima sistem "goal"

| Sistem | Tabel | Halaman |
|---|---|---|
| OKR (goal + key result, progres dari tugas/habit) | `goals` | `/goals` |
| Goals tahunan + target turunan (kuartal → hari) | `life_goals`, `goal_targets` | `/goals/annual`, Beranda, Laporan, Peta karier |
| Objective (lapisan di antara goal dan proyek) | `objectives` | **Tidak ada UI**; fungsi CRUD ada tapi tidak dipanggil; data tidak dimuat |
| Growth goals (SMART, per domain diri) | `growth_goals`, `growth_goal_milestones` | `/mirror/goals` |
| Target tabungan | `financial_goals` | `/finance` tab Target, `/finance/goals` |

Kategori juga berbeda-beda: `goals.category` memakai 6 area berbahasa Inggris ("Career & Work", …), `life_goals.category` memakai 8 id (`finance`, `health`, …), habit & ide memakai `LIFE_AREAS` (8 area Indonesia: "Agama", "Karir", …), proyek memakai teks bebas.
**Rekomendasi:** satu modul "Target" dengan satu entitas goal (punya kategori/area baku, periode, metrik/key result, dan target turunan). Growth goals menjadi goal berkategori "Diri" yang ditautkan ke domain Cermin. Target tabungan **dipertahankan di Keuangan** (sifatnya saldo, terhubung ke akun) tetapi tampil juga di daftar Target. `objectives` dihapus.
**Data:** `goals` + key result → goal baru; `life_goals` + `goal_targets` → goal baru + target turunan (tautan `task_id` dipertahankan); `growth_goals` + milestone → goal baru + target; pemetaan kategori lama → area baku. Tabel `objectives` dicek isinya dulu (kemungkinan kosong karena tidak ada UI).
**Pertanyaan:** goal mana yang benar-benar Anda pakai sekarang? Bolehkah OKR dan Goals tahunan digabung?

### E. Enam tempat evaluasi/refleksi

| Tempat | Tabel | Isi |
|---|---|---|
| `/reviews/write` (+ `/journal/write` yatim) | `reviews` | Evaluasi harian/mingguan/bulanan/tahunan |
| Tab "Evaluasi" di `/journal` | `reviews` | Daftar + modal evaluasi |
| `/reviews/period` | `life_records` (`period_review`) | Evaluasi bulanan & kuartalan (Hentikan/Lanjutkan/Mulai) |
| Review malam di Beranda | `daily_plans.daily_review` | Nilai hari + catatan (**hilang saat refresh**) |
| Jurnal harian | `journals` | Refleksi, kemenangan, syukur |
| Snapshot Cermin | `self_assessment_*` | Penilaian diri mingguan/bulanan |

**Rekomendasi:** "Jurnal" = harian (jurnal + review malam digabung: satu entri per hari). "Evaluasi" = periodik (mingguan, bulanan, kuartalan, tahunan) dalam **satu** tabel/format; Cermin tetap terpisah karena fungsinya penilaian kompetensi, tetapi diakses dari Evaluasi.
**Data:** `daily_plans.daily_review` → entri jurnal hari itu; `life_records(period_review)` → format evaluasi periodik baru; `reviews` periode `daily` → digabung ke jurnal hari itu (bila ada konflik, keduanya disimpan sebagai bagian terpisah).

### F. Laporan vs ringkasan Evaluasi vs Beranda vs metrik tiap hub

`/reports`, kartu di `/reviews`, metrik otomatis di `/reviews/write`, Beranda, dan 4 MetricCard di hampir setiap hub menghitung angka serupa dengan rumus berbeda (mis. `/reviews/write` pakai "N hari terakhir", `/reports` pakai periode kalender).
**Rekomendasi:** satu fungsi ringkasan (`periodSummary`) dipakai di semua tempat; Laporan menjadi bagian dari Evaluasi.

### G. Berat badan di dua tempat

`/health/metrics` (log berat) dan `/health/body` (RecordBook, menyalin berat ke log berat). **Rekomendasi:** satu halaman "Tubuh" berisi berat + lingkar + foto. **Data:** tidak perlu dipindah (sudah tersalin), hanya hilangkan duplikat input.

### H. Anggaran di dua tempat

`/finance/ledger` (form anggaran mingguan/bulanan/tahunan) dan `/finance/budget` (bulanan per kategori). **Rekomendasi:** satu halaman Anggaran.

### I. Prinsip "harian" di tiga tempat

Kartu "Kompas harian" (prinsip acak) di Beranda, tab Kepatuhan di `/rules`, dan kepatuhan prinsip di Review malam. Selain itu tab "Etos" berisi kredo bawaan. **Rekomendasi:** kepatuhan prinsip hanya di satu tempat (Review malam/Jurnal), daftar prinsip di `/rules`.

### J. Trait (Cermin) vs penilaian diri

Tab "Trait" di `/mirror` (localStorage, 7 area bebas) dan wizard penilaian diri (Supabase, 7 domain baku yang namanya sama). **Rekomendasi:** gabung ke penilaian diri. **Data:** baca `localStorage.personal_traits_evaluation` di browser Anda, simpan sebagai snapshot penilaian diri (perlu persetujuan karena hanya ada di perangkat tempat Anda mengisinya).

### K. Pengaturan bahasa & tema di tiga tempat

Bahasa: Topbar, menu mobile, Pengaturan. Tema: Topbar dan menu mobile (tidak ada di Pengaturan). **Rekomendasi:** semua preferensi di Pengaturan; Topbar hanya pintasan tema (opsional).

### L. Empat pintu tambah transaksi

Tombol "+" global, tambah cepat inline di `/finance`, modal di `/finance`, halaman `/finance/record` (+ wishlist "sudah dibeli"). Tiga daftar kategori berbeda, hanya `/finance/record` dan "+" yang bisa transfer. **Rekomendasi:** satu form (sheet) dipanggil dari semua pintu.

---

## 1.4 Audit data & database

### Lapisan penyimpanan dan sumber kebenaran

| Lapisan | Dipakai untuk | Sumber kebenaran? |
|---|---|---|
| Supabase lewat `useLifeOSState` | 39 entitas inti | Ya, **saat login**. Tidak ada cache lokal: semua dimuat ulang setiap buka app. Penulisan optimistis: state diubah dulu, lalu DB; **bila DB gagal, state tetap berubah** (hanya muncul `alert`), sehingga data tampak tersimpan padahal hilang saat refresh. |
| Supabase/localStorage lewat `useCollection` | `life_goals`, `goal_targets`, `wishlist_items`, `life_records` | Supabase saat login; localStorage (`lifeos_<tabel>`) di mode lokal. Error penulisan hanya disimpan di variabel `error` yang sebagian besar halaman tidak tampilkan. |
| localStorage langsung | Trait Cermin, workout aktif, ID event Google yang diabaikan, kamus cadangan, tema, bahasa, bulan kalender habit, mode flip kamus, token Google | Ya, dan **hanya di perangkat itu**. |
| `useLocalStorageState` | ±40 draft form (`draft_*`) | Bukan data, tapi beberapa kunci dipakai dua halaman dengan default berbeda. |
| Mode lokal (tanpa Supabase) | Semua entitas `useLifeOSState` | **Tidak disimpan sama sekali** — data hilang setiap refresh. Ini hanya relevan bila Supabase tidak dikonfigurasi. |

### Masalah data — kritis (data hilang atau tidak pernah terbaca)

| # | Masalah | Dampak | Bukti |
|---|---|---|---|
| D1 | Tabel `daily_plans`, `focus_sessions`, `sleep_logs`, `rule_compliance_logs`, `objectives` **ditulis tapi tidak pernah dimuat** saat app dibuka | Check-in pagi, MIT, status hari, review malam, sesi fokus, kepatuhan prinsip hilang dari UI setelah refresh (tetap ada di DB). Laporan: fokus & tidur selalu 0. | `loadData()` di `useLifeOSState.tsx:888–1325` tidak memuat kelima tabel itu. |
| D2 | Kolom tugas `description`, `estimated_minutes`, `definition_of_done`, `expected_output`, `actual_output`, `energy_requirement`, `context`, `work_category`, `objective_id` **tidak pernah dikirim ke DB** dan tidak dibaca | Isian di `/projects/tasks` hilang setelah refresh. | `addTask` dan `updateTask` hanya mengirim 7 kolom (`useLifeOSState.tsx:1693–1706`, `1843–1851`). |
| D3 | Mengedit teks prinsip tidak tersimpan | Teks kembali ke versi lama setelah refresh. | `rules/page.tsx:169–175` memanggil `reorderSelfRules`, yang hanya mengirim `order_index` dan `section`. |
| D4 | Kolom habit `goal_id`, `is_core`; review `mit_completed`, `outputs`, `remaining_tasks`, `distraction`, `tomorrow_mit`, `self_mirror`; ide `capture_type`; prinsip `title`, `category`, `rule_type`, `severity`, `is_active`, dll. (migration 020) tidak dikirim/dibaca | Field ada di tipe & DB, tapi tidak pernah terisi. Progres goal dari habit tertaut tidak pernah jalan karena `goalId` habit selalu kosong setelah refresh. | |
| D5 | Transfer antar akun disimpan sebagai **dua transaksi biasa** (pengeluaran + pemasukan, kategori "Transfer") tanpa id penghubung | Total pemasukan & pengeluaran di Keuangan, Laporan, Anggaran **menggelembung**; menghapus satu sisi meninggalkan sisi lain. | `finance/record/page.tsx:73–110`; tidak ada pengecualian kategori Transfer di `periodSummary.ts` maupun ringkasan Keuangan. |
| D6 | Transaksi merujuk akun lewat **nama** (teks), bukan id | Akun yang dihapus meninggalkan transaksi "yatim" yang tetap muncul sebagai akun bayangan di saldo. (Rename akun tidak tersedia di UI, jadi belum memicu masalah.) | `transactions.account TEXT`, `balances.ts` mencocokkan `name`. |
| D7 | Menghapus habit langsung menghapus semua log (cascade) **tanpa konfirmasi**; menghapus proyek, transaksi, utang, target tabungan, sesi, makan, workout, berat, evaluasi juga tanpa konfirmasi; **tidak ada undo** di mana pun | Risiko kehilangan data karena salah tekan, terutama di HP. | ±40 tombol hapus tanpa `confirm` (lihat §1.6). |
| D8 | Penulisan optimistis tanpa rollback (lihat tabel atas) | Data tampak tersimpan padahal gagal. | `checkError` hanya `alert`. |
| D9 | Ekspor JSON di Pengaturan **tidak lengkap** | Tidak berisi `life_goals`, `goal_targets`, `wishlist_items`, `life_records` (buku catatan, cek harian, profil/visi), trait Cermin; berisi data UI (tanggal terpilih, displayMode). Tidak ada impor. Artinya saat ini **tidak ada backup yang bisa dipulihkan**. | `settings/page.tsx:22–30` hanya mengekspor `state`. |

### Masalah konsistensi skema

| Masalah | Contoh |
|---|---|
| Penamaan field campur | DB snake_case; state camelCase, **kecuali** `SelfRule.rule_text` dan `Journal.gratitude_1..3` (snake_case di state). `Journal.next` ↔ kolom `next_action`. |
| Tidak ada `updated_at` yang konsisten | Banyak tabel punya `updated_at` tapi app tidak pernah mengisinya (kecuali objectives/daily_plans/sleep_logs). `useCollection` tidak mengirim `updated_at`. |
| `created_at` tidak konsisten | Sebagian insert mengirim `created_at` dari klien, sebagian membiarkan default DB. |
| Format tanggal | Kolom `DATE` (YYYY-MM-DD) vs `TIMESTAMPTZ` (`completed_at`, `started_at`); `goals.target_date` di-default `new Date().toISOString()` (timestamp penuh) bila kosong. `processedGoals` memakai `toISOString().slice(0,10)` (UTC) → di WIB sebelum jam 07.00 hari dihitung mundur satu. Ada 15 pemakaian pola ini di 8 file. |
| Status & prioritas ganda | Tugas: 10 status di tipe/DB (`todo`, `doing`, `done`, `inbox`, `planned`, `today`, `in_progress`, `blocked`, `completed`, `cancelled`), UI hanya memakai 3; kode memeriksa `done` **dan** `completed`. Prioritas: `Low/Medium/High` **dan** `P1/P2/P3`. |
| Kategori/area tidak baku | 5 taksonomi area berbeda (lihat §1.3 D); kategori transaksi 3 versi; habit contoh memakai area "Mind/Learning/Health" yang tidak ada di daftar. |
| Relasi tanpa foreign key | `goal_targets.task_id` bertipe TEXT tanpa FK; `transactions.account` teks; `goals.key_results` JSONB tanpa id stabil. |
| Validasi | Hanya CHECK constraint di DB; di klien hampir tidak ada validasi selain `required`/`trim()`. Nominal uang di-parse dengan `replace(/\D/g,'')` di beberapa form dan `parseFloat` di lainnya. |
| Versioning skema | Tidak ada `schemaVersion` di data maupun tabel; migration dijalankan manual di SQL Editor tanpa catatan migration mana yang sudah jalan. Dua file migration bernomor ganda pernah diperbaiki (`003`→`022`), komentar di `022_goals_hierarchy.sql` masih tertulis "Migration 003". |
| Tipe TypeScript DB | `src/lib/supabase/types.ts` hanya memuat 25 tabel lama; tabel 011+ tidak ada, sehingga `supabase` di-cast `as any` (142 pemakaian `any` di kode). |
| ID | UUID v4 dari `crypto.randomUUID` (aman). Akun contoh di mode lokal memakai id statis (`acc-tunai`). |
| Data contoh tertulis ke DB | Untuk akun baru, 6 akun keuangan otomatis dibuat di Supabase. |
| Kebijakan RLS | Tabel anak (`self_assessment_domains`, `growth_goal_milestones`, `workout_*`) dicek lewat relasi; app memuat `feedback_responses`, `self_assessment_domains`, `growth_goal_milestones` **tanpa filter user** dan mengandalkan RLS. Aman selama RLS aktif. |
| Pesan error menyarankan mematikan RLS | `useLifeOSState.tsx:875–880` menampilkan saran `ALTER TABLE users DISABLE ROW LEVEL SECURITY;` — bertentangan dengan migration 023. Pesan lain menuliskan domain Supabase produksi secara hardcode. |

### Skema aktual per entitas (ringkas)

Bentuk di state app (camelCase) → tabel Supabase. Field bertanda ✗ ada di tipe/DB tapi tidak pernah tersimpan atau termuat.

- **Idea** → `ideas`: id, title, area, priority, notes, status(`active|archived`), createdAt; ✗ captureType.
- **Journal** → `journals` (unik per user+tanggal): id, date, mood 1–5, energy 1–5, gratitude_1..3, win, reflection, next(`next_action`), createdAt. Energi & stres tambahan disimpan di `life_records(kind=daily).data`.
- **Plan** → `next_day_plans`: id, date, title, kind(`task|event`), startTime, endTime, priority, area, notes, status(`scheduled|done`), googleEventId, createdAt.
- **Project** → `projects`: id, name, area(teks bebas), status(`active|paused|done`), goalId, createdAt; ✗ objectiveId.
- **Task** → `tasks`: id, projectId(''=Inbox), goalId, title, due, priority, status, completedAt, googleEventId, createdAt; ✗ 9 field (D2).
- **Goal (OKR)** → `goals`: id, title, category, currentValue, targetValue, unit, targetDate, progress 0–100, keyResults[{id,title,targetValue,currentValue,unit}] (JSONB), createdAt.
- **LifeGoal** → `life_goals`: id, category(8), title, notes, priorityYear, why, successMetric, status(`idea|active|achieved|dropped`), createdAt, updatedAt.
- **GoalTarget** → `goal_targets`: id, lifeGoalId, periodType(`quarter|month|week|day`), periodStart, title, done, taskId.
- **Objective** → `objectives`: tidak dimuat, tidak ada UI.
- **Habit** → `habits`: id, name, area, frequency(`daily|weekly`), targetPerWeek 1–7, createdAt; ✗ goalId, isCore.
- **HabitLog** → `habit_logs` (unik per user+habit+tanggal): id, habitId, date.
- **LearningSession** → `learning_sessions`: id, date, topic, resource, link, status, minutes, notes, notesCues/Notes/Summary (Cornell).
- **LearningSubject / LearningModule** → `learning_subjects`, `learning_modules` (HTML dari Quill, orderIndex, isCompleted).
- **LearningSchedule** → `learning_schedules`: satu baris, kolom mon..sun.
- **DictionaryEntry** → `dictionary` (+ cadangan localStorage bila tabel gagal): indonesian, translation, language.
- **HealthProfile** → `health_profiles` (unik per user): height, age, activityLevel, gender, goal, mealGoalCalories.
- **WeightLog** → `weight_logs`; **Meal** → `meals` (makro, porsi, imageUrl); **Workout** → `workouts` + `workout_exercises` + `workout_sets` (weight, reps, setType N/W/D/F).
- **WorkApplication** → `work_applications`.
- **Review** → `reviews`: id, date, period(`daily|weekly|monthly|yearly`), score, wins, lessons, challenges, focus, evaluationNotes, aiSummary; ✗ 6 field (D4).
- **Transaction** → `transactions`: id, date, title, amount, type(`income|expense`), category(teks), account(**nama**), notes, isRecurring, recurringInterval (tidak ada logika berulang yang memakainya).
- **FinancialAccount** → `financial_accounts`: id, name, openingBalance, openingDate, openingRecordedAt.
- **FinancialGoal / Budget / Debt / Asset** → tabel masing-masing.
- **SelfRule** → `self_rules`: id, rule_text, section, orderIndex; ✗ 12 field migration 020.
- **RuleComplianceLog / DailyPlan / FocusSession / SleepLog** → ditulis, tidak dimuat (D1). `SleepLog` bahkan tidak punya UI penulis (`saveSleepLog` tidak dipanggil).
- **Mirror**: `self_assessment_snapshots` + `self_assessment_domains`, `feedback_requests` + `feedback_responses` + `feedback_response_domains`, `growth_goals` + `growth_goal_milestones`; trait di localStorage.
- **LifeRecord** → `life_records`: id, kind(12 jenis: decision, lesson, body, career, site_visit, case_study, meeting, period_review, daily, profile, milestone, reading), date, title, data(JSONB; bentuk per jenis didefinisikan di `lib/recordKinds.ts`), createdAt, updatedAt(tidak diisi app).
- **WishItem** → `wishlist_items`.

---

## 1.5 Kode & file yang tidak terpakai

Diverifikasi dengan `npx knip` lalu `grep` manual (nama file/ekspor dicari di seluruh `src`).

### File kode mati — aman dihapus

| Path | Bukti |
|---|---|
| `src/components/daily-command/ActiveDay.tsx` | Tidak diimpor di mana pun (knip + grep). |
| `src/components/ui/ProgressRing.tsx` | Tidak diimpor. |
| `src/components/ui/card.tsx`, `input.tsx`, `table.tsx`, `tabs.tsx`, `separator.tsx`, `dropdown-menu.tsx` | Komponen shadcn yang tidak diimpor. (`STYLE_GUIDE.md` masih menyebut `table.tsx`.) |
| `src/providers/ConfettiProvider.tsx`, `FloatingTextProvider.tsx` | Sisa gamifikasi, tidak diimpor. |
| `src/backend.js` | Versi vanilla JS lama; tidak diimpor. |
| `src/components/ui/QuickNavGrid.tsx` | Hanya diimpor di `/reviews` tapi tidak dirender. |
| `app.js`, `index.html`, `styles.css`, `desktop.ini` (root) | Berisi komentar "legacy vanilla JS version"; `desktop.ini` file sistem Windows. |
| `update_state.js`, `update_state.py` | Skrip sekali pakai. |
| `lifeos-next/` | Scaffold `create-next-app` lama dengan `package.json`, lockfile, `.eslintrc.json`, dan `src` sendiri. Bahkan ikut di-typecheck oleh `tsconfig` root (`**/*.tsx`). |
| `scratch/cleanup.js`, `extract_icons.js`, `find_icons.js`, `find_missing_icons.js`, `parse_doc.js` | Ter-commit meski `scratch/` ada di `.gitignore`. (File lain di `scratch/` lokal saja, termasuk `schema_dump.json` dan `git_log.txt`.) |
| `.server.err.log`, `.server.out.log` | File log kosong ter-commit (padahal di-ignore). |
| `tsconfig.tsbuildinfo` | Artefak build ter-commit (padahal di-ignore); selalu muncul sebagai "modified". |

### Fitur/kode mati di dalam file yang dipakai

| Lokasi | Isi | Aman dihapus? |
|---|---|---|
| `useLifeOSState.tsx` | `serendipityEvent`, `clearSerendipity`, kutipan acak di `updateTaskStatus` & `toggleHabit` | Ya |
| `useLifeOSState.tsx` | `displayMode`/`setDisplayMode`, `reviewPeriod`/`setReviewPeriod` (tidak tersimpan) | Ya, setelah tombol di Pengaturan dihapus |
| `useLifeOSState.tsx` | Fungsi tidak dipanggil: `updateGoalProgress`, `updateFinancialAccount`, `updateSelfRuleSection`, `reorderLearningModules`, `addObjective`, `updateObjective`, `deleteObjective`, `saveSleepLog` | Ya (objectives & sleep menunggu keputusan §1.3) |
| `lib/constants.ts` | `STORAGE_KEY`, `TASK_STATUSES`, `PROJECT_STATUSES`, `MOOD_EMOJIS`, `WORK_STATUS_IDS`, alias camelCase ganda (`workoutPrograms`, dll.), `HABIT_AREAS` (alias `LIFE_AREAS`) | Ya |
| `lib/utils.ts` | `normalizePlanEnd`, `monthLabelIndexes`, `dateInMonthYear`, `priorityWeight` (Beranda punya salinan lokal) | Ya |
| `lib/animations.tsx` | `fadeIn`, `scaleIn`, `slideUp` | Ya |
| `lib/period.ts` | `isoWeek`, `quarterOf` tidak diekspor-pakai | Periksa saat refactor |
| `lib/google-calendar.ts` | `signOutGoogle` (tidak ada tombol putus Google) | Tergantung keputusan Google Calendar |
| `lib/i18n/*.ts` | ±298 dari 453 kunci tidak dipakai lewat `t()` | Ya, setelah keputusan bahasa (Pertanyaan 1) |
| `tailwind.config.ts` | Alias warna `duo`, `life`, `brand`, `moss/brick/ochre` (0 pemakaian kecuali `life-*` 6×, `ink` 12×), alias keluarga warna lama | Ya, setelah token baru |
| `globals.css` | `.duo-badge*`, `.duo-progress-*`, `.btn-danger`, `.has-deadline`, `.status`, `.micro-copy` (perlu cek per kelas) | Ya, setelah komponen baru |
| `app/goals/page.tsx` | Visi/misi lama dari localStorage sebagai cadangan | Setelah migrasi ke profil dipastikan |

### Dependency

| Paket | Status | Bukti |
|---|---|---|
| `@radix-ui/react-dropdown-menu`, `@radix-ui/react-separator`, `@radix-ui/react-tabs` | Tidak dipakai (hanya di file shadcn mati) | knip |
| `lucide-react` | Hanya di `dialog.tsx` dan `dropdown-menu.tsx` | Bisa dihapus bila ikon disatukan ke `Icon` |
| `react-quill` | Dipakai 1 halaman; tidak dirawat, API React deprecated | Pertimbangkan ganti (tidak wajib) |
| `eslint`, `eslint-config-next` | Terpasang tapi tidak dikonfigurasi di root | Bukan dihapus, **dikonfigurasi** |
| `postcss-load-config` | Hanya tipe di komentar `postcss.config.mjs` | Abaikan |

### Sisa konfigurasi AI/tool

| Item | Status |
|---|---|
| `.claude/skills/` (28 skill, 7,4 MB, ter-commit) + `skills-lock.json` | Perkakas pengembangan, bukan bagian app. Tidak bertentangan dengan kode, tapi memperbesar repo. **Pertanyaan** apakah tetap disimpan. |
| `.claude/launch.json` | Konfigurasi dev server untuk Claude; tidak berbahaya. |
| `components.json` | Konfigurasi shadcn CLI; tidak dibutuhkan bila shadcn tidak dipakai lagi. |
| `docs/STYLE_GUIDE.md` | Panduan gaya dari ronde sebelumnya; sebagian tidak diikuti (mis. menyuruh pakai `SegmentedTabs` dan `table.tsx`). Akan diganti design system baru. |
| `docs/ROADMAP.md` | Status pemetaan jurnal kertas → app; tetap berguna sebagai referensi fitur. |
| `PR_DESCRIPTION.md` (root, belum ter-commit) | Deskripsi PR lama. |
| `.vscode/settings.json` | Ada perubahan lokal yang belum di-commit (bukan dari audit ini). |
| `CLAUDE.md` / `AGENTS.md` / `GEMINI.md` / `.cursorrules` di root | **Tidak ada.** Folder `.agents/skills` (Antigravity) sudah pernah dihapus. |
| Variabel env | Semua 5 variabel di `.env.local` dipakai. Pesan error menuliskan domain Supabase produksi secara hardcode. |
| `console.log` | 5; `console.error/warn` 49 (sebagian wajar). |
| Komentar-mati massal / TODO | Tidak ditemukan TODO/FIXME. Ada 7 `eslint-disable`. |

---

## 1.6 Audit UI/UX per halaman

### Masalah lintas halaman (berlaku hampir di semua halaman)

1. **Navigasi & arsitektur informasi**
   - 16 item menu utama + ±45 sub-halaman. Di mobile hanya 4 di bar (Beranda, Planning, Projects, Keuangan); **Habit dan Jurnal — dua aksi harian paling sering — butuh 2 tap lewat "Menu"**.
   - Di mobile, isi tab hub disembunyikan dan diganti daftar sub-halaman; di desktop sebaliknya. Pengguna yang pindah perangkat menemukan fitur di tempat berbeda.
   - Breadcrumb desktop hanya dua tingkat ("Life OS › Modul"), tidak menampilkan sub-halaman. Judul app bar mobile menampilkan nama modul, bukan nama sub-halaman.
   - Sub-halaman punya tombol kembali; hub tidak (benar), tetapi halaman detail jalur belajar memakai tombol "Kembali" teks biasa dan tidak ada header standar.
   - Tanggal kerja global (Topbar) mengubah semua modul tanpa penanda jelas bahwa Anda sedang tidak melihat "hari ini".
2. **Header halaman**: 10 halaman pakai `PageHeader`, ±40 menulis markup sendiri. Posisi aksi utama berpindah-pindah (kanan atas, di bawah judul, di dalam kartu, tombol "+" melayang). Judul bercampur bahasa: "Quick Capture & Idea Inbox", "Goals & Strategic OKRs", "Knowledge & Learning", "Career & Job Pipeline", "Self-Awareness Mirror", "Personal Rules & Daily Compass", "Kesehatan & Vitalitas (Health)", "Perencanaan & Timeline (Planning)", "Kelola Tugas (Tasks)", "Body Metrics", "Growth Goals".
3. **Sub-navigasi**: empat pola — tab segmen mentah, `SegmentedTabs`, kartu `SubpageLinks`, tombol sekunder di header (mis. "Anggaran", "Wishlist" di Keuangan hanya tampil di desktop). Tab aktif tidak diingat (kembali ke tab pertama setiap buka).
4. **Tombol**: 9 nama varian untuk 6 gaya; 288 `<button>` mentah dengan ukuran/kelas sendiri; label campur ("Edit Task", "Move to Doing", "Complete Task" di `/projects/tasks`); tombol hapus kadang ikon saja tanpa warna bahaya, kadang teks merah.
5. **Form & input**: tidak ada komponen Input/Select/Textarea/DatePicker — 278 input memakai kelas `glass-input` dengan label, placeholder dan ukuran berbeda. Tanggal default kadang hari ini, kadang tanggal kerja, kadang kosong. Nominal uang: `MoneyInput` di Keuangan, input angka biasa di tempat lain (target tabungan di hub). Pesan error validasi hampir tidak ada (hanya `required` bawaan browser). Draft form disimpan di localStorage tanpa tanda, sehingga form bisa terbuka berisi isian lama.
6. **State kosong/loading/error/sukses**: `EmptyState` dipakai di banyak tempat tapi tidak semua (RecordBook, Laporan, Pengaturan); loading hanya skeleton global saat awal; error DB tampil sebagai `alert()` bawaan browser; **tidak ada toast/feedback sukses** kecuali teks "Tersimpan" di beberapa form.
7. **Konfirmasi & undo**: 22 `confirm()` bawaan browser, ±40 aksi hapus tanpa konfirmasi, 0 undo. Daftar lengkap: hapus anggaran, target tabungan, transaksi (Buku kas), utang, item wishlist, target tahunan, habit (×2), log berat (×2), makan (×2), workout (×2), latihan & set aktif, kata kamus (sub-halaman), sesi belajar, tugas di planner bulanan, agenda (×2), proyek (×2), tugas (×3), evaluasi, trait.
8. **Mobile**: lihat hasil ukur otomatis di bawah. Tambahan dari kode: modal `dialog.tsx` bukan bottom sheet (berbeda dari `Modal`); tombol "+" melayang bisa menutupi baris terakhir daftar; beberapa aksi hanya muncul saat hover (`md:opacity-0 md:group-hover:opacity-100`) sehingga tidak terlihat di layar sentuh besar/tablet.
9. **Aksesibilitas**: ada fokus ring global dan `aria-label` di banyak input (hasil ronde sebelumnya). Masalah: tab dibuat dengan `role="tab"` tanpa `role="tabpanel"`/`aria-controls` dan tanpa navigasi panah; `alert()`/`confirm()` tidak bisa diatur gayanya; hasil axe di bawah.
10. **Konsistensi visual**: ±950 kelas warna mentah (amber, emerald, teal, indigo, rose, …) yang di-alias ke 4 warna, sehingga "indigo" dan "blue" sebenarnya biru yang sama — penamaan menyesatkan. 14 ukuran teks arbitrer (`text-[13px]`, `text-[34px]`, …). Radius kartu campur `rounded-xl`/`rounded-lg`/`rounded-2xl`/`rounded-full` (tombol pil, sidebar pil). Tema terang adalah default; tema gelap tidak dicegah berkedip (tidak ada skrip awal), jadi halaman sempat tampil terang sebelum berubah gelap.
11. **Mikrocopy**: label menu berbahasa Inggris di mode Indonesia (Dashboard, Capture, Journal, Planning, Projects, Goals, Habits, Learning, Health, Work, Self Rules, Reviews, Settings — 122 kunci terjemahan "id" identik dengan "en"); satu konsep banyak nama ("Review" / "Evaluasi" / "Refleksi"; "Goal" / "Target" / "Sasaran" / "OKR"; "Rules" / "Prinsip" / "Kompas"; "Capture" / "Tangkap" / "Inbox" / "Ide"); sapaan "Anda" vs tanpa sapaan; tanda kurung terjemahan di judul.

### Hasil ukur otomatis per halaman

**Cara baca:** overflow-x = lebar konten melebihi layar (px, angka tebal = halaman bisa digeser ke samping). Target <44px = jumlah elemen yang bisa disentuh tetapi lebih kecil dari 44 px / total elemen. axe hanya menampilkan pelanggaran tingkat serius & kritis. `/goals/manage` dan `/work/applications` mengukur halaman tujuan redirect. Error console di `/f/...` berasal dari mode lokal (Supabase sengaja dimatikan), bukan bug.

| Halaman | Overflow-x 375/768/1280 px | Target <44px (375) | Teks <12px (375) | axe serius/kritis — terang 1280 | axe — gelap 1280 | Console |
|---|---|---|---|---|---|---|
| `/` | 0 / 0 / 0 | 12/42 | 0 | color-contrast(1), select-name(2) | select-name(2) | — |
| `/capture` | **114** / 0 / 0 | 3/20 | 2 | color-contrast(1), select-name(3) | select-name(3) | — |
| `/planning` | 0 / **336** / 0 | 2/21 | 0 | label(3) | label(3) | — |
| `/planning/add` | 0 / 0 / 0 | 1/18 | 0 | — | — | — |
| `/planning/month` | 0 / 0 / 0 | 36/49 | 0 | — | — | — |
| `/planning/timeline` | 0 / **90** / 0 | 1/14 | 0 | button-name(2), label(1) | button-name(2), label(1) | — |
| `/projects` | 0 / **33** / 0 | 3/17 | 0 | select-name(2) | select-name(2) | — |
| `/projects/manage` | 0 / 0 / 0 | 3/15 | 0 | select-name(2) | select-name(2) | — |
| `/projects/tasks` | 0 / 0 / 0 | 1/11 | 0 | — | — | — |
| `/projects/milestones` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/focus` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/goals` | 0 / 0 / 0 | 1/20 | 2 | select-name(2) | select-name(2) | — |
| `/goals/annual` | 0 / **152** / 0 | 1/26 | 1 | — | — | — |
| `/goals/manage` | 0 / 0 / 0 | 1/20 | 2 | select-name(2) | select-name(2) | — |
| `/habits` | 0 / **433** / 0 | 22/46 | 0 | aria-required-children(1) | aria-required-children(1) | — |
| `/habits/calendar` | 0 / 0 / 0 | 3/43 | 0 | color-contrast(53), select-name(2) | select-name(2) | — |
| `/habits/analytics` | 0 / **146** / 0 | 1/14 | 0 | color-contrast(3) | — | — |
| `/habits/manage` | 0 / 0 / 0 | 1/15 | 0 | — | — | — |
| `/health` | 0 / **113** / 0 | 9/22 | 0 | color-contrast(1), select-name(1) | select-name(1) | — |
| `/health/nutrition` | 0 / 0 / 0 | 4/21 | 0 | button-name(2), label(4), select-name(1) | button-name(2), label(4), select-name(1) | — |
| `/health/workout` | **22** / 0 / 0 | 3/19 | 0 | select-name(2) | select-name(2) | — |
| `/health/metrics` | 0 / 0 / 0 | 4/18 | 0 | select-name(3) | select-name(3) | — |
| `/health/body` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/journal` | 0 / 0 / 0 | 1/12 | 4 | color-contrast(4) | color-contrast(3) | — |
| `/journal/today` | 0 / 0 / 0 | 1/28 | 0 | color-contrast(4) | color-contrast(3) | — |
| `/journal/write` | 0 / 0 / 0 | 6/23 | 0 | color-contrast(1) | color-contrast(1) | — |
| `/journal/entries` | 0 / 0 / 0 | 1/8 | 0 | — | — | — |
| `/learning` | 0 / 0 / 0 | 1/14 | 0 | — | — | — |
| `/learning/sessions` | 0 / 0 / 0 | 2/17 | 0 | scrollable-region-focusable(1) | scrollable-region-focusable(1) | — |
| `/learning/schedule` | 0 / 0 / 0 | 1/15 | 0 | — | — | — |
| `/learning/dictionary` | 0 / 0 / 0 | 3/16 | 0 | — | — | — |
| `/learning/reading` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/rules` | 0 / **32** / 0 | 1/14 | 2 | — | — | — |
| `/rules/decisions` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/mirror` | **34** / 0 / 0 | 1/24 | 0 | — | — | — |
| `/mirror/new` | 0 / 0 / 0 | 2/11 | 0 | color-contrast(7), select-name(1) | select-name(1) | — |
| `/mirror/goals` | 0 / 0 / 0 | 1/9 | 0 | — | color-contrast(1) | — |
| `/mirror/feedback` | 0 / 0 / 0 | 1/9 | 0 | — | — | — |
| `/finance` | 0 / **146** / 0 | 2/20 | 0 | color-contrast(1), definition-list(1), select-name(4) | color-contrast(1), definition-list(1), select-name(4) | — |
| `/finance/record` | 0 / 0 / 0 | 3/19 | 0 | color-contrast(2), select-name(2) | color-contrast(1), select-name(2) | — |
| `/finance/ledger` | 0 / **44** / 0 | 4/20 | 0 | select-name(1) | select-name(1) | — |
| `/finance/budget` | 0 / 0 / 0 | 2/13 | 0 | — | — | — |
| `/finance/wealth` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/finance/goals` | 0 / 0 / 0 | 1/9 | 0 | — | — | — |
| `/finance/wishlist` | 0 / 0 / 0 | 1/14 | 1 | — | — | — |
| `/work` | **74** / 0 / 0 | 1/18 | 0 | select-name(1) | select-name(1) | — |
| `/work/applications` | **74** / 0 / 0 | 1/18 | 0 | select-name(1) | select-name(1) | — |
| `/work/roadmap` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/work/visits` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/work/portfolio` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/work/meetings` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/reviews` | 0 / 0 / 0 | 2/13 | 0 | select-name(1) | select-name(1) | — |
| `/reviews/write` | 0 / 0 / 0 | 2/20 | 0 | label(1) | label(1) | — |
| `/reviews/history` | 0 / 0 / 0 | 1/13 | 0 | aria-required-children(1) | aria-required-children(1) | — |
| `/reviews/period` | 0 / 0 / 0 | 12/30 | 0 | — | — | — |
| `/reviews/lessons` | 0 / 0 / 0 | 1/10 | 0 | — | — | — |
| `/reports` | 0 / **208** / 0 | 1/31 | 12 | — | — | — |
| `/settings` | 0 / 0 / 0 | 1/15 | 0 | color-contrast(4) | — | — |
| `/f/contoh-token` | 0 / 0 / 0 | 0/0 | 0 | — | — | 6: aset 404 |

Total node pelanggaran axe (semua tingkat, mobile + desktop terang + gelap): `color-contrast` 192, `select-name` 96, `label` 27, `button-name` 12, `aria-required-children` 6, `scrollable-region-focusable` 4, `definition-list` 2

**Kesimpulan hasil ukur**

- **Lebar 768 px (tablet) paling bermasalah**: 12 halaman overflow horizontal (sampai 433 px di `/habits`, 336 px di `/planning`, 208 px di `/reports`). Penyebabnya sidebar 248 px mulai tampil di 768 px sehingga konten hanya punya ±520 px, sementara grid/tabel diatur untuk lebar desktop.
- Di 375 px: overflow di `/capture` (114), `/work` (74), `/mirror` (34), `/health/workout` (22).
- Target sentuh kecil terbanyak: `/planning/month` (36 dari 49), `/habits` (22), `/` dan `/reviews/period` (12), `/health` (9). Minimal 1 di setiap halaman (tombol tanggal/ikon di app bar).
- Kontras warna gagal di 192 node, terutama tema **terang** (`/habits/calendar` 53 node, `/mirror/new` 7, `/journal` 4, `/settings` 4). Tema gelap lebih baik tetapi tetap gagal di `/journal`, `/finance`, `/mirror/goals`, `/finance/record`.
- 96 `<select>` tanpa label yang terbaca pembaca layar, 27 input tanpa label, 12 tombol ikon tanpa nama (`/planning/timeline`, `/health/nutrition`).
- Tidak ada error/warning React di console pada data contoh (hydration bahasa hanya muncul bila bahasa diset Inggris).


### Catatan per halaman

| Halaman | Temuan utama |
|---|---|
| Beranda `/` | Terlalu padat: 11 blok (metrik, alert, target tahunan, tugas+filter+tambah, habit, agenda, air & sholat, tangkap cepat, kesehatan, prinsip, jurnal). Banyak blok menduplikasi fitur penuh (tambah tugas, tangkap ide) alih-alih ringkasan yang bisa diklik. Tombol "Mulai Hari Ini" membuka check-in yang hasilnya hilang saat refresh. Tab "Ide/Catatan" palsu. |
| `/capture` | Judul Inggris. Dua form tambah (input cepat + modal). Tab Inbox/Arsip mentah. Hapus pakai `confirm()`. |
| `/planning` | Judul campur "(Planning)". Tombol "Planner Bulanan" di header, Timeline lewat tautan lain, tambah lewat modal; `/planning/add` duplikat modal. Filter Semua/Tugas/Acara. |
| `/planning/month` | Memakai `PageHeader` (konsisten), tapi hapus tugas tanpa konfirmasi. |
| `/planning/timeline` | `alert()` untuk status Google. |
| `/projects` | Tab utama (Tugas/Proyek) disembunyikan di mobile; di mobile hanya ada menu ke "Daftar Proyek" & "Milestone", jadi **daftar tugas tidak bisa dibuka di mobile selain dari Beranda**. Tab kanban/list mentah. |
| `/projects/tasks` | Yatim; label Inggris; field tidak tersimpan. |
| `/focus` | Satu-satunya halaman timer; tidak bisa ditemukan dari menu. |
| `/goals` | Tiga tab (OKR / Kompas & Visi Misi / Arsip); tombol "Edit Kompas Hidup" di header. Goals tahunan terpisah di `/goals/annual` (pola `PageHeader` + `SegmentedTabs`, beda dengan hub). |
| `/habits` | Halaman habit di mobile berupa kartu bertumpuk; centang harian butuh: Menu → Habit → centang (3 tap). Hapus habit tanpa konfirmasi menghapus riwayat. |
| `/health` | Judul "(Health)". Tab hanya desktop. |
| `/health/workout` | `alert()` 3×; workout aktif disimpan lokal (hilang bila ganti perangkat). |
| `/journal` | Komponen 1.207 baris; tab Evaluasi menduplikasi modul Evaluasi; mood memakai label campur ("Habis (Exhausted)"). |
| `/learning` | Judul Inggris; tombol sub-halaman hanya desktop; FlashcardGame di dua tempat. |
| `/learning/paths/*` | Tidak memakai layout/header standar; tombol "Kembali" teks; editor Quill bergaya berbeda. |
| `/rules` | Judul Inggris; edit prinsip tidak tersimpan; tab "Etos" berisi kredo bawaan yang bisa ditambahkan massal. |
| `/mirror` | Judul Inggris; 4 tab; `/mirror/new` tanpa `page-title` standar. Penilaian & growth goal tidak bisa diedit/dihapus. |
| `/finance` | Halaman 1.784 baris; 8 dialog; dua cara tambah transaksi di halaman yang sama; tombol Anggaran/Wishlist hanya desktop; tidak ada edit transaksi. |
| `/finance/ledger` | Hapus transaksi tanpa konfirmasi; form anggaran kedua. |
| `/work` | Judul Inggris; status lamaran berbahasa Inggris ("Applied", "Screening", "Offer", "Rejected"). |
| `/reviews` | Satu-satunya pemakai `DashboardCard`/`MiniChart`; impor `QuickNavGrid` tidak dipakai. |
| `/reports` | Angka fokus & tidur selalu 0; transfer ikut dihitung. |
| `/settings` | Tombol mode tampilan tanpa efek; ekspor tidak lengkap, ikon "+" untuk ekspor; tidak ada impor; tema tidak di sini; diagnostik menghitung "goals" dari `objectives` (selalu 0). |
| Halaman RecordBook (9 halaman) | Paling konsisten (satu komponen, `PageHeader`); konfirmasi hapus ada. Jadi contoh pola yang baik. |
| `/f/[token]` | Halaman publik tanpa kerangka app (benar). |

---

## 1.7 Bug & masalah teknis lain

| # | Masalah | Tingkat |
|---|---|---|
| T1 | Lint tidak berjalan sama sekali (tidak ada konfigurasi ESLint di root); `next build` melewatinya. | Tinggi |
| T2 | `tsc --noEmit` lolos dan `next build` lolos (64 route, 0 error). Tetapi `tsconfig` ikut men-typecheck folder `lifeos-next/`. | Rendah |
| T3 | `useLifeOSState` satu context berisi seluruh data: setiap perubahan (mis. centang habit) me-render ulang semua komponen yang memakai `useLifeOS()` — termasuk Sidebar, Topbar, MobileNav dan halaman aktif. Semua 39 tabel dimuat sekaligus setiap buka app tanpa batas jumlah baris; akan makin lambat seiring data bertambah. | Tinggi (performa jangka panjang) |
| T4 | First Load JS 194–280 kB per halaman; Beranda 280 kB, Habit 268 kB, Planning 266 kB (framer-motion di banyak halaman). | Sedang |
| T5 | i18n membaca `localStorage` di inisialisasi `useState` → bila bahasa "en", HTML server (id) dan klien (en) berbeda → hydration warning. | Sedang |
| T6 | Tema: tidak ada skrip anti-kedip; `useTheme` default "light". | Sedang |
| T7 | Font mono tidak termuat (variabel CSS salah nama). | Rendah |
| T8 | `alert()` untuk error DB/jaringan memblokir UI; pesan menyarankan menonaktifkan RLS. | Tinggi |
| T9 | Zona waktu: 15 pemakaian `toISOString().slice(0,10)`/`split('T')[0]` (UTC). | Sedang |
| T10 | `react-quill` memakai `findDOMNode` (deprecated; akan error di React 19). | Rendah |
| T11 | Model Gemini cadangan kemungkinan sudah pensiun; bila model utama gagal, rantai cadangan juga gagal. | Sedang (perlu dicek dengan kunci API Anda) |
| T12 | Rate limiter API in-memory per instance (README sudah mengakui: best-effort di serverless). | Rendah |
| T13 | Pendaftaran akun publik terbuka (app pribadi). Siapa pun bisa membuat akun dan memakai kuota Gemini Anda lewat API route yang hanya mensyaratkan login. | Tinggi (keamanan/biaya) |
| T14 | Proteksi login hanya di klien (`AuthGate`); tidak ada middleware. Data tetap aman karena RLS, tapi HTML halaman terkirim tanpa login. | Rendah |
| T15 | Error console/warning React per halaman: lihat kolom "Console" di tabel hasil ukur. | — |
| T16 | Vercel: tidak dicek langsung. Build lokal lolos, jadi tidak ada indikasi kegagalan build. Pastikan migration 024–027 sudah dijalankan di database produksi (lihat Pertanyaan). | — |

---

## Ringkasan prioritas

### Kritis — data hilang atau berisiko hilang
1. **D1** Check-in pagi, MIT, status hari, review malam, sesi fokus, kepatuhan prinsip tidak dimuat ulang (tampak hilang setelah refresh).
2. **D2** Field detail tugas di `/projects/tasks` tidak pernah tersimpan.
3. **D3** Edit teks prinsip tidak tersimpan.
4. **D7** Hapus habit (beserta seluruh riwayat), proyek, transaksi, dll. tanpa konfirmasi dan tanpa undo.
5. **D9** Tidak ada backup yang lengkap dan bisa dipulihkan (ekspor tidak lengkap, tidak ada impor). Harus ada sebelum migrasi apa pun.
6. **D8** Penulisan gagal tetap tampak berhasil.

### Tinggi
7. **D5** Transfer menggelembungkan pemasukan/pengeluaran di Keuangan, Anggaran, Laporan.
8. Fitur ganda hub-vs-sub-halaman (§1.3 A) yang sudah menyimpang (kategori transaksi, konfirmasi hapus).
9. Lima sistem goal, enam tempat evaluasi, dua konsep tugas (§1.3 C–E).
10. Navigasi mobile: Habit & Jurnal tidak di bar; daftar tugas tidak bisa dibuka di mobile; tidak ada tambah cepat global selain transaksi.
11. Tidak ada toast, ConfirmDialog, dan `alert()` untuk error.
12. Lint tidak jalan (T1); pendaftaran publik + API Gemini (T13).
13. Bahasa UI campur Inggris–Indonesia di menu dan judul.
14. Layout pecah di lebar tablet 768 px (12 halaman overflow horizontal) dan 4 halaman di 375 px; 192 node kontras warna gagal; 96 select tanpa label.

### Sedang
15. Dua sistem modal, empat pola tab, dua pola header, tombol/input tanpa komponen baku.
16. Taksonomi area/kategori tidak baku (5 versi).
17. Performa context tunggal & muat semua data (T3, T4).
18. Hydration bahasa, kedip tema, zona waktu (T5, T6, T9).
19. "Mode tampilan" di Pengaturan tanpa fungsi; halaman yatim.

### Rendah
20. File/dependency/kelas CSS mati (§1.5), font mono, react-quill, sisa scaffold `lifeos-next/`, log & tsbuildinfo ter-commit.

---

## Pertanyaan untuk Anda

1. **Bahasa**: Anda minta semua UI Bahasa Indonesia. Apakah pilihan bahasa Inggris (tombol ID/EN) **dihapus total**? (Menghapusnya memangkas ±450 kunci terjemahan dan 196 ternary; mempertahankannya berarti setiap teks baru harus ditulis dua kali.)
2. **Tema**: Anda minta tema gelap default. Apakah tema terang tetap disediakan sebagai pilihan, atau hanya gelap?
3. **Goal (§1.3 D)**: Dari OKR (`/goals`), Goals tahunan (`/goals/annual`), Growth goals (`/mirror/goals`), mana yang benar-benar Anda isi? Setuju digabung menjadi satu modul Target? Target tabungan tetap di Keuangan?
4. **Agenda vs tugas (§1.3 C)**: Apakah agenda jenis "Tugas" di Rencana Anda pakai berbeda dari Tugas? Setuju dilebur ke Tugas (agenda hanya untuk acara/blok waktu)?
5. **Evaluasi (§1.3 E)**: Setuju "Jurnal = harian (termasuk review malam)" dan "Evaluasi = mingguan/bulanan/kuartalan/tahunan" dalam satu format? Apakah evaluasi "harian" di `reviews` yang sudah ada digabung ke jurnal hari yang sama?
6. **Check-in pagi / MIT / mode hari / Fokus**: Fitur ini saat ini praktis tidak bekerja (hilang saat refresh). Dipertahankan dan diperbaiki, atau dihapus? Mode fokus (timer) dipakai?
7. **Cermin diri**: Modul ini (penilaian diri, feedback 360 lewat tautan publik, growth goals, trait) dipertahankan utuh? Tab Trait (hanya di localStorage perangkat tempat Anda mengisinya) boleh dimigrasikan ke penilaian diri — di perangkat mana Anda mengisinya?
8. **Prinsip**: Tab "Etos" (kredo bawaan) dan kartu "Kompas harian" di Beranda dipertahankan?
9. **Karier**: Pelacak lamaran kerja masih dipakai? Empat buku catatan karier (peta karier, kunjungan, studi kasus, rapat) dipertahankan semua?
10. **Kesehatan**: Program workout bawaan (Push A/B, Pull A/B, Leg A/B) adalah program pribadi Anda dan tetap dipertahankan? Pindai foto makanan dengan AI masih dipakai?
11. **Belajar**: Jalur belajar dengan editor teks kaya (Quill) masih dipakai? Bila ya, boleh ganti editor yang lebih ringan?
12. **Google Calendar**: Masih dipakai? (Menambah kerumitan di Rencana dan Tugas.)
13. **AI (Gemini)**: Fitur AI reviewer dan pindai makanan masih dipakai? Bolehkah saya matikan pendaftaran akun publik (pengaturan di dashboard Supabase — Anda yang perlu mengklik) atau menambah daftar email yang diizinkan di API?
14. **Tanggal kerja global** (pemilih tanggal di Topbar yang mengubah "hari ini" untuk semua modul): dipertahankan? Kalau ya, perlu diberi penanda jelas saat bukan hari ini.
15. **Database**: Migration mana yang sudah Anda jalankan di Supabase produksi (terutama 020, 024–027)? Bolehkah saya (di Fase 3) menambah migration baru untuk menyatukan skema, yang Anda jalankan sendiri di SQL Editor setelah backup?
16. **Migrasi data di Supabase**: Penggabungan fitur (goal, agenda→tugas, evaluasi) memindahkan baris antar tabel. Rencana saya: tabel lama **tidak dihapus** di rilis ini (hanya tidak dipakai), baru dihapus di rilis berikutnya setelah Anda konfirmasi data aman. Setuju?
17. **Kategori transaksi**: Daftar kategori mana yang Anda pakai/inginkan? (Hub Keuangan dan form lain berbeda; transaksi lama dengan kategori yang tidak ada di daftar baru akan tetap disimpan apa adanya dan dipetakan bila Anda setuju.)
18. **Transfer**: Setuju transfer menjadi jenis transaksi tersendiri (tidak dihitung sebagai pemasukan/pengeluaran), dengan migrasi pasangan transaksi "Transfer ke/dari" yang lama?
19. **Mobile bottom bar (maks 5)**: Usul saya: Beranda, Tugas, Habit, Jurnal, Lainnya — dengan tombol tambah cepat global (tugas, habit, jurnal, transaksi, ide). Keuangan pindah ke "Lainnya". Setuju, atau Keuangan lebih sering Anda buka daripada salah satunya?
20. **File repo**: `.claude/skills/` (7,4 MB skill agen) tetap disimpan di repo? `docs/ROADMAP.md` dan `docs/STYLE_GUIDE.md` diganti dokumen baru atau dipertahankan sebagai arsip?
21. **Perubahan lokal yang belum di-commit** (`.vscode/settings.json`, `PR_DESCRIPTION.md`): punya Anda dan dibiarkan, atau boleh saya rapikan?
22. **Data contoh**: Akun keuangan bawaan (Tunai, BCA, Mandiri, GoPay, OVO, ShopeePay) yang otomatis dibuat untuk akun baru — dipertahankan?
