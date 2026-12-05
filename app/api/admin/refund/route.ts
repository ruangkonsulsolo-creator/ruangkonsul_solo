import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, STAFF_ROLES } from "@/lib/auth/require-user";
import { sendWhatsApp } from "@/lib/notification/whatsapp";
import { BRAND } from "@/lib/brand";
import { formatRupiah } from "@/lib/utils/format-currency";

export const dynamic = "force-dynamic";

const skema = z.object({
  id: z.string().uuid(),
  status: z.enum(["selesai", "ditolak"]),
  catatan: z.string().trim().max(300).optional().default(""),
});

/** Admin menandai refund sudah ditransfer, atau menolaknya (saldo dikembalikan). */
export async function PATCH(req: NextRequest) {
  const auth = await requireUser(STAFF_ROLES);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const parsed = skema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 422 });
  const { id, status, catatan } = parsed.data;
  if (status === "ditolak" && catatan.length < 3) {
    return NextResponse.json({ error: "Tulis alasan penolakan untuk customer." }, { status: 422 });
  }

  const admin = createAdminClient();
  const { error } = await admin.rpc("proses_refund", {
    p_id: id,
    p_status: status,
    p_catatan: catatan,
    p_admin: auth.ctx.user.id,
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: error.code === "P0002" ? 404 : 422 });
  }

  const { data: r } = await admin
    .from("permintaan_refund")
    .select("nama_customer, no_whatsapp, jumlah, bank, atas_nama")
    .eq("id", id)
    .maybeSingle();
  if (r) {
    void sendWhatsApp({
      to: r.no_whatsapp,
      message:
        status === "selesai"
          ? `Halo ${r.nama_customer}, refund ${formatRupiah(r.jumlah)} sudah kami transfer ke ${r.bank} a.n. ${r.atas_nama}.` +
            (catatan ? ` Catatan: ${catatan}.` : "") + ` Terima kasih — ${BRAND.name}`
          : `Halo ${r.nama_customer}, permintaan refund ${formatRupiah(r.jumlah)} belum bisa kami proses: ${catatan}. ` +
            `Saldo sudah dikembalikan dan bisa dipakai untuk cek ulang. — ${BRAND.name}`,
    });
  }
  return NextResponse.json({ ok: true });
}
