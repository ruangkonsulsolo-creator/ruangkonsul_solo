import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/security/rate-limit";

const PESAN: Record<string, string> = {
  tidak_ditemukan: "Kode mentor tidak ditemukan. Periksa lagi atau minta kode ke admin.",
  terpakai: "Kode mentor ini sudah dipakai akun lain.",
  kedaluwarsa: "Kode mentor sudah kedaluwarsa. Minta kode baru ke admin.",
  nonaktif: "Kode mentor sudah dinonaktifkan admin.",
};

const skema = z.object({ kode: z.string().trim().toUpperCase().regex(/^MTR-[A-Z0-9]{6}$/, "Kode mentor tidak valid (format: MTR-XXXXXX).") });

/** Akun customer yang sudah ada memakai kode mentor dari kolom "Kode khusus" di halaman login. */
export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Silakan masuk dulu." }, { status: 401 });
  if (!(await rateLimit(`kode-mentor:${user.id}`, 600, 8))) {
    return NextResponse.json({ error: "Terlalu banyak percobaan kode. Coba lagi 10 menit lagi." }, { status: 429 });
  }
  const d = skema.safeParse(await request.json().catch(() => null));
  if (!d.success) return NextResponse.json({ error: d.error.issues[0]?.message ?? "Kode tidak valid." }, { status: 400 });

  const admin = createAdminClient();
  const { data: profil } = await admin.from("profiles").select("role, full_name").eq("id", user.id).maybeSingle();
  if (!profil) return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
  if (profil.role === "mentor") return NextResponse.json({ ok: true, role: "mentor" });
  if (profil.role !== "user") return NextResponse.json({ error: "Kode mentor hanya untuk akun customer." }, { status: 400 });

  const { data: hasil, error } = await admin.rpc("pakai_kode_mentor", {
    p_kode: d.data.kode,
    p_user: user.id,
    p_nama: profil.full_name ?? user.email ?? "Mentor",
  });
  if (error || hasil !== "ok") {
    if (error) console.error("[pakai-kode-mentor]", error.message);
    return NextResponse.json({ error: PESAN[hasil as string] ?? "Gagal memakai kode mentor. Coba lagi." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, role: "mentor" });
}
