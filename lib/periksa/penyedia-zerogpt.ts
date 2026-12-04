import type { HasilAI } from "./types";
import { PERINGATAN_AI } from "./types";

/**
 * Adapter ZeroGPT (zerogpt.com, Olive Works LLC) untuk deteksi indikasi AI.
 * Bukan GPTZero — dua perusahaan dan mesin yang berbeda.
 *
 * ── SKEMA (ZeroGPT Business API) ──────────────────────────────────────────
 *
 *   POST https://api.zerogpt.com/api/detect/detectText
 *   Header : ApiKey: <kunci>          (nama header bisa diganti lewat env)
 *            Content-Type: application/json
 *   Badan  : { "input_text": "<naskah>" }
 *
 *   Tanggapan (medan yang dipakai):
 *   { "success": true,
 *     "data": { "fakePercentage": 0..100,     ← skor indikasi AI
 *               "h": [ "<kalimat>", ... ],    ← kalimat yang ditandai AI
 *               "textWords": number } }
 *
 * Dokumentasi resminya (theneo.io) dirender JavaScript sehingga tidak semua
 * detail bisa dipastikan dari sini; karena itu alamat dan nama header bisa
 * diatur lewat env, dan setiap medan yang dipakai DIPERIKSA — kalau bentuk
 * tanggapannya lain, kita melempar galat berisi potongan tanggapan asli
 * alih-alih diam-diam menghasilkan skor keliru.
 *
 * Teks panjang dipecah agar tiap potongan ≤ 45.000 karakter dan ≤ 4.500 kata
 * (paket Beginner: 50.000 karakter & 5.000 kata per deteksi),
 * lalu skornya digabung dengan bobot jumlah kata tiap potongan.
 *
 * Catatan: ZeroGPT meminta "IP whitelist" di dasbor. Vercel (paket Hobby)
 * tidak punya IP keluar yang tetap; kalau whitelist wajib diisi, permintaan
 * dari server akan ditolak (401/403) dan pesannya menyebut hal itu.
 *
 * ── YANG PERLU DISETEL ────────────────────────────────────────────────────
 *
 *   PERIKSA_PENYEDIA_AI=zerogpt
 *   ZEROGPT_API_KEY=<kunci dari dasbor ZeroGPT>
 *   NEXT_PUBLIC_PERIKSA_PENYEDIA_AI=zerogpt   (supaya nama penyedia tampil jujur)
 *   ZEROGPT_API_URL, ZEROGPT_AUTH_HEADER       (opsional, bila dokumentasi berbeda)
 */

const URL_BAWAAN = "https://api.zerogpt.com/api/detect/detectText";
// Batas paket Beginner per deteksi (myStats → balancePackage): allowedCharacters
// 50.000 dan allowedWords 5.000. Melewati salah satunya dibalas 403
// "Please make a purchase before accessing this resource". Sisakan ruang aman.
const MAKS_KARAKTER = Number(process.env.ZEROGPT_MAKS_KARAKTER) || 45_000;
const MAKS_KATA = Number(process.env.ZEROGPT_MAKS_KATA) || 4_500;

