import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { wajibStaf } from "@/lib/auth/wajib-staf";
import { applyMidtransStatus } from "@/lib/payment/fulfillment";

export const dynamic = "force-dynamic";

const skema = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("konfirmasi"), payment_id: z.guid() }),
  z.object({ aksi: z.literal("tolak"), payment_id: z.guid() }),
  z.object({
    aksi: z.literal("pengaturan"),
    qris_url: z
      .string().trim().max(500)
      .refine((v) => v === "" || /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\//.test(v), "Gambar QRIS harus dari unggahan."),
    nama_penerima: z.string().trim().max(80),
    jam_konfirmasi: z.string().trim().max(60),
  }),
]);

/** Konfirmasi / tolak pembayaran QRIS manual, atau simpan pengaturan QRIS. Khusus admin. */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dulu." }, { status: 401 });
  const ditolak = await wajibStaf(supabase, user.id);
  if (ditolak) return ditolak;

  const parsed = skema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 422 });
  const d = parsed.data;
  const admin = createAdminClient();

  if (d.aksi === "pengaturan") {
    const { error } = await admin.from("pengaturan_bayar").upsert({
      id: 1,
      qris_url: d.qris_url || null,
      nama_penerima: d.nama_penerima || null,
      jam_konfirmasi: d.jam_konfirmasi || null,
      updated_at: new Date().toISOString(),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    revalidatePath("/admin/bayar-manual");
    return NextResponse.json({ data: { ok: true } });
  }

  const { data: p } = await admin
    .from("payments")
    .select("id, midtrans_order_id, amount_idr, status, kode_unik")
    .eq("id", d.payment_id)
    .maybeSingle();
  if (!p || p.kode_unik == null) return NextResponse.json({ error: "Pembayaran manual tidak ditemukan." }, { status: 404 });
  if (p.status !== "pending") return NextResponse.json({ error: `Pembayaran sudah berstatus ${p.status}.` }, { status: 409 });

  const hasil = await applyMidtransStatus({
    order_id: p.midtrans_order_id,
    status_code: "200",
    gross_amount: String(p.amount_idr),
    transaction_status: d.aksi === "konfirmasi" ? "settlement" : "deny",
    payment_type: "qris_manual",
    transaction_id: `manual-${user.id.slice(0, 8)}-${Date.now()}`,
  });
  if (!hasil.ok) return NextResponse.json({ error: hasil.error ?? "Gagal memproses." }, { status: 500 });
  revalidatePath("/admin/bayar-manual");
  revalidatePath("/admin/pembayaran");
  return NextResponse.json({ data: { status: hasil.outcome, changed: hasil.changed } });
}
