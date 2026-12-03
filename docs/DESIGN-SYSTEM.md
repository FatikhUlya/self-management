# Design system Life OS

Panduan ini berlaku untuk setiap halaman. Komponennya ada di `src/components/ui/`, tokennya di `src/styles/tokens.css`, dan pemetaan Tailwind-nya di `tailwind.config.ts`. Ingin melihat semua komponen sekaligus? Jalankan `npm run dev`, lalu buka `/dev/ui` (hanya tersedia di mode dev).

Aturan dasarnya satu: **pakai komponen dan token yang sudah ada**. Jangan menambah kelas global di `globals.css`, jangan memakai warna Tailwind mentah, dan jangan memakai ukuran teks arbitrer. ESLint menolak keduanya (`.eslintrc.json`).

## Warna

Semua warna berupa CSS variable (kanal RGB) yang punya nilai terang dan gelap. Di Tailwind, pakai nama tokennya: `bg-surface`, `text-fg-muted`, `border-border-strong`, `bg-primary/10`, dan seterusnya.

| Token Tailwind | Variable | Terang | Gelap | Dipakai untuk |
|---|---|---|---|---|
| `canvas` | `--bg` | `#F6F7F9` | `#0F1217` | Latar halaman |
| `surface` | `--surface` | `#FFFFFF` | `#171B22` | Kartu, sheet, input |
| `surface-2` | `--surface-2` | `#EEF0F3` | `#1F242D` | Well, baris hover, jalur segmented |
| `border` | `--border` | `#D9DDE3` | `#2C333E` | Garis kartu, pemisah |
| `border-strong` | `--border-strong` | `#8A93A0` | `#6B7584` | Garis input dan checkbox (≥ 3:1) |
| `fg` | `--fg` | `#14181F` | `#E9ECF1` | Teks utama |
| `fg-muted` | `--fg-muted` | `#576070` | `#A1AAB8` | Teks sekunder (≥ 5,5:1) |
| `primary` | `--primary` | `#1F5FCC` | `#7AAEFF` | Tombol utama, tab aktif, fokus |
| `primary-fg` | `--primary-fg` | `#FFFFFF` | `#0B1A33` | Teks di atas `primary`, `success`, `danger` |
| `primary-soft` | `--primary-soft` | `#E6EEFB` | `#1A2A45` | Latar item terpilih |
| `primary-text` | `--primary-text` | `#1A4FAA` | `#9CC2FF` | Tautan, teks beraksen |
| `success` / `success-soft` | | `#1B7A3D` | `#5CCB86` | Selesai, pemasukan |
| `warning` / `warning-soft` | | `#A35A00` | `#F2B75B` | Mendekati batas, tenggat |
| `danger` / `danger-soft` | | `#C2261D` | `#FF8A80` | Hapus, pengeluaran berlebih, error |
| `chart-1` … `chart-5` | | | | Seri grafik, berurutan |

Tema diatur lewat kelas `.dark` di `<html>`. Kelas itu dipasang oleh skrip kecil di `<head>` sebelum halaman digambar, jadi tidak ada kedipan. Pilihan tema (Terang sebagai default, Gelap, atau Ikuti sistem) disimpan di perangkat dan, di mode cloud, juga di akun (`users.theme`).

## Tipografi

Hanya satu keluarga huruf: Inter. Angka memakai `tabular-nums`.

| Kelas | Ukuran / tinggi baris / bobot | Dipakai |
|---|---|---|
| `text-caption` | 12 / 16 / 400 | Keterangan kecil, badge. Ini ukuran terkecil yang boleh dipakai. |
| `text-sm` | 14 / 20 | Teks sekunder, label, isi tabel |
| `text-base` | 16 / 24 | Teks isi dan input (16 px mencegah zoom otomatis di iOS) |
| `text-title-sm` | 16 / 24 / 600 | Judul kartu, judul item |
| `text-title` | 20 / 28 / 600 | Judul bagian |
| `text-h1` (`md:text-h1-lg`) | 24/32 → 28/36, 600 | Judul halaman, satu per halaman |
| `text-figure` | 32 / 40 / 600 | Angka besar di kartu ringkasan |