function hitungKata(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

/**
 * Pecah teks per kalimat/paragraf agar tiap potongan ≤ batas karakter DAN
 * ≤ batas kata. Jumlah potongan dibuat seminimal mungkin dan isinya dibagi
 * rata (bukan "isi penuh lalu sisa kecil"), supaya skor tiap bagian sebanding.
 */
export function pecahTeks(teks: string, maksKar = MAKS_KARAKTER, maksKata = MAKS_KATA): string[] {
  const bersih = teks.trim();
  const totalKata = hitungKata(bersih);
  if (bersih.length <= maksKar && totalKata <= maksKata) return [bersih];

  // Satuan = kalimat; kalimat yang sendirian melebihi batas dipotong per kata.
  const satuan: string[] = [];
  for (const k of bersih.split(/(?<=[.!?…])\s+|\n{2,}/).map((x) => x.trim()).filter(Boolean)) {
    if (k.length <= maksKar && hitungKata(k) <= maksKata) {
      satuan.push(k);
      continue;
    }
    let buf: string[] = [];
    let panjang = 0;
    for (const w of k.split(/\s+/)) {
      if (buf.length && (buf.length + 1 > maksKata || panjang + w.length + 1 > maksKar)) {
        satuan.push(buf.join(" "));
        buf = [];
        panjang = 0;
      }
      buf.push(w);
      panjang += w.length + 1;
    }
    if (buf.length) satuan.push(buf.join(" "));
  }

  const n = Math.max(Math.ceil(bersih.length / maksKar), Math.ceil(totalKata / maksKata));
  const targetKar = Math.ceil(bersih.length / n);
  const targetKata = Math.ceil(totalKata / n);

  const hasil: string[] = [];
  let kini: string[] = [];
  let kar = 0;
  let kata = 0;
  for (const u of satuan) {
    const uk = hitungKata(u);
    const lewatBatas = kar + u.length + 1 > maksKar || kata + uk > maksKata;
    const capaiTarget = kar >= targetKar || kata >= targetKata;
    if (kini.length && (lewatBatas || capaiTarget)) {
      hasil.push(kini.join(" "));
      kini = [];
      kar = 0;
      kata = 0;
    }
    kini.push(u);
    kar += u.length + 1;
    kata += uk;
  }
  if (kini.length) hasil.push(kini.join(" "));
  return hasil;
}

type Potongan = { persen: number; kata: number; ditandai: string[]; id: string | null };

const angka = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v);

/** Petakan satu tanggapan ZeroGPT; lempar galat bila bentuknya tidak dikenal. */
export function petakanPotonganZeroGpt(mentah: unknown, kataCadangan: number): Potongan {
  const akar = mentah as { success?: unknown; data?: Record<string, unknown>; message?: unknown };
  const data = akar?.data;
  const fp = data?.fakePercentage;
  const persen = typeof fp === "string" ? Number(fp) : fp;
  if (typeof persen !== "number" || Number.isNaN(persen)) {
    const pesan = typeof akar?.message === "string" ? ` Pesan: ${akar.message}.` : "";
    throw new Error(
      `Tanggapan ZeroGPT tidak berisi data.fakePercentage.${pesan} Bentuk tanggapannya mungkin berubah — ` +
        `periksa dokumentasi terbaru. Tanggapan: ${JSON.stringify(mentah).slice(0, 400)}`
    );
  }
  const tw = angka(data?.textWords);
  const kata = typeof tw === "number" && tw > 0 ? tw : kataCadangan;
  const ditandai = Array.isArray(data?.h) ? data.h.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : [];
  const id = data?.id != null && String(data.id).trim() !== "" ? String(data.id) : null;
  return { persen: Math.min(100, Math.max(0, persen)), kata, ditandai, id };
}

/** Gabungkan potongan menjadi HasilAI (rata-rata berbobot jumlah kata). */
export function gabungPotongan(potongan: Potongan[]): HasilAI {
  const totalKata = potongan.reduce((s, p) => s + p.kata, 0) || 1;
  const skor = Math.round(potongan.reduce((s, p) => s + p.persen * p.kata, 0) / totalKata);
  const bagianDitandai = potongan
    .flatMap((p) => p.ditandai.map((teks) => ({ teks: teks.trim(), skor: Math.round(p.persen) })))
    .filter((b, i, arr) => arr.findIndex((x) => x.teks === b.teks) === i)
    .slice(0, 10);
  const ids = potongan.map((p) => p.id).filter((x): x is string => !!x);
  return {
    skor,
    bagianDitandai,
    peringatan: PERINGATAN_AI,
    bagian: potongan.map((p) => ({ persen: Math.round(p.persen * 10) / 10, kata: p.kata })),
    ...(ids.length === potongan.length && ids.length > 0 ? { rujukan: { penyedia: "zerogpt" as const, ids } } : {}),
  };
}

