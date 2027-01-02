import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { statusBonus } from "@/lib/saldo/bonus-server";

export const dynamic = "force-dynamic";

/**
 * Apakah popup promo bonus saldo perlu ditampilkan.
 * Berhenti tampil bila akun terdaftar sudah pernah top up (sudah dapat bonus
 * atau punya pembayaran isi saldo yang lunas).
 */
export async function GET() {
  const supabase = createClient({ tamu: true });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return NextResponse.json({ tampil: true });

  const status = await statusBonus({ id: user.id, is_anonymous: user.is_anonymous });
  if (status === "sudah") return NextResponse.json({ tampil: false });
  if (status === "tamu") return NextResponse.json({ tampil: true });

  const { count } = await createAdminClient()
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("purpose", "saldo")
    .eq("status", "paid");
  return NextResponse.json({ tampil: !count });
}
