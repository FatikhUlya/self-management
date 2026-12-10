# Parser: cara menambah dan memperbarui

Parsing dilakukan **deterministik**: regex dan aturan di [parse.ts](../../src/lib/finance-automation/parse.ts). Tidak ada AI.

## Dua tingkat

1. **Parser khusus** (`PROVIDER_PARSERS`): satu per penyedia per kanal, misalnya `bca-email@1` atau `dana-notif@1`.
   - Hanya ditulis dari **contoh pesan asli yang sudah dianonimkan**.
   - Confidence 0,9–1, sehingga hasilnya tercatat otomatis.
   - **Yang sudah ada** (dari contoh asli pemilik, 10 Des 2026; contoh anonimnya ada di `scripts/finance-fixtures/`):

     | Parser | Format | Hasil |
     |---|---|---|
     | `bca-email@1` | Email myBCA berbahasa Inggris (`Status :`, `Transaction Type :`, `Amount : IDR …`, `Reference No. :`) | **Top Up Pocket**: dua event, keluar dari rekening utama (4 digit terakhir *Source of Fund*) dan masuk ke pocket (nama *Beneficiary Pocket*). Mesin menjadikannya satu transfer, atau mengabaikan keduanya bila pocket berada di akun yang sama. Jenis transaksi lain dengan tata letak yang sama dibaca dengan confidence 0,7, jadi masuk Cek sampai ada contohnya. |
     | `jago-email-send@1` | Email Jago "Kamu baru saja mengirimkan uang" (`Dari`, `Ke`, `Jumlah`, `Status Transaksi`, `Nama Acquirer`, `ID Terminal`) | Ada *Nama Acquirer* atau *ID Terminal*: pembayaran QRIS, dicatat sebagai pengeluaran ke merchant di baris pertama *Ke* (nomor di belakangnya dibuang). Tanpa itu: kirim uang (`transfer_out`), jadi mesin menunggu sisi lainnya bila ke rekening sendiri. Akun dari 4 digit terakhir *Dari*. Contoh belum memuat nomor referensi, jadi duplikat dicegah lewat ID email Gmail. |
     | `jago-email-debit@1` | Email Jago "transaksi sebesar Rp… menggunakan kartu debit Jago" | Pengeluaran tanpa merchant (email tidak menyebutnya), judul "Kartu debit Jago", kategori Lainnya. Masuk ke akun tautan `jago` tanpa penanda. |
     | `bca-notif@1` | Notifikasi myBCA "Financial Diary": `You spent IDR 1,000.00 at <merchant>.` | Pengeluaran. Merchant "Payment" (dipakai myBCA saat tidak ada nama) dibuang, judulnya "Pembayaran myBCA". Jika email BCA untuk transaksi yang sama juga masuk, keduanya digabung (duplikat lintas kanal, 15 menit). |
     | `seabank-notif@1` | Notifikasi SeaBank "Pembayaran QRIS berhasil": `Pembayaran QRIS untuk <merchant> sebesar 2.000 telah berhasil.` | Pengeluaran ke merchant. |
     | `dana-bisnis-notif@1` | Notifikasi DANA Bisnis "Pembayaran Masuk": `Rp1.000 diterima di <toko>.` | Pemasukan kategori Bisnis di akun tautan `dana` (pemilik memilih DANA Bisnis dicatat di akun DANA). Pembayaran dari rekening sendiri ke toko sendiri menjadi transfer lewat aturan *nama toko → transfer ke DANA* (migrasi 033), apa pun urutan datangnya kedua sisi. |
     | `btn-email@1` | Email BTN Mobile "QR Payment" (`Pembayaran Ke`, `Nominal`, `Total`, `Nomor Referensi`) | Pengeluaran sebesar *Total*, merchant tanpa akhiran ` - 0993`, referensi. |

   - Email hanya dicatat otomatis jika alamat pengirimnya ada di `VERIFIED_SENDERS` (BCA: `bca@bca.co.id`, BTN: `balebybtn@btn.co.id`, Jago: `noreply@jago.com`). Nama tampilan saja ("BCA <alamat lain>"), alamat lain dari bank yang sama, atau email yang hanya menyebut banknya di isi: confidence dibatasi 0,7 dan masuk Cek. Ini untuk berjaga-jaga terhadap email palsu.
   - Catatan kaki keamanan bank ("jangan berikan PIN/OTP") tidak membuat email transaksi yang formatnya dikenali dibuang. Kalimat seperti itu dihapus dari potongan teks yang disimpan. Salam pembuka yang memuat nama juga dihapus.