## Spasi, radius, bayangan, gerak

- **Spasi:** kelipatan 4. Jarak antarkartu 16 px (mobile) dan 20–24 px (desktop). Padding kartu 16 px dan 20 px. Konten maksimal `max-w-content` (1120 px).
- **Radius:**
  - `rounded-sm` 6: badge, checkbox
  - `rounded-md` 10: tombol, input
  - `rounded-lg` 14: kartu
  - `rounded-xl` 20: sheet
- **Bayangan:**
  - `shadow-sm`: kartu
  - `shadow-md`: popover, tombol melayang
  - `shadow-lg`: sheet
  - Tema gelap memakai garis, bukan bayangan.
- **Gerak:**
  - Durasi `duration-fast` 120 ms (hover), `duration-base` 200 ms (toast, tab), `duration-slow` 300 ms (sheet).
  - Easing `ease-standard`.
  - `prefers-reduced-motion` mematikan animasi.
- **Lapisan:** `z-sticky` 20, `z-nav` 30, `z-fab` 40, `z-overlay` 50, `z-toast` 60.
- **Target sentuh:** minimal 44 × 44 px di layar sentuh. Pakai varian `coarse:` (`coarse:min-h-11`).
- **Breakpoint:**
  - `md` 768: navigasi berubah jadi rail
  - `lg` 1024: sidebar penuh
  - Di bawah `md`: bottom bar dan tombol tambah cepat.

## Komponen

Setiap jenis komponen hanya punya satu versi.

| Komponen | Pakai untuk | Catatan |
|---|---|---|
| `PageHeader` | Judul halaman beserta aksi utamanya | Aksi utama ada di kanan atas. |
| `SubNav` | Sub-navigasi modul, berbasis route | Satu-satunya pola tab antarhalaman. Modul mengingat sub-halaman terakhir. |
| `SegmentedControl` | Filter atau tampilan di dalam halaman (2–4 opsi) | Radiogroup: panah kiri/kanan/atas/bawah. Simpan pilihan dengan `usePersistentState`. |
| `Button` | `primary`, `secondary`, `ghost`, `danger`; ukuran `sm`, `md`, `lg`; `icon`, `loading`, `href` | Maksimal satu `primary` per area. Labelnya kata kerja. |
| `IconButton` | Tombol yang hanya berisi ikon | `label` wajib, dipakai sebagai `aria-label` dan tooltip. |
| `Card`, `CardHeader`, `StatCard` | Kartu dan angka ringkasan | `Card as="section"` untuk bagian halaman. |
| `ListItem` | Semua daftar | Aksi baris lewat `Menu` (⋯), bukan aksi yang hanya muncul saat hover. |
| `Field` + `Input` / `Textarea` / `Select` / `NumberInput` / `MoneyInput` / `DatePicker` / `TimeInput` | Form | `Field` memberi `id`, label, petunjuk, dan error ke kontrolnya. Jangan memberi `id` sendiri ke kontrol. |
| `Checkbox`, `Switch`, `Rating` | Centang item, pengaturan, nilai 1–5 | |
| `Sheet` | Form tambah dan edit | Tampil sebagai bottom sheet di mobile dan dialog di desktop. Judul wajib, Esc menutup. |
| `ConfirmDialog` | Hapus yang ikut menghapus data turunan | Hapus biasa memakai toast Urungkan. |
| `Toast` (`useToast`) | Umpan balik simpan, hapus, atau gagal | `undoable()` untuk hapus dengan Urungkan selama 6 detik. Jangan pakai `alert()` atau `confirm()`. |
| `EmptyState`, `Skeleton`, `ErrorState` | Kosong, memuat, gagal | Setiap halaman yang memuat data wajib punya ketiganya. |
| `Badge`, `ProgressBar`, `Chart` | Status, progres, grafik | |
| `DateNavigator`, `PeriodNavigator` | Pindah hari atau periode | |
| `Icon` | Satu kamus ikon (`src/components/ui/Icon.tsx`) | Tambahkan ikon baru ke kamus itu, bukan `<svg>` inline. |

