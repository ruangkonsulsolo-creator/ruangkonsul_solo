import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiTim } from "@/lib/tim/akses";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeWhatsApp } from "@/lib/validators/whatsapp";
import { ambilTemplate, jendelaTerbuka, jumlahVariabel, kirimTemplate, kirimTeks, waSiap } from "@/lib/wa/klien";
import { mintaSaran } from "@/lib/arel/saran";
import { ambilDataArel } from "@/lib/arel/data";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SUHU = ["hot", "warm", "cold"];
const KOLOM_KONTAK = "id, wa_id, nama, label, opt_in_promo, sumber, catatan, last_inbound_at, last_message_at, last_preview, unread";

/** GET ?aksi=kontak|pesan|template|broadcast */
export async function GET(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const db = createAdminClient();
  const p = request.nextUrl.searchParams;
  const aksi = p.get("aksi");

  if (aksi === "kontak") {
    let q = db.from("wa_kontak").select(KOLOM_KONTAK).order("last_message_at", { ascending: false, nullsFirst: false }).limit(300);
    const cari = (p.get("q") ?? "").trim();
    if (cari) q = q.or(`nama.ilike.%${cari.replace(/[%,()]/g, "")}%,wa_id.ilike.%${cari.replace(/\D/g, "") || "x"}%`);
    const label = p.get("label");
    if (label) q = q.contains("label", [label]);
    if (p.get("belum") === "1") q = q.gt("unread", 0);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ kontak: data, waSiap: waSiap() });
  }

  if (aksi === "pesan") {
    const id = p.get("kontak") ?? "";
    const { data: kontak } = await db.from("wa_kontak").select(KOLOM_KONTAK).eq("id", id).maybeSingle();
    if (!kontak) return NextResponse.json({ error: "Kontak tidak ditemukan." }, { status: 404 });
    const { data: pesan } = await db.from("wa_pesan")
      .select("id, arah, via, jenis, isi, status, error, waktu, dikirim_oleh")
      .eq("kontak_id", id).order("waktu", { ascending: false }).limit(150);
    if (kontak.unread) await db.from("wa_kontak").update({ unread: 0 }).eq("id", id);
    return NextResponse.json({ kontak, pesan: (pesan ?? []).reverse(), jendela: jendelaTerbuka(kontak.last_inbound_at) });
  }

  if (aksi === "template") {
    const { data } = await db.from("wa_template").select("*").order("nama");
    return NextResponse.json({ template: data ?? [] });
  }

  if (aksi === "broadcast") {
    const { data } = await db.from("wa_broadcast").select("*, pembuat:profiles!wa_broadcast_dibuat_oleh_fkey(full_name)")
      .order("created_at", { ascending: false }).limit(50);
    return NextResponse.json({ broadcast: data ?? [], owner: a.owner });
  }

  if (aksi === "label") {
    const { data } = await db.from("wa_kontak").select("label").limit(5000);
    const hitung = new Map<string, number>();
    for (const r of data ?? []) for (const l of r.label ?? []) hitung.set(l, (hitung.get(l) ?? 0) + 1);
    return NextResponse.json({ label: [...hitung].map(([nama, jumlah]) => ({ nama, jumlah })).sort((x, y) => y.jumlah - x.jumlah) });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}

const skemaKirim = z.object({
  aksi: z.literal("kirim"),
  kontak_id: z.string().uuid(),
  teks: z.string().trim().max(4096).optional(),
  template: z.string().trim().max(512).optional(),
  bahasa: z.string().trim().max(15).optional(),
  variabel: z.array(z.string().max(1000)).max(10).optional(),
});
const skemaSaran = z.object({ aksi: z.literal("saran"), kontak_id: z.string().uuid() });
const skemaUbah = z.object({
  aksi: z.literal("ubah_kontak"),
  id: z.string().uuid(),
  nama: z.string().trim().max(120).optional(),
  label: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(12).optional(),
  opt_in_promo: z.boolean().optional(),
  catatan: z.string().trim().max(2000).optional(),
});
const skemaImpor = z.object({
  aksi: z.literal("impor"),
  baris: z.array(z.object({ nama: z.string().max(120).optional().default(""), wa: z.string().max(40) })).min(1).max(5000),
  label: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(5).default([]),
  opt_in: z.boolean().default(false),
  sumber: z.enum(["impor", "manual"]).default("impor"),
  /** Input manual: label suhu (hot/warm/cold) menggantikan yang lama, bukan ditambah. */
  ganti_suhu: z.boolean().default(false),
  catatan: z.string().trim().max(2000).optional(),
});
const skemaBroadcast = z.object({
  aksi: z.literal("buat_broadcast"),
  judul: z.string().trim().min(3).max(120),
  template: z.string().trim().min(1),
  bahasa: z.string().trim().min(2),
  variabel: z.array(z.string().max(1000)).max(10).default([]),
  label: z.array(z.string()).max(10).default([]),
  aktif_hari: z.number().int().min(0).max(3650).default(0),
});
const skemaPutus = z.object({ aksi: z.literal("putus_broadcast"), id: z.string().uuid(), setuju: z.boolean() });
const skemaJalan = z.object({ aksi: z.literal("jalan_broadcast"), id: z.string().uuid() });

