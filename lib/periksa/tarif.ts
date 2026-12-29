import { parafraseSiap } from "./penyedia-parafrase";
import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { TARIF, type JenisPeriksa } from "@/lib/periksa/types";
import { SLUG_MANUAL, SLUG_PAKET_PARAFRASE, type PaketParafrase } from "@/lib/periksa/manual";
import { LAYANAN_24JAM, TANPA_HABIS, type TabLayanan } from "@/lib/periksa/stok";

/** Slug layanan di tabel services untuk tiap jenis periksa (lihat migration 024/035). */
export const SLUG_PERIKSA: Record<JenisPeriksa, string> = {
  kemiripan: "cek-plagiarisme",
  ai: "cek-ai",
  parafrase: "parafrase",
};

export type TarifPeriksa = Record<JenisPeriksa, number>;
/** kecil = Turnitin tampilan baru, lama = tampilan lama. */
export type TarifManual = {
  kecil: number; besar: number; lama: number; aktif: boolean; drillbit: number; drillbitAktif: boolean;
  /** Parafrase manual (dikerjakan tim, 1x24 jam): tarif per 1.000 kata & biaya minimum per file. */
  parafrase: number; parafraseMin: number; parafraseAktif: boolean;
  /** Tarif per 1.000 kata & estimasi jam per paket waktu parafrase. */
  parafrasePaket: Record<PaketParafrase, { harga: number; jam: number; aktif: boolean }>;
};
export type StatusPeriksa = {
  tarif: TarifPeriksa;
  aktif: Record<JenisPeriksa, boolean>;
  manual: TarifManual;
  /** Biaya minimum per pemeriksaan instan. */
  minimum: Record<JenisPeriksa, number>;
  /** Kunci model bahasa untuk parafrase sudah disetel? */
  parafraseSiap: boolean;
  /** Ditutup admin karena stok habis (tab tampil abu-abu "Habis"). Kolom dari migration 052. */
  habis: Record<TabLayanan, boolean>;
};

/**
 * Tarif per 1.000 kata dari Admin > Tarif Pemeriksaan (tabel services).
 * Jika tabel belum terisi / tidak terbaca, pakai TARIF bawaan di kode supaya
 * pemeriksaan tetap jalan dengan harga yang wajar.
 */
export async function ambilTarifPeriksa(): Promise<StatusPeriksa> {
  // Jangan ikut cache halaman (beranda revalidate 300 dtk): harga yang diubah
  // admin harus langsung tampil, sama dengan yang ditagihkan /api/periksa.
  noStore();
  const tarif: TarifPeriksa = { ...TARIF };
  const aktif: Record<JenisPeriksa, boolean> = { kemiripan: true, ai: true, parafrase: true };
  // Mode manual baru aktif bila migration 042 sudah menambah layanannya.
  const manual: TarifManual = { kecil: 15000, besar: 20000, lama: 8000, aktif: false, drillbit: 10000, drillbitAktif: false, parafrase: TARIF.parafrase, parafraseMin: 0, parafraseAktif: false,
    parafrasePaket: { nyantai: { harga: 5000, jam: 72, aktif: false }, express: { harga: 6500, jam: 24, aktif: false }, mepet: { harga: 8000, jam: 12, aktif: false } } };
  const minimum: Record<JenisPeriksa, number> = { kemiripan: 0, ai: 0, parafrase: 0 };
  const habis: Record<TabLayanan, boolean> = { ...TANPA_HABIS };
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return { tarif, aktif, manual, minimum, parafraseSiap: parafraseSiap(), habis };
    }
    const { data } = await createAdminClient()
      .from("services")
      .select("*")
      .in("slug", [...Object.values(SLUG_PERIKSA), SLUG_MANUAL.kecil, SLUG_MANUAL.lama, SLUG_MANUAL.besar, SLUG_MANUAL.drillbit, ...Object.values(SLUG_PAKET_PARAFRASE)]);
    for (const jenis of Object.keys(SLUG_PERIKSA) as JenisPeriksa[]) {
      const row = data?.find((r) => r.slug === SLUG_PERIKSA[jenis]);
      if (!row) continue;
      if (Number.isFinite(row.price_idr) && row.price_idr > 0) tarif[jenis] = row.price_idr;
      aktif[jenis] = row.is_active !== false;
      // Kolom harga_minimum_idr ada setelah migration 044.
      if (Number(row.harga_minimum_idr) > 0) minimum[jenis] = Number(row.harga_minimum_idr);
    }
    const kecil = data?.find((r) => r.slug === SLUG_MANUAL.kecil);
    const besar = data?.find((r) => r.slug === SLUG_MANUAL.besar);
    if (kecil) {
      manual.kecil = kecil.price_idr;
      manual.besar = besar?.price_idr ?? kecil.price_idr;
      manual.aktif = kecil.is_active !== false;
    }
    const lama = data?.find((r) => r.slug === SLUG_MANUAL.lama);
    if (lama && Number(lama.price_idr) > 0) manual.lama = lama.price_idr;
    for (const l of LAYANAN_24JAM) {
      habis[l.tab] = l.slugs.some((sl) => data?.find((r) => r.slug === sl)?.stok_habis === true);
    }
    const db = data?.find((r) => r.slug === SLUG_MANUAL.drillbit);
    if (db) {
      manual.drillbit = db.price_idr;
      manual.drillbitAktif = db.is_active !== false;
    }
    const pf = data?.find((r) => r.slug === SLUG_MANUAL.parafrase);
    if (pf) {
      if (Number(pf.price_idr) > 0) manual.parafrase = Number(pf.price_idr);
      manual.parafraseMin = Number(pf.harga_minimum_idr) > 0 ? Number(pf.harga_minimum_idr) : 0;
      manual.parafraseAktif = pf.is_active !== false;
    }
    for (const [paket, slug] of Object.entries(SLUG_PAKET_PARAFRASE) as [PaketParafrase, string][]) {
      const r = data?.find((x) => x.slug === slug);
      if (!r) continue;
      manual.parafrasePaket[paket] = {
        harga: Number(r.price_idr) > 0 ? Number(r.price_idr) : manual.parafrasePaket[paket].harga,
        jam: Number(r.sla_hours) > 0 ? Number(r.sla_hours) : manual.parafrasePaket[paket].jam,
        aktif: r.is_active !== false,
      };
    }
    // Paket mana pun yang aktif membuka tab parafrase.
    manual.parafraseAktif = Object.values(manual.parafrasePaket).some((p) => p.aktif);
  } catch (err) {
    console.warn("[periksa] tarif dari DB gagal dibaca, pakai bawaan:", err);
  }
  // Tab parafrase tetap tampil; tanpa kunci model bahasa tombol bayarnya
  // dinonaktifkan (dan /api/periksa menolak dengan 503 tanpa memotong saldo).
  return { tarif, aktif, manual, minimum, parafraseSiap: parafraseSiap(), habis };
}