2. **Parser umum** (`generic@1`) untuk semua pesan lain. Ia membaca:
   - nominal (`Rp`, `IDR`, titik/koma ribuan);
   - arah uang dari kata kunci (masuk/diterima/kredit vs keluar/bayar/debit/transfer ke);
   - top up, refund, cashback, bunga, biaya admin;
   - status (berhasil/pending/gagal/dibatalkan/reversal);
   - merchant setelah "ke"/"di"/"merchant";
   - nomor referensi;
   - saldo ("saldo akhir");
   - penanda rekening (4 digit terakhir) atau nama kantong.

   **Confidence-nya maksimal 0,6**, jadi semua hasilnya masuk **Cek**. Format yang tidak dikenal tidak pernah tercatat diam-diam.

## Yang dibutuhkan dari pemilik

Untuk setiap penyedia dan kanal yang dipakai, kirim **2–5 contoh**: pembayaran, uang masuk, transfer keluar, top up, dan biaya admin jika ada.

- **Email:** alamat pengirim (*From*), subjek, dan isi teks. Cukup salin teks; tidak perlu file `.eml`.
- **Notifikasi:** nama aplikasi, judul, dan teks notifikasi. Bisa dari tangkapan layar yang diketik ulang, atau dari log MacroDroid.

Sebelum dikirim, **anonimkan** isinya:

- ganti nama orang dengan `NAMA`;
- ganti nomor rekening dengan `••••1234` (4 digit terakhir boleh tetap);
- ganti nomor HP dan email;
- ganti nomor referensi dengan pola yang sama panjang, misalnya `REF0000000000`;
- **nominal dan susunan kalimat jangan diubah**, karena keduanya yang dibaca parser.

Jangan kirim OTP, PIN, atau kata sandi.

## Menambah parser khusus

1. Simpan contohnya di `scripts/finance-fixtures/<provider>-<channel>-<n>.txt` (sudah dianonimkan).
2. Tambahkan objek `ProviderParser` di `PROVIDER_PARSERS`:

```ts
{
  name: 'dana-notif@1',
  provider: 'dana',
  channel: 'notification',
  parse(text) {
    const m = /^…pola persis dari contoh…$/m.exec(text);
    if (!m) return null; // bukan format ini → parser umum yang mengambil alih
    return { kind: 'expense', amount: toDecimal(m[1]), merchant: m[2], confidence: 0.95 };
  },
}
```

3. Tambahkan uji di `scripts/test-finance-automation.mjs`: contoh → hasil yang diharapkan, termasuk nominal persis.
4. Jalankan `npm run test:automation`.
5. **Saat format berubah:** buat versi baru (`dana-notif@2`) dan biarkan versi lama, karena email lama bisa masih dikirim ulang lewat `syncHistory`. Kolom `parser` di setiap event mencatat versi mana yang membacanya.

## AI sebagai cadangan (belum aktif)

Prompt mengizinkan AI hanya sebagai cadangan. Fallback ini **tidak** dipasang, karena:

- mengirim teks transaksi ke layanan luar memerlukan persetujuan pemilik (aturan proyek);
- AI tidak boleh menebak nominal.

Jika nanti diinginkan, desainnya:

1. Hanya untuk event di Cek dengan alasan `low_confidence`, dan hanya setelah pemilik menekan tombol.
2. Teks yang dikirim sudah disamarkan.
3. AI hanya boleh mengembalikan field yang **tertulis persis** di teks. Nominal dari AI dicocokkan ulang dengan regex terhadap teks asli dan ditolak bila tidak ada.
4. Hasilnya tetap masuk Cek untuk dikonfirmasi.
