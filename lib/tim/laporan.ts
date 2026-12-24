import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { createAdminClient } from "@/lib/supabase/admin";
import { pdfSafe } from "@/lib/receipt/pdf";

/**
 * Laporan harian Arel (WhatsApp & penjualan) dan Calva (tim & mentor).
 * Dipakai oleh jembatan VPS (dikirim Callista ke Telegram pukul 20.00 WIB)
 * dan tombol unduh di web tim. Semua angka dihitung dari database, bukan tebakan.
 */

export type Laporan = {
  tanggal: string; // YYYY-MM-DD (WIB)
  dibuat: string;
  arel: {
    pesanMasuk: number;
    kontakChat: number;
    balasWeb: number;
    balasHp: number;
    notifOtomatis: number;
    belumDibalas: number;
    kontakBaru: number;
    hotLeads: number;
    leadsWebsite: number;
    lunas: { jumlah: number; total: number; perJenis: Record<string, { n: number; total: number }> };
    tagihanMenunggu: { jumlah: number; total: number };
    broadcast: { terkirim: number; gagal: number };
    menungguBalasan: { nama: string; preview: string }[];
  };
  calva: {
    absensi: { nama: string; peran: string; status: string; masuk: string | null; pulang: string | null }[];
    sesi: { nomor: string; jam: string; status: string; topik: string; pelanggan: string }[];
    kandidatBaru: number;
    wawancaraHariIni: { nama: string; jam: string; posisi: string }[];
    feeDraf: number;
  };
};

const JENIS: Record<string, string> = { order: "Cek naskah", produk: "Produk", booking: "Sesi bimbingan", saldo: "Isi saldo" };

export function hariIniWib(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
}

const jamWib = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : null;

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

type Satu<T> = T | T[] | null;
const satu = <T,>(v: Satu<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v);

