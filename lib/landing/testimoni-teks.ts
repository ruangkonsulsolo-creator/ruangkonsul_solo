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

export const TESTIMONI_TEKS: TestimoniTeks[] = [];
