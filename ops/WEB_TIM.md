# Web Tim AI — tim.ruangkonsul.id

Satu kode dengan website utama. Login memakai akun admin/superadmin + kode akses admin.

| Menu | Siapa | Isi |
|---|---|---|
| Inbox WhatsApp (Arel) | owner, admin | Chat klien dari nomor WA Business, saran balasan AI sekali klik, balas cepat (sapaan, pricelist, dll.), label hot/warm/cold/klien, centang "setuju promo" |
| Broadcast (Arel) | admin menyusun, **owner menyetujui** | Kirim template promo resmi ke kontak berlabel yang sudah setuju promo, bertahap ±8 pesan/detik |
| Kontak & Leads (Arel) | owner, admin | Impor CSV Google Contacts, tarik leads dari website |
| Callista | owner: chat & perintah langsung; admin: ajukan tugas (butuh persetujuan owner) | Diteruskan ke Callista (Hermes) di VPS lewat jembatan |
| Calva | owner & admin lihat; fee & anggota khusus owner | Jadwal mentor, absensi, kinerja admin, rekrutmen, fee/komisi |

## Pemasangan

1. **Database**: jalankan `supabase/migrations/060_tim_ai.sql` di Supabase SQL Editor.
2. **Domain**: Vercel → project ruangkonsul-solo → Settings → Domains → tambah `tim.ruangkonsul.id`, lalu ikuti petunjuk DNS-nya.
3. **Callista**: di VPS jalankan `sudo bash ~rks/rks/ruangkonsul_solo/ops/agents/pasang-jembatan.sh`, lalu tempel `CALLISTA_JEMBATAN_KEY` yang dicetak ke env Vercel dan redeploy.
4. **WhatsApp API resmi (coexistence, nomor sekarang tetap dipakai di HP)**:
   - Coexistence hanya bisa lewat penyedia resmi Meta (Solution Partner/Tech Provider). Kode ini memakai **360dialog** (±€49/bulan per nomor, biaya pesan Meta diteruskan tanpa markup).
   - Syarat: aplikasi WA Business versi terbaru, sudah aktif ≥7 hari, nomor tidak tersambung ke Meta Business Suite inbox / Business AI.
   - Daftar di app.360dialog.com → Connect number → pilih **sambungkan akun WhatsApp Business app yang sudah ada** → scan QR dari HP admin → setujui sinkron riwayat chat.
   - Buat API key di 360dialog Hub. Env Vercel (Sensitive, Production):
     - `WA_PROVIDER=360dialog`
     - `D360_API_KEY=…`
     - `WA_WEBHOOK_KEY=` string acak ≥32 karakter
   - Pasang webhook: `POST https://waba-v2.360dialog.io/v1/configs/webhook` dengan header `D360-API-KEY` dan body
     `{"url":"https://ruangkonsul.id/api/wa/webhook","headers":{"x-rks-key":"<WA_WEBHOOK_KEY>"}}`.
     Webhook harus terpasang **sebelum** sinkron riwayat (riwayat 6 bulan dikirim sekali dalam 24 jam pertama).
   - Buat template promo (kategori Marketing) di 360dialog Hub / WhatsApp Manager, lalu di web tekan **Sinkron template**.
   - Alternatif Meta langsung (nomor baru tanpa aplikasi HP): `WA_PROVIDER=meta`, `WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_WABA_ID`, `META_APP_SECRET`, `WA_VERIFY_TOKEN`.

## Aturan WhatsApp yang ditegakkan web

- Pesan bebas hanya bila klien menulis < 24 jam lalu; di luar itu hanya template (berbayar) atau balas dari HP.
- Broadcast hanya ke kontak yang dicentang **setuju promo**, dan selalu menunggu persetujuan owner.
- Setelah coexistence aktif, broadcast list di aplikasi WA Business menjadi read-only; broadcast pindah ke web.