## Pola interaksi

1. **Tambah:** lewat tombol utama di `PageHeader` atau tombol tambah cepat global (tombol `N` di desktop). Keduanya membuka `Sheet` yang sama.
2. **Edit:** klik item untuk membuka `Sheet` dengan form yang sama seperti saat menambah. Menu ⋯ berisi Edit dan Hapus.
3. **Hapus:** item langsung hilang, lalu muncul toast "Dihapus · Urungkan". Data baru benar-benar dihapus setelah toast hilang (`useTableActions().remove`).
4. **Gagal simpan:** perubahan dikembalikan, lalu muncul toast error dengan tombol "Coba lagi".
5. **Validasi:** pesan muncul di bawah field yang salah (zod di `src/lib/data/tables/*`). Tombol simpan tidak pernah dinonaktifkan diam-diam.
6. **Default:** tanggal adalah hari ini. Akun dan kategori transaksi mengikuti yang terakhir dipakai.
7. **Ingat:** tab, filter, tampilan, dan periode terakhir disimpan per halaman (`usePersistentState`, kunci `lifeos:ui:*`).
8. **Draf:** form panjang menyimpan draf otomatis (`useDraft`) dan menampilkan "Draf dipulihkan · Hapus draf".

## Teks antarmuka

- Semua teks lewat `t()` dari `src/lib/i18n` (`id.ts` dan `en.ts` wajib lengkap; tipe `TranslationKey` memeriksanya). Ternary `locale === 'id'` dilarang lint.
- Kalimat pendek, tanpa tanda seru, dan satu bahasa dalam satu teks. Sebisa mungkin tanpa sapaan ("Tambah tugas", bukan "Tambahkan tugas Anda").
- Angka dan tanggal diformat lewat `src/lib/format.ts` dan `src/lib/date.ts`: `1.250.000` di ID, `1,250,000` di EN, "Rab, 2 Des 2026".
- Satu konsep memakai satu kata:

| Konsep | ID | EN | Jangan dipakai |
|---|---|---|---|
| Ringkasan harian | Beranda | Home | Dashboard |
| Pekerjaan | Tugas | Task | To-do |
| Penampung cepat | Inbox, isinya Catatan | Inbox, Note | Capture, Ide |
| Acara berjam | Acara | Event | Agenda, Plan |
| Kebiasaan | Habit | Habit | Kebiasaan, Rutinitas |
| Tujuan | Goal | Goal | Sasaran, OKR |
| Turunan goal per periode | Target | Target | Key result |
| Penilaian periodik | Evaluasi | Review | Laporan, Rekap |
| Aturan pribadi | Prinsip | Principle | Rules, Kredo |
| Tempat uang | Akun | Account | Dompet |
| Batas belanja | Anggaran | Budget | |
| Hapus / Simpan / Batal / Tambah | Hapus · Urungkan / Simpan / Batal / Tambah … | Delete · Undo / Save / Cancel / Add … | Buang, Submit |
| Status tugas | Belum · Dikerjakan · Selesai | To do · In progress · Done | Todo, Doing |

## Aksesibilitas

- Targetnya WCAG 2.2 AA. Setiap halaman diuji dengan axe (tidak boleh ada pelanggaran *serious* atau *critical*) di lebar 375 dan 1280, terang dan gelap.
- Fokus terlihat dengan garis 2 px berwarna `primary`. Semua aksi bisa dijalankan dengan keyboard.
- Ikon tanpa teks wajib punya nama, kontrol form wajib punya label, dan grafik menyertakan tabel datanya untuk pembaca layar.
- Tidak boleh ada gulir horizontal di lebar 375 px.
