import { NextRequest, NextResponse } from "next/server";
import { apiTim } from "@/lib/tim/akses";
import { buatLaporan, hariIniWib, laporanPdf } from "@/lib/tim/laporan";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Unduh laporan harian dari web tim (khusus owner, karena memuat omzet). */
export async function GET(request: NextRequest) {
  const a = await apiTim({ owner: true });
  if (a instanceof NextResponse) return a;
  const t = request.nextUrl.searchParams.get("tanggal") ?? "";
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : hariIniWib();
  const pdf = await laporanPdf(await buatLaporan(tanggal));
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="laporan-rks-${tanggal}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
