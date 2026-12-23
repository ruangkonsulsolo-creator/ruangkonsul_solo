import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiTim } from "@/lib/tim/akses";
import { createAdminClient } from "@/lib/supabase/admin";
import { ambilCalva, awalBulan, tanggalWib } from "@/lib/tim/calva";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const data = await ambilCalva({ owner: a.owner, periode: request.nextUrl.searchParams.get("periode") });
  return NextResponse.json({ ...data, owner: a.owner, saya: a.uid });
}

const skemaKandidat = z.object({
  aksi: z.literal("kandidat"),
  id: z.string().uuid().optional(),
  nama: z.string().trim().min(2).max(120),
  wa: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().max(160).optional().default(""),
  posisi: z.string().trim().max(60).default("mentor"),
  bidang: z.string().trim().max(200).optional().default(""),
  tautan_cv: z.string().trim().max(500).optional().default(""),
  tahap: z.enum(["baru", "seleksi", "wawancara", "uji_coba", "diterima", "ditolak"]).default("baru"),
  jadwal_wawancara: z.string().trim().optional().nullable(),
  nilai: z.number().int().min(1).max(5).optional().nullable(),
  catatan: z.string().trim().max(3000).optional().default(""),
});
const skemaAbsen = z.object({ aksi: z.literal("absen"), jenis: z.enum(["masuk", "pulang"]) });
const skemaSetAbsen = z.object({
  aksi: z.literal("set_absen"), anggota_id: z.string().uuid(),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(["hadir", "izin", "sakit", "alpa", "libur"]),
  catatan: z.string().trim().max(500).optional().default(""),
});
const skemaAnggota = z.object({
  aksi: z.literal("anggota"), id: z.string().uuid().optional(),
  nama: z.string().trim().min(2).max(120), peran: z.enum(["admin", "mentor", "owner"]),
  wa: z.string().trim().max(30).optional().default(""), aktif: z.boolean().default(true),
  skema_fee: z.enum(["persen", "tetap"]), nilai_fee: z.number().int().min(0).max(1_000_000_000),
  mulai_kerja: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(), catatan: z.string().trim().max(1000).optional().default(""),
});
const skemaFee = z.object({
  aksi: z.literal("fee"), anggota_id: z.string().uuid(), periode: z.string().regex(/^\d{4}-\d{2}$/),
  dasar: z.number().int().min(0), jumlah: z.number().int().min(0), bonus: z.number().int().min(0).default(0),
  potongan: z.number().int().min(0).default(0), status: z.enum(["draf", "disetujui", "dibayar"]),
  catatan: z.string().trim().max(1000).optional().default(""),
});

export async function POST(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const db = createAdminClient();
  const body = await request.json().catch(() => null);

  if (body?.aksi === "absen") {
    const d = skemaAbsen.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    let { data: saya } = await db.from("tim_anggota").select("id").eq("profile_id", a.uid).maybeSingle();
    if (!saya) {
      const { data: baru } = await db.from("tim_anggota").insert({ profile_id: a.uid, nama: a.nama, peran: a.owner ? "owner" : "admin" }).select("id").single();
      saya = baru;
    }
    if (!saya) return NextResponse.json({ error: "Gagal membuat data anggota." }, { status: 500 });
    const tanggal = tanggalWib();
    const sekarang = new Date().toISOString();
    const { data: ada } = await db.from("tim_absensi").select("*").eq("anggota_id", saya.id).eq("tanggal", tanggal).maybeSingle();
    if (d.data.jenis === "masuk") {
      if (ada?.masuk_at) return NextResponse.json({ error: "Sudah absen masuk hari ini." }, { status: 409 });
      await db.from("tim_absensi").upsert({ anggota_id: saya.id, tanggal, masuk_at: sekarang, status: "hadir" }, { onConflict: "anggota_id,tanggal" });
    } else {
      if (!ada?.masuk_at) return NextResponse.json({ error: "Absen masuk dulu." }, { status: 409 });
      await db.from("tim_absensi").update({ pulang_at: sekarang }).eq("id", ada.id);
    }
    return NextResponse.json({ ok: true });
  }

  if (body?.aksi === "kandidat") {
    const d = skemaKandidat.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Isi nama kandidat." }, { status: 400 });
    const { aksi: _, id, ...isi } = d.data;
    const baris = { ...isi, jadwal_wawancara: isi.jadwal_wawancara || null, nilai: isi.nilai ?? null, updated_at: new Date().toISOString() };
    const { error } = id ? await db.from("tim_kandidat").update(baris).eq("id", id) : await db.from("tim_kandidat").insert(baris);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Khusus owner ──
  if (!a.owner) return NextResponse.json({ error: "Khusus owner." }, { status: 403 });

  if (body?.aksi === "set_absen") {
    const d = skemaSetAbsen.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    const { error } = await db.from("tim_absensi").upsert({ anggota_id: d.data.anggota_id, tanggal: d.data.tanggal, status: d.data.status, catatan: d.data.catatan || null }, { onConflict: "anggota_id,tanggal" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body?.aksi === "anggota") {
    const d = skemaAnggota.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data anggota tidak valid." }, { status: 400 });
    if (d.data.skema_fee === "persen" && d.data.nilai_fee > 100) return NextResponse.json({ error: "Persen fee maksimal 100." }, { status: 400 });
    const { aksi: _, id, ...isi } = d.data;
    const baris = { ...isi, wa: isi.wa || null, mulai_kerja: isi.mulai_kerja || null, catatan: isi.catatan || null };
    const { error } = id ? await db.from("tim_anggota").update(baris).eq("id", id) : await db.from("tim_anggota").insert(baris);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body?.aksi === "fee") {
    const d = skemaFee.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data fee tidak valid." }, { status: 400 });
    const { error } = await db.from("tim_fee").upsert({
      anggota_id: d.data.anggota_id, periode: awalBulan(d.data.periode), dasar: d.data.dasar, jumlah: d.data.jumlah,
      bonus: d.data.bonus, potongan: d.data.potongan, status: d.data.status, catatan: d.data.catatan || null,
      dibayar_at: d.data.status === "dibayar" ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
    }, { onConflict: "anggota_id,periode" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}