function isiVariabel(variabel: string[], nama: string | null): string[] {
  const panggil = (nama ?? "").trim().split(/\s+/)[0] || "Kak";
  return variabel.map((v) => v.replaceAll("{nama}", panggil));
}

export async function POST(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const db = createAdminClient();
  const body = await request.json().catch(() => null);
  const aksi = body?.aksi;

  // ── Kirim pesan ke satu klien ──
  if (aksi === "kirim") {
    const d = skemaKirim.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data kirim tidak lengkap." }, { status: 400 });
    const { data: k } = await db.from("wa_kontak").select("id, wa_id, nama, last_inbound_at").eq("id", d.data.kontak_id).maybeSingle();
    if (!k) return NextResponse.json({ error: "Kontak tidak ditemukan." }, { status: 404 });

    let hasil, isi: string;
    if (d.data.template) {
      const vars = isiVariabel(d.data.variabel ?? [], k.nama);
      hasil = await kirimTemplate(k.wa_id, d.data.template, d.data.bahasa || "id", vars);
      isi = `[Template ${d.data.template}] ${vars.join(" · ")}`.trim();
    } else {
      if (!d.data.teks) return NextResponse.json({ error: "Tulis pesannya dulu." }, { status: 400 });
      if (!jendelaTerbuka(k.last_inbound_at)) {
        return NextResponse.json({ error: "Klien belum menulis dalam 24 jam terakhir. Aturan WhatsApp: pakai template, atau balas dari aplikasi WA Business di HP." }, { status: 409 });
      }
      hasil = await kirimTeks(k.wa_id, d.data.teks);
      isi = d.data.teks;
    }
    if (!hasil.ok) return NextResponse.json({ error: hasil.error }, { status: 502 });
    const waktu = new Date().toISOString();
    await db.from("wa_pesan").upsert({ kontak_id: k.id, wamid: hasil.wamid, arah: "keluar", via: "api", jenis: d.data.template ? "template" : "text", isi, status: "sent", dikirim_oleh: a.uid, waktu }, { onConflict: "wamid" });
    await db.from("wa_kontak").update({ last_message_at: waktu, last_preview: "Anda: " + isi.slice(0, 120), unread: 0 }).eq("id", k.id);
    return NextResponse.json({ ok: true });
  }

  // ── Saran balasan Arel dari percakapan tersimpan ──
  if (aksi === "saran") {
    const d = skemaSaran.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Pilih chat dulu." }, { status: 400 });
    const { data: k } = await db.from("wa_kontak").select("nama").eq("id", d.data.kontak_id).maybeSingle();
    const { data: ps } = await db.from("wa_pesan").select("arah, isi").eq("kontak_id", d.data.kontak_id).order("waktu", { ascending: false }).limit(14);
    const chat = (ps ?? []).reverse().map((m) => `${m.arah === "masuk" ? "Klien" : "Admin"}: ${m.isi ?? ""}`).join("\n");
    if (!chat.trim()) return NextResponse.json({ error: "Belum ada percakapan." }, { status: 400 });
    const h = await mintaSaran(chat, k?.nama ?? "");
    if ("error" in h) return NextResponse.json({ error: h.error }, { status: h.status });
    return NextResponse.json({ saran: h.saran });
  }

  if (aksi === "ubah_kontak") {
    const d = skemaUbah.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data kontak tidak valid." }, { status: 400 });
    const { id, aksi: _, ...ubah } = d.data;
    const isi: Record<string, unknown> = { ...ubah, updated_at: new Date().toISOString() };
    if (ubah.opt_in_promo === true) isi.opt_in_at = new Date().toISOString();
    const { error } = await db.from("wa_kontak").update(isi).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Impor kontak dari CSV (Google Contacts / HP) ──
  if (aksi === "impor") {
    const d = skemaImpor.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "File kontak tidak terbaca." }, { status: 400 });
    const unik = new Map<string, string>();
    for (const b of d.data.baris) { const n = normalizeWhatsApp(b.wa); if (n && !unik.has(n)) unik.set(n, b.nama.trim()); }
    if (!unik.size) return NextResponse.json({ error: "Tidak ada nomor Indonesia (08…/628…) yang valid." }, { status: 400 });
    const nomor = [...unik.keys()];
    const { data: ada } = await db.from("wa_kontak").select("wa_id, label, nama, opt_in_promo, opt_in_at, sumber, catatan").in("wa_id", nomor);
    const peta = new Map((ada ?? []).map((k: any) => [k.wa_id, k]));
    const sekarang = new Date().toISOString();
    // Semua baris berkolom sama: upsert mengisi NULL untuk kolom yang tidak ada di sebagian baris.
    const baris = nomor.map((n) => {
      const lama: any = peta.get(n);
      const optIn = Boolean(lama?.opt_in_promo || d.data.opt_in);
      return {
        wa_id: n,
        nama: (d.data.sumber === "manual" && unik.get(n)) || lama?.nama || unik.get(n) || null,
        label: [...new Set([...(lama?.label ?? []).filter((x: string) => !(d.data.ganti_suhu && SUHU.includes(x))), ...d.data.label])],
        opt_in_promo: optIn,
        opt_in_at: lama?.opt_in_at ?? (optIn ? sekarang : null),
        sumber: lama?.sumber ?? d.data.sumber,
        catatan: d.data.catatan !== undefined ? d.data.catatan || null : lama?.catatan ?? null,
        updated_at: sekarang,
      };
    });
    for (let i = 0; i < baris.length; i += 500) {
      const { error } = await db.from("wa_kontak").upsert(baris.slice(i, i + 500), { onConflict: "wa_id" });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, masuk: nomor.length, baru: nomor.length - peta.size, dilewati: d.data.baris.length - nomor.length });
  }

  // ── Tarik leads & klien dari website (booking leads, tagihan, pembayaran lunas) ──
  if (aksi === "tarik_web") {
    const { klien } = await ambilDataArel();
    const peta = new Map<string, { nama: string; label: string }>();
    for (const c of klien) {
      if (!c.wa) continue;
      const label = c.sumber === "bayar" ? "klien" : "hot";
      const lama = peta.get(c.wa);
      if (!lama || (lama.label === "hot" && label === "klien")) peta.set(c.wa, { nama: c.nama, label });
    }
    if (!peta.size) return NextResponse.json({ ok: true, masuk: 0 });
    const nomor = [...peta.keys()];
    const { data: ada } = await db.from("wa_kontak").select("wa_id, label, nama, sumber").in("wa_id", nomor);
    const lama = new Map((ada ?? []).map((k: any) => [k.wa_id, k]));
    const sekarang = new Date().toISOString();
    const baris = nomor.map((n) => {
      const l: any = lama.get(n), b = peta.get(n)!;
      const label = [...new Set([...(l?.label ?? []).filter((x: string) => !(b.label === "klien" && x === "hot")), b.label])];
      return { wa_id: n, nama: l?.nama || b.nama || null, label, sumber: l?.sumber ?? "lead", updated_at: sekarang };
    });
    const { error } = await db.from("wa_kontak").upsert(baris, { onConflict: "wa_id" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, masuk: nomor.length, baru: nomor.length - lama.size });
  }

  if (aksi === "sinkron_template") {
    try {
      const daftar = await ambilTemplate();
      if (daftar.length) {
        await db.from("wa_template").upsert(daftar.map((t) => ({ ...t, synced_at: new Date().toISOString() })), { onConflict: "nama,bahasa" });
      }
      return NextResponse.json({ ok: true, jumlah: daftar.length });
    } catch (e: any) {
      return NextResponse.json({ error: e.message }, { status: 502 });
    }
  }

  // ── Broadcast: admin menyusun → owner menyetujui → dikirim bertahap ──
  if (aksi === "buat_broadcast") {
    const d = skemaBroadcast.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Lengkapi judul & template." }, { status: 400 });
    const { data: t } = await db.from("wa_template").select("isi, status, kategori").eq("nama", d.data.template).eq("bahasa", d.data.bahasa).maybeSingle();
    if (!t) return NextResponse.json({ error: "Template tidak ada. Sinkronkan template dulu." }, { status: 400 });
    if (t.status && t.status.toUpperCase() !== "APPROVED") return NextResponse.json({ error: "Template belum disetujui Meta." }, { status: 400 });
    if (d.data.variabel.length < jumlahVariabel(t.isi ?? "")) return NextResponse.json({ error: "Isi semua variabel template." }, { status: 400 });

    let q = db.from("wa_kontak").select("id").eq("opt_in_promo", true);
    if (d.data.label.length) q = q.overlaps("label", d.data.label);
    if (d.data.aktif_hari > 0) q = q.gte("last_message_at", new Date(Date.now() - d.data.aktif_hari * 86400_000).toISOString());
    const { data: penerima } = await q.limit(10000);
    if (!penerima?.length) return NextResponse.json({ error: "Tidak ada kontak yang cocok dan sudah setuju menerima promo." }, { status: 400 });

    const { data: bc, error } = await db.from("wa_broadcast").insert({
      judul: d.data.judul, template_nama: d.data.template, template_bahasa: d.data.bahasa,
      variabel: d.data.variabel, segmen: { label: d.data.label, aktif_hari: d.data.aktif_hari },
      total: penerima.length, dibuat_oleh: a.uid,
    }).select("id").single();
    if (error || !bc) return NextResponse.json({ error: error?.message ?? "Gagal menyimpan." }, { status: 500 });
    for (let i = 0; i < penerima.length; i += 1000) {
      await db.from("wa_broadcast_penerima").insert(penerima.slice(i, i + 1000).map((p) => ({ broadcast_id: bc.id, kontak_id: p.id })));
    }
    return NextResponse.json({ ok: true, id: bc.id, total: penerima.length });
  }

  if (aksi === "putus_broadcast") {
    if (!a.owner) return NextResponse.json({ error: "Hanya owner yang bisa menyetujui broadcast." }, { status: 403 });
    const d = skemaPutus.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    const { error } = await db.from("wa_broadcast").update({
      status: d.data.setuju ? "disetujui" : "ditolak", disetujui_oleh: a.uid, disetujui_at: new Date().toISOString(),
    }).eq("id", d.data.id).eq("status", "menunggu_owner");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (aksi === "jalan_broadcast") {
    const d = skemaJalan.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    const { data: bc } = await db.from("wa_broadcast").select("*").eq("id", d.data.id).maybeSingle();
    if (!bc) return NextResponse.json({ error: "Broadcast tidak ditemukan." }, { status: 404 });
    if (!["disetujui", "berjalan"].includes(bc.status)) return NextResponse.json({ error: "Broadcast belum disetujui owner." }, { status: 409 });
    if (bc.status === "disetujui") await db.from("wa_broadcast").update({ status: "berjalan" }).eq("id", bc.id);

    const { data: klaim } = await db.rpc("klaim_penerima_broadcast", { p_broadcast: bc.id, p_n: 40 });
    const idKlaim = ((klaim ?? []) as unknown[]).map((x: any) => (typeof x === "string" ? x : x?.klaim_penerima_broadcast ?? x?.kontak_id)).filter(Boolean);
    const { data: kontakKlaim } = idKlaim.length
      ? await db.from("wa_kontak").select("id, wa_id, nama, opt_in_promo").in("id", idKlaim)
      : { data: [] as any[] };
    const antri = (kontakKlaim ?? []).map((k: any) => ({ kontak_id: k.id, kontak: k }));
    let ok = 0, gagal = 0;
    for (const r of antri ?? []) {
      const k: any = r.kontak;
      let hasil;
      if (!k?.opt_in_promo) hasil = { ok: false as const, error: "Kontak mencabut persetujuan promo." };
      else hasil = await kirimTemplate(k.wa_id, bc.template_nama, bc.template_bahasa, isiVariabel(bc.variabel ?? [], k.nama));
      if (hasil.ok) {
        ok++;
        await db.from("wa_broadcast_penerima").update({ status: "terkirim", wamid: hasil.wamid }).eq("broadcast_id", bc.id).eq("kontak_id", r.kontak_id);
        await db.from("wa_pesan").upsert({ kontak_id: k.id, wamid: hasil.wamid, arah: "keluar", via: "api", jenis: "template", isi: `[Broadcast] ${bc.judul}`, status: "sent", dikirim_oleh: a.uid, waktu: new Date().toISOString() }, { onConflict: "wamid" });
      } else {
        gagal++;
        await db.from("wa_broadcast_penerima").update({ status: "gagal", error: hasil.error }).eq("broadcast_id", bc.id).eq("kontak_id", r.kontak_id);
      }
      await new Promise((s) => setTimeout(s, 120)); // jauh di bawah batas 20 pesan/detik
    }
    const hitung = async (st: string) => (await db.from("wa_broadcast_penerima").select("*", { count: "exact", head: true }).eq("broadcast_id", bc.id).eq("status", st)).count ?? 0;
    const [sisa, terkirim, gagalTotal] = await Promise.all([hitung("antri"), hitung("terkirim"), hitung("gagal")]);
    await db.from("wa_broadcast").update({ terkirim, gagal: gagalTotal, ...(sisa ? {} : { status: "selesai" }) }).eq("id", bc.id);
    return NextResponse.json({ ok: true, terkirim, gagal: gagalTotal, sisa, total: bc.total, batch: { ok, gagal } });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}
