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
  // Diambil dari chat WhatsApp customer (Des 2026), dipersingkat tanpa mengubah makna.
  { nama: "Julio", kampus: "UGM", layanan: "Bimbingan Skripsi", teks: "Terima kasih atas bantuan, waktu, dan dukungan kakak-kakak Ruang Konsul selama penyusunan skripsi. Akhirnya saya dinyatakan lulus.", bintang: 5 },
  { nama: "Athala", kampus: "UI", layanan: "Bimbingan Skripsi", teks: "Revisi sudah di-ACC dosen penguji 1. Bantu bab 4 dan 5, update dadakan pun langsung kelar. Recommended banget!", bintang: 5 },
  { nama: "Inas", kampus: "UNJ", layanan: "Bimbingan Proposal", teks: "Alhamdulillah aman, kak! Topikku layak lanjut kata dosen penguji. Thank you so much for your help.", bintang: 5 },
  { nama: "Rasyid", kampus: "UGM", layanan: "Bimbingan Tesis", teks: "Hari ini saya sudah melaksanakan sidang tesis 1, dengan keterangan lulus dengan revisi.", bintang: 5 },
];
