import "server-only";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Akses web Tim AI (tim.ruangkonsul.id).
 *   - Owner  = role superadmin: semua menu + perintah Callista + persetujuan.
 *   - Admin  = role admin: Arel (inbox, broadcast, kontak), Calva (lihat),
 *              ajukan tugas ke Callista (menunggu persetujuan owner).
 * Gerbang kode akses admin sudah ditegakkan middleware untuk /admin dan /api/admin.
 */
export type Anggota = { uid: string; nama: string; role: "admin" | "superadmin"; owner: boolean };

async function baca(): Promise<Anggota | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("role, full_name, is_active").eq("id", user.id).maybeSingle();
  if (!data || data.is_active === false || !["admin", "superadmin"].includes(data.role)) return null;
  return { uid: user.id, nama: data.full_name || "Admin", role: data.role, owner: data.role === "superadmin" };
}

/** Untuk halaman server: arahkan keluar bila bukan staf (atau bukan owner bila diminta). */
export async function halamanTim(opsi: { owner?: boolean } = {}): Promise<Anggota> {
  const a = await baca();
  if (!a) redirect("/login?sebagai=admin&next=/admin/tim");
  if (opsi.owner && !a.owner) redirect("/admin/tim");
  return a;
}

/** Untuk rute API: kembalikan Anggota, atau NextResponse penolakan. */
export async function apiTim(opsi: { owner?: boolean } = {}): Promise<Anggota | NextResponse> {
  const a = await baca();
  if (!a) return NextResponse.json({ error: "Khusus tim Ruang Konsul." }, { status: 403 });
  if (opsi.owner && !a.owner) return NextResponse.json({ error: "Khusus owner." }, { status: 403 });
  return a;
}
