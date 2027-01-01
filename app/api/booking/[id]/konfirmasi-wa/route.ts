import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Customer menekan tombol konfirmasi WhatsApp setelah booking lunas → catat waktunya. */
export async function POST(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data: b } = await admin.from("bookings").select("id, customer_id, konfirmasi_wa_at").eq("id", id).maybeSingle();
  if (!b || b.customer_id !== auth.ctx.user.id) return NextResponse.json({ error: "Booking tidak ditemukan." }, { status: 404 });
  if (!b.konfirmasi_wa_at) {
    await admin.from("bookings").update({ konfirmasi_wa_at: new Date().toISOString() }).eq("id", id);
  }
  return NextResponse.json({ ok: true });
}
