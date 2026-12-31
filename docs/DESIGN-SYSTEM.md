# Design system Life OS: "Lime Clarity"

Panduan ini berlaku untuk setiap halaman. Komponennya ada di `src/components/ui/`, tokennya di `src/styles/tokens.css`, dan pemetaan Tailwind-nya di `tailwind.config.ts`. Ingin melihat semua komponen sekaligus? Jalankan `npm run dev`, lalu buka `/dev/ui` (hanya tersedia di mode dev).

Aturan dasarnya satu: **pakai komponen dan token yang sudah ada**. Jangan menambah kelas global di `globals.css`, jangan memakai warna Tailwind mentah, dan jangan memakai ukuran teks arbitrer. ESLint menolak keduanya (`.eslintrc.json`).

## Arah

Gaya visualnya diadaptasi dari studi kasus dashboard "Scarlet" di Behance: lapang, terang, kartu putih tanpa garis, satu kartu hero bergradien, dan angka besar yang tipis. Warna biru Scarlet diganti hijau neon (lime). Yang diambil hanya bahasa visualnya; nama, logo, foto, dan ilustrasinya tidak dipakai.

Lima prinsip:

1. **Lapang.** Kanvas abu sangat terang, kartu putih tanpa garis, bayangan tipis, jarak longgar.
2. **Satu warna jenuh.** Lime (`accent`) muncul sebagai gradien kartu hero, cahaya lembut di atas halaman, chip jumlah, dan centang selesai. Teks di atas lime selalu tinta.
3. **Angka adalah tokoh utama.** Angka penting ditulis besar dengan Outfit tipis (300), satuannya kecil di sebelahnya: "**02** / 05".
4. **Judul dua warna.** Baris pertama hitam, baris kedua abu (`fg-subtle`): "Selamat malam, / 3 hal menunggu."
5. **Gerak yang menjelaskan.** Animasi hanya menunjukkan asal dan tujuan: pil aktif bergeser, kartu muncul saat di-scroll, angka menghitung. Tidak ada gerak dekoratif yang berulang.

## Warna

Semua warna berupa CSS variable (kanal RGB) yang punya nilai terang dan gelap. Di Tailwind, pakai nama tokennya: `bg-surface`, `text-fg-muted`, `bg-accent`, `bg-primary/10`, dan seterusnya.

| Token Tailwind | Terang | Gelap | Dipakai untuk |
|---|---|---|---|
| `canvas` | `#F4F5F6` | `#08090B` | Latar halaman dan sidebar |
| `surface` | `#FFFFFF` | `#121418` | Kartu, sheet, input, bottom bar |
| `surface-2` | `#ECEEF0` | `#1B1E23` | Well, baris hover, chip, tile ikon |
| `border` | `#E6E8EB` | `#262A30` | Pemisah, garis daftar |
| `border-strong` | `#8A8F98` | `#6B717A` | Garis input dan checkbox (≥ 3:1) |
| `fg` | `#0B0D10` | `#F2F4F5` | Teks utama |
| `fg-muted` | `#636872` | `#9EA4AD` | Teks sekunder (≥ 4,8:1) |
| `fg-subtle` | `#80858E` | `#787E87` | **Hanya** baris kedua judul besar (≥ 24 px; 3,4:1) |
| `primary` / `primary-fg` | hitam / putih | terang / hitam | Pil aktif, tombol utama, fokus |
| `primary-soft` | `#F0FBD0` | `#26300C` | Latar item terpilih, kartu bernuansa lime |
| `primary-text` | `#45600A` zaitun | `#C6F432` lime | Tautan, teks beraksen |
| `accent` / `accent-fg` | `#C6F432` / hitam | sama | **Lime neon.** Isian, gradien, cahaya |
| `accent-light` | `#E6FA9A` | `#78A014` | Ujung gradien kartu hero |
| `accent-edge` | `#7A9A12` | lime | Garis checkbox tercentang di atas putih |
| `ink` / `ink-fg` / `ink-muted` | hitam / terang / `#9EA4AD` | `#1E2127` | Panel gelap: toast, kartu terpilih |
| `success` | `#1F7A3A` | `#78D68C` | Selesai, pemasukan |
| `warning` | `#9A5200` | `#F2B05B` | Tenggat dekat, mendekati batas |
| `danger` | `#BF3A1F` | `#FF8F78` | Hapus, pengeluaran berlebih, error |
| `chart-1` … `chart-5` | lime gelap, amber, biru, coral, abu | versi terang | Seri grafik, berurutan |

