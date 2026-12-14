import { NextRequest, NextResponse } from "next/server";
import { verifyDuitkuCallback } from "@/lib/payment/duitku";
import { getTransactionStatus } from "@/lib/payment/midtrans";
import { applyMidtransStatus } from "@/lib/payment/fulfillment";

export const dynamic = "force-dynamic";

/**
 * Callback Duitku POP (dikirim server Duitku, form-urlencoded).
 * URL ini dikirim otomatis di setiap createInvoice (callbackUrl):
 *   https://<domain>/api/payment/duitku
 *
 * Isi callback hanya dipakai sebagai pemicu: setelah signature valid, status
 * resmi diambil ulang dari API transactionStatus Duitku lalu diproses oleh
 * fulfilment yang sama dengan Midtrans.
 */
export async function POST(request: NextRequest) {
  let f: Record<string, string> = {};
  try {
    const ct = request.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) f = await request.json();
    else f = Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!f.merchantOrderId || !f.amount || !f.signature) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }
  if (!verifyDuitkuCallback(f)) {
    console.warn("[duitku] signature tidak valid untuk", f.merchantOrderId);
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  const resmi = await getTransactionStatus(f.merchantOrderId).catch(() => null);
  if (!resmi) {
    // Gagal menghubungi Duitku → 500 agar Duitku mengirim ulang callback.
    return NextResponse.json({ error: "status_unavailable" }, { status: 500 });
  }

  const result = await applyMidtransStatus(resmi);
  if (!result.ok && result.error === "payment_not_found") {
    console.warn("[duitku] merchantOrderId tidak dikenal:", f.merchantOrderId);
    return new NextResponse("SUCCESS");
  }
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 500 });
  return new NextResponse("SUCCESS");
}
