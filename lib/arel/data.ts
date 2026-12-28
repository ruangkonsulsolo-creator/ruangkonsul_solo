import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { KOLOM_ETALASE, KOLOM_PRODUK, lengkapiProduk, type Etalase, type Produk } from "@/lib/katalog/tipe";
import { ambilTarifPeriksa } from "@/lib/periksa/tarif";
import { urlSitus } from "@/lib/seo/situs";
import { normalizeWhatsApp } from "@/lib/validators/whatsapp";

/**
 * Data untuk Arel (panel Balas Cepat). Semua harga dibaca dari tabel yang
 * sama dengan yang dipakai halaman publik, jadi pricelist yang dikirim ke
 * klien tidak pernah berbeda dengan harga di ruangkonsul.id.
 */

export type ItemHarga = {
  nama: string;
  harga: number;
  mulai: boolean;
  satuan: string | null;
  url: string;
  kategori: string | null;
};

export type GrupHarga = { kunci: string; nama: string; item: ItemHarga[] };

export type Klien = {
  sumber: "lead" | "bayar" | "tagihan";
  nama: string;
  wa: string | null;
  keterangan: string;
  /** Pembayaran lunas: untuk kwitansi. */
  payment_id?: string;
  receipt_number?: string | null;
  /** Tagihan menunggu bayar: untuk follow-up. */
  jumlah?: number;
  waktu: string;
};

export type DataArel = {
  situs: string;
  grup: GrupHarga[];
  klien: Klien[];
  aiSiap: boolean;
};

const JENIS: Record<string, string> = { order: "Cek naskah", produk: "Produk", booking: "Sesi bimbingan", saldo: "Isi saldo" };