**Aturan lime:**

- Lime tidak pernah menjadi warna teks atau ikon di latar terang (kontrasnya hanya 1,3:1). Jadikan isian dengan teks `accent-fg` di atasnya (15:1).
- Di latar gelap (`ink`, tema gelap), lime boleh menjadi teks atau ikon.
- Garis progres dan grafik di latar terang memakai `primary` atau `chart-1`, bukan `accent`.
- Satu kartu hero lime per layar.

Tema diatur lewat kelas `.dark` di `<html>`. Kelas itu dipasang oleh skrip kecil di `<head>` sebelum halaman digambar, jadi tidak ada kedipan. Di tema gelap, `primary` berbalik menjadi pil terang dengan teks hitam, dan lime tetap menjadi aksen.

## Tipografi

Dua keluarga huruf, keduanya di-bundle saat build lewat `next/font` (browser tidak memanggil layanan font apa pun).

| Keluarga | Kelas | Dipakai untuk |
|---|---|---|
| Inter | `font-sans` (default) | Semua teks antarmuka: label, isi, tombol, daftar |
| Outfit | `font-display` | Judul halaman dan angka besar. Bobot 300–400. |

| Kelas | Ukuran / tinggi baris / bobot | Dipakai |
|---|---|---|
| `text-caption` | 12 / 16 / 400 | Keterangan kecil, badge. Ini ukuran terkecil yang boleh dipakai. |
| `text-sm` | 14 / 20 | Teks sekunder, label, isi tabel |
| `text-base` | 16 / 24 | Teks isi dan input (16 px mencegah zoom otomatis di iOS) |
| `text-title-sm` | 16 / 24 / 500 | Judul kartu, judul item |
| `text-title` | 20 / 28 / 500 | Judul bagian, judul sheet |
| `font-display text-h1` (`md:text-h1-lg`) | 28/34 → 36/42, 400 | Judul halaman, satu per halaman |
| `font-display text-display` | 44 / 48 / 400 | Sapaan Beranda (desktop) |
| `font-display text-h1 font-light` | 28 / 34 / 300 | Angka di `StatCard` (muat untuk "Rp 11.475.000") |
| `font-display text-figure` | 36 / 40 / 300 | Angka pendek di tile statistik ("02 / 05") |
| `font-display text-hero` | 64 / 64 / 300 | Satu angka besar di kartu hero |

Angka memakai `tabular-nums`. Satuan ("/ 05", "kkal", "Rp") ditulis lebih kecil dan tipis di sebelah angka.

## Bentuk, spasi, bayangan

- **Radius:**
  - `rounded-full`: tombol, tab, segmented, badge, chip, item nav, bottom bar
  - `rounded-sm` 8: checkbox
  - `rounded-md` 12: input, tile ikon persegi
  - `rounded-lg` 18: baris peringatan
  - `rounded-xl` 24: kartu, daftar, sheet, kartu hero
- **Kartu:** `bg-surface`, tanpa garis yang terlihat, `shadow-sm`. Kartu yang bisa diklik naik ke `shadow-md` saat hover.
- **Spasi:** kelipatan 4. Jarak antarkartu 16 px (mobile) dan 20–24 px (desktop). Padding kartu 16 px dan 20–24 px. Konten maksimal `max-w-content` (1160 px).
- **Bayangan:** `shadow-sm` (kartu), `shadow-md` (hover, popover), `shadow-lg` (sheet, bottom bar, tombol melayang). Tema gelap memakai garis, bukan bayangan.
- **Lapisan:** `z-sticky` 20, `z-nav` 30, `z-fab` 40, `z-overlay` 50, `z-toast` 60.
- **Target sentuh:** minimal 44 × 44 px di layar sentuh. Pakai varian `coarse:` (`coarse:min-h-11`).
- **Breakpoint:** `md` 768 navigasi jadi rail; `lg` 1024 sidebar penuh; di bawah `md` bottom bar melayang dan tombol tambah cepat.

