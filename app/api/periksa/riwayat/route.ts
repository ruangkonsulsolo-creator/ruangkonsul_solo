import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserTermasukTamu } from "@/lib/supabase/tamu";
import { batasUnduh } from "@/lib/periksa/batas-tamu";

export const dynamic = "force-dynamic";

export type ItemRiwayat = {
  id: string;
  jenis: "ai" | "parafrase" | "kemiripan" | "turnitin" | "drillbit";
  judul: string;
  kode: string | null;
  waktu: string;
  tahap: "menunggu" | "diproses" | "selesai" | "batal" | "gagal";
  skor: number | null;
  href: string | null;
  /** Biaya pemeriksaan instan (untuk refund bila gagal). */
  biaya?: number | null;
  /** Status permintaan refund ke rekening, bila pernah diajukan. */
  refund?: { status: "menunggu" | "selesai" | "ditolak"; catatan: string | null } | null;
  /** Sesi tamu: batas unduh (ISO) 1×24 jam sejak selesai; lewat → tidak bisa diunduh. */
  batasUnduh?: string | null;
};

const TAHAP_ORDER: Record<string, ItemRiwayat["tahap"]> = {
  menunggu_pembayaran: "menunggu",
  dibayar: "diproses",
  diproses: "diproses",
  selesai: "selesai",
  dibatalkan: "batal",
  processing_failed: "diproses",
};

/**
 * Riwayat layanan pemeriksa milik sesi ini — akun biasa atau sesi tamu
 * (tanpa daftar). RLS tabel pemeriksaan/orders memastikan hanya milik sendiri.
 */
export async function GET() {
  const supabase = createClient({ tamu: true });
  const user = await getUserTermasukTamu(supabase);
  if (!user) return NextResponse.json({ data: { item: [], sesi: false, tamu: true } });

  const [instan, manual, refunds] = await Promise.all([
    supabase
      .from("pemeriksaan")
      .select("id, jenis, status, jumlah_kata, biaya_idr, cuplikan, hasil, dibuat_pada")
      .eq("user_id", user.id)
      .order("dibuat_pada", { ascending: false })
      .limit(40),
    supabase
      .from("orders")
      .select("id, order_number, status, created_at, completed_at, updated_at, persen_kemiripan, mesin_laporan, report_storage_path, uploaded_files ( original_name )")
      .eq("user_id", user.id)
      .not("mesin_laporan", "is", null)
      .order("created_at", { ascending: false })
      .limit(40),
    // Tabel ada setelah migration 051; sebelum itu kosong saja.
    supabase
      .from("permintaan_refund")
      .select("pemeriksaan_id, status, catatan_admin")
      .eq("user_id", user.id)
      .limit(100),
  ]);
  const petaRefund = new Map(
    (refunds.data ?? []).map((r) => [r.pemeriksaan_id as string, { status: r.status, catatan: r.catatan_admin ?? null }])
  );

  const item: ItemRiwayat[] = [];
  const tamu = user.is_anonymous === true;

  for (const r of instan.data ?? []) {
    const h = (r.hasil ?? {}) as Record<string, unknown>;
    const ai = (h.ai ?? null) as { skor?: number } | null;
    const kemiripan = (h.kemiripan ?? null) as { persen?: number } | null;
    const parafrase = (h.parafrase ?? null) as { persenBerubah?: number } | null;
    const jenisHasil = typeof h.jenis === "string" ? h.jenis : r.jenis;
    const jenis: ItemRiwayat["jenis"] =
      parafrase || jenisHasil === "parafrase" ? "parafrase" : jenisHasil === "kemiripan" ? "kemiripan" : "ai";
    const skor = ai?.skor ?? kemiripan?.persen ?? parafrase?.persenBerubah ?? null;
    const tahap: ItemRiwayat["tahap"] = r.status === "selesai" ? "selesai" : r.status === "gagal" ? "gagal" : "diproses";
    item.push({
      id: r.id,
      jenis,
      judul: (r.cuplikan as string | null)?.slice(0, 90) || `${Number(r.jumlah_kata).toLocaleString("id-ID")} kata`,
      kode: null,
      waktu: r.dibuat_pada as string,
      tahap,
      skor: typeof skor === "number" ? Math.round(skor) : null,
      href: tahap === "selesai" ? `/cek-plagiarisme/hasil/${r.id}` : null,
      biaya: Number(r.biaya_idr ?? 0),
      refund: (petaRefund.get(r.id) as ItemRiwayat["refund"]) ?? null,
      batasUnduh: tamu && tahap === "selesai" ? batasUnduh(r.dibuat_pada as string)?.toISOString() ?? null : null,
    });
  }

  for (const o of manual.data ?? []) {
    const berkas = (o.uploaded_files as unknown as { original_name: string } | null)?.original_name;
    const tahapDasar = TAHAP_ORDER[o.status as string] ?? "diproses";
    const tahap = tahapDasar === "selesai" && !o.report_storage_path ? "diproses" : tahapDasar;
    item.push({
      id: o.id,
      jenis: o.mesin_laporan === "DrillBit" ? "drillbit" : o.mesin_laporan === "Parafrase" ? "parafrase" : "turnitin",
      judul: berkas ?? "Naskah",
      kode: o.order_number as string,
      waktu: o.created_at as string,
      tahap,
      skor: o.mesin_laporan !== "Parafrase" && tahap === "selesai" && o.persen_kemiripan != null ? Math.round(Number(o.persen_kemiripan)) : null,
      href: `/cek-plagiarisme/pesanan/${o.id}`,
      batasUnduh: tamu && tahap === "selesai" ? batasUnduh((o.completed_at ?? o.updated_at) as string)?.toISOString() ?? null : null,
    });
  }

  item.sort((a, b) => (a.waktu < b.waktu ? 1 : -1));
  return NextResponse.json({ data: { item: item.slice(0, 60), sesi: true, tamu: user.is_anonymous === true } });
}
