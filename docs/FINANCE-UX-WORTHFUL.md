# Keuangan: riset UX Worthful dan rencana perbaikan

Dokumen ini berisi riset UX aplikasi Worthful, audit modul Keuangan Life OS, analisis kesenjangan, rencana implementasi, dan hasil pengujian. Screenshot sebelum dan sesudah ada di `docs/finance-ux/before/` dan `docs/finance-ux/after/`.

## 1. Riset Worthful

### 1.1 Sumber dan batasannya

| Sumber | Dibaca | Isi yang dipakai |
|---|---|---|
| [App Store: Worthful: Budget & Expense](https://apps.apple.com/us/app/worthful-budget-expense/id6808163055) | Ya | Deskripsi, catatan versi 1.0.15 – 2.13, privasi, harga, ulasan |
| [worthful.app](https://worthful.app/) | Ya | Halaman fitur, FAQ, harga |
| [worthful.app/docs](https://worthful.app/docs) | Ya (indeks saja) | Peta navigasi, batas paket gratis, daftar panduan |
| [worthful.app/support](https://worthful.app/support) | Ya | Sinkronisasi, offline, akun |
| [worthful.app/apps/worthful](https://worthful.app/apps/worthful) | Ya | Ringkasan fitur |
| Halaman panduan per fitur (Overview, Spending & Budget, Bills, dst.) | **Tidak** | Tautannya tidak terbaca saat diambil, jadi tidak ditebak |
| Screenshot App Store | **Tidak** | Gambar dan keterangannya tidak terbaca |

Batasan penting:

- Aplikasi tidak dipasang dan tidak dicoba langsung. Tidak ada akses ke screenshot, jadi **tata letak visual, warna, tipografi, animasi, dan state kosong/memuat/error Worthful tidak dapat diverifikasi.**
- Worthful masih baru: 3 rating di App Store AS (rata-rata 2,7), satu ulasan terlihat. Bukti kepuasan pengguna sangat tipis.
- Di bawah, **[Terverifikasi]** berarti tertulis di sumber di atas; **[Asumsi]** berarti tafsiran saya atas alasan di baliknya.

### 1.2 Temuan per aspek

**Information Architecture.** [Terverifikasi] Empat kelompok inti: *Wallet* (kartu kredit, debit, lainnya termasuk tunai), *Spending* (Transaksi, Anggaran, Statistik, To Review), *Bills* (tagihan & kalender, cicilan, piutang, utang), *Assets* (aset, portofolio, kekayaan bersih, goal). Di atasnya ada halaman *Overview* dengan 17 tile yang bisa diatur. [Asumsi] Pengelompokan menurut pertanyaan pengguna ("uangku di mana", "ke mana perginya", "apa yang harus dibayar", "berapa kekayaanku"), bukan menurut tabel data, membuat setiap halaman punya satu tujuan.

**Navigation System.** [Terverifikasi] iPhone: tiga tombol bulat mengambang di bawah (Halaman, tombol + di tengah, Overview); judul halaman diketuk untuk pindah sub-halaman. iPad/Mac/web lebar: sidebar kiri berisi semua halaman; Mac punya Cmd+N untuk transaksi baru. Web di HP memakai tab bawah dan tombol tambah. [Asumsi] Tombol + yang selalu ada di tengah menjadikan *mencatat* aksi paling murah; navigasi menyesuaikan diri dengan lebar layar, bukan diperkecil.

**Dashboard Experience.** [Terverifikasi] Judul utama situs: "See what's left before you spend." Overview berisi tile berwarna (v2.8), perkiraan saldo (v2.6), rata-rata belanja harian (v2.5), dan streak belanja (v2.10). [Asumsi] Angka pertama yang dicari pengguna bukan saldo total, tapi **sisa yang aman dibelanjakan**. Itu angka yang bisa langsung dipakai untuk keputusan.

**Budgeting Experience.** [Terverifikasi] Batas per kategori; "safe to spend" per hari; status "On pace, or too fast"; jumlah hari tersisa di bulan; anggaran mingguan, bulanan, atau mengikuti tanggal gajian; ulangi/salin anggaran bulan lalu (v2.11). [Asumsi] Membandingkan belanja dengan *waktu yang sudah berlalu* (bukan hanya dengan batas) memberi peringatan lebih awal: 50% terpakai di hari ke-5 berbeda artinya dengan 50% di hari ke-25. Angka per hari mengubah anggaran bulanan yang abstrak menjadi keputusan hari ini.

**Financial Data Visualization dan Insights.** [Terverifikasi] "Every day at a glance": kalender, satu kotak per hari. "Where it went": belanja per kategori, per hari, dan **dibandingkan bulan lalu**. Statistik dengan laporan PDF/Excel. [Asumsi] Perbandingan dengan periode sebelumnya memberi konteks pada angka mentah; kalender harian memperlihatkan pola (akhir pekan, hari gajian) tanpa grafik yang rumit.

**Bills, Account & Balance Management.** [Terverifikasi] Tagihan dan cicilan diurutkan menurut tanggal jatuh tempo, dengan status dibayar/jatuh tempo/lewat; "sisa yang harus dibayar bulan ini"; jeda tagihan 1–3 bulan. Kartu menampilkan sisa limit dan tanggal jatuh tempo. [Asumsi] Yang ditonjolkan adalah *tindakan berikutnya* (bayar apa, kapan), bukan daftar saldo.

**Income, Expense & Transaction Management.** [Terverifikasi] Keypad kalkulator (1.0.27); tarik ke bawah di Transaksi untuk menambah cepat (1.0.16); otomatisasi dari Apple Pay, notifikasi bank, dan struk (Premium); "To Review" sebagai kotak masuk catatan otomatis; transaksi tertunda (2.13); edit kategori massal (2.12). [Asumsi] Hambatan terbesar aplikasi keuangan manual adalah kemalasan mencatat, jadi setiap langkah input dipangkas.

**Interaction Design dan Micro-interactions.** [Terverifikasi] Catatan versi menyebut "animasi dan tombol lebih halus" (2.10), tur singkat untuk pengguna baru dan data demo di "ruang" terpisah (1.0.27, 2.6). Detail animasinya tidak dapat diverifikasi.

**Empty, Loading, Error State.** Tidak dapat diverifikasi. Satu-satunya petunjuk: data demo dan tur awal menggantikan layar kosong; tarik untuk menyegarkan bila sinkronisasi tertinggal ([Terverifikasi], halaman Support).

**Cognitive Load dan Progressive Disclosure.** [Terverifikasi] Overview bisa diatur; sub-halaman tersembunyi di balik judul halaman; fitur lanjutan (portofolio, otomatisasi) terpisah dari alur harian. [Asumsi] Layar utama menjawab satu pertanyaan, detail ada satu ketukan lebih dalam.

**Responsive Design.** [Terverifikasi] iPhone, iPad (sidebar lanskap sejak 2.13), Mac, Android (tablet: dua panel), web (sidebar lebar, tab bawah di HP).

**Accessibility.** [Terverifikasi] Di App Store, pengembang menyatakan aplikasi **belum mendukung** sebagian fitur aksesibilitas. Worthful **bukan** acuan untuk aksesibilitas; Life OS tetap memakai standar WCAG 2.2 AA miliknya sendiri.

**Privasi.** [Terverifikasi] Tanpa login bank, bisa dipakai tanpa akun, data di perangkat pada paket gratis. Prinsip ini sudah sama dengan mode lokal Life OS.

### 1.3 Cara Worthful menyederhanakan informasi keuangan

1. **Satu angka yang bisa dipakai:** "yang tersisa sebelum belanja" dan "aman per hari", bukan sederet total.
2. **Waktu sebagai konteks:** hari tersisa, sesuai rencana atau terlalu cepat, dibandingkan bulan lalu.
3. **Tindakan berikutnya terlihat:** tagihan menurut tanggal jatuh tempo, sisa yang harus dibayar.
4. **Mencatat semurah mungkin:** tombol + selalu ada, keypad, pengisian otomatis.
5. **Detail di lapisan kedua:** halaman per pertanyaan, statistik dan portofolio terpisah dari alur harian.

## 2. Audit modul Keuangan Life OS

### 2.1 Arsitektur dan data

- Next.js 14 App Router, TypeScript, Tailwind, Supabase atau mode lokal (`lifeos:local:<table>`).
- Halaman: `src/app/finance/` → Ringkasan (`page.tsx`), `transactions`, `budget`, `accounts` (Akun & kekayaan: akun, aset, utang), `savings`, `wishlist`.
- Data: `src/lib/data/tables/money.ts`. Tabel `transactions` (expense/income/transfer, `account_id`, `to_account_id`, `is_recurring`, `recurring_interval`), `financial_accounts` (saldo awal per tanggal, arsip, urutan), `budgets` (kategori, `period` mingguan/bulanan/tahunan, `limit_amount`), `assets`, `debts` (`remaining_amount`, `monthly_installment`, `next_due_date`), `wishlist_items`; tabungan di `lifeGoals.ts`.
- Kalkulasi murni: `balances`, `cashflow`, `spendingByCategory`, `budgetRange`, `afterInstallment`.
- Transaksi berulang hanya berupa **penanda**; tidak ada pembuatan otomatis.

### 2.2 Design system yang tersedia

"Lime Clarity" (`docs/DESIGN-SYSTEM.md`): kartu putih tanpa garis, satu kartu hero lime per layar, angka besar Outfit tipis, `StatCard`, `ProgressBar`, `BarChart`, `AnimatedNumber`, `PeriodNavigator`, `SubNav`, `List/ListItem`, `Sheet`, `Field`, `EmptyState/ErrorState/Skeleton`. Pola hero (`HomeHero`) belum dipakai di Keuangan.

### 2.3 Masalah yang ditemukan (lihat `docs/finance-ux/before/`)

| # | Halaman | Masalah | Dampak |
|---|---|---|---|
| A1 | Ringkasan | Empat `StatCard` berbobot sama (saldo, kekayaan, pemasukan, pengeluaran). Tidak ada jawaban "berapa yang masih bisa dibelanjakan". | Hierarki lemah; pengguna harus menghitung sendiri. |
| A2 | Ringkasan | Pemilih periode berada **di bawah** angka yang dikendalikannya. | Hubungan sebab-akibat tidak terbaca. |
| A3 | Ringkasan | Bar kategori tanpa anggaran diskalakan ke kategori terbesar, sedangkan yang beranggaran ke batasnya. Bar hitam penuh "Tagihan" tampak seperti lewat batas padahal tidak punya batas. | Salah baca data. |
| A4 | Ringkasan, Anggaran | Teks "Rp 920.000 dari Rp 1.000.000" terpotong menjadi dua baris di 375 px. | Sulit dipindai. |
| A5 | Ringkasan | Tidak ada perbandingan dengan periode lalu, pola harian, atau cicilan yang akan jatuh tempo (utang dengan `next_due_date` hanya terlihat di halaman Akun). | Insight dan tindakan berikutnya tersembunyi. |
| A6 | Transaksi | Tiga `StatCard` di 375 px membuat angka patah ("Rp 4,\n1 jt"). | Angka tidak terbaca. |
| A7 | Transaksi | Filter tipe, akun, kategori, dan cari memakan ±220 px sebelum transaksi pertama di HP; filter tipe terpotong. | Beban kognitif, konten utama turun. |
| A8 | Anggaran | Badge "Bulanan" diulang di setiap baris; tidak ada indikasi laju (sesuai rencana atau terlalu cepat) maupun jatah per hari. | Anggaran hanya angka statis. |
| A9 | Form transaksi | Kategori dipilih lewat `<select>` (2 ketukan + gulir), tidak diurutkan menurut kebiasaan. | Mencatat lebih lambat dari perlu. |

Yang sudah baik dan **dipertahankan**: satu form untuk ketiga jenis transaksi, default akun dan tipe terakhir, hapus dengan Urungkan, saldo awal per tanggal, biaya admin transfer, ekspor CSV, empat state di setiap halaman, tidak ada pelanggaran axe serius, tanpa gulir horizontal.

### 2.4 UX Gap Analysis

| Prinsip Worthful | Life OS sebelum | Kesenjangan | Adaptasi |
|---|---|---|---|
| Sisa yang aman dibelanjakan sebagai angka utama | Empat total setara | Besar | Kartu hero "Sisa anggaran" + jatah per hari + hari tersisa |
| Laju: sesuai rencana atau terlalu cepat | Hanya batas 80% / 100% | Besar | Status laju dihitung dari waktu yang sudah lewat, penanda "seharusnya" di bar |
| Dibandingkan bulan lalu | Tidak ada | Sedang | Perubahan per kategori vs periode sebelumnya |
| Setiap hari sekilas (kalender) | Tidak ada | Sedang | Kalender belanja harian di Ringkasan bulanan |
| Tagihan menurut jatuh tempo | Hanya di halaman Akun | Sedang | Blok "Jatuh tempo" dengan tombol Bayar di Ringkasan |
| Mencatat cepat | Form lengkap, kategori dropdown | Kecil | Kategori sebagai chip, urut menurut yang paling sering dipakai |
| Detail di lapisan kedua | Filter selalu terbuka | Kecil | Filter akun/kategori di balik tombol Filter |
| Kartu dan limit, kurs, otomatisasi bank | — | Di luar lingkup | Tidak diadaptasi (perlu perubahan data atau layanan luar) |

## 3. Strategi

Prinsip yang dipakai, disesuaikan dengan Life OS:

1. **Jawab dulu "berapa yang masih bisa dibelanjakan".** Satu kartu hero lime per layar (aturan design system), dipakai di Ringkasan dan Anggaran.
2. **Konteks waktu di setiap angka anggaran:** hari tersisa, jatah per hari, sesuai rencana atau terlalu cepat, dan selisih dengan periode lalu.
3. **Tindakan berikutnya terlihat:** cicilan yang jatuh tempo bulan ini, langsung bisa dibayar.
4. **Kurangi kartu, bukan informasi:** empat `StatCard` diringkas menjadi hero + dua tile; tiga kartu di Transaksi menjadi satu strip.
5. **Progressive disclosure:** filter sekunder disembunyikan dengan jumlah filter aktif tetap terlihat.
6. **Mencatat lebih cepat** tanpa mengubah data: chip kategori yang diurutkan menurut frekuensi.

Yang sengaja **tidak** diambil: kartu bergambar bank, tile berwarna-warni (bertentangan dengan "satu warna jenuh"), 17 tile yang bisa diatur (menambah beban), streak belanja (gamifikasi tanpa data yang cukup), otomatisasi bank (mengirim data ke luar).

## 4. Rencana implementasi

### 4.1 Information Architecture

Navigasi modul **tidak berubah** (Ringkasan · Transaksi · Anggaran · Akun & kekayaan · Tabungan · Wishlist) agar kebiasaan dan tautan lama tetap berlaku. Yang berubah adalah urutan isi Ringkasan:

```
Ringkasan
├─ Pemilih periode            (dipindah ke atas: mengendalikan semua di bawahnya)
├─ Hero: Sisa anggaran         · jatah/hari · hari tersisa · status laju
│        (tanpa anggaran: Selisih pemasukan − pengeluaran)
├─ Tile Arus kas               · pemasukan, pengeluaran, vs periode lalu
├─ Tile Saldo                  · saldo semua akun, kekayaan bersih
├─ Ke mana uangnya             · kategori, batas, perubahan vs periode lalu
├─ Jatuh tempo                 · cicilan bulan ini (Bayar)        [jika ada]
├─ Kalender belanja harian     · satu kotak per hari              [periode Bulan]
└─ Akun | Transaksi terakhir
```

### 4.2 User flow yang diusulkan

- **Cek harian (≤ 5 detik):** buka Keuangan → hero menjawab sisa, jatah hari ini, dan apakah laju aman. Tidak perlu membuka halaman lain.
- **Mencatat:** Catat transaksi → nominal (fokus otomatis) → ketuk chip kategori (yang tersering di depan) → Simpan. Dari 4 ketukan + gulir menjadi 3 ketukan.
- **Membayar cicilan:** Ringkasan → blok Jatuh tempo → Bayar → konfirmasi nominal dan akun → transaksi pengeluaran dibuat, sisa utang dan tanggal berikutnya diperbarui (logika sama dengan halaman Akun).
- **Memeriksa anggaran:** Anggaran → hero sisa bulan ini → setiap kategori menunjukkan sisa, jatah/hari, dan penanda "seharusnya" di bar.

### 4.3 Halaman dan komponen terdampak

| File | Perubahan |
|---|---|
| `src/lib/data/tables/money.ts` | Fungsi murni baru: `budgetPace`, `dailySpending`, `previousRange`, `dueDebts`. Tidak ada perubahan skema. |
| `src/components/finance/LeftToSpendHero.tsx` | Baru: kartu hero sisa anggaran / selisih |
| `src/components/finance/CategoryBreakdown.tsx` | Baru: kategori dengan batas dan perubahan vs periode lalu |
| `src/components/finance/SpendingCalendar.tsx` | Baru: kalender belanja harian (tabel aksesibel) |
| `src/components/finance/DueList.tsx` | Baru: cicilan jatuh tempo dengan tombol Bayar |
| `src/components/finance/usePayInstallment.ts` | Baru: logika bayar cicilan, dipindah dari halaman Akun agar dipakai dua halaman |
| `src/components/finance/CategoryPicker.tsx` | Baru: chip kategori (radiogroup) |
| `src/app/finance/page.tsx` | Tata ulang Ringkasan |
| `src/app/finance/budget/page.tsx` | Hero, laju per kategori, kelompok per periode |
| `src/app/finance/transactions/page.tsx` | Strip ringkasan, filter dalam disclosure |
| `src/app/finance/accounts/page.tsx` | Memakai `usePayInstallment` (perilaku sama) |
| `src/components/finance/TransactionSheet.tsx` | `CategoryPicker` |
| `src/lib/i18n/{id,en}.ts` | Kunci teks baru |

### 4.4 Prioritas

1. **P1:** hero sisa anggaran + laju (Ringkasan, Anggaran); perbaikan bar kategori (A3, A4).
2. **P1:** strip ringkasan dan filter Transaksi (A6, A7).
3. **P2:** jatuh tempo di Ringkasan; perbandingan periode lalu.
4. **P2:** chip kategori di form.
5. **P3:** kalender belanja harian.

### 4.5 Risiko

| Risiko | Mitigasi |
|---|---|
| Angka hero salah (anggaran beda periode, transfer ikut terhitung) | Hanya anggaran yang periodenya sama dengan periode tampilan; transfer tidak dihitung (sama dengan `cashflow`); dicek dengan data contoh yang dihitung manual |
| Logika bayar cicilan berubah saat dipindah | Kode dipindah apa adanya ke hook; halaman Akun memakai hook yang sama |
| Kategori lama/kustom hilang dari form | `CategoryPicker` memakai `categoriesFor(type, used)` yang sama dan selalu memuat kategori terpilih |
| Regresi tampilan modul lain | Hanya file Keuangan dan kunci i18n baru yang disentuh; `npm run check` |
| Data pengguna | Tidak ada perubahan tabel, kolom, atau format localStorage, jadi tidak perlu migrasi |

### 4.6 Acceptance criteria

- [x] Ringkasan menampilkan sisa anggaran, jatah per hari, hari tersisa, dan status laju untuk periode berjalan; periode lalu menampilkan hasil akhirnya.
- [x] Tanpa anggaran, hero menampilkan selisih pemasukan − pengeluaran dan ajakan mengatur anggaran.
- [x] Bar kategori tanpa anggaran tidak lagi tampak seperti batas penuh; setiap kategori menunjukkan perubahan vs periode sebelumnya.
- [x] Cicilan yang jatuh tempo sampai akhir bulan muncul di Ringkasan dan bisa dibayar; hasilnya sama dengan membayar dari halaman Akun.
- [x] Transaksi: angka ringkasan tidak patah di 375 px; filter akun/kategori tersembunyi dengan jumlah filter aktif terlihat.
- [x] Anggaran: setiap kategori menunjukkan sisa, jatah per hari (periode berjalan), dan penanda laju.
- [x] Form: kategori dipilih dengan satu ketukan; kategori lama/kustom tetap ada.
- [x] Empat state (memuat, error, kosong, terisi) tetap ada di setiap halaman.
- [x] 375 px dan 1280 px, terang dan gelap: tanpa gulir horizontal, tanpa pelanggaran axe serius/kritis.
- [x] `npm run check` lolos.

## 5. Hasil implementasi

### 5.1 Yang berubah

| Area | Sebelum | Sesudah |
|---|---|---|
| Ringkasan: angka utama | Empat kartu setara | Kartu hero **Sisa anggaran** (sisa, dari batas, status laju, jatah per hari, hari tersisa, garis tick dengan penanda "seharusnya"). Tanpa anggaran: **Selisih** pemasukan − pengeluaran + tombol Atur anggaran. |
| Ringkasan: kartu lain | Saldo, kekayaan, pemasukan, pengeluaran | Dua tile: *Pengeluaran* (vs periode lalu, pemasukan di bawahnya) dan *Saldo semua akun* (jumlah akun, kekayaan bersih di bawahnya). Tidak ada angka yang hilang. |
| Ringkasan: periode | Di bawah kartu | Di atas semua yang dikendalikannya |
| Kategori | Bar campur skala | **Ke mana uangnya**: bar berbatas diukur ke batasnya; tanpa batas ditulis "Tanpa batas · x% dari total"; perubahan vs periode lalu per kategori |
| Jatuh tempo | Hanya di Akun | Blok **Jatuh tempo** di Ringkasan (cicilan sampai akhir bulan, total yang perlu dibayar, tombol Bayar) |
| Pola harian | Tidak ada | **Belanja harian**: kalender satu kotak per hari (periode Bulan), rata-rata per hari, legenda |
| Transaksi | 3 kartu (angka patah di HP), 4 filter selalu terbuka | Satu strip ringkasan; cari + tombol **Filter · n**; tipe, akun, kategori di panel lipat dengan **Hapus filter** |
| Anggaran | 2 kartu, badge periode di tiap baris | Hero yang sama; dikelompokkan per periode; tiap baris: sisa/lewat, bar dengan penanda laju, "x dari y", status laju, jatah per hari |
| Form transaksi | Kategori `<select>` | **Chip kategori** (radio asli), yang paling sering dipakai di depan, 8 terlihat + "Tampilkan semua"; hanya kategori milik tipe transaksi itu |
| Bayar cicilan | Logika di halaman Akun | Dipindah ke `usePayInstallment` dan dipakai Akun + Ringkasan; perilakunya sama |

Tidak ada perubahan tabel, kolom, format localStorage, rute, atau navigasi. Tidak ada fitur yang dihapus.

### 5.2 File

Diubah: `src/app/finance/page.tsx`, `src/app/finance/transactions/page.tsx`, `src/app/finance/budget/page.tsx`, `src/app/finance/accounts/page.tsx`, `src/components/finance/TransactionSheet.tsx`, `src/lib/data/tables/money.ts`, `src/lib/i18n/id.ts`, `src/lib/i18n/en.ts`.

Baru: `src/components/finance/LeftToSpendHero.tsx`, `CategoryBreakdown.tsx`, `SpendingCalendar.tsx`, `DueList.tsx`, `CategoryPicker.tsx`, `usePayInstallment.ts`; dokumen ini; screenshot di `docs/finance-ux/`.

### 5.3 Pengujian

Mode lokal (`npm run dev` tanpa variabel Supabase), Chrome lewat Playwright, data contoh hanya di localStorage browser uji, tanggal 10 Des 2026, `reduce motion` aktif.

| Uji | Hasil |
|---|---|
| `npm run check` (lint, typecheck, build) | Lolos |
| axe (serious/critical) + gulir horizontal + error konsol: 6 halaman Keuangan × 375/1280 × terang/gelap (24 kombinasi) | 0 masalah (`docs/finance-ux/after/_report.json`) |
| State kosong (Ringkasan, Transaksi, Anggaran) dan Ringkasan tanpa anggaran | 0 masalah (`after-empty/`, `after-no-budget/`) |
| Alur end-to-end, HP dan desktop (`after/flows/_flows.json`) | 26/26 lolos |

Alur yang diuji: angka hero (Rp 1.975.000 sisa, ± Rp 89.773/hari, 22 hari, "Terlalu cepat"), dihitung ulang manual dari data contoh; catat pengeluaran lewat chip kategori → tersimpan dan hero turun menjadi Rp 1.925.000; bayar cicilan dari Ringkasan → transaksi tercatat, sisa utang Rp 6.000.000, jatuh tempo berikutnya 15 Jan 2027, blok Jatuh tempo hilang; filter tipe, hitungan "Filter · 1", hapus filter; tidak ada error halaman.

### 5.4 Keterbatasan

- Riset Worthful hanya dari halaman publik; panduan per fitur dan screenshot tidak terbaca, jadi tata letak visual Worthful **tidak** ditiru dan tidak diklaim.
- "Sisa anggaran" hanya menghitung kategori yang punya batas di periode itu (sama dengan perilaku lama "Sisa anggaran"). Pengeluaran tanpa batas terlihat di "Ke mana uangnya" dan di bagian "Pengeluaran tanpa anggaran".
- Periode Kuartal tidak punya anggaran, jadi hero menampilkan Selisih.
- Transaksi berulang masih berupa penanda; "Jatuh tempo" hanya berisi cicilan utang yang punya tanggal jatuh tempo.
- Pengujian di mode lokal; mode Supabase memakai adapter yang sama tanpa perubahan, tetapi tidak diuji dengan akun sungguhan.
- Uji pembaca layar manual (NVDA/VoiceOver) belum dilakukan; yang dijalankan adalah axe.

### 5.5 Rekomendasi berikutnya

1. **Tagihan rutin**: buat kejadian berikutnya dari transaksi berulang agar ikut muncul di "Jatuh tempo" (perlu keputusan pemilik soal pembuatan otomatis).
2. **Siklus gajian**: anggaran yang mulai di tanggal gajian, seperti di Worthful (perlu kolom baru + migrasi).
3. **Salin anggaran bulan lalu** dalam satu ketukan.
4. **Ketuk hari di kalender** untuk membuka transaksi hari itu (perlu filter tanggal di halaman Transaksi).
5. **Kategori default** mengikuti yang terakhir dipakai per tipe, seperti akun.