## Pola visual

| Pola | Cara membuatnya |
|---|---|
| Kartu hero | `bg-gradient-to-br from-accent to-accent-light`, teks `accent-fg`, angka `font-display` dengan `AnimatedNumber`, progres berupa garis-garis tipis (tick) dan chip persen putih. Di Beranda kartunya satu baris pendek (`text-figure`). Hiasan kaca: kotak miring `bg-surface/25` dengan garis `border-surface/50`. Contoh: `HomeHero`. |
| Tile statistik | `Card` dengan ikon dalam lingkaran `bg-surface-2`, tombol panah ↗ bulat di kanan atas, angka `font-display text-figure` berformat "02 / 05", dan segmen progres kecil di bawah. |
| Tile bernuansa | Tambahkan `bg-gradient-to-br from-primary-soft to-surface` ke kartu kedua di baris hero. |
| Cahaya halaman | Gradien radial lime tipis di atas setiap halaman (di `AppShell`). Jangan menambah cahaya lain. |
| Judul dua warna | Baris kedua dalam `<span className="block text-fg-subtle">` di dalam `<h1>`. |
| Tombol utama | `Button variant="primary"`: pil hitam. Satu per area. |
| Tombol "buat" | `Button variant="accent"`: pil lime. Paling banyak satu per layar (Tambah cepat). |
| Nav aktif, tab aktif | Pil `primary` yang bergeser (Motion `layoutId`). Jumlah memakai chip lime. |
| Bottom bar (HP) | Pil putih melayang. Item aktif berupa pil hitam berisi ikon dan label; item lain hanya ikon (labelnya tetap ada untuk pembaca layar). |
| Perlu perhatian | Baris `rounded-lg` dengan gradien `from-warning-soft to-surface` (atau `danger-soft`). Teks tetap `fg`, hanya ikonnya berwarna. |
| Panel gelap | `bg-ink text-ink-fg`, teks sekunder `text-ink-muted`. Untuk toast dan kartu terpilih. |

## Gerak

Tiga pustaka, masing-masing satu tugas:

| Pustaka | Tugas | Letaknya |
|---|---|---|
| **Lenis** | Smooth scroll halaman | `src/components/motion/SmoothScroll.tsx`, dipasang di `AppShell` |
| **GSAP + ScrollTrigger** | Kartu muncul saat di-scroll | `src/components/motion/useReveal.ts`. Setiap `Card` dan `List` sudah membawa `data-reveal`; elemen lain cukup diberi atribut yang sama. |
| **Motion** (`motion/react`) | Animasi komponen: pil aktif bergeser, toast masuk/keluar, angka menghitung | `MotionProvider` (LazyMotion + MotionConfig). Pakai `m.*`, bukan `motion.*`. |

Aturan:

- **Reduce motion dihormati.** Kalau OS meminta gerak dikurangi, Lenis tidak dipasang, kartu tidak disembunyikan, dan Motion mematikan perpindahan (`reducedMotion="user"`).
- **Durasi:** 120 ms (hover), 200 ms (toast, tab), 300 ms (sheet), 600 ms (reveal). Pegas Motion: `bounce 0.15`, `duration 0.45`.
- **Sheet dan menu scroll sendiri.** Lenis mengabaikan `[role=dialog]`, `[role=menu]`, popover Radix, dan apa pun yang diberi `data-lenis-prevent`, serta berhenti selama halaman dikunci oleh sheet.
- **Reveal hanya mengubah opacity dan posisi**, jadi elemen yang belum muncul tetap bisa difokus dengan keyboard. `transform` dibersihkan setelah animasi.
- Animasi tidak boleh menunda informasi: angka yang menghitung sudah berisi nilai akhirnya untuk pembaca layar (`AnimatedNumber`).
- Tidak ada animasi berulang tanpa henti selain spinner.

