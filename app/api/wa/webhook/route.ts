import { NextRequest, NextResponse, after } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prosesWebhook } from "@/lib/wa/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Verifikasi webhook Meta (hanya untuk WA_PROVIDER=meta). */
export function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const token = process.env.WA_VERIFY_TOKEN || process.env.WA_WEBHOOK_KEY;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("forbidden", { status: 403 });
}

function sama(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Webhook pesan WhatsApp. Dua cara pengamanan:
 *   META_APP_SECRET → tanda tangan X-Hub-Signature-256 (Meta langsung)
 *   WA_WEBHOOK_KEY  → header x-rks-key (360dialog) atau parameter ?k= di URL webhook (Dualhook)
 * Tanpa salah satunya webhook ditolak, supaya tidak ada yang bisa menyuntik chat palsu.
 */
export async function POST(request: NextRequest) {
  const mentah = await request.text();
  const rahasia = process.env.META_APP_SECRET;
  const kunci = process.env.WA_WEBHOOK_KEY;

  let sah = false;
  if (rahasia) {
    const sig = request.headers.get("x-hub-signature-256") ?? "";
    const harap = "sha256=" + createHmac("sha256", rahasia).update(mentah).digest("hex");
    sah = sama(sig, harap);
  }
  if (!sah && kunci) {
    // Header x-rks-key (360dialog), atau ?k= di URL webhook (Dualhook / Webhook Override Meta).
    sah = sama(request.headers.get("x-rks-key") ?? "", kunci) || sama(request.nextUrl.searchParams.get("k") ?? "", kunci);
  }
  if (!rahasia && !kunci) return NextResponse.json({ error: "Webhook belum dikonfigurasi." }, { status: 503 });
  if (!sah) return NextResponse.json({ error: "Tanda tangan tidak sah." }, { status: 401 });

  let body: unknown;
  try { body = JSON.parse(mentah); } catch { return NextResponse.json({ error: "JSON rusak." }, { status: 400 }); }

  // Balas 200 secepatnya (riwayat coexistence datang dalam banyak webhook besar).
  after(async () => {
    try { await prosesWebhook(body); } catch (e) { console.error("[wa-webhook]", e); }
  });
  return NextResponse.json({ ok: true });
}
