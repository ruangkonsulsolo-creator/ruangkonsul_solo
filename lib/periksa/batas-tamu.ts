import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Pesanan dari pengguna tanpa akun (sesi tamu) hanya bisa diunduh selama
 * 1×24 jam sejak hasilnya selesai. Akun terdaftar tidak dibatasi.
 */
export const BATAS_UNDUH_TAMU_JAM = 24;

export function batasUnduh(selesaiPada: string | null | undefined): Date | null {
  if (!selesaiPada) return null;
  const t = new Date(selesaiPada).getTime();
  if (!Number.isFinite(t)) return null;
  return new Date(t + BATAS_UNDUH_TAMU_JAM * 3600 * 1000);
}

export function sudahKedaluwarsa(selesaiPada: string | null | undefined): boolean {
  const b = batasUnduh(selesaiPada);
  return b ? Date.now() > b.getTime() : false;
}

/** Pemilik pesanan adalah tamu (belum sign up)? */
export async function pemilikTamu(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data } = await createAdminClient().from("profiles").select("is_tamu").eq("id", userId).maybeSingle();
  return Boolean(data?.is_tamu);
}

/** Halaman sederhana saat batas unduh tamu sudah lewat. */
export function responKedaluwarsa(): NextResponse {
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Batas unduh berakhir</title></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px">
<div style="max-width:440px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center">
<h1 style="font-size:20px;margin:0 0 8px;color:#0f172a">Batas unduh 1×24 jam sudah berakhir</h1>
<p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 18px">Pesanan tanpa akun hanya bisa diunduh selama 1×24 jam setelah selesai. Hubungi admin lewat WhatsApp bila butuh berkasnya lagi, atau daftar akun agar laporan berikutnya tersimpan permanen.</p>
<a href="/daftar" style="display:inline-block;background:#8b0000;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;font-size:14px">Daftar gratis</a>
</div></body></html>`;
  return new NextResponse(html, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