export async function buatLaporan(tanggal = hariIniWib()): Promise<Laporan> {
  const db = createAdminClient();
  const awal = new Date(`${tanggal}T00:00:00+07:00`).toISOString();
  const akhir = new Date(new Date(awal).getTime() + 86400_000).toISOString();
  const hitung = async (tabel: string, f: (q: any) => any) =>
    (await f(db.from(tabel).select("*", { count: "exact", head: true }))).count ?? 0;

  const [pesanRes, belumDibalas, kontakBaru, hotLeads, leadsWebsite, lunasRes, tagihanRes, bcRes, menungguRes, anggotaRes, absenRes, sesiRes, kandidatBaru, wawancaraRes, feeDraf] =
    await Promise.all([
      db.from("wa_pesan").select("kontak_id, arah, via, isi").gte("waktu", awal).lt("waktu", akhir).neq("via", "riwayat").limit(20000),
      hitung("wa_kontak", (q) => q.gt("unread", 0)),
      Promise.resolve(0),
      hitung("wa_kontak", (q) => q.contains("label", ["hot"])),
      hitung("booking_leads", (q) => q.gte("created_at", awal).lt("created_at", akhir)),
      db.from("payments").select("purpose, amount_idr").eq("status", "paid").gte("paid_at", awal).lt("paid_at", akhir),
      db.from("payments").select("amount_idr").eq("status", "pending").gte("created_at", awal).lt("created_at", akhir),
      db.from("wa_broadcast").select("terkirim, gagal").gte("disetujui_at", awal).lt("disetujui_at", akhir),
      db.from("wa_kontak").select("nama, wa_id, last_preview").gt("unread", 0).order("last_message_at", { ascending: false }).limit(10),
      db.from("tim_anggota").select("id, nama, peran").eq("aktif", true).order("peran").order("nama"),
      db.from("tim_absensi").select("anggota_id, status, masuk_at, pulang_at").eq("tanggal", tanggal),
      db
        .from("bookings")
        .select("booking_number, status, topic, slot:booking_slots!bookings_slot_id_fkey!inner(slot_date, slot_start), pelanggan:profiles!bookings_customer_id_fkey(full_name)")
        .eq("slot.slot_date", tanggal),
      hitung("tim_kandidat", (q) => q.gte("created_at", awal).lt("created_at", akhir)),
      db.from("tim_kandidat").select("nama, posisi, jadwal_wawancara").gte("jadwal_wawancara", awal).lt("jadwal_wawancara", akhir).order("jadwal_wawancara"),
      hitung("tim_fee", (q) => q.eq("status", "draf").eq("periode", `${tanggal.slice(0, 7)}-01`)),
    ]);

  const pesan = (pesanRes.data ?? []) as { kontak_id: string; arah: string; via: string; isi: string | null }[];
  const masuk = pesan.filter((p) => p.arah === "masuk");
  const keluar = pesan.filter((p) => p.arah === "keluar");
  const otomatis = keluar.filter((p) => (p.isi ?? "").startsWith("🤖"));

  // Kontak baru = yang chat hari ini dan belum pernah punya pesan sebelumnya
  // (kontak lama hasil sinkron riwayat HP tidak ikut terhitung).
  const pengirim = [...new Set(masuk.map((p) => p.kontak_id))];
  let kontakBaruHariIni = 0;
  if (pengirim.length) {
    const { data: lama } = await db.from("wa_pesan").select("kontak_id").in("kontak_id", pengirim.slice(0, 500)).lt("waktu", awal).limit(5000);
    const pernah = new Set(((lama ?? []) as { kontak_id: string }[]).map((r) => r.kontak_id));
    kontakBaruHariIni = pengirim.filter((id) => !pernah.has(id)).length;
  }

  const perJenis: Record<string, { n: number; total: number }> = {};
  let totalLunas = 0;
  for (const p of (lunasRes.data ?? []) as { purpose: string; amount_idr: number }[]) {
    const k = JENIS[p.purpose] ?? p.purpose;
    perJenis[k] ??= { n: 0, total: 0 };
    perJenis[k].n++;
    perJenis[k].total += p.amount_idr ?? 0;
    totalLunas += p.amount_idr ?? 0;
  }
  const tagihan = (tagihanRes.data ?? []) as { amount_idr: number }[];
  const bc = (bcRes.data ?? []) as { terkirim: number; gagal: number }[];

  const absen = new Map(((absenRes.data ?? []) as { anggota_id: string; status: string; masuk_at: string | null; pulang_at: string | null }[]).map((a) => [a.anggota_id, a]));
  const anggota = ((anggotaRes.data ?? []) as { id: string; nama: string; peran: string }[]).filter((a) => a.peran !== "owner");

  type BarisSesi = { booking_number: string; status: string; topic: string | null; slot: Satu<{ slot_date: string; slot_start: string }>; pelanggan: Satu<{ full_name: string | null }> };
  const sesi = ((sesiRes.data ?? []) as unknown as BarisSesi[])
    .map((b) => ({
      nomor: b.booking_number,
      jam: (satu(b.slot)?.slot_start ?? "").slice(0, 5),
      status: b.status,
      topik: b.topic ?? "-",
      pelanggan: satu(b.pelanggan)?.full_name ?? "-",
    }))
    .sort((a, b) => a.jam.localeCompare(b.jam));

  return {
    tanggal,
    dibuat: new Date().toISOString(),
    arel: {
      pesanMasuk: masuk.length,
      kontakChat: new Set(masuk.map((p) => p.kontak_id)).size,
      balasWeb: keluar.filter((p) => p.via === "api").length - otomatis.length,
      balasHp: keluar.filter((p) => p.via === "app").length,
      notifOtomatis: otomatis.length,
      belumDibalas,
      kontakBaru: kontakBaruHariIni || kontakBaru,
      hotLeads,
      leadsWebsite,
      lunas: { jumlah: (lunasRes.data ?? []).length, total: totalLunas, perJenis },
      tagihanMenunggu: { jumlah: tagihan.length, total: tagihan.reduce((s, t) => s + (t.amount_idr ?? 0), 0) },
      broadcast: { terkirim: bc.reduce((n, b) => n + (b.terkirim ?? 0), 0), gagal: bc.reduce((n, b) => n + (b.gagal ?? 0), 0) },
      menungguBalasan: ((menungguRes.data ?? []) as { nama: string | null; wa_id: string; last_preview: string | null }[]).map((k) => ({
        nama: k.nama || `+${k.wa_id}`,
        preview: (k.last_preview ?? "").slice(0, 70),
      })),
    },
    calva: {
      absensi: anggota.map((a) => {
        const r = absen.get(a.id);
        return { nama: a.nama, peran: a.peran, status: r?.status ?? "belum absen", masuk: jamWib(r?.masuk_at), pulang: jamWib(r?.pulang_at) };
      }),
      sesi,
      kandidatBaru,
      wawancaraHariIni: ((wawancaraRes.data ?? []) as { nama: string; posisi: string; jadwal_wawancara: string }[]).map((k) => ({
        nama: k.nama,
        posisi: k.posisi,
        jam: jamWib(k.jadwal_wawancara) ?? "",
      })),
      feeDraf,
    },
  };
}

