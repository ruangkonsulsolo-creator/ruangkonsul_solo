import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Rate limit berbasis Postgres (tabel rate_limits) — konsisten lintas instance serverless.
 * Return true jika request masih diizinkan.
 * Jika DB error, request diizinkan (fail-open) agar layanan tidak ikut mati.
 */
export async function rateLimit(key: string, windowSeconds: number, max: number): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("rate_limit_hit", {
      p_key: key.slice(0, 200),
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}

/** IP klien (di belakang proxy Vercel/Cloudflare). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  // Vercel menimpa x-real-ip / x-forwarded-for dengan IP asli klien.
  // cf-connecting-ip TIDAK dipakai: situs tidak di belakang Cloudflare, jadi
  // header itu bisa dikarang penyerang untuk lolos dari batas per IP.
  return (
    h.get("x-real-ip") ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Balasan 429 bila kunci melewati batas, atau null bila masih boleh. */
export async function tolakJikaBanjir(key: string, windowSeconds: number, max: number): Promise<Response | null> {
  if (await rateLimit(key, windowSeconds, max)) return null;
  return Response.json({ error: "Terlalu banyak permintaan. Coba lagi beberapa saat lagi." }, { status: 429 });
}
