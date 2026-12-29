/** Di atas ini dihitung "di atas 100 halaman" (±250 kata/halaman). */
export const BATAS_KATA_BESAR = 25_000;

/** kecil = Turnitin tampilan baru, lama = Turnitin tampilan lama (migration 053). besar tidak dipakai lagi. */
export const SLUG_MANUAL = { kecil: "plagiasi-manual", lama: "plagiasi-manual-lama", besar: "plagiasi-manual-besar", drillbit: "drillbit-manual", parafrase: "parafrase-manual" } as const;

/** Jenis laporan manual yang bisa dipesan customer. */
export const JENIS_MANUAL = ["turnitin", "drillbit", "parafrase"] as const;
export type JenisManual = (typeof JENIS_MANUAL)[number];

/** Pilihan nama mesin pemeriksa untuk laporan manual (diisi admin). */
export const MESIN_LAPORAN = ["Turnitin", "DrillBit", "iThenticate", "Copyleaks", "Parafrase", "Lainnya"] as const;

/** Semua slug layanan laporan manual (dipisah dari pesanan lain di panel admin). */
export const SEMUA_SLUG_MANUAL = ["plagiasi-manual", "plagiasi-manual-lama", "plagiasi-manual-besar", "drillbit-manual", "parafrase-manual", "parafrase-manual-express", "parafrase-manual-mepet"] as const;

export const FORMAT_LAPORAN = {
  baru: "Tampilan baru",
  lama: "Tampilan lama",
} as const;

/** Hasil parafrase manual yang boleh diunggah admin (bucket "reports"). */
export const BERKAS_HASIL = {
  "laporan.pdf": "application/pdf",
  "hasil.docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "hasil.pdf": "application/pdf",
} as const;
export type NamaBerkasHasil = keyof typeof BERKAS_HASIL;

/** Paket waktu Jasa Parafrase: tiap paket satu baris layanan (tarif & SLA diatur di Admin → Tarif). */
export const PAKET_PARAFRASE = ["nyantai", "express", "mepet"] as const;
export type PaketParafrase = (typeof PAKET_PARAFRASE)[number];
export const SLUG_PAKET_PARAFRASE: Record<PaketParafrase, string> = {
  nyantai: "parafrase-manual",
  express: "parafrase-manual-express",
  mepet: "parafrase-manual-mepet",
};
export const LABEL_PAKET_PARAFRASE: Record<PaketParafrase, string> = { nyantai: "Nyantai", express: "Express", mepet: "Mepet" };

/** Tujuan parafrase. Sengaja tidak ada opsi "turunkan skor AI detector". */
export const JENIS_PARAFRASE = ["turnitin", "drillbit", "umum"] as const;
export type JenisParafrase = (typeof JENIS_PARAFRASE)[number];
export const LABEL_JENIS_PARAFRASE: Record<JenisParafrase, string> = {
  turnitin: "Turunkan similarity Turnitin",
  drillbit: "Turunkan similarity DrillBit",
  umum: "Parafrase umum",
};

/**
 * Biaya tambahan berdasarkan kedalaman penurunan similarity (poin = skor awal − target):
 * s.d. 20 poin +15%, 21–50 poin +25%, di atas 50 poin +30%. Parafrase umum tanpa biaya tambahan.
 */
export function persenTambahanPenurunan(skorAwal: number | null | undefined, target: number | null | undefined): number {
  if (skorAwal == null || target == null || !(skorAwal > target)) return 0;
  const poin = skorAwal - target;
  if (poin <= 20) return 15;
  if (poin <= 50) return 25;
  return 30;
}

/** Harga dasar + biaya tambahan penurunan, dibulatkan ke atas per Rp100. */
export function hargaDenganTambahan(dasar: number, persen: number): number {
  if (!persen) return dasar;
  return Math.ceil((dasar * (100 + persen)) / 100 / 100) * 100;
}
