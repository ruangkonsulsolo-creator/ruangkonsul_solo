import { NextRequest, NextResponse } from "next/server";
import { alasanMidtrans } from "@/lib/payment/midtrans";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startPayment, requireWhatsApp } from "@/lib/payment/checkout";
import { rateLimit } from "@/lib/security/rate-limit";
import { generateOrderNumber } from "@/lib/utils/generate-order-number";
import { BATAS_KATA_BESAR, JENIS_MANUAL, SLUG_MANUAL } from "@/lib/periksa/manual";
import { PESAN_HABIS } from "@/lib/periksa/stok";
import { JENIS_PARAFRASE, LABEL_JENIS_PARAFRASE, LABEL_PAKET_PARAFRASE, PAKET_PARAFRASE, SLUG_PAKET_PARAFRASE, hargaDenganTambahan, persenTambahanPenurunan } from "@/lib/periksa/manual";
import { ekstrakTeks } from "@/lib/periksa/ekstrak";
import { bersihkanKodeSitasi } from "@/lib/periksa/bersihkan";
import { hitungBiaya, hitungKata, MIN_KATA, TARIF } from "@/lib/periksa/types";

/** Parafrase manual hanya menerima Word (.docx): jumlah katanya harus bisa dihitung ulang di server. */
const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const BATAS_BUCKET = 50 * 1024 * 1024;

export const dynamic = "force-dynamic";


const MIME = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

const skemaBerkas = z.object({
  storage_path: z.string().min(3).max(400),
  nama_berkas: z.string().trim().min(1).max(200),
  ukuran: z.number().int().min(1).max(50 * 1024 * 1024),
  mime: z.enum(MIME),
  jumlah_kata: z.number().int().min(0).max(2_000_000),
});

const MAKS_FILE = 5;

const skema = z
  .object({
    // Baru: beberapa file sekaligus. Lama (satu file): medan berkas di tingkat atas.
    berkas: z.array(skemaBerkas).min(1).max(MAKS_FILE, `Maksimal ${MAKS_FILE} file per pesanan.`).optional(),
    jenis_manual: z.enum(JENIS_MANUAL).default("turnitin"),
    format_laporan: z.enum(["baru", "lama"]).optional(),
    whatsapp: z.string().optional(),
    // Khusus Jasa Parafrase.
    paket_parafrase: z.enum(PAKET_PARAFRASE).default("nyantai"),
    jenis_parafrase: z.enum(JENIS_PARAFRASE).default("umum"),
    skor_awal: z.number().min(0).max(100).nullable().optional(),
    target_skor: z.number().min(5, "Target minimal 5%.").max(100).nullable().optional(),
    catatan: z.string().trim().max(500).optional(),
    bidang: z.string().trim().max(100).optional(),
    // Laporan similarity awal (PDF Turnitin/DrillBit), opsional, sudah diunggah ke folder user.
    laporan_awal: z.object({ storage_path: z.string().min(3).max(400), nama_berkas: z.string().min(1).max(255) }).optional(),
  })
  .and(skemaBerkas.partial());

/**
 * Cek plagiarisme mode manual: berkas sudah diunggah langsung dari browser ke
 * bucket "documents" (folder milik user). Rute ini mencatat berkas, membuat
 * pesanan, lalu membuka pembayaran QRIS. Setelah lunas, admin memeriksa dan
 * mengunggah laporan PDF + persentase.
 */
