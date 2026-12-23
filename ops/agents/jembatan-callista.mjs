#!/usr/bin/env node
// Jembatan web tim ↔ Callista (Hermes API server lokal).
// Hanya koneksi KELUAR: mengambil perintah owner dari ruangkonsul.id, meneruskannya
// ke Hermes di 127.0.0.1, lalu mengirim balasan kembali. Tanpa dependensi (Node 22).
//
// Env (di ~/rks/jembatan/.env, dibaca systemd):
//   RKS_WEB                 https://ruangkonsul.id
//   CALLISTA_JEMBATAN_KEY   sama dengan env Vercel
//   HERMES_API              http://127.0.0.1:8642
//   HERMES_API_KEY          sama dengan API_SERVER_KEY di ~/.hermes/.env

const WEB = (process.env.RKS_WEB || "https://ruangkonsul.id").replace(/\/$/, "");
const KUNCI = process.env.CALLISTA_JEMBATAN_KEY || "";
const HERMES = (process.env.HERMES_API || "http://127.0.0.1:8642").replace(/\/$/, "");
const HKEY = process.env.HERMES_API_KEY || "";
const SESI = process.env.HERMES_SESI || "rks-web-owner";
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);

if (KUNCI.length < 32 || !HKEY) {
  console.error("CALLISTA_JEMBATAN_KEY (min 32 karakter) dan HERMES_API_KEY wajib diisi.");
  process.exit(1);
}

async function web(metode, body) {
  const res = await fetch(`${WEB}/api/jembatan/callista`, {
    method: metode,
    headers: { Authorization: `Bearer ${KUNCI}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`web ${res.status}: ${json.error || ""}`);
  return json;
}

function teksDari(j) {
  if (typeof j?.output_text === "string" && j.output_text.trim()) return j.output_text;
  const dariOutput = (j?.output || [])
    .flatMap((o) => (Array.isArray(o?.content) ? o.content : []))
    .filter((c) => c && (c.type === "output_text" || c.type === "text") && c.text)
    .map((c) => c.text)
    .join("\n");
  if (dariOutput.trim()) return dariOutput;
  return j?.choices?.[0]?.message?.content || "";
}

async function hermes(isi) {
  const headers = { Authorization: `Bearer ${HKEY}`, "Content-Type": "application/json" };
  const input = `[Web · Owner] ${isi}`;
  // Responses API menjaga percakapan bernama (Callista ingat konteks sebelumnya).
  let res = await fetch(`${HERMES}/v1/responses`, {
    method: "POST", headers,
    body: JSON.stringify({ model: "hermes-agent", input, conversation: SESI, store: true }),
    signal: AbortSignal.timeout(15 * 60_000),
  });
  if (res.status === 404 || res.status === 400 || res.status === 422) {
    log("responses API ditolak, pakai chat/completions", res.status);
    res = await fetch(`${HERMES}/v1/chat/completions`, {
      method: "POST", headers,
      body: JSON.stringify({ model: "hermes-agent", messages: [{ role: "user", content: input }] }),
      signal: AbortSignal.timeout(15 * 60_000),
    });
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`hermes ${res.status}: ${j?.error?.message || JSON.stringify(j).slice(0, 300)}`);
  return teksDari(j);
}

log("Jembatan Callista mulai →", WEB);
let jeda = 3000;
for (;;) {
  try {
    const tugas = await web("GET");
    jeda = 3000;
    if (tugas.kosong) { await tidur(jeda); continue; }
    log("perintah", tugas.id);
    let balas = "", gagal = false;
    for (let coba = 1; coba <= 2; coba++) {
      try { balas = await hermes(tugas.isi); gagal = false; break; }
      catch (e) { gagal = true; balas = `Callista gagal memproses: ${e.message}`; log("coba", coba, e.message); await tidur(5000); }
    }
    await web("POST", { id: tugas.id, isi: balas || "(Callista tidak memberi jawaban)", gagal });
    log("selesai", tugas.id, gagal ? "GAGAL" : "ok");
  } catch (e) {
    log("galat:", e.message);
    jeda = Math.min(jeda * 2, 60_000);
    await tidur(jeda);
  }
}
