import type { HasilParafrase } from "./types";
import { CATATAN_PARAFRASE } from "./types";

/**
 * Parafrase lewat model bahasa.
 *
 * Memakai bentuk "chat completions" ala OpenAI karena itu yang paling umum
 * didukung: OpenAI sendiri, Gemini lewat endpoint kompatibelnya, OpenRouter,
 * Groq, dan sebagian besar penyedia lain menerima bentuk yang sama. Pindah
 * penyedia cukup mengganti PARAFRASE_API_URL dan PARAFRASE_MODEL.
 *
 * ── YANG PERLU DISETEL ────────────────────────────────────────────────────
 *
 *   PARAFRASE_API_URL=https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
 *   PARAFRASE_API_KEY=<kunci>
 *   PARAFRASE_MODEL=gemini-2.5-flash-lite
 *
 *   OpenAI:     https://api.openai.com/v1/chat/completions  + gpt-4o-mini
 *   OpenRouter: https://openrouter.ai/api/v1/chat/completions
 *
 * ── SOAL PERINTAHNYA ──────────────────────────────────────────────────────
 *
 * Perintah di bawah sengaja meminta model MENJAGA penanda sitasi dan makna.
 * Parafrase yang menghapus "(Sugiyono, 2019)" mengubah kutipan bersitasi
 * menjadi plagiarisme — persis kebalikan dari gunanya alat ini. Perintahnya
 * juga melarang model menulis ulang demi menghindari pendeteksi; itu bukan
 * layanan yang dijual di sini.
 */

const PERINTAH_SISTEM = `Kamu membantu mahasiswa Indonesia menyusun ulang kalimat akademik dengan bahasa mereka sendiri.

Aturan:
1. Pertahankan makna aslinya. Jangan menambah klaim, angka, atau temuan baru, dan jangan menghilangkan yang sudah ada.
2. Pertahankan SEMUA penanda sitasi persis seperti aslinya, termasuk tanda kurung dan tahunnya: (Sugiyono, 2019), [12], Arikunto (2010) menyatakan. Jangan pernah menghapus atau mengubahnya.
3. Pertahankan istilah teknis, nama variabel, nama metode, dan nama lembaga apa adanya.
4. Pakai ragam ilmiah bahasa Indonesia yang wajar — bukan terjemahan kaku, bukan bahasa percakapan.
5. Pertahankan struktur paragraf dan urutan gagasan.
6. Jangan menambahkan kata pengantar, penutup, judul, atau komentar apa pun. Keluarkan HANYA naskah hasil parafrase.

Kamu tidak sedang membantu menyamarkan tulisan mesin dari pendeteksi. Kalau naskah yang masuk terbaca seperti hasil mesin, tetap susun ulang seperti biasa tanpa berusaha menurunkan skor pendeteksi apa pun.`;

/** Buang pagar kode kalau model terlanjur membungkus jawabannya. */
function bersihkan(s: string): string {
  const t = s.trim();
  const pagar = t.match(/^```(?:\w+)?\n([\s\S]*?)\n```$/);
  return (pagar ? pagar[1] : t).trim();
}

const URL_BAWAAN = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const MODEL_BAWAAN = "gemini-flash-lite-latest";

/**
 * Cukup satu kunci: PARAFRASE_API_KEY (atau GEMINI_API_KEY). URL dan model
 * memakai Gemini bila tidak disetel.
 */
export function konfigParafrase(): { url: string; kunci: string; model: string } | null {
  const kunci = process.env.PARAFRASE_API_KEY || process.env.GEMINI_API_KEY || "";
  if (!kunci) return null;
  return {
    url: process.env.PARAFRASE_API_URL || URL_BAWAAN,
    kunci,
    model: process.env.PARAFRASE_MODEL || MODEL_BAWAAN,
  };
}

/** Pengaturan parafrase lengkap? Tanpa ini layanan tidak bisa dibayar/ditagih. */
export function parafraseSiap(): boolean {
  return konfigParafrase() !== null;
}

// Naskah panjang dipecah per kelompok paragraf: satu permintaan raksasa rawan
// melewati batas waktu fungsi dan batas panjang jawaban model.
const KATA_PER_BAGIAN = 1200;
const PARALEL = 4;

function hitung(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

/** Kelompokkan paragraf menjadi bagian ≤ KATA_PER_BAGIAN kata (paragraf tidak dipotong bila muat). */
export function bagiParagraf(teks: string, maks = KATA_PER_BAGIAN): string[] {
  const paragraf = teks.split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean);
  const hasil: string[] = [];
  let kini: string[] = [];
  let kata = 0;
  const dorong = () => {
    if (kini.length) hasil.push(kini.join("\n\n"));
    kini = [];
    kata = 0;
  };
  for (const p of paragraf) {
    const k = hitung(p);
    if (k > maks) {
      // Paragraf sangat panjang: potong per kalimat.
      dorong();
      let buf: string[] = [];
      let n = 0;
      for (const kal of p.split(/(?<=[.!?…])\s+/)) {
        const kk = hitung(kal);
        if (n + kk > maks && buf.length) {
          hasil.push(buf.join(" "));
          buf = [];
          n = 0;
        }
        buf.push(kal);
        n += kk;
      }
      if (buf.length) hasil.push(buf.join(" "));
      continue;
    }
    if (kata + k > maks) dorong();
    kini.push(p);
    kata += k;
  }
  dorong();
  return hasil.length ? hasil : [teks.trim()];
}

