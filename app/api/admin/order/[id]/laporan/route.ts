import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { wajibStaf } from "@/lib/auth/wajib-staf";
import { BERKAS_HASIL, MESIN_LAPORAN, type NamaBerkasHasil } from "@/lib/periksa/manual";
import { appUrl, sendWhatsApp, waTemplates } from "@/lib/notification/whatsapp";
import { tautanPesanan } from "@/lib/periksa/tautan-aman";

export const dynamic = "force-dynamic";

const skema = z.object({
  // Wajib untuk laporan plagiasi; parafrase tidak punya persentase.
  persen_kemiripan: z.number().min(0, "Persentase 0–100.").max(100, "Persentase 0–100.").nullable().optional(),
  berkas: z.enum(Object.keys(BERKAS_HASIL) as [NamaBerkasHasil, ...NamaBerkasHasil[]]).optional().default("laporan.pdf"),
  selesaikan: z.boolean().optional().default(true),
  mesin_laporan: z.enum(MESIN_LAPORAN).optional(),
});

/**
 * Admin sudah mengunggah PDF laporan langsung ke bucket "reports"
 * (<order id>/laporan.pdf). Rute ini memeriksa berkasnya ada, menyimpan
 * persentase, menandai pesanan selesai, dan memberi tahu customer.
 */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dulu." }, { status: 401 });
  const ditolak = await wajibStaf(supabase, user.id);
  if (ditolak) return ditolak;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: "Id tidak valid." }, { status: 400 });

  const parsed = skema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 422 });

  const admin = createAdminClient();
  const { data: order } = await admin.from("orders").select("id, user_id, order_number, status, mesin_laporan").eq("id", params.id).maybeSingle();
  if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  if (["menunggu_pembayaran", "dibatalkan"].includes(order.status)) {
    return NextResponse.json({ error: "Pesanan belum dibayar atau sudah dibatalkan." }, { status: 409 });
  }

  const parafrase = order.mesin_laporan === "Parafrase";
  const persen = parafrase ? null : parsed.data.persen_kemiripan ?? null;
  if (!parafrase && persen == null) return NextResponse.json({ error: "Isi persentase 0–100." }, { status: 422 });
  const namaBerkas = parsed.data.berkas;
  const path = `${order.id}/${namaBerkas}`;
  const { data: ada } = await admin.storage.from("reports").list(order.id, { search: namaBerkas, limit: 1 });
  if (!Array.isArray(ada) || !ada.some((o) => o.name === namaBerkas)) {
    return NextResponse.json({ error: parafrase ? "File hasil parafrase belum terunggah." : "PDF laporan belum terunggah." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { error } = await admin
    .from("orders")
    .update({
      report_storage_path: path,
      report_uploaded_at: now,
      persen_kemiripan: persen,
      ...(parsed.data.mesin_laporan && !parafrase ? { mesin_laporan: parsed.data.mesin_laporan } : {}),
      assigned_admin_id: user.id,
      ...(parsed.data.selesaikan ? { status: "selesai", completed_at: now } : {}),
    })
    .eq("id", order.id);
  if (error) {
    console.error("[admin/laporan]", error.message);
    return NextResponse.json({ error: "Gagal menyimpan laporan." }, { status: 500 });
  }

  if (parsed.data.selesaikan) {
    await admin.from("notifications").insert({
      user_id: order.user_id,
      order_id: order.id,
      channel: "in_app",
      title: parafrase ? "Hasil Parafrase Siap" : "Laporan Cek Plagiarisme Siap",
      body: parafrase
        ? `Hasil parafrase ${order.order_number} sudah siap. Unduh di Riwayat Pesanan.`
        : `Laporan ${order.order_number} sudah siap: kemiripan ${persen}%${parsed.data.mesin_laporan && parsed.data.mesin_laporan !== "Lainnya" ? ` (${parsed.data.mesin_laporan})` : ""}. Lihat & unduh di Riwayat Pesanan.`,
    });
    // WhatsApp ke customer (tidak menggagalkan respons bila gagal / token belum diisi).
    const { data: prof } = await admin.from("profiles").select("whatsapp").eq("id", order.user_id).maybeSingle();
    await sendWhatsApp({
      to: prof?.whatsapp,
      message: parafrase
        ? waTemplates.parafraseSelesai(order.order_number, tautanPesanan(appUrl(), order.id))
        : waTemplates.orderCompleted(order.order_number, tautanPesanan(appUrl(), order.id), persen),
    });
  }
  return NextResponse.json({ ok: true });
}
