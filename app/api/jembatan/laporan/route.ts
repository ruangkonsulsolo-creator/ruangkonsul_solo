import { NextRequest, NextResponse } from "next/server";
import { jembatanSah } from "@/lib/tim/kunci-jembatan";
import { buatLaporan, hariIniWib, laporanPdf, ringkasTeks } from "@/lib/tim/laporan";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Laporan harian untuk Callista (skrip VPS ops/agents/laporan-harian.mjs, 20.00 WIB).
 *   ?format=json  → data + ringkasan teks
 *   ?format=pdf   → berkas PDF (default)
 *   ?tanggal=YYYY-MM-DD (opsional, WIB)
 */
export async function GET(request: NextRequest) {
  if (!jembatanSah(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = request.nextUrl.searchParams;
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(q.get("tanggal") ?? "") ? q.get("tanggal")! : hariIniWib();
  const l = await buatLaporan(tanggal);
  if (q.get("format") === "json") return NextResponse.json({ ...l, ringkasan: ringkasTeks(l) });
  const pdf = await laporanPdf(l);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="laporan-rks-${tanggal}.pdf"`,
      "X-Ringkasan": encodeURIComponent(ringkasTeks(l)),
      "Cache-Control": "no-store",
    },
  });
}
