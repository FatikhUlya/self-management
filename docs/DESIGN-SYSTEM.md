# Design system Life OS: "Calm Lime"

Panduan ini berlaku untuk setiap halaman. Komponennya ada di `src/components/ui/`, tokennya di `src/styles/tokens.css`, dan pemetaan Tailwind-nya di `tailwind.config.ts`. Ingin melihat semua komponen sekaligus? Jalankan `npm run dev`, lalu buka `/dev/ui` (hanya tersedia di mode dev).

Aturan dasarnya satu: **pakai komponen dan token yang sudah ada**. Jangan menambah kelas global di `globals.css`, jangan memakai warna Tailwind mentah, dan jangan memakai ukuran teks arbitrer. ESLint menolak keduanya (`.eslintrc.json`).

## Arah

Bahasa visualnya diadaptasi dari studi kasus UX "Kept" di Behance: kertas hangat, tinta hitam, dan satu warna lime yang keras. Yang diambil hanya bahasa visualnya. Nama, logo, dan ilustrasi Kept tidak dipakai.

Lima prinsip:

1. **Tenang dulu.** Hampir semua yang ada di layar berwarna tinta di atas kertas. Warna hanya muncul kalau ada artinya.
2. **Satu warna keras.** Lime (`accent`) hanya menandai dua hal: yang sudah selesai, dan satu hal yang paling perlu sekarang. Kalau satu layar berisi lebih dari tiga area lime, kurangi.
3. **Bentuk lunak.** Tombol, tab, chip, dan badge berbentuk pil. Kartu memakai radius besar dengan bayangan tipis.
4. **Angka penting tampil beda.** Skor, jumlah, dan streak memakai huruf dot-matrix. Angka biasa (uang, jam, "3/5") tetap memakai Geist.
5. **Bicara seperti rekan yang tenang**, bukan aplikasi yang mengomel. Lihat bagian [Nada bicara](#nada-bicara).

## Warna

Semua warna berupa CSS variable (kanal RGB) yang punya nilai terang dan gelap. Di Tailwind, pakai nama tokennya: `bg-surface`, `text-fg-muted`, `bg-accent`, `bg-primary/10`, dan seterusnya.

| Token Tailwind | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `canvas` | `#F3F3EE` kertas | `#0E0F0C` | Latar halaman dan sidebar |
| `surface` | `#FFFFFF` | `#181915` | Kartu, sheet, input |
| `surface-2` | `#EAEAE2` | `#22231E` | Well, baris hover, chip jumlah |
| `border` | `#E2E2DA` | `#2E2F29` | Garis kartu, pemisah |
| `border-strong` | `#8A8B80` | `#6E6F66` | Garis input dan checkbox (≥ 3:1) |
| `fg` | `#0E0F0C` tinta | `#F3F3EE` | Teks utama |
| `fg-muted` | `#5C5D55` | `#A3A499` | Teks sekunder (≥ 5,5:1) |
| `primary` / `primary-fg` | tinta / putih | kertas / tinta | Tombol utama, nav aktif, tab aktif, fokus |
| `primary-soft` | `#EFF8CC` | `#2A3210` | Latar item terpilih |
| `primary-text` | `#45600A` zaitun | `#C6F432` lime | Tautan, teks beraksen |
| `accent` / `accent-fg` | `#C6F432` / tinta | sama | **Lime.** Isian saja: selesai, jumlah, tombol "buat" |
| `accent-edge` | `#7A9A12` | lime | Garis kontrol lime di atas putih (checkbox tercentang) |
| `ink` / `ink-fg` / `ink-muted` | `#0E0F0C` / `#F3F3EE` / `#A3A499` | `#26271F` / sama | Panel gelap melayang: bottom bar, toast, bar ringkasan |
| `success` | `#2F6E12` | `#8FD45E` | Teks selesai, pemasukan |
| `warning` | `#9A5200` amber | `#F2B05B` | Tenggat dekat, mendekati batas |
| `danger` | `#BF3A1F` coral | `#FF8F78` | Hapus, pengeluaran berlebih, error |
| `chart-1` … `chart-5` | lime gelap, amber, biru, coral, batu | versi terang | Seri grafik, berurutan |

**Aturan lime:**

- Lime **tidak pernah** dipakai sebagai warna teks atau ikon di latar terang, karena kontrasnya hanya 1,3:1. Selalu jadikan isian dengan teks tinta di atasnya (15:1).
- Di latar gelap (`ink`, tema gelap), lime boleh menjadi teks atau ikon. Contohnya tombol Urungkan di toast dan ikon centang.
- Untuk progres, garis, dan grafik di latar terang, pakai `primary` (tinta) atau `chart-1` (lime gelap), bukan `accent`.

Tema diatur lewat kelas `.dark` di `<html>`. Kelas itu dipasang oleh skrip kecil di `<head>` sebelum halaman digambar, jadi tidak ada kedipan. Di tema gelap, `primary` berbalik menjadi pil kertas dengan teks tinta, dan lime tetap menjadi aksen.

## Tipografi

Semua huruf di-bundle saat build lewat paket `geist` dan `next/font`, sehingga browser tidak memanggil layanan font apa pun.

| Keluarga | Kelas | Dipakai untuk |
|---|---|---|
| Geist | `font-sans` (default) | Semua kata. Judul memakai bobot Medium (500), bukan Bold. |
| Geist Mono | `font-mono text-eyebrow uppercase` | Label kecil di atas kelompok: tanggal di Beranda, nama grup di sidebar |
| Geist Pixel Circle | `font-pixel` | Angka kunci saja: skor, jumlah selesai, streak. `StatCard` memakainya otomatis kalau `value` berupa number. |
| Instrument Serif Italic | `font-serif italic` | Aksen beberapa kata di judul besar ("*3 hal menunggu.*"). Paling banyak satu per layar. |

| Kelas | Ukuran / tinggi baris / bobot | Dipakai |
|---|---|---|
| `text-caption` | 12 / 16 / 400 | Keterangan kecil, badge. Ini ukuran terkecil yang boleh dipakai. |
| `text-eyebrow` | 12 / 16, spasi 0,08em | Label mono kapital |
| `text-sm` | 14 / 20 | Teks sekunder, label, isi tabel |
| `text-base` | 16 / 24 | Teks isi dan input (16 px mencegah zoom otomatis di iOS) |
| `text-title-sm` | 16 / 24 / 500 | Judul kartu, judul item |
| `text-title` | 20 / 28 / 500 | Judul bagian, judul sheet |
| `text-h1` (`md:text-h1-lg`) | 26/32 → 32/38, 500 | Judul halaman, satu per halaman |
| `text-display` | 40 / 44 / 500 | Sapaan Beranda (desktop) |
| `text-figure` | 36 / 40 | Angka di `StatCard` |
| `text-score` | 56 / 56 | Angka dot-matrix di kartu skor |

Angka dalam teks memakai `tabular-nums`.

## Bentuk, spasi, bayangan, gerak

- **Radius:**
  - `rounded-full`: tombol, tab, segmented, badge, chip jumlah, item nav (desktop)
  - `rounded-sm` 8: checkbox
  - `rounded-md` 12: input, tile ikon
  - `rounded-lg` 18: baris peringatan, item lain di sheet
  - `rounded-xl` 24: kartu, sheet, bottom bar
- **Spasi:** kelipatan 4. Jarak antarkartu 16 px (mobile) dan 20–24 px (desktop). Padding kartu 16 px dan 20 px. Konten maksimal `max-w-content` (1120 px).
- **Bayangan:**
  - `shadow-sm` (kartu): sangat tipis, hangat.
  - `shadow-md`: kartu yang di-hover, popover.
  - `shadow-lg`: sheet, bottom bar, tombol melayang.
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
  - Di bawah `md`: bottom bar melayang dan tombol tambah cepat.

## Pola visual

| Pola | Cara membuatnya |
|---|---|
| Tombol utama | `Button variant="primary"`: pil tinta. Satu per area. |
| Tombol "buat" | `Button variant="accent"`: pil lime. Paling banyak satu per layar, contohnya Tambah cepat di sidebar. |
| Tombol sekunder | `Button variant="secondary"`: pil putih, garis tipis. |
| Nav aktif | Pil `primary`. Jumlahnya memakai chip lime (`bg-accent text-accent-fg`). |
| Tab dan filter | `SubNav` dan `SegmentedControl`: pil, yang aktif berwarna tinta, jumlahnya chip lime. |
| Label grup | `font-mono text-eyebrow uppercase text-fg-muted` |
| Tile ikon | Kotak putih `rounded-md` dengan garis dan `shadow-sm`. Tile yang aktif atau selesai memakai lime. |
| Kartu skor | `bg-gradient-to-br from-accent to-accent/60`, teks tinta, angka `font-pixel text-score`. Satu per layar. |
| Perlu perhatian | Baris `rounded-lg` dengan gradien `from-warning-soft to-surface` (atau `danger-soft`). Teksnya tetap `fg`, hanya ikonnya yang berwarna. |
| Panel gelap | `bg-ink text-ink-fg`, teks sekunder `text-ink-muted`. Untuk bottom bar, toast, dan bar ringkasan atau pilihan. |
| Centang selesai | Checkbox lime dengan garis `accent-edge` dan centang tinta. |

## Ikon

- Satu kamus ikon di `src/components/ui/Icon.tsx`: grid 24 px, garis 1,75 px, ujung bulat, `currentColor`.
- Ukuran: 16 di dalam teks, 18–20 di tombol dan nav, 24 di empty state.
- Tambahkan ikon baru ke kamus itu, bukan `<svg>` inline. Ikon tidak pernah menjadi satu-satunya penanda status; selalu ada teks atau `aria-label`.

## Komponen

Setiap jenis komponen hanya punya satu versi.

| Komponen | Pakai untuk | Catatan |
|---|---|---|
| `PageHeader` | Judul halaman beserta aksi utamanya | Aksi utama ada di kanan atas. |
| `SubNav` | Sub-navigasi modul, berbasis route | Satu-satunya pola tab antarhalaman. Modul mengingat sub-halaman terakhir. |
| `SegmentedControl` | Filter atau tampilan di dalam halaman (2–4 opsi) | Radiogroup: panah kiri/kanan/atas/bawah. Simpan pilihan dengan `usePersistentState`. |
| `Button` | `primary`, `accent`, `secondary`, `ghost`, `danger`; ukuran `sm`, `md`, `lg`; `icon`, `loading`, `href` | Labelnya kata kerja. |
| `IconButton` | Tombol yang hanya berisi ikon | `label` wajib, dipakai sebagai `aria-label` dan tooltip. |
| `Card`, `CardHeader`, `StatCard` | Kartu dan angka ringkasan | `Card as="section"` untuk bagian halaman. |
| `ListItem` | Semua daftar | Aksi baris lewat `Menu` (⋯), bukan aksi yang hanya muncul saat hover. |
| `Field` + `Input` / `Textarea` / `Select` / `NumberInput` / `MoneyInput` / `DatePicker` / `TimeInput` | Form | `Field` memberi `id`, label, petunjuk, dan error ke kontrolnya. Jangan memberi `id` sendiri ke kontrol. |
| `Checkbox`, `Switch`, `Rating` | Centang item, pengaturan, nilai 1–5 | |
| `Sheet` | Form tambah dan edit | Tampil sebagai bottom sheet di mobile dan dialog di desktop. Judul wajib, Esc menutup. |
| `ConfirmDialog` | Hapus yang ikut menghapus data turunan | Hapus biasa memakai toast Urungkan. |
| `Toast` (`useToast`) | Umpan balik simpan, hapus, atau gagal | Panel gelap. `undoable()` untuk hapus dengan Urungkan selama 6 detik. Jangan pakai `alert()` atau `confirm()`. |
| `EmptyState`, `Skeleton`, `ErrorState` | Kosong, memuat, gagal | Setiap halaman yang memuat data wajib punya ketiganya. |
| `Badge` | Status | Nada `neutral`, `primary`, `accent`, `success`, `warning`, `danger`. Bentuk pil. |
| `ProgressBar`, `Chart` | Progres, grafik | |
| `DateNavigator`, `PeriodNavigator` | Pindah hari atau periode | |
| `Icon` | Lihat [Ikon](#ikon) | |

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

### Nada bicara

Rekan yang tenang, bukan aplikasi yang mengomel. Santai tapi tidak bercanda, lembut tapi jujur. Fakta tetap disampaikan; yang dihindari adalah nada menyalahkan dan panik.

| Pakai | Hindari |
|---|---|
| Cek sebentar · Sesuai rencana · Semuanya beres · Lewat tenggat · Tidak bisa menyimpan · Coba lagi · Sudah selesai | Terlambat! · Gagal total · Mendesak · Segera · Wajib · Tindakan diperlukan |
| Quick check · On track · All clear · Past due · Couldn't save · Try again · Done | Overdue! · Failed · Urgent · ASAP · Action required |

Contoh:

- ✓ "Cicilan BCA jatuh tempo 5 Des: Rp 500.000" ✗ "PERINGATAN: Cicilan belum dibayar!"
- ✓ "Semua beres: 4 tugas selesai." ✗ "Kamu gagal menyelesaikan 2 tugas."
- ✓ "Tidak bisa menyimpan · Coba lagi" ✗ "Error! Gagal menyimpan data."

Error sistem tetap jujur. Sebutkan apa yang tidak berhasil dan apa langkah berikutnya, tanpa kata "gagal" kalau ada pilihan yang lebih tenang.

### Glosarium

Satu konsep memakai satu kata:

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
| Tenggat yang sudah lewat | Lewat tenggat | Past due | Terlambat, Overdue |

## Aksesibilitas

- Targetnya WCAG 2.2 AA. Setiap halaman diuji dengan axe (tidak boleh ada pelanggaran *serious* atau *critical*) di lebar 375 dan 1280, terang dan gelap.
- Setiap pasangan warna di tabel di atas sudah dihitung: teks ≥ 4,5:1, garis kontrol ≥ 3:1. Lime hanya aman sebagai isian dengan teks tinta.
- Fokus terlihat dengan garis 2 px berwarna `primary`. Semua aksi bisa dijalankan dengan keyboard.
- Ikon tanpa teks wajib punya nama, kontrol form wajib punya label, dan grafik menyertakan tabel datanya untuk pembaca layar.
- Angka dot-matrix selalu disertai teks biasa yang bisa dibaca pembaca layar.
- Tidak boleh ada gulir horizontal di lebar 375 px.
