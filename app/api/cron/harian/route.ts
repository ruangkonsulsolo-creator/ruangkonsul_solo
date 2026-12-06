import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTransactionStatus } from "@/lib/payment/midtrans";
import { bereskanPembayaranMenggantung } from "@/lib/payment/fulfillment";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Tugas harian (Vercel Cron, 00:00 WIB — lihat vercel.json).
 * Vercel mengirim header `Authorization: Bearer <CRON_SECRET>`.
 *
 * 1. Tandai kuota paket yang sudah lewat masa berlaku (pengganti Edge
 *    Function expire-quota-checker yang tidak pernah dijadwalkan) dan
 *    kabari pemiliknya lewat notifikasi.
 * 2. Bereskan pembayaran "pending" yang melewati masa berlaku: lepaskan stok
 *    produk dan slot mentor yang tertahan, dan penuhi yang ternyata lunas.
 */
export async function GET(req: NextRequest) {
  const rahasia = process.env.CRON_SECRET;
  if (!rahasia || req.headers.get("authorization") !== `Bearer ${rahasia}`) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const hasil: Record<string, unknown> = {};

  const { data: kedaluwarsa, error } = await admin
    .from("user_quotas")
    .update({ is_expired: true })
    .eq("is_expired", false)
    .lt("expires_at", now)
    .select("id, user_id");
  if (error) {
    console.error("[cron] kuota:", error.message);
    hasil.kuota = { error: error.message };
  } else {
    hasil.kuota = { kedaluwarsa: kedaluwarsa?.length ?? 0 };
    const pemilik = [...new Set((kedaluwarsa ?? []).map((k) => k.user_id))];
    if (pemilik.length) {
      await admin.from("notifications").insert(
        pemilik.map((user_id) => ({
          user_id,
          channel: "in_app",
          title: "Kuota Paket Berakhir",
          body: "Sebagian kuota paketmu sudah melewati masa berlaku. Cek Paket Saya untuk detailnya.",
        }))
      );
    }
  }

  try {
    hasil.pembayaran = await bereskanPembayaranMenggantung(getTransactionStatus);
  } catch (e) {
    console.error("[cron] pembayaran:", e);
    hasil.pembayaran = { error: e instanceof Error ? e.message : String(e) };
  }

  return NextResponse.json({ ok: true, waktu: now, ...hasil });
}
