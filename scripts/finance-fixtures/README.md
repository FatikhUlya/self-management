# Contoh pesan bank (dianonimkan)

Teks yang terlihat dari email asli pemilik. Nama diganti `NAMA`; nomor rekening, nomor referensi dan ID transaksi diganti angka palsu dengan bentuk yang sama. Nominal dan susunan kalimat tidak diubah. Dipakai `npm run test:automation`.

| File | Sumber | Parser |
|---|---|---|
| `bca-email-pocket-topup.txt` | Email myBCA, Top Up Pocket (autodebet) | `bca-email@1` |
| `btn-email-qr-payment.txt` | Email BTN Mobile, QR Payment | `btn-email@1` |
| `jago-email-send-qris.txt` | Email Jago "Kamu baru saja mengirimkan uang" ke merchant QRIS (berhenti di *ID Terminal*, sesuai screenshot). Lokasi merchant diganti `KOTA`. | `jago-email-send@1` |
| `jago-email-debit-card.txt` | Email Jago, transaksi kartu debit | `jago-email-debit@1` |
