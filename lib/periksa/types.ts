/**
 * Pemeriksaan naskah: cek kemiripan, indikasi gaya AI, dan parafrase.
 *
 * Catatan penting soal penamaan: hasil di sini BUKAN laporan Turnitin.
 * Turnitin tidak menjual akses API untuk layanan pihak ketiga, dan
 * memakai namanya untuk hasil dari penyedia lain menyesatkan pembeli
 * sekaligus menyentuh merek dagang orang. Di seluruh kode dan antarmuka,
 * sebut apa adanya: "cek kemiripan" dan "indikasi gaya AI".
 *
 * Tidak ada "humanizer" di sini, dan itu disengaja. Alat semacam itu
 * gunanya satu: membuat tulisan mesin lolos dari pendeteksi AI kampus.
 * Menjualnya kepada mahasiswa yang sedang menyusun skripsi berarti
 * menjual alat bantu kecurangan akademik — bertentangan dengan janji
 * layanan ini sendiri ("kamu tetap penulis karyamu") dan dengan UU No. 20
 * Tahun 2003 Pasal 25 ayat (2) dan Pasal 70, yang mengancam pidana
 * perolehan gelar lewat kecurangan. Parafrase berbeda: menyusun ulang
 * kalimat sumber dengan bahasa sendiri lalu tetap menyitasinya adalah
 * keterampilan akademik yang memang diajarkan.
 */

export type JenisPeriksa = "kemiripan" | "ai" | "parafrase";

/**
 * Tarif per 1.000 kata, dalam rupiah.
 *
 * ── DASAR PENETAPAN ───────────────────────────────────────────────────────
 *
 * Lantai margin kotor 45% setelah biaya API dan biaya QRIS (0,7%), pada
 * kurs Rp18.000/USD (Oktober 2026).
 *
 *   kemiripan  modal ±Rp1.800 (Originality.ai, 2 kredit/100 kata)   -> 44,8%
 *   ai         modal ±Rp1.656 (GPTZero Professional, bayar bulanan) -> 62,5%
 *   parafrase  modal ±Rp25    (Gemini Flash-Lite / GPT-4o mini)     -> 97,6%
 *
 * Tagihan bulanan GPTZero hampir dua kali lipat tagihan tahunan per katanya
 * (Rp1.656 berbanding Rp900 per 1.000 kata, sama-sama paket Professional
 * 500.000 kata/bulan). Pindah ke tahunan begitu volumenya stabil menaikkan
 * margin cek AI dari 62,5% ke 79,3% tanpa menyentuh harga jual.
 *
 * Tarif ai dan parafrase ditetapkan pemilik di atas lantai 45%, bukan
 * dihitung mundur dari modal. Parafrase khususnya: modalnya nyaris nol,
 * jadi harganya ditentukan nilai bagi pembeli, bukan modal. Angka 45%
 * diperlakukan sebagai lantai, bukan target.
 *
 * Modal API berubah sewaktu-waktu dan kurs ikut bergerak. Tinjau ulang angka
 * di bawah setiap kali tagihan penyedia berubah, dan hitung dari tagihan
 * sebenarnya — bukan dari harga etalase vendor.
 */
export const TARIF: Record<JenisPeriksa, number> = {
  kemiripan: 3300,
  ai: 4500,
  parafrase: 1500,
};

/** Di bawah ini teks terlalu pendek untuk memberi hasil yang berarti. */
export const MIN_KATA = 150;

/** Batas atas sekali kirim, supaya biaya dan waktu proses terkendali. */
export const MAKS_KATA = 20_000;

/**
 * Batas kata per jenis. Cek AI dibatasi 7.000 kata sekali cek (paket ZeroGPT
 * Beginner: naskah dipecah jadi maks. 2 bagian, tetap cepat dan murah).
 */
export const MAKS_KATA_JENIS: Record<JenisPeriksa, number> = {
  kemiripan: MAKS_KATA,
  ai: 7_000,
  parafrase: MAKS_KATA,
};

export function maksKata(jenis: JenisPeriksa): number {
  return MAKS_KATA_JENIS[jenis] ?? MAKS_KATA;
}

