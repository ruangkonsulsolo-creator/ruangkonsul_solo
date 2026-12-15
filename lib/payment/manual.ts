import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MidtransNotification } from "./midtrans";

/**
 * Mode "Bayar Manual" (QRIS statis milik toko).
 * Aktif bila PAYMENT_PROVIDER="manual" (dan NEXT_PUBLIC_PAYMENT_PROVIDER="manual").
 *
 * Alur: pembeli membayar nominal + kode unik (1–299 rupiah) ke QRIS toko,
 * klik "Saya sudah bayar", lalu admin mencocokkan nominal di aplikasi QRIS
 * dan menekan Konfirmasi → fulfilment biasa (saldo, bonus, pesanan) berjalan.
 * amount_idr di tabel payments tidak berubah; kode unik disimpan terpisah.
 */
export const pakaiManual = process.env.PAYMENT_PROVIDER === "manual";

export const TOKEN_MANUAL = "manual:";
export const BATAS_MANUAL_JAM = 24;

/** Kode unik 1–299 yang belum dipakai pembayaran manual pending dengan nominal sama. */
export async function pilihKodeUnik(amountIdr: number): Promise<number> {
  const admin = createAdminClient();
  const sejak = new Date(Date.now() - BATAS_MANUAL_JAM * 3600_000).toISOString();
  const { data } = await admin
    .from("payments")
    .select("kode_unik")
    .eq("status", "pending")
    .eq("amount_idr", amountIdr)
    .not("kode_unik", "is", null)
    .gte("created_at", sejak);
  const dipakai = new Set((data ?? []).map((r) => r.kode_unik as number));
  for (let i = 0; i < 40; i++) {
    const k = 1 + Math.floor(Math.random() * 299);
    if (!dipakai.has(k)) return k;
  }
  for (let k = 1; k <= 299; k++) if (!dipakai.has(k)) return k;
  return 1 + Math.floor(Math.random() * 299);
}

/** Status pembayaran manual dalam bentuk notifikasi Midtrans (dipakai sinkron & cron). */
export async function statusManual(orderId: string): Promise<MidtransNotification | null> {
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("payments")
    .select("midtrans_order_id, amount_idr, status, created_at, klaim_bayar_at")
    .eq("midtrans_order_id", orderId)
    .maybeSingle();
  if (!p) return null;
  const kadaluarsa =
    p.status === "pending" &&
    !p.klaim_bayar_at &&
    Date.now() - new Date(p.created_at).getTime() > BATAS_MANUAL_JAM * 3600_000;
  return {
    order_id: p.midtrans_order_id,
    status_code: "200",
    gross_amount: String(p.amount_idr),
    // Lunas hanya lewat konfirmasi admin; di sini cuma pending / kedaluwarsa.
    transaction_status: kadaluarsa ? "expire" : "pending",
    payment_type: "qris_manual",
  };
}

export interface PengaturanBayar {
  qris_url: string | null;
  nama_penerima: string | null;
  jam_konfirmasi: string | null;
}

export async function ambilPengaturanBayar(): Promise<PengaturanBayar> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pengaturan_bayar")
    .select("qris_url, nama_penerima, jam_konfirmasi")
    .eq("id", 1)
    .maybeSingle();
  return { qris_url: data?.qris_url ?? null, nama_penerima: data?.nama_penerima ?? null, jam_konfirmasi: data?.jam_konfirmasi ?? null };
}