const tglPanjang = (t: string) =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));

/** Ringkasan teks (untuk caption Telegram, maks ~1.000 karakter). */
export function ringkasTeks(l: Laporan): string {
  const a = l.arel;
  const hadir = l.calva.absensi.filter((x) => x.status === "hadir").length;
  return [
    `Laporan harian Ruang Konsul Solo — ${tglPanjang(l.tanggal)}`,
    "",
    `AREL: ${a.pesanMasuk} pesan masuk dari ${a.kontakChat} kontak, ${a.balasWeb + a.balasHp} balasan admin, ${a.belumDibalas} chat belum dibalas.`,
    `Penjualan: ${a.lunas.jumlah} pembayaran lunas (${rp(a.lunas.total)}), ${a.tagihanMenunggu.jumlah} tagihan belum dibayar.`,
    `CALVA: ${hadir}/${l.calva.absensi.length} staf hadir, ${l.calva.sesi.length} sesi bimbingan hari ini, ${l.calva.kandidatBaru} kandidat baru.`,
    "",
    "Rincian lengkap ada di PDF.",
  ].join("\n");
}

/* ---------------- PDF ---------------- */

const MERAH = rgb(0x8b / 255, 0, 0);
const GELAP = rgb(0.06, 0.09, 0.16);
const PUDAR = rgb(0.42, 0.45, 0.5);
const GARIS = rgb(0.89, 0.91, 0.94);

class Kanvas {
  page!: PDFPage;
  y = 0;
  constructor(private doc: PDFDocument, private f: PDFFont, private b: PDFFont) {
    this.baru();
  }
  baru() {
    this.page = this.doc.addPage([595.28, 841.89]);
    this.y = 800;
  }
  cek(tinggi: number) {
    if (this.y - tinggi < 50) this.baru();
  }
  teks(s: string, o: { x?: number; size?: number; bold?: boolean; warna?: ReturnType<typeof rgb>; lebar?: number } = {}) {
    const size = o.size ?? 10;
    const font = o.bold ? this.b : this.f;
    const x = o.x ?? 48;
    const lebar = o.lebar ?? 595.28 - x - 48;
    const kata = pdfSafe(s).split(/\s+/);
    let baris = "";
    const semua: string[] = [];
    for (const k of kata) {
      const coba = baris ? `${baris} ${k}` : k;
      if (font.widthOfTextAtSize(coba, size) > lebar && baris) {
        semua.push(baris);
        baris = k;
      } else baris = coba;
    }
    if (baris) semua.push(baris);
    for (const bs of semua) {
      this.cek(size + 4);
      this.page.drawText(bs, { x, y: this.y, size, font, color: o.warna ?? GELAP });
      this.y -= size + 4;
    }
  }
  judul(s: string) {
    this.cek(40);
    this.y -= 10;
    this.page.drawText(pdfSafe(s), { x: 48, y: this.y, size: 13, font: this.b, color: MERAH });
    this.y -= 8;
    this.page.drawLine({ start: { x: 48, y: this.y }, end: { x: 547, y: this.y }, thickness: 1, color: GARIS });
    this.y -= 16;
  }
  kv(k: string, v: string) {
    this.cek(16);
    this.page.drawText(pdfSafe(k), { x: 56, y: this.y, size: 10, font: this.f, color: PUDAR });
    this.page.drawText(pdfSafe(v), { x: 300, y: this.y, size: 10, font: this.b, color: GELAP });
    this.y -= 15;
  }
  tabel(kolom: { judul: string; x: number }[], baris: string[][]) {
    this.cek(30);
    for (const k of kolom) this.page.drawText(pdfSafe(k.judul), { x: k.x, y: this.y, size: 9, font: this.b, color: PUDAR });
    this.y -= 14;
    for (const r of baris) {
      this.cek(14);
      r.forEach((sel, i) => {
        const maks = (kolom[i + 1]?.x ?? 547) - kolom[i].x - 6;
        let t = pdfSafe(sel);
        while (t.length > 1 && this.f.widthOfTextAtSize(t, 9) > maks) t = t.slice(0, -2);
        if (t !== pdfSafe(sel)) t = `${t.slice(0, -1)}...`;
        this.page.drawText(t, { x: kolom[i].x, y: this.y, size: 9, font: this.f, color: GELAP });
      });
      this.y -= 13;
    }
    this.y -= 4;
  }
}