export async function POST(request: NextRequest) {
  // Tamu (sesi anonymous) boleh memesan laporan.
  const supabase = createClient({ tamu: true });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dulu untuk memesan laporan." }, { status: 401 });

  if (!(await rateLimit(`plagiasi-manual:${user.id}`, 600, 8))) {
    return NextResponse.json({ error: "Terlalu banyak pesanan. Coba lagi beberapa menit." }, { status: 429 });
  }

  const parsed = skema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 422 });
  }
  const d = parsed.data;
  const daftar = d.berkas ?? (d.storage_path ? [skemaBerkas.parse(d)] : []);
  if (!daftar.length) return NextResponse.json({ error: "Pilih minimal satu file." }, { status: 422 });
  if (new Set(daftar.map((b) => b.storage_path)).size !== daftar.length) {
    return NextResponse.json({ error: "Ada file yang sama dikirim dua kali." }, { status: 422 });
  }

  // Semua berkas harus berada di folder milik user sendiri dan benar-benar ada.
  const admin = createAdminClient();
  for (const b of daftar) {
    const [folder, ...sisa] = b.storage_path.split("/");
    if (folder !== user.id || sisa.length !== 1 || sisa[0].includes("..")) {
      return NextResponse.json({ error: "Lokasi berkas tidak valid." }, { status: 400 });
    }
    const { data: ada } = await admin.storage.from("documents").list(user.id, { search: sisa[0], limit: 1 });
    if (!Array.isArray(ada) || !ada.some((o) => o.name === sisa[0])) {
      return NextResponse.json({ error: `Berkas ${b.nama_berkas} belum terunggah. Coba unggah ulang.` }, { status: 400 });
    }
  }

  const parafrase = d.jenis_manual === "parafrase";
  // Target similarity wajib untuk parafrase Turnitin/DrillBit, dan harus di bawah skor awal.
  if (parafrase && d.jenis_parafrase !== "umum") {
    if (d.skor_awal == null || d.target_skor == null) {
      return NextResponse.json({ error: "Isi skor similarity awal dan target penurunannya." }, { status: 422 });
    }
    if (d.target_skor >= d.skor_awal) {
      return NextResponse.json({ error: "Target skor harus lebih rendah dari skor awal." }, { status: 422 });
    }
  }
  if (d.laporan_awal) {
    const [folder, ...sisa] = d.laporan_awal.storage_path.split("/");
    if (!parafrase || folder !== user.id || sisa.length !== 1 || sisa[0].includes("..") || !sisa[0].toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Laporan awal harus file PDF yang kamu unggah sendiri." }, { status: 400 });
    }
    const { data: ada } = await admin.storage.from("documents").list(user.id, { search: sisa[0], limit: 1 });
    if (!Array.isArray(ada) || !ada.some((o) => o.name === sisa[0])) {
      return NextResponse.json({ error: "Laporan awal belum terunggah. Coba unggah ulang." }, { status: 400 });
    }
  }
  const persenTambahan = parafrase && d.jenis_parafrase !== "umum" ? persenTambahanPenurunan(d.skor_awal, d.target_skor) : 0;
  const permintaan = parafrase
    ? {
        paket: d.paket_parafrase,
        paket_label: LABEL_PAKET_PARAFRASE[d.paket_parafrase],
        jenis: d.jenis_parafrase,
        jenis_label: LABEL_JENIS_PARAFRASE[d.jenis_parafrase],
        ...(d.jenis_parafrase !== "umum" ? { skor_awal: d.skor_awal, target_skor: d.target_skor, tambahan_persen: persenTambahan } : {}),
        ...(d.laporan_awal ? { laporan_awal: d.laporan_awal } : {}),
        ...(d.catatan ? { catatan: d.catatan } : {}),
        ...(d.bidang ? { bidang: d.bidang } : {}),
      }
    : null;
  // Parafrase ditagih per 1.000 kata: hitung ulang kata dari berkas yang benar-benar
  // terunggah (angka dari browser tidak dipercaya).
  if (parafrase) {
    for (const b of daftar) {
      if (b.mime !== MIME_DOCX || !b.nama_berkas.toLowerCase().endsWith(".docx")) {
        return NextResponse.json({ error: `${b.nama_berkas}: Jasa Parafrase menerima file Word (.docx). Simpan ulang dari Word sebagai .docx.` }, { status: 422 });
      }
      const { data: blob, error: eUnduh } = await admin.storage.from("documents").download(b.storage_path);
      if (eUnduh || !blob) return NextResponse.json({ error: `Gagal membaca ${b.nama_berkas}. Coba unggah ulang.` }, { status: 400 });
      try {
        const teks = await ekstrakTeks(b.nama_berkas, await blob.arrayBuffer(), BATAS_BUCKET);
        b.jumlah_kata = hitungKata(bersihkanKodeSitasi(teks));
      } catch (e) {
        return NextResponse.json({ error: `${b.nama_berkas}: ${e instanceof Error ? e.message : "tidak bisa dibaca"}` }, { status: 422 });
      }
      if (b.jumlah_kata < MIN_KATA) {
        return NextResponse.json({ error: `${b.nama_berkas} terlalu pendek (minimal ${MIN_KATA} kata).` }, { status: 422 });
      }
    }
  }

  const wa = await requireWhatsApp(user.id, d.whatsapp);
  if (!wa.ok) return NextResponse.json({ error: wa.error, field: "whatsapp" }, { status: 400 });

  const drillbit = d.jenis_manual === "drillbit";
  const formatLaporan = drillbit || parafrase ? null : d.format_laporan ?? "baru";
  // Harga Turnitin ditentukan tampilan laporan (lama/baru), bukan jumlah halaman.
  const slugUntuk = (_kata: number) =>
    parafrase ? SLUG_PAKET_PARAFRASE[d.paket_parafrase] : drillbit ? SLUG_MANUAL.drillbit : formatLaporan === "lama" ? SLUG_MANUAL.lama : SLUG_MANUAL.kecil;
  const mesin = parafrase ? "Parafrase" : drillbit ? "DrillBit" : "Turnitin";
  const slugDipakai = [...new Set(daftar.map((b) => slugUntuk(b.jumlah_kata)))];
  const { data: layananRows } = await admin.from("services").select("*").in("slug", slugDipakai);
  const layananPer = new Map((layananRows ?? []).map((l) => [l.slug, l]));
  if (slugDipakai.some((sl) => !layananPer.get(sl)?.is_active)) {
    return NextResponse.json({ error: parafrase ? "Jasa Parafrase sedang tidak tersedia." : drillbit ? "Cek DrillBit sedang tidak tersedia." : "Cek plagiarisme manual sedang tidak tersedia." }, { status: 409 });
  }
  // Ditutup admin karena stok habis (kolom stok_habis, migration 052).
  if (slugDipakai.some((sl) => layananPer.get(sl)?.stok_habis === true)) {
    return NextResponse.json({ error: PESAN_HABIS, action: "habis" }, { status: 409 });
  }

  const awalHari = new Date();
  awalHari.setUTCHours(0, 0, 0, 0);
  const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).gte("created_at", awalHari.toISOString());
  const akhiran = Math.random().toString(36).slice(2, 5).toUpperCase();

  // Buat satu pesanan per file. Pesanan pertama menjadi rujukan pembayaran.
  const dibuat: { id: string; order_number: string; harga: number; nama: string; slug: string }[] = [];
  const batalkanSemua = async (alasan: string) => {
    if (dibuat.length) {
      await admin.from("orders")
        .update({ status: "dibatalkan", cancelled_at: new Date().toISOString(), cancel_reason: alasan })
        .in("id", dibuat.map((x) => x.id));
    }
  };
  for (const [i, b] of daftar.entries()) {
    const slug = slugUntuk(b.jumlah_kata);
    const layanan = layananPer.get(slug)!;
    // Parafrase: tarif per 1.000 kata (price_idr) + biaya minimum per file; lainnya tarif per file.
    const harga = parafrase
      ? hargaDenganTambahan(
          hitungBiaya(b.jumlah_kata, "parafrase", { ...TARIF, parafrase: Number(layanan.price_idr) || TARIF.parafrase }, { parafrase: Number(layanan.harga_minimum_idr) || 0 }),
          persenTambahan
        )
      : layanan.price_idr;
    const { data: berkas, error: eBerkas } = await admin
      .from("uploaded_files")
      .insert({ user_id: user.id, original_name: b.nama_berkas, storage_path: b.storage_path, file_size_bytes: b.ukuran, mime_type: b.mime })
      .select("id")
      .single();
    if (eBerkas || !berkas) {
      console.error("[plagiasi-manual] berkas:", eBerkas?.message);
      await batalkanSemua("Gagal mencatat berkas");
      return NextResponse.json({ error: "Gagal mencatat berkas." }, { status: 500 });
    }
    const nomorDasar = `${generateOrderNumber((count ?? 0) + 1)}-${akhiran}`;
    const { data: pesanan, error: ePesanan } = await admin
      .from("orders")
      .insert({
        order_number: daftar.length > 1 ? `${nomorDasar}-${i + 1}` : nomorDasar,
        user_id: user.id,
        service_id: layanan.id,
        file_id: berkas.id,
        price_idr: harga,
        payment_method: "midtrans",
        format_laporan: formatLaporan,
        jumlah_kata: b.jumlah_kata,
        mesin_laporan: mesin,
        ...(permintaan ? { permintaan } : {}),
        ...(i > 0 ? { grup_bayar: dibuat[0].id } : {}),
      })
      .select("id, order_number")
      .single();
    if (ePesanan || !pesanan) {
      console.error("[plagiasi-manual] order:", ePesanan?.message);
      await batalkanSemua("Gagal membuat pesanan");
      const pesan = ePesanan?.message?.includes("grup_bayar")
        ? "Pesanan beberapa file belum aktif (migrasi 047 belum dijalankan). Kirim satu file per pesanan dulu."
        : "Gagal membuat pesanan.";
      return NextResponse.json({ error: pesan }, { status: 500 });
    }
    dibuat.push({ id: pesanan.id, order_number: pesanan.order_number, harga, nama: parafrase ? `Jasa Parafrase ${LABEL_PAKET_PARAFRASE[d.paket_parafrase]} ${b.jumlah_kata.toLocaleString("id-ID")} kata` : layanan.name, slug });
  }
  if (dibuat.length > 1) {
    await admin.from("orders").update({ grup_bayar: dibuat[0].id }).eq("id", dibuat[0].id);
  }

  const total = dibuat.reduce((s, x) => s + x.harga, 0);
  const utama = dibuat[0];
  const { data: prof } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const label = (x: (typeof dibuat)[number]) => (formatLaporan ? `${x.nama} — tampilan ${formatLaporan}` : x.nama);
  try {
    const bayar = await startPayment({
      purpose: "order",
      referenceId: utama.id,
      displayRef: dibuat.length > 1 ? `${utama.order_number} (+${dibuat.length - 1})` : utama.order_number,
      userId: user.id,
      amountIdr: total,
      items: dibuat.map((x, i) => ({ id: `${x.slug}-${i + 1}`, name: label(x).slice(0, 50), price: x.harga, quantity: 1 })),
      itemSnapshot: dibuat.map((x, i) => ({ id: x.slug, name: label(x), price: x.harga, quantity: 1, berkas: daftar[i].nama_berkas, order_number: x.order_number })),
      customer: { firstName: prof?.full_name || "Customer", email: user.email, phone: wa.whatsapp },
      finishPath: dibuat.length > 1 ? "/cek-plagiarisme?tab=riwayat" : `/cek-plagiarisme/pesanan/${dibuat[0].id}`,
      expiryMinutes: 24 * 60,
    });
    // midtrans_order_id unik per baris → hanya di pesanan utama; anggota grup
    // ditautkan lewat grup_bayar.
    await admin.from("orders")
      .update({ midtrans_order_id: bayar.midtransOrderId, midtrans_snap_token: bayar.snapToken })
      .eq("id", utama.id);
    return NextResponse.json({
      data: {
        orderId: utama.id,
        orderNumber: utama.order_number,
        orderIds: dibuat.map((x) => x.id),
        paymentId: bayar.paymentId,
        snapToken: bayar.snapToken,
        harga: total,
      },
    });
  } catch (e) {
    console.error("[plagiasi-manual] pembayaran:", e);
    await batalkanSemua("Gagal membuka pembayaran");
    return NextResponse.json({ error: `Gagal membuka pembayaran${alasanMidtrans(e)}. Coba lagi.` }, { status: 502 });
  }
}
