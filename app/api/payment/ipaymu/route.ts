import { NextRequest, NextResponse } from "next/server";
import { statusIpaymu, pakaiIpaymu } from "@/lib/payment/midtrans";
import { applyMidtransStatus } from "@/lib/payment/fulfillment";

export const dynamic = "force-dynamic";

/**
 * Callback (notifyUrl) iPaymu: https://<domain>/api/payment/ipaymu
 *
 * Isi callback hanya dipakai sebagai pemicu (trx_id + reference_id). Status,
 * nominal, dan reference resmi diambil ulang dari API /transaction iPaymu
 * yang ditandatangani dengan API key kita, lalu diproses fulfilment yang sama.
 * Callback palsu tidak bisa melunasi pesanan: trx_id harus milik akun kita,
 * reference-nya harus sama, dan nominalnya harus cocok dengan tabel payments.
 */
export async function POST(request: NextRequest) {
  if (!pakaiIpaymu) return NextResponse.json({ error: "iPaymu tidak aktif" }, { status: 404 });

  let f: Record<string, unknown> = {};
  try {
    const ct = request.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) f = await request.json();
    else f = Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const trxId = String(f.trx_id ?? "").trim();
  const ref = String(f.reference_id ?? "").trim();
  if (!/^\d{1,20}$/.test(trxId) || !ref || ref.length > 80) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const resmi = await statusIpaymu(ref, trxId).catch(() => null);
  if (!resmi) {
    console.warn("[ipaymu] transaksi tidak cocok / gagal dicek:", trxId, ref);
    // 500 agar iPaymu mengulang bila ini gangguan sementara.
    return NextResponse.json({ error: "status_unavailable" }, { status: 500 });
  }

  const hasil = await applyMidtransStatus(resmi);
  if (!hasil.ok && hasil.error === "payment_not_found") return NextResponse.json({ ok: true });
  if (!hasil.ok) return NextResponse.json({ error: hasil.error }, { status: 500 });
  return NextResponse.json({ ok: true });
}
