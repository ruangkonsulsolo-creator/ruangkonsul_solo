import "server-only";
import { ambilDataArel } from "@/lib/arel/data";
import { barisHarga } from "@/lib/arel/template";

const MODEL = process.env.AREL_MODEL || "claude-haiku-5-5";

export type HasilSaran = { saran: string[] } | { error: string; status: number };

/** Arel: tiga saran balasan WhatsApp untuk percakapan klien. */
export async function mintaSaran(chat: string, nama: string): Promise<HasilSaran> {
  const kunci = process.env.ANTHROPIC_API_KEY;
  if (!kunci) return { error: "Saran AI belum aktif: ANTHROPIC_API_KEY belum disetel di Vercel.", status: 503 };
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
      max_tokens: 1500,
      system: [{ type: "text", text: sistem, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `Nama klien: ${nama || "(tidak diketahui)"}\nChat klien:\n"""\n${chat}\n"""\n\nBalas HANYA dengan JSON: {"saran":["...","...","..."]}`,
        },
      ],
    }),
  }).catch(() => null);

  if (!res || !res.ok) {
    const info = res ? await res.text().catch(() => "") : "";
    console.error("[arel] gagal", res?.status, info.slice(0, 300));
    const st = res?.status ?? 0;
    const alasan =
      st === 401 || st === 403 ? "kunci ANTHROPIC_API_KEY di Vercel ditolak (salah atau sudah dihapus)"
      : /credit|billing|balance/i.test(info) ? "saldo/kredit Claude API habis — isi di platform.claude.com → Billing"
      : st === 404 || /model/i.test(info) ? `model ${MODEL} tidak tersedia untuk kunci ini`
      : st === 429 ? "batas pemakaian Claude API tercapai, coba lagi sebentar"
      : st >= 500 || st === 529 ? "server Claude sedang sibuk, coba lagi sebentar"
      : !res ? "tidak bisa menghubungi Claude API"
      : `kode ${st}`;
    return { error: `Saran AI gagal: ${alasan}.`, status: 502 };
  }
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  const teks = (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  const saran = bacaSaran(teks);
  if (!saran.length) return { error: "AI tidak memberi saran. Coba lagi.", status: 502 };
  return { saran };
}

/**
 * Ambil daftar saran dari jawaban model. Model kadang menaruh baris baru asli
 * di dalam string JSON (tidak sah), jadi kalau JSON.parse gagal, string-string
 * di dalam "saran": [...] diambil satu per satu.
 */
export function bacaSaran(teks: string): string[] {
  const bersih = teks.replace(/```(?:json)?/g, "").trim();
  const cocok = bersih.match(/\{[\s\S]*\}/);
  try {
    const obj = JSON.parse(cocok ? cocok[0] : bersih) as { saran?: unknown };
    if (Array.isArray(obj.saran)) return obj.saran.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, 3);
  } catch {
    /* lanjut ke cara cadangan */
  }
  const awal = bersih.indexOf("[");
  const bagian = awal >= 0 ? bersih.slice(awal) : bersih;
  const hasil: string[] = [];
  for (const m of bagian.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
    try {
      hasil.push(JSON.parse(`"${m[1].replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")}"`) as string);
    } catch {
      hasil.push(m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'));
    }
  }
  const saran = hasil.map((x) => x.trim()).filter((x) => x && x !== "saran");
  if (saran.length) return saran.slice(0, 3);
  return bersih && !bersih.startsWith("{") ? [bersih] : [];
}
