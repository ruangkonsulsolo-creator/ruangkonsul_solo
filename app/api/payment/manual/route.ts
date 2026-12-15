import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ambilPengaturanBayar, BATAS_MANUAL_JAM } from "@/lib/payment/manual";
import { sendWhatsApp } from "@/lib/notification/whatsapp";
import { tolakJikaBanjir } from "@/lib/security/rate-limit";
import { formatRupiah } from "@/lib/utils/format-currency";

export const dynamic = "force-dynamic";

const JENIS: Record<string, string> = { order: "Cek Naskah", produk: "Produk", booking: "Sesi Bimbingan", saldo: "Isi Saldo" };

async function milikSaya(orderId: string) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { galat: NextResponse.json({ error: "Sesi berakhir. Muat ulang halaman." }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("payments")
    .select("id, midtrans_order_id, user_id, purpose, amount_idr, kode_unik, status, created_at, klaim_bayar_at, customer_snapshot")
    .eq("midtrans_order_id", orderId)
    .maybeSingle();
  if (!p || p.user_id !== user.id || p.kode_unik == null) {
    return { galat: NextResponse.json({ error: "Pembayaran tidak ditemukan." }, { status: 404 }) };
  }
  return { p, admin };
}

/** Detail tagihan manual: QRIS toko + total yang harus dibayar. */
export async function GET(request: NextRequest) {
  const order = request.nextUrl.searchParams.get("order") ?? "";
  if (!order || order.length > 80) return NextResponse.json({ error: "Order tidak valid." }, { status: 400 });
  const r = await milikSaya(order);
  if ("galat" in r) return r.galat;
  const set = await ambilPengaturanBayar();
  const { p } = r;
  return NextResponse.json({
    data: {
      order_id: p.midtrans_order_id,
      jenis: JENIS[p.purpose] ?? p.purpose,
      nominal: p.amount_idr,
      kode_unik: p.kode_unik,
      total: p.amount_idr + (p.kode_unik ?? 0),
      status: p.status,
      sudah_klaim: !!p.klaim_bayar_at,
      batas: new Date(new Date(p.created_at).getTime() + BATAS_MANUAL_JAM * 3600_000).toISOString(),
      qris_url: set.qris_url,
      nama_penerima: set.nama_penerima,
      jam_konfirmasi: set.jam_konfirmasi,
    },
  });
}

const klaimSkema = z.object({ order: z.string().min(5).max(80) });

/** Pembeli menandai sudah membayar → admin diberi tahu untuk mengecek. */
export async function POST(request: NextRequest) {
  const parsed = klaimSkema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 422 });
  const banjir = await tolakJikaBanjir(`klaim-bayar:${parsed.data.order}`, 600, 5);
  if (banjir) return banjir;

  const r = await milikSaya(parsed.data.order);
  if ("galat" in r) return r.galat;
  const { p, admin } = r;
  if (p.status !== "pending") return NextResponse.json({ data: { status: p.status } });

  if (!p.klaim_bayar_at) {
    await admin.from("payments").update({ klaim_bayar_at: new Date().toISOString() }).eq("id", p.id).eq("status", "pending");
    const nama = (p.customer_snapshot as { name?: string } | null)?.name ?? "Pelanggan";
    const total = formatRupiah(p.amount_idr + (p.kode_unik ?? 0));
    if (process.env.ADMIN_WHATSAPP) {
      void sendWhatsApp({
        to: process.env.ADMIN_WHATSAPP,
        message: `[Bayar QRIS manual] ${total} (kode unik ${p.kode_unik}) · ${JENIS[p.purpose] ?? p.purpose} · ${nama}. Cocokkan di aplikasi QRIS lalu konfirmasi di Admin → Bayar Manual.`,
      });
    }
    await admin.from("notifications").insert({
      user_id: p.user_id,
      channel: "in_app",
      title: "Pembayaran sedang dicek",
      body: `Terima kasih! Pembayaran ${total} sedang dicek admin. Pesananmu aktif otomatis setelah dikonfirmasi.`,
    }).then(() => undefined, () => undefined);
  }
  return NextResponse.json({ data: { status: "pending", sudah_klaim: true } });
}
