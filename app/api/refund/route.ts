import { tolakJikaBanjir } from "@/lib/security/rate-limit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserTermasukTamu } from "@/lib/supabase/tamu";
import { whatsappSchema } from "@/lib/validators/whatsapp";
import { sendWhatsApp } from "@/lib/notification/whatsapp";
import { BRAND } from "@/lib/brand";
import { formatRupiah } from "@/lib/utils/format-currency";

export const dynamic = "force-dynamic";

const teks = (maks: number, label: string) =>
  z.string().trim().min(2, `${label} wajib diisi.`).max(maks, `${label} terlalu panjang.`);

const skema = z.object({
  pemeriksaan_id: z.guid(),
  nama_customer: teks(100, "Nama"),
  no_whatsapp: whatsappSchema,
  bank: teks(50, "Bank / e-wallet"),
  no_rekening: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .refine((v) => /^\d{6,20}$/.test(v), "Nomor rekening / e-wallet hanya angka, 6–20 digit."),
  atas_nama: teks(100, "Atas nama rekening"),
});

/**
 * Customer (akun atau tamu) mengajukan pencairan biaya pemeriksaan yang gagal
 * ke rekening / e-wallet. Jumlahnya diambil dari server (biaya pemeriksaan),
 * bukan dari browser, dan saldonya dipotong dalam satu transaksi.
 */
export async function POST(req: NextRequest) {
  const supabase = createClient({ tamu: true });
  const user = await getUserTermasukTamu(supabase);
  if (!user) return NextResponse.json({ error: "Sesi tidak ditemukan. Buka dari browser yang dipakai saat memesan." }, { status: 401 });
  const banjir = await tolakJikaBanjir(`refund:${user.id}`, 3600, 5);
  if (banjir) return banjir;

  const parsed = skema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data belum lengkap." }, { status: 422 });
  }
  const d = parsed.data;

  const admin = createAdminClient();
  const { data: id, error } = await admin.rpc("ajukan_refund", {
    p_user: user.id,
    p_pemeriksaan: d.pemeriksaan_id,
    p_nama: d.nama_customer,
    p_wa: d.no_whatsapp,
    p_bank: d.bank,
    p_rekening: d.no_rekening,
    p_atas_nama: d.atas_nama,
  });
  if (error) {
    const sudah = error.code === "23505";
    const dikenal = ["P0001", "P0002", "23505"].includes(error.code ?? "");
    if (!dikenal) console.error("[refund] gagal:", error);
    return NextResponse.json(
      { error: dikenal ? error.message : "Gagal mengajukan refund. Coba lagi atau hubungi admin." },
      { status: sudah ? 409 : dikenal ? 422 : 500 }
    );
  }

  const { data: row } = await admin.from("permintaan_refund").select("jumlah").eq("id", id).maybeSingle();
  const jumlah = formatRupiah(row?.jumlah ?? 0);

  // Notifikasi pelengkap: gagal kirim tidak membatalkan pengajuan.
  void sendWhatsApp({
    to: d.no_whatsapp,
    message:
      `Halo ${d.nama_customer}, permintaan refund ${jumlah} ke ${d.bank} a.n. ${d.atas_nama} sudah kami terima. ` +
      `Dana diproses maks. 1×24 jam hari kerja. — ${BRAND.name}`,
  });
  if (process.env.ADMIN_WHATSAPP) {
    void sendWhatsApp({
      to: process.env.ADMIN_WHATSAPP,
      message: `[Refund baru] ${jumlah} · ${d.nama_customer} · ${d.bank} ${d.no_rekening} a.n. ${d.atas_nama}. Proses di Admin → Pembayaran → Refund.`,
    });
  }

  return NextResponse.json({ data: { id, jumlah: row?.jumlah ?? 0 } });
}