export function headerAuth(kunci: string): Record<string, string> {
  return { [process.env.ZEROGPT_AUTH_HEADER || "ApiKey"]: kunci };
}

async function satuPermintaan(teks: string, kunci: string): Promise<Potongan> {
  const url = process.env.ZEROGPT_API_URL || URL_BAWAAN;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headerAuth(kunci) },
    body: JSON.stringify({ input_text: teks }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    const badan = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `ZeroGPT menolak akses (${res.status}). Periksa ZEROGPT_API_KEY dan pengaturan IP whitelist di dasbor ZeroGPT. ${badan.slice(0, 160)}`
      );
    }
    if (res.status === 402 || res.status === 429) {
      throw new Error("Saldo API ZeroGPT habis atau permintaan dibatasi. Isi saldo di dasbor ZeroGPT.");
    }
    throw new Error(`ZeroGPT menolak permintaan (${res.status}). ${badan.slice(0, 200)}`);
  }
  const json = (await res.json()) as { success?: unknown; message?: unknown };
  if (json?.success === false && typeof json.message === "string" && /make a purchase/i.test(json.message)) {
    throw new Error(
      `ZeroGPT menolak potongan ${hitungKata(teks)} kata / ${teks.length} karakter: melebihi batas paket per deteksi ` +
        `atau paket API tidak aktif (${json.message}). Atur ZEROGPT_MAKS_KATA / ZEROGPT_MAKS_KARAKTER bila paketnya berbeda.`
    );
  }
  return petakanPotonganZeroGpt(json, hitungKata(teks));
}

export async function periksaAIZeroGpt(teks: string): Promise<HasilAI> {
  const kunci = process.env.ZEROGPT_API_KEY;
  if (!kunci) throw new Error("ZEROGPT_API_KEY belum disetel.");
  const potongan: Potongan[] = [];
  // Berurutan, bukan paralel: lebih ramah batas laju API dan tetap cepat
  // untuk naskah satu bab (1–3 potongan).
  for (const p of pecahTeks(teks)) potongan.push(await satuPermintaan(p, kunci));
  return gabungPotongan(potongan);
}

/**
 * Laporan PDF RESMI ZeroGPT untuk satu id deteksi:
 *   GET https://api.zerogpt.com/api/dashboard/exportToPdf?id=<id>&user_id=<user_id>
 * user_id adalah id akun ZeroGPT pemilik API key (ZEROGPT_USER_ID).
 *
 * Bentuk tanggapan tidak terdokumentasi lengkap, jadi tiga kemungkinan
 * ditangani: berkas PDF langsung, JSON berisi URL PDF, atau JSON berisi
 * PDF base64. Selain itu dianggap gagal (pemanggil memakai cadangan).
 */
