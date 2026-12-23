import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiTim } from "@/lib/tim/akses";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** GET ?aksi=pesan (owner) | tugas | status */
export async function GET(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const db = createAdminClient();
  const aksi = request.nextUrl.searchParams.get("aksi");

  if (aksi === "pesan") {
    if (!a.owner) return NextResponse.json({ error: "Khusus owner." }, { status: 403 });
    const { data } = await db.from("callista_pesan").select("id, peran, isi, status, tugas_id, created_at")
      .order("created_at", { ascending: false }).limit(120);
    const { data: st } = await db.from("callista_status").select("terakhir_at").eq("id", 1).maybeSingle();
    return NextResponse.json({ pesan: (data ?? []).reverse(), jembatan: st?.terakhir_at ?? null });
  }

  if (aksi === "tugas") {
    let q = db.from("callista_tugas").select("*, peminta:profiles!callista_tugas_diminta_oleh_fkey(full_name)")
      .order("created_at", { ascending: false }).limit(60);
    if (!a.owner) q = q.eq("diminta_oleh", a.uid);
    const { data } = await q;
    return NextResponse.json({ tugas: data ?? [], owner: a.owner });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}

const skemaKirim = z.object({ aksi: z.literal("kirim"), isi: z.string().trim().min(1).max(8000) });
const skemaAjukan = z.object({ aksi: z.literal("ajukan"), judul: z.string().trim().min(3).max(160), rincian: z.string().trim().max(4000).default("") });
const skemaPutus = z.object({ aksi: z.literal("putus_tugas"), id: z.string().uuid(), setuju: z.boolean(), catatan: z.string().trim().max(2000).default("") });

export async function POST(request: NextRequest) {
  const a = await apiTim();
  if (a instanceof NextResponse) return a;
  const db = createAdminClient();
  const body = await request.json().catch(() => null);

  if (body?.aksi === "kirim") {
    if (!a.owner) return NextResponse.json({ error: "Hanya owner yang memberi perintah langsung ke Callista. Admin: ajukan tugas." }, { status: 403 });
    const d = skemaKirim.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Tulis pesannya dulu." }, { status: 400 });
    const { error } = await db.from("callista_pesan").insert({ peran: "owner", isi: d.data.isi, status: "antri", pengirim: a.uid });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body?.aksi === "ajukan") {
    const d = skemaAjukan.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Isi judul tugas (min. 3 huruf)." }, { status: 400 });
    const { error } = await db.from("callista_tugas").insert({ judul: d.data.judul, rincian: d.data.rincian, diminta_oleh: a.uid });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body?.aksi === "putus_tugas") {
    if (!a.owner) return NextResponse.json({ error: "Khusus owner." }, { status: 403 });
    const d = skemaPutus.safeParse(body);
    if (!d.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    const { data: t } = await db.from("callista_tugas").select("*, peminta:profiles!callista_tugas_diminta_oleh_fkey(full_name)")
      .eq("id", d.data.id).eq("status", "menunggu_owner").maybeSingle();
    if (!t) return NextResponse.json({ error: "Tugas sudah diputuskan." }, { status: 409 });
    await db.from("callista_tugas").update({
      status: d.data.setuju ? "dikirim" : "ditolak", catatan_owner: d.data.catatan || null, diputus_at: new Date().toISOString(),
    }).eq("id", t.id);
    if (d.data.setuju) {
      const isi = [
        `[Tugas dari admin ${(t as any).peminta?.full_name ?? ""}, sudah disetujui owner]`,
        t.judul, t.rincian || "", d.data.catatan ? `Catatan owner: ${d.data.catatan}` : "",
      ].filter(Boolean).join("\n");
      await db.from("callista_pesan").insert({ peran: "owner", isi, status: "antri", pengirim: a.uid, tugas_id: t.id });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}