export async function parafraseLlm(teks: string): Promise<HasilParafrase> {
  if (!parafraseSiap()) {
    throw new Error("PARAFRASE_API_KEY belum disetel.");
  }
  const bagian = bagiParagraf(teks);
  const keluar: string[] = new Array(bagian.length);
  let berikut = 0;
  const pekerja = async () => {
    while (berikut < bagian.length) {
      const i = berikut++;
      keluar[i] = await parafraseSatu(bagian[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALEL, bagian.length) }, pekerja));
  return { teks: keluar.join("\n\n"), catatan: CATATAN_PARAFRASE };
}

/**
 * Urutan model yang dicoba bila model yang disetel tidak ada (404). Google
 * berkala mempensiunkan nama model; alias "-latest" selalu menunjuk versi aktif.
 */
const MODEL_CADANGAN = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
];

/** Model yang terbukti jalan, diingat selama instance server hidup. */
let modelTerpilih: string | null = null;

const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function kirimSekali(url: string, kunci: string, model: string, teks: string) {
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${kunci}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: PERINTAH_SISTEM },
        { role: "user", content: teks },
      ],
      // Rendah supaya hasilnya konsisten dan tidak mengarang; parafrase
      // akademik tidak butuh variasi kreatif.
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(100_000),
  });
}

/** Daftar model dari endpoint /models penyedia (format OpenAI), bila tersedia. */
async function modelTersedia(url: string, kunci: string): Promise<string[]> {
  try {
    const res = await fetch(url.replace(/\/chat\/completions\/?$/, "/models"), {
      headers: { Authorization: `Bearer ${kunci}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const j = (await res.json()) as { data?: { id?: string }[] };
    const ids = (j.data ?? []).map((m) => String(m.id ?? "").replace(/^models\//, "")).filter(Boolean);
    // Utamakan flash-lite, lalu flash; hindari model khusus (tts, image, embedding, live).
    const umum = ids.filter((id) => /gemini/.test(id) && !/(tts|image|embed|live|audio|vision|thinking|exp)/.test(id));
    return [...umum.filter((id) => /flash-lite/.test(id)), ...umum.filter((id) => /flash/.test(id) && !/flash-lite/.test(id))];
  } catch {
    return [];
  }
}

async function parafraseSatu(teks: string): Promise<string> {
  const { url, kunci, model } = konfigParafrase()!;

  const antrean = [...new Set([modelTerpilih ?? model, model, ...MODEL_CADANGAN])];
  let sudahCariDaftar = false;
  let res: Response | null = null;
  let galatTerakhir = "";

  for (let i = 0; i < antrean.length; i++) {
    const m = antrean[i];
    // Coba ulang bila penyedia sibuk / membatasi (429, 500, 503).
    for (let coba = 0; coba < 3; coba++) {
      res = await kirimSekali(url, kunci, m, teks);
      if (![429, 500, 502, 503, 504].includes(res.status)) break;
      if (coba < 2) await jeda(2_000 * (coba + 1) + Math.random() * 1_000);
    }
    if (res!.ok) {
      modelTerpilih = m;
      break;
    }
    galatTerakhir = await res!.text().catch(() => "");
    // 404 = nama model tidak ada: coba model berikutnya, sekali ambil daftar resmi.
    if (res!.status === 404 || (res!.status === 400 && /model/i.test(galatTerakhir))) {
      if (!sudahCariDaftar) {
        sudahCariDaftar = true;
        for (const id of await modelTersedia(url, kunci)) if (!antrean.includes(id)) antrean.push(id);
      }
      continue;
    }
    break;
  }

  if (!res || !res.ok) {
    if (res?.status === 429) {
      throw new Error("Penyedia parafrase sedang membatasi permintaan (kuota). Coba lagi sebentar lagi.");
    }
    throw new Error(`Penyedia parafrase menolak permintaan (${res?.status ?? "?"}). ${galatTerakhir.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const isi = data?.choices?.[0]?.message?.content;

  if (typeof isi !== "string" || !isi.trim()) {
    throw new Error(
      "Penyedia parafrase tidak mengembalikan teks. " +
        `Tanggapan: ${JSON.stringify(data).slice(0, 400)}`
    );
  }

  const hasil = bersihkan(isi);

  // Penjaga terakhir: kalau jumlah katanya anjlok, kemungkinan besar model
  // meringkas alih-alih memparafrase, dan menyerahkan ringkasan sebagai
  // parafrase akan merusak naskah penggunanya.
  const kataMasuk = teks.trim().split(/\s+/).length;
  const kataKeluar = hasil.trim().split(/\s+/).length;
  if (kataKeluar < kataMasuk * 0.5) {
    throw new Error(
      `Hasil parafrase jauh lebih pendek dari naskah asli ` +
        `(${kataKeluar} dari ${kataMasuk} kata) — kemungkinan naskahnya ` +
        `diringkas, bukan disusun ulang. Pemeriksaan dibatalkan.`
    );
  }

  return hasil;
}