/** Pembulatan tagihan ke atas per 1.000 kata, minimal satu satuan. */
export function hitungBiaya(
  jumlahKata: number,
  jenis: JenisPeriksa,
  tarif: Record<JenisPeriksa, number> = TARIF,
  /** Biaya minimum per pemeriksaan (mis. cek AI Rp5.000 di bawah 5.000 kata). */
  minimum?: Partial<Record<JenisPeriksa, number>>
): number {
  const satuan = Math.max(1, Math.ceil(jumlahKata / 1000));
  return Math.max(minimum?.[jenis] ?? 0, satuan * tarif[jenis]);
}

export function hitungKata(teks: string): number {
  const bersih = teks.trim();
  if (!bersih) return 0;
  return bersih.split(/\s+/).length;
}

// ─── Hasil ───────────────────────────────────────────────────────────────────

export type SumberMirip = {
  judul: string;
  url: string | null;
  /** Persentase bagian naskah yang cocok dengan sumber ini. */
  persen: number;
  /** Kutipan yang cocok, untuk ditunjukkan ke pengguna. */
  cuplikan: string;
};

export type HasilKemiripan = {
  /** 0–100. Persentase teks yang punya padanan di sumber lain. */
  persen: number;
  sumber: SumberMirip[];
  /**
   * Bagian yang mirip TAPI sudah bersitasi. Ini penting: kutipan yang
   * dikutip dengan benar tetap terhitung mirip, dan mahasiswa sering
   * panik melihat angka totalnya tanpa tahu sebagian besar sah.
   */
  persenBersitasi: number;
};

export type HasilAI = {
  /**
   * 0–100, indikasi saja.
   *
   * Angka ini TIDAK boleh disajikan sebagai vonis. Detektor AI punya
   * tingkat salah-tuduh yang nyata, terutama pada penulis yang bahasa
   * Inggrisnya bukan bahasa pertama dan pada tulisan akademik yang
   * memang bergaya formal dan berpola. Selalu tampilkan bersama
   * `peringatan` di bawah.
   */
  skor: number;
  /** Kalimat-kalimat yang paling memicu skor, untuk ditinjau manusia. */
  bagianDitandai: { teks: string; skor: number }[];
  peringatan: string;
  /**
   * Rujukan pemeriksaan di sisi penyedia (mis. id deteksi ZeroGPT), untuk
   * mengambil laporan PDF resmi penyedia. Satu id per potongan naskah.
   */
  rujukan?: { penyedia: "zerogpt"; ids: string[] };
  /** Skor tiap bagian bila naskah melebihi batas satu deteksi (urut sesuai ids). */
  bagian?: { persen: number; kata: number }[];
};

export type HasilParafrase = {
  /** Naskah yang sudah disusun ulang. */
  teks: string;
  /** 0–100: seberapa banyak susunan kata berubah dibanding naskah asli. */
  persenBerubah?: number;
  /** Hal yang tetap jadi tanggung jawab penulis setelah parafrase. */
  catatan: string[];
};

export type HasilPeriksa = {
  id: string;
  jumlahKata: number;
  jenis: JenisPeriksa;
  biaya: number;
  kemiripan?: HasilKemiripan;
  ai?: HasilAI;
  parafrase?: HasilParafrase;
  /** Saran perbaikan konkret, inti dari produk ini. */
  saran: string[];
  diperiksaPada: string;
  penyedia: string;
};

export const PERINGATAN_AI =
  "Angka ini indikasi, bukan bukti. Alat pendeteksi AI kerap salah menandai " +
  "tulisan asli — terutama tulisan akademik yang gaya bahasanya memang formal " +
  "dan berpola, serta tulisan penulis yang bahasa Inggrisnya bukan bahasa " +
  "pertama. Pakai hasil ini untuk meninjau ulang bagian yang ditandai, bukan " +
  "untuk menyimpulkan tulisanmu bermasalah. Kalau kamu menulisnya sendiri, " +
  "skor tinggi tidak mengubah fakta itu.";

export const CATATAN_PARAFRASE = [
  "Parafrase tidak menghapus kewajiban menyitasi. Gagasan yang kamu susun " +
    "ulang tetap milik penulis aslinya, dan menyajikannya tanpa sitasi tetap " +
    "terhitung plagiarisme meski kalimatnya sudah berbeda.",
  "Baca ulang hasilnya sebelum dipakai. Mesin bisa menggeser makna, " +
    "menyalahartikan istilah teknis, atau membalik arah temuan.",
];
