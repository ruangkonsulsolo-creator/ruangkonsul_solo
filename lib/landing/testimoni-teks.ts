/**
 * Kotak testimoni teks (bintang + kutipan + nama) di halaman Cek Plagiarisme.
 *
 * Isi HANYA dengan ulasan customer sungguhan (mis. dari chat WhatsApp yang
 * sudah mereka setujui untuk ditampilkan). Nama boleh disingkat, mis. "Rani P.".
 * Kalau daftar ini kosong, bagian kotak testimoni otomatis tidak tampil.
 *
 * Contoh satu baris:
 *   { nama: "Rani P.", kampus: "UNS", layanan: "Jasa Parafrase", teks: "Hasilnya rapi, sitasi aman.", bintang: 5 },
 */
export type TestimoniTeks = { nama: string; kampus?: string; layanan?: string; teks: string; bintang?: number };

export const TESTIMONI_TEKS: TestimoniTeks[] = [
  // Jasa Parafrase: rangkuman pemilik dari chat klien (Des 2026). Simpan chat aslinya sebagai bukti.
  { nama: "Diana", kampus: "ITS", layanan: "Jasa Parafrase", teks: "Wah terima kasih banyak kak, proposal saya sudah di-ACC sama pembimbing saya. Recommended sekali!", bintang: 5 },
  { nama: "Razzan", kampus: "UNY", layanan: "Jasa Parafrase", teks: "Kak terima kasih yaa udah dibantu nurunin Turnitin, tadi saya cek di kampus 20%, udah bisa dicetak 🙏🥰", bintang: 5 },
  { nama: "Tristan S.", kampus: "UI", layanan: "Jasa Parafrase", teks: "RUANGKONSULL TERDEBESTTTT!!! Original bener, bisa sampai 10% parafrasenya, makasih min 🥰🥰🥰", bintang: 5 },
  { nama: "Chelsea", kampus: "UNS", layanan: "Jasa Parafrase", teks: "Makasih Kak Arel, sudah turun ya kak, sudah bisa masuk kampus dan aman.. mantap!", bintang: 5 },
  // Diambil dari chat WhatsApp customer (Des 2026), dipersingkat tanpa mengubah makna.
  { nama: "Julio", kampus: "UGM", layanan: "Bimbingan Skripsi", teks: "Terima kasih atas bantuan, waktu, dan dukungan kakak-kakak Ruang Konsul selama penyusunan skripsi. Akhirnya saya dinyatakan lulus.", bintang: 5 },
  { nama: "Athala", kampus: "UI", layanan: "Bimbingan Skripsi", teks: "Revisi sudah di-ACC dosen penguji 1. Bantu bab 4 dan 5, update dadakan pun langsung kelar. Recommended banget!", bintang: 5 },
  { nama: "Inas", kampus: "UNJ", layanan: "Bimbingan Proposal", teks: "Alhamdulillah aman, kak! Topikku layak lanjut kata dosen penguji. Thank you so much for your help.", bintang: 5 },
  { nama: "Rasyid", kampus: "UGM", layanan: "Bimbingan Tesis", teks: "Hari ini saya sudah melaksanakan sidang tesis 1, dengan keterangan lulus dengan revisi.", bintang: 5 },
];