export async function laporanPdf(l: Laporan): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Laporan Harian RKS ${l.tanggal}`);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const k = new Kanvas(doc, f, b);

  k.teks("Ruang Konsul Solo", { size: 18, bold: true, warna: MERAH });
  k.teks(`Laporan Harian Tim · ${tglPanjang(l.tanggal)}`, { size: 11 });
  k.teks(`Dibuat ${new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(l.dibuat))} WIB · jam operasional 09.00-21.00 WIB`, {
    size: 9,
    warna: PUDAR,
  });

  const a = l.arel;
  k.judul("Arel · WhatsApp");
  k.kv("Pesan masuk", `${a.pesanMasuk} dari ${a.kontakChat} kontak`);
  k.kv("Balasan admin dari web tim", String(Math.max(0, a.balasWeb)));
  k.kv("Balasan admin dari HP (WA Business)", String(a.balasHp));
  k.kv("Notifikasi otomatis website", String(a.notifOtomatis));
  k.kv("Chat belum dibalas (saat laporan dibuat)", String(a.belumDibalas));
  k.kv("Kontak baru yang chat hari ini", String(a.kontakBaru));
  k.kv("Total kontak berlabel hot", String(a.hotLeads));
  k.kv("Broadcast disetujui hari ini: terkirim / gagal", `${a.broadcast.terkirim} / ${a.broadcast.gagal}`);
  if (a.menungguBalasan.length) {
    k.y -= 4;
    k.teks("Chat yang masih menunggu balasan:", { size: 10, bold: true });
    k.tabel(
      [{ judul: "Kontak", x: 56 }, { judul: "Pesan terakhir", x: 200 }],
      a.menungguBalasan.map((m) => [m.nama, m.preview || "-"])
    );
  }

  k.judul("Arel · Penjualan");
  k.kv("Pembayaran lunas", `${a.lunas.jumlah} transaksi · ${rp(a.lunas.total)}`);
  for (const [jenis, v] of Object.entries(a.lunas.perJenis)) k.kv(`   ${jenis}`, `${v.n} · ${rp(v.total)}`);
  k.kv("Tagihan dibuat tapi belum dibayar", `${a.tagihanMenunggu.jumlah} · ${rp(a.tagihanMenunggu.total)}`);
  k.kv("Leads dari form website", String(a.leadsWebsite));

  const c = l.calva;
  k.judul("Calva · Kehadiran staf");
  if (c.absensi.length)
    k.tabel(
      [{ judul: "Nama", x: 56 }, { judul: "Peran", x: 230 }, { judul: "Status", x: 310 }, { judul: "Masuk", x: 410 }, { judul: "Pulang", x: 480 }],
      c.absensi.map((x) => [x.nama, x.peran, x.status, x.masuk ?? "-", x.pulang ?? "-"])
    );
  else k.teks("Belum ada anggota tim aktif.", { size: 10, warna: PUDAR, x: 56 });

  k.judul("Calva · Sesi bimbingan hari ini");
  if (c.sesi.length)
    k.tabel(
      [{ judul: "Jam", x: 56 }, { judul: "No. booking", x: 100 }, { judul: "Pelanggan", x: 210 }, { judul: "Topik", x: 330 }, { judul: "Status", x: 480 }],
      c.sesi.map((s) => [s.jam, s.nomor, s.pelanggan, s.topik, s.status])
    );
  else k.teks("Tidak ada sesi terjadwal.", { size: 10, warna: PUDAR, x: 56 });

  k.judul("Calva · Rekrutmen & fee");
  k.kv("Kandidat baru hari ini", String(c.kandidatBaru));
  k.kv("Wawancara hari ini", c.wawancaraHariIni.length ? c.wawancaraHariIni.map((w) => `${w.jam} ${w.nama}`).join(", ") : "-");
  k.kv("Fee bulan ini masih draf", String(c.feeDraf));

  return doc.save();
}
