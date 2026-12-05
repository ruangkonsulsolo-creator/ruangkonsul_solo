/** Aturan checkout produk katalog — dipakai server (API) dan UI. */

/** Ongkir flat untuk produk fisik. Ubah lewat NEXT_PUBLIC_ONGKIR_FLAT. */
export function ongkirFlat(): number {
  const v = Number(process.env.NEXT_PUBLIC_ONGKIR_FLAT ?? 15000);
  return Number.isFinite(v) && v >= 0 ? Math.round(v) : 15000;
}

/**
 * Produk bisa dibayar langsung jika harganya pasti (> 0 dan bukan "mulai dari").
 * Produk "mulai dari" tetap dikonfirmasi lewat WhatsApp karena harga akhirnya
 * bergantung pilihan isi.
 */
/** Paket bimbingan per jam harus pilih mentor + jadwal dulu sebelum bayar. */
export function perluPilihJadwal(p: { satuan: string | null }): boolean {
  return /\bper\s*jam\b/i.test(p.satuan ?? "");
}

/**
 * Bimbingan non-harian (bulanan, offline, paket hemat): dibayar langsung,
 * jadwal diatur mentor lewat WhatsApp setelah pembayaran.
 */
export function jadwalViaWhatsApp(p: { nama: string; satuan: string | null }): boolean {
  if (perluPilihJadwal(p)) return false;
  return /\bper\s*(bulan|sesi|minggu)\b/i.test(p.satuan ?? "") || /bimbingan|kejar lulus/i.test(p.nama);
}

export function bisaDibayarLangsung(p: { harga: number; harga_mulai: boolean }): boolean {
  return p.harga > 0 && !p.harga_mulai;
}

/**
 * Produk hanya boleh dijual bila etalase (dan kategorinya, kalau ada) juga
 * aktif. Admin yang menonaktifkan etalase berharap seluruh isinya berhenti
 * dijual, termasuk lewat tautan langsung yang sudah tersebar.
 */
export async function etalaseProdukAktif(
  admin: { from: (t: string) => any },
  p: { etalase_id: string | null; kategori_id?: string | null }
): Promise<boolean> {
  if (p.etalase_id) {
    const { data } = await admin.from("etalase").select("is_active").eq("id", p.etalase_id).maybeSingle();
    if (!data || data.is_active === false) return false;
  }
  if (p.kategori_id) {
    const { data } = await admin.from("kategori_produk").select("is_active").eq("id", p.kategori_id).maybeSingle();
    if (data && data.is_active === false) return false;
  }
  return true;
}
