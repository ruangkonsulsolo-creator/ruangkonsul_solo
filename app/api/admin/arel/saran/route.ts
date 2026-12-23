import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { wajibStaf } from "@/lib/auth/wajib-staf";
import { ambilDataArel } from "@/lib/arel/data";
import { barisHarga } from "@/lib/arel/template";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const skema = z.object({
  chat: z.string().trim().min(2).max(4000),
  nama: z.string().trim().max(80).optional().default(""),
});

const MODEL = process.env.AREL_MODEL || "claude-haiku-5-5";

/**
 * Arel: tiga saran balasan WhatsApp untuk chat klien. Khusus staf.
 * Tidak mengirim apa pun ke klien; admin memilih, menyunting, lalu mengirim sendiri.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dulu." }, { status: 401 });
  const ditolak = await wajibStaf(supabase, user.id);
  if (ditolak) return ditolak;

  const kunci = process.env.ANTHROPIC_API_KEY;
  if (!kunci) return NextResponse.json({ error: "Saran AI belum aktif: ANTHROPIC_API_KEY belum disetel di Vercel." }, { status: 503 });

  const parsed = skema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tempel isi chat klien dulu." }, { status: 400 });

  const data = await ambilDataArel();
  const katalog = data.grup.map((g) => [`## ${g.nama}`, ...g.item.map((i) => `${barisHarga(i)} — ${i.url}`)].join("\n")).join("\n\n");

  const sistem = [
    "Kamu Arel, asisten admin WhatsApp Ruang Konsul Solo (layanan pendampingan akademik di Solo: cek plagiarisme/AI/DrillBit, bimbingan skripsi/tesis 1-on-1, olah data & interpretasi, merchandise mahasiswa).",
    "Tugas: tulis TIGA pilihan balasan WhatsApp untuk pesan terakhir klien. Bahasa Indonesia santai-sopan, panggil klien \"Kak\", singkat (maks ~80 kata), boleh 1-2 emoji.",
    "Aturan: hanya pakai harga & link dari KATALOG di bawah, jangan mengarang harga, diskon, atau janji hasil. Ruang Konsul tidak menerima joki/pengerjaan naskah jadi: kalau diminta, tolak dengan sopan dan tawarkan bimbingan. Kalau info kurang, ajukan pertanyaan.",
    `Situs: ${data.situs}`,
    "",
    "KATALOG:",
    katalog,
  ].join("\n");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": kunci, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 900,
      system: [{ type: "text", text: sistem, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `Nama klien: ${parsed.data.nama || "(tidak diketahui)"}\nChat klien:\n"""\n${parsed.data.chat}\n"""\n\nBalas HANYA dengan JSON: {"saran":["...","...","..."]}`,
        },
      ],
    }),
  }).catch(() => null);

  if (!res || !res.ok) {
    const info = res ? await res.text().catch(() => "") : "";
    console.error("[arel] gagal", res?.status, info.slice(0, 300));
    return NextResponse.json({ error: "Saran AI sedang gagal. Coba lagi sebentar." }, { status: 502 });
  }
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const teks = (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  const cocok = teks.match(/\{[\s\S]*\}/);
  let saran: string[] = [];
  try {
    const obj = JSON.parse(cocok ? cocok[0] : teks) as { saran?: unknown };
    if (Array.isArray(obj.saran)) saran = obj.saran.filter((s): s is string => typeof s === "string").slice(0, 3);
  } catch {
    saran = teks.trim() ? [teks.trim()] : [];
  }
  if (!saran.length) return NextResponse.json({ error: "AI tidak memberi saran. Coba lagi." }, { status: 502 });
  return NextResponse.json({ saran });
}
