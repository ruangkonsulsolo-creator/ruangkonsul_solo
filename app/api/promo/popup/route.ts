import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { statusBonus } from "@/lib/saldo/bonus-server";

export const dynamic = "force-dynamic";

/**
 * Apakah popup promo bonus saldo perlu ditampilkan.
 * Hanya untuk pengunjung yang BELUM punya akun (belum login / tamu).
 * Begitu sudah membuat akun di Ruangkonsul (termasuk yang sudah top up),
 * popup tidak tampil lagi.
 */
export async function GET() {
  const supabase = createClient({ tamu: true });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return NextResponse.json({ tampil: true });
  const status = await statusBonus({ id: user.id, is_anonymous: user.is_anonymous });
  return NextResponse.json({ tampil: status === "tamu" });
}
