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
export const SEMUA_SLUG_MANUAL = ["plagiasi-manual", "plagiasi-manual-lama", "plagiasi-manual-besar", "drillbit-manual", "parafrase-manual"] as const;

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
