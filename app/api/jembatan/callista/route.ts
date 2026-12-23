import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Jembatan Callista: dipanggil skrip di VPS (ops/agents/jembatan-callista.mjs),
 * bukan oleh browser. VPS hanya membuat koneksi KELUAR, jadi server Hermes tidak
 * perlu dibuka ke internet. Kuncinya CALLISTA_JEMBATAN_KEY (sama di Vercel & VPS).
 */
function sah(request: NextRequest): boolean {
  const kunci = process.env.CALLISTA_JEMBATAN_KEY ?? "";
  if (kunci.length < 32) return false;
  const kiriman = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(kiriman), h(kunci));
}

/** Ambil satu pesan owner berikutnya. */
export async function GET(request: NextRequest) {
  if (!sah(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createAdminClient();
  await db.from("callista_status").update({ terakhir_at: new Date().toISOString() }).eq("id", 1);
  const { data, error } = await db.rpc("klaim_pesan_callista");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const p = Array.isArray(data) ? data[0] : data;
  if (!p) return NextResponse.json({ kosong: true });
  return NextResponse.json({ id: p.id, isi: p.isi, created_at: p.created_at });
}

const skema = z.object({ id: z.string().uuid(), isi: z.string().max(60000), gagal: z.boolean().default(false) });

/** Simpan balasan Callista. */
export async function POST(request: NextRequest) {
  if (!sah(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const d = skema.safeParse(await request.json().catch(() => null));
  if (!d.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const db = createAdminClient();
  const { data: asal } = await db.from("callista_pesan").select("id, tugas_id").eq("id", d.data.id).eq("status", "diproses").maybeSingle();
  if (!asal) return NextResponse.json({ error: "pesan tidak sedang diproses" }, { status: 409 });
  await db.from("callista_pesan").insert({
    peran: "callista", isi: d.data.isi || "(Callista tidak memberi jawaban)", status: d.data.gagal ? "gagal" : "selesai", tugas_id: asal.tugas_id,
  });
  await db.from("callista_pesan").update({ status: d.data.gagal ? "gagal" : "selesai" }).eq("id", asal.id);
  if (asal.tugas_id && !d.data.gagal) await db.from("callista_tugas").update({ status: "selesai" }).eq("id", asal.tugas_id);
  return NextResponse.json({ ok: true });
}