export async function ambilDataArel(): Promise<DataArel> {
  const situs = urlSitus();
  const admin = createAdminClient();
  const sejak30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const sejak3 = new Date(Date.now() - 3 * 86400_000).toISOString();

  const [etalaseRes, produkRes, kategoriRes, paketRes, lunasRes, tagihanRes, leadRes, tarif] = await Promise.all([
    admin.from("etalase").select(KOLOM_ETALASE).eq("is_active", true).order("urutan"),
    admin.from("produk").select(KOLOM_PRODUK).eq("is_active", true).order("urutan"),
    admin.from("kategori_produk").select("id, nama").eq("is_active", true),
    admin.from("paket_saldo").select("nama, harga_idr, saldo_idr").eq("is_active", true).order("urutan"),
    admin
      .from("payments")
      .select("id, receipt_number, purpose, amount_idr, paid_at, customer_snapshot")
      .eq("status", "paid")
      .gte("paid_at", sejak30)
      .order("paid_at", { ascending: false })
      .limit(40),
    admin
      .from("payments")
      .select("id, purpose, amount_idr, created_at, customer_snapshot")
      .eq("status", "pending")
      .gte("created_at", sejak3)
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("booking_leads")
      .select("nama, whatsapp, kebutuhan, prodi, created_at")
      .eq("is_processed", false)
      .order("created_at", { ascending: false })
      .limit(30),
    ambilTarifPeriksa(),
  ]);

  const etalase = (etalaseRes.data ?? []) as Etalase[];
  const produk = ((produkRes.data ?? []) as Record<string, unknown>[]).map((b) => lengkapiProduk(b) as unknown as Produk);
  const namaKategori = new Map(((kategoriRes.data ?? []) as { id: string; nama: string }[]).map((k) => [k.id, k.nama]));

  const grup: GrupHarga[] = [];

  // Cek naskah: tarif real-time per 1.000 kata dan cek manual per berkas.
  const cek: ItemHarga[] = [];
  if (tarif.aktif.kemiripan) cek.push({ nama: "Cek Plagiarisme instan", harga: tarif.tarif.kemiripan, mulai: false, satuan: "per 1.000 kata", url: `${situs}/cek-plagiarisme`, kategori: null });
  if (tarif.aktif.ai) cek.push({ nama: "Cek AI (deteksi tulisan AI)", harga: tarif.tarif.ai, mulai: false, satuan: "per 1.000 kata", url: `${situs}/cek-ai`, kategori: null });
  if (tarif.manual.parafraseAktif || tarif.aktif.parafrase) cek.push({ nama: "Parafrase manual (hasil Word via WhatsApp, maks. 1x24 jam)", harga: tarif.manual.parafraseAktif ? tarif.manual.parafrase : tarif.tarif.parafrase, mulai: false, satuan: "per 1.000 kata", url: `${situs}/parafrase`, kategori: null });
  if (tarif.manual.aktif) {
    cek.push({ nama: "Cek Turnitin No Repository (laporan PDF)", harga: tarif.manual.kecil, mulai: true, satuan: "per berkas", url: `${situs}/cek-turnitin`, kategori: null });
  }
  if (tarif.manual.drillbitAktif) cek.push({ nama: "Cek DrillBit (laporan PDF)", harga: tarif.manual.drillbit, mulai: false, satuan: "per berkas", url: `${situs}/cek-drillbit`, kategori: null });
  if (cek.length) grup.push({ kunci: "cek", nama: "Cek Plagiarisme, AI & DrillBit", item: cek });

  for (const e of etalase) {
    const item = produk
      .filter((p) => p.etalase_id === e.id)
      .map<ItemHarga>((p) => ({
        nama: p.nama,
        harga: p.harga,
        mulai: p.harga_mulai,
        satuan: p.satuan,
        url: `${situs}/produk/${p.slug}`,
        kategori: p.kategori_id ? namaKategori.get(p.kategori_id) ?? null : null,
      }));
    if (item.length) grup.push({ kunci: e.slug, nama: e.nama, item });
  }

  const paket = (paketRes.data ?? []) as { nama: string; harga_idr: number; saldo_idr: number }[];
  if (paket.length) {
    grup.push({
      kunci: "saldo",
      nama: "Paket Isi Saldo",
      item: paket.map((p) => ({
        nama: p.saldo_idr > p.harga_idr ? `${p.nama} (dapat saldo ${p.saldo_idr.toLocaleString("id-ID")})` : p.nama,
        harga: p.harga_idr,
        mulai: false,
        satuan: null,
        url: `${situs}/isi-saldo`,
        kategori: null,
      })),
    });
  }

  type Snap = { name?: string | null; whatsapp?: string | null } | null;
  const klien: Klien[] = [];
  for (const l of (leadRes.data ?? []) as { nama: string; whatsapp: string | null; kebutuhan: string | null; prodi: string | null; created_at: string }[]) {
    klien.push({ sumber: "lead", nama: l.nama, wa: normalizeWhatsApp(l.whatsapp), keterangan: [l.kebutuhan, l.prodi].filter(Boolean).join(" · ") || "Booking lead", waktu: l.created_at });
  }
  for (const t of (tagihanRes.data ?? []) as { id: string; purpose: string; amount_idr: number; created_at: string; customer_snapshot: Snap }[]) {
    klien.push({ sumber: "tagihan", nama: t.customer_snapshot?.name || "Tanpa nama", wa: normalizeWhatsApp(t.customer_snapshot?.whatsapp), keterangan: `Belum bayar · ${JENIS[t.purpose] ?? t.purpose}`, jumlah: t.amount_idr, waktu: t.created_at });
  }
  for (const p of (lunasRes.data ?? []) as { id: string; receipt_number: string | null; purpose: string; amount_idr: number; paid_at: string; customer_snapshot: Snap }[]) {
    klien.push({ sumber: "bayar", nama: p.customer_snapshot?.name || "Tanpa nama", wa: normalizeWhatsApp(p.customer_snapshot?.whatsapp), keterangan: `Lunas · ${JENIS[p.purpose] ?? p.purpose}`, payment_id: p.id, receipt_number: p.receipt_number, jumlah: p.amount_idr, waktu: p.paid_at });
  }

  return { situs, grup, klien, aiSiap: Boolean(process.env.ANTHROPIC_API_KEY) };
}
