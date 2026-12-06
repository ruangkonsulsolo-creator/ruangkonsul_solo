import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND } from "@/lib/brand";
import { rateLimit, clientIp } from "@/lib/security/rate-limit";

const skema = z.object({
  nama: z.string().trim().min(1).max(100),
  prodi: z.string().trim().max(120).optional().nullable(),
  whatsapp: z.string().trim().regex(/^\+?[0-9 ()-]{8,20}$/, "Nomor WhatsApp tidak valid."),
  mentor_id: z.string().uuid().optional().nullable(),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  jam: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  kebutuhan: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
  catatan: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(request: NextRequest) {
  // Form publik tanpa login: batasi per IP supaya tidak jadi pintu spam.
  if (!(await rateLimit(`lead:${clientIp()}`, 600, 5))) {
    return NextResponse.json({ error: "Terlalu banyak permintaan. Coba lagi nanti." }, { status: 429 });
  }

  const parsed = skema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Nama, WhatsApp, dan kebutuhan wajib diisi dengan benar." }, { status: 422 });
  }
  const body = parsed.data;

  // Simpan ke tabel booking_leads (tabel sederhana untuk lead tanpa auth)
  // Jika mentor_id dan slot tersedia, langsung ke tabel bookings
  // Insert lewat service role: pengunjung tidak punya hak INSERT langsung (migration 056).
  const supabase = createAdminClient();
  const { error } = await supabase.from("booking_leads").insert({
    nama:       body.nama,
    prodi:      body.prodi ?? null,
    whatsapp:   body.whatsapp,
    mentor_id:  body.mentor_id ?? null,
    tanggal:    body.tanggal ?? null,
    jam:        body.jam ?? null,
    kebutuhan:  body.kebutuhan,
    catatan:    body.catatan ?? null,
    source:     "native_booking_form",
  });

  // Jika tabel belum ada (migration belum jalan), tetap return success
  // dan kirim WA ke admin
  if (error && !error.message.includes("does not exist")) {
    console.error("Booking lead error:", error);
    return NextResponse.json({ error: "Gagal menyimpan booking." }, { status: 500 });
  }

  // Kirim notif WA ke admin (fire & forget)
  const message = `📋 *Booking Bimbingan Baru*\n\n👤 ${body.nama}\n📚 ${body.prodi ?? "-"}\n📱 ${body.whatsapp}\n🎯 ${body.kebutuhan.join(", ")}\n📅 ${body.tanggal ?? "Fleksibel"} ${body.jam ? body.jam + " WIB" : ""}\n💬 ${body.catatan ?? "-"}`;

  fetch(`https://api.fonnte.com/send`, {
    method: "POST",
    headers: { Authorization: process.env.FONNTE_API_KEY ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ target: BRAND.whatsapp, message }),
  }).catch(console.error);

  return NextResponse.json({ data: "ok", message: "Booking berhasil dikirim. Tim kami akan konfirmasi via WhatsApp." });
}