export async function ambilPdfResmiZeroGpt(id: string): Promise<Uint8Array> {
  const kunci = process.env.ZEROGPT_API_KEY;
  if (!kunci) throw new Error("ZEROGPT_API_KEY belum disetel.");
  const { userId } = await cariUserIdZeroGpt();
  if (!userId) throw new Error("user_id ZeroGPT belum ditemukan (isi ZEROGPT_USER_ID atau jalankan satu deteksi dulu).");
  const dasar = (process.env.ZEROGPT_API_BASE || "https://api.zerogpt.com").replace(/\/$/, "");
  const url = `${dasar}/api/dashboard/exportToPdf?id=${encodeURIComponent(id)}&user_id=${encodeURIComponent(userId)}`;
  const res = await fetch(url, { headers: headerAuth(kunci), signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`ZeroGPT exportToPdf ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);

  const pdfAsli = (b: Uint8Array) => b.length > 4 && String.fromCharCode(...b.slice(0, 4)) === "%PDF";
  const jenis = res.headers.get("content-type") ?? "";
  if (!jenis.includes("json")) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (pdfAsli(buf)) return buf;
    throw new Error("ZeroGPT exportToPdf tidak mengembalikan PDF.");
  }

  const json = (await res.json()) as Record<string, unknown>;
  const data = (json.data ?? json) as Record<string, unknown> | string;
  const kandidat = typeof data === "string" ? [data] : Object.values(data).filter((v): v is string => typeof v === "string");
  for (const v of kandidat) {
    if (/^https?:\/\//.test(v)) {
      const r = await fetch(v, { signal: AbortSignal.timeout(60_000) });
      const b = new Uint8Array(await r.arrayBuffer());
      if (r.ok && pdfAsli(b)) return b;
    } else if (v.length > 100) {
      const b = Uint8Array.from(Buffer.from(v.replace(/^data:application\/pdf;base64,/, ""), "base64"));
      if (pdfAsli(b)) return b;
    }
  }
  throw new Error(`ZeroGPT exportToPdf: bentuk tanggapan tidak dikenal. ${JSON.stringify(json).slice(0, 300)}`);
}

/** Sembunyikan nilai rahasia (apiKey, token, dsb.) secara rekursif sebelum ditampilkan. */
export function sensor(nilai: unknown): unknown {
  if (Array.isArray(nilai)) return nilai.map(sensor);
  if (nilai && typeof nilai === "object") {
    return Object.fromEntries(
      Object.entries(nilai as Record<string, unknown>).map(([k, v]) =>
        /api_?key|token|secret|password|authorization/i.test(k) ? [k, "[disembunyikan]"] : [k, sensor(v)]
      )
    );
  }
  return nilai;
}

/** Cari medan user_id/userId di mana pun dalam objek. */
function temukanUserId(nilai: unknown): string | null {
  if (Array.isArray(nilai)) {
    for (const x of nilai) { const r = temukanUserId(x); if (r) return r; }
    return null;
  }
  if (nilai && typeof nilai === "object") {
    for (const [k, v] of Object.entries(nilai as Record<string, unknown>)) {
      if (/^(user_id|userId|userid)$/.test(k) && v != null && String(v).trim() !== "") return String(v);
    }
    for (const v of Object.values(nilai as Record<string, unknown>)) { const r = temukanUserId(v); if (r) return r; }
  }
  return null;
}

let userIdTersimpan: string | null = null;

/**
 * user_id akun ZeroGPT untuk exportToPdf. Pakai ZEROGPT_USER_ID bila diisi;
 * kalau tidak, dicari otomatis dari riwayat deteksi akun (detectionResults),
 * yang memuat user_id pada tiap entri. Perlu minimal satu deteksi pernah jalan.
 */
export async function cariUserIdZeroGpt(): Promise<{ userId: string | null; riwayat?: unknown; galat?: string }> {
  if (process.env.ZEROGPT_USER_ID) return { userId: process.env.ZEROGPT_USER_ID };
  if (userIdTersimpan) return { userId: userIdTersimpan };
  const kunci = process.env.ZEROGPT_API_KEY;
  if (!kunci) return { userId: null, galat: "ZEROGPT_API_KEY belum disetel." };
  const dasar = (process.env.ZEROGPT_API_BASE || "https://api.zerogpt.com").replace(/\/$/, "");
  try {
    const res = await fetch(`${dasar}/api/dashboard/detectionResults?limit=5&page=1`, {
      headers: headerAuth(kunci),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const teks = await res.text();
    let json: unknown = teks.slice(0, 1500);
    try { json = JSON.parse(teks); } catch { /* bukan JSON */ }
    const id = temukanUserId(json);
    if (id) userIdTersimpan = id;
    return { userId: id, riwayat: sensor(json), ...(res.ok ? {} : { galat: `detectionResults ${res.status}` }) };
  } catch (e) {
    return { userId: null, galat: e instanceof Error ? e.message : String(e) };
  }
}
