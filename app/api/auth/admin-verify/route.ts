import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsApp } from "@/lib/notification/whatsapp";
import {
  buatTokenAdmin,
  COOKIE_ADMIN,
  gerbangAktif,
  kodeCocok,
  MASA_BERLAKU_DETIK,
} from "@/lib/auth/gerbang-admin";

export const dynamic = "force-dynamic";

const MAKS_GAGAL = 5;
const JENDELA_MENIT = 15;

const skema = z.object({ kode: z.string().trim().min(1).max(100) });

function ipDari(req: NextRequest): string {
  return req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
}

/**
 * Verifikasi kode akses admin setelah login password. Dibatasi 5 percobaan
 * gagal per 15 menit (per akun dan per IP); lewat batas itu sesi dikeluarkan.
 */
export async function POST(req: NextRequest) {
  if (!gerbangAktif()) {
    return NextResponse.json(
      { error: "Kode akses admin belum diatur di server (ADMIN_ACCESS_CODE). Hubungi superadmin." },
      { status: 503 }
    );
  }

  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dengan email dan password dulu." }, { status: 401 });

  const { data: profil } = await supabase
    .from("profiles")
    .select("role, full_name, is_active")
    .eq("id", user.id)
    .single();
  if (!profil || profil.is_active === false || !["admin", "superadmin"].includes(profil.role)) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: "Akun ini bukan admin." }, { status: 403 });
  }

  const ip = ipDari(req);
  const admin = createAdminClient();
  const sejak = new Date(Date.now() - JENDELA_MENIT * 60_000).toISOString();
  const [{ count: gagalUser }, { count: gagalIp }] = await Promise.all([
    admin.from("percobaan_kode_admin").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("berhasil", false).gte("dibuat_pada", sejak),
    admin.from("percobaan_kode_admin").select("id", { count: "exact", head: true })
      .eq("ip", ip).eq("berhasil", false).gte("dibuat_pada", sejak),
  ]);
  if ((gagalUser ?? 0) >= MAKS_GAGAL || (gagalIp ?? 0) >= MAKS_GAGAL) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: `Terlalu banyak percobaan kode salah. Coba lagi ${JENDELA_MENIT} menit lagi.` },
      { status: 429 }
    );
  }

  const parsed = skema.safeParse(await req.json().catch(() => null));
  const cocok = parsed.success && (await kodeCocok(parsed.data.kode));
  await admin.from("percobaan_kode_admin").insert({ user_id: user.id, ip, berhasil: cocok });

  if (!cocok) {
    const sisa = MAKS_GAGAL - (gagalUser ?? 0) - 1;
    if (sisa <= 0) await supabase.auth.signOut();
    return NextResponse.json(
      { error: sisa > 0 ? `Kode akses salah. Sisa ${sisa} percobaan.` : "Kode akses salah. Akun dikunci sementara." },
      { status: 401 }
    );
  }

  if (process.env.ADMIN_WHATSAPP) {
    const jam = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
    void sendWhatsApp({
      to: process.env.ADMIN_WHATSAPP,
      message: `[Keamanan] Login panel admin: ${profil.full_name ?? user.email} (${profil.role}) · IP ${ip} · ${jam} WIB. Bukan Anda? Segera ganti password dan ADMIN_ACCESS_CODE.`,
    });
  }

  const res = NextResponse.json({ ok: true, role: profil.role });
  res.cookies.set(COOKIE_ADMIN, await buatTokenAdmin(user.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MASA_BERLAKU_DETIK,
  });
  return res;
}

/** Keluar dari mode admin (dipanggil saat logout). */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_ADMIN, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