## Ikon

- Satu kamus ikon di `src/components/ui/Icon.tsx`: grid 24 px, garis 1,75 px, ujung bulat, `currentColor`.
- Ukuran: 16 di dalam teks dan tile kecil, 18–20 di tombol dan nav, 24 di empty state.
- Tambahkan ikon baru ke kamus itu, bukan `<svg>` inline. Ikon tidak pernah menjadi satu-satunya penanda status; selalu ada teks atau `aria-label`.

## Komponen

Setiap jenis komponen hanya punya satu versi.

| Komponen | Pakai untuk | Catatan |
|---|---|---|
| `PageHeader` | Judul halaman beserta aksi utamanya | Judul memakai Outfit. Aksi utama ada di kanan atas. |
| `SubNav` | Sub-navigasi modul, berbasis route | Satu-satunya pola tab antarhalaman. Modul mengingat sub-halaman terakhir. |
| `SegmentedControl` | Filter atau tampilan di dalam halaman (2–4 opsi) | Radiogroup: panah kiri/kanan/atas/bawah. Simpan pilihan dengan `usePersistentState`. |
| `Button` | `primary`, `accent`, `secondary`, `ghost`, `danger`; ukuran `sm`, `md`, `lg`; `icon`, `loading`, `href` | Labelnya kata kerja. |
| `IconButton` | Tombol yang hanya berisi ikon | `label` wajib, dipakai sebagai `aria-label` dan tooltip. |
| `Card`, `CardHeader`, `StatCard` | Kartu dan angka ringkasan | `Card as="section"` untuk bagian halaman. Kartu ikut reveal otomatis. |
| `AnimatedNumber` | Angka yang berubah dan layak diperhatikan | Hanya untuk satu-dua angka utama per layar. |
| `ListItem`, `List` | Semua daftar | Aksi baris lewat `Menu` (⋯), bukan aksi yang hanya muncul saat hover. |
| `Field` + `Input` / `Textarea` / `Select` / `NumberInput` / `MoneyInput` / `DatePicker` / `TimeInput` | Form | `Field` memberi `id`, label, petunjuk, dan error ke kontrolnya. Jangan memberi `id` sendiri ke kontrol. |
| `Checkbox`, `Switch`, `Rating` | Centang item, pengaturan, nilai 1–5 | Checkbox tercentang berwarna lime. |
| `Sheet` | Form tambah dan edit | Tampil sebagai bottom sheet di mobile dan dialog di desktop. Judul wajib, Esc menutup. |
| `ConfirmDialog` | Hapus yang ikut menghapus data turunan | Hapus biasa memakai toast Urungkan. |
| `Toast` (`useToast`) | Umpan balik simpan, hapus, atau gagal | Panel gelap dengan aksi lime. `undoable()` untuk hapus dengan Urungkan selama 6 detik. Jangan pakai `alert()` atau `confirm()`. |
| `EmptyState`, `Skeleton`, `ErrorState` | Kosong, memuat, gagal | Setiap halaman yang memuat data wajib punya ketiganya. |
| `Badge` | Status | Nada `neutral`, `primary`, `accent`, `success`, `warning`, `danger`. Bentuk pil. |
| `SaveBar` | Simpan di form panjang (Jurnal, Evaluasi) | Hanya tampil saat ada perubahan; tombol + disembunyikan selama bar tampil. Pasang `saveBarForm` di `<form>`. |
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
- Setiap pasangan warna di tabel di atas sudah dihitung: teks ≥ 4,5:1, teks besar dan garis kontrol ≥ 3:1. `fg-subtle` hanya untuk teks ≥ 24 px.
- Fokus terlihat dengan garis 2 px berwarna `primary`. Semua aksi bisa dijalankan dengan keyboard.
- Ikon tanpa teks wajib punya nama, kontrol form wajib punya label, dan grafik menyertakan tabel datanya untuk pembaca layar.
- Gerak mengikuti pengaturan "reduce motion" di OS (lihat [Gerak](#gerak)).
- Tidak boleh ada gulir horizontal di lebar 375 px.
