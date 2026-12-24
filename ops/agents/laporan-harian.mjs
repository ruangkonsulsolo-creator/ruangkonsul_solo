#!/usr/bin/env node
// Laporan harian Arel & Calva → Telegram owner (dijalankan systemd timer 20.00 WIB).
// Mengambil PDF dari ruangkonsul.id/api/jembatan/laporan lalu mengirimnya lewat bot Callista.
// Env: RKS_WEB, CALLISTA_JEMBATAN_KEY (~/rks/jembatan/.env)
//      TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_USERS (~/.hermes/.env)
const WEB = (process.env.RKS_WEB || "https://ruangkonsul.id").replace(/\/$/, "");
const KUNCI = process.env.CALLISTA_JEMBATAN_KEY || "";
const TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
const TUJUAN = (process.env.LAPORAN_CHAT_ID || process.env.TELEGRAM_ALLOWED_USERS || "").split(",")[0].trim();

if (!KUNCI || !TOKEN || !TUJUAN) {
  console.error("CALLISTA_JEMBATAN_KEY, TELEGRAM_BOT_TOKEN dan TELEGRAM_ALLOWED_USERS wajib ada.");
  process.exit(1);
}

const tanggal = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

async function ambil() {
  for (let coba = 1; coba <= 3; coba++) {
    try {
      const res = await fetch(`${WEB}/api/jembatan/laporan?format=pdf&tanggal=${tanggal}`, {
        headers: { Authorization: `Bearer ${KUNCI}` },
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) throw new Error(`web ${res.status}`);
      return { pdf: Buffer.from(await res.arrayBuffer()), ringkasan: decodeURIComponent(res.headers.get("x-ringkasan") || "") };
    } catch (e) {
      console.error(`percobaan ${coba} gagal:`, e.message);
      await new Promise((r) => setTimeout(r, 20_000));
    }
  }
  return null;
}

async function telegram(metode, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${metode}`, { method: "POST", body });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(`telegram ${metode}: ${j.description || res.status}`);
}

const hasil = await ambil();
if (!hasil) {
  const f = new FormData();
  f.set("chat_id", TUJUAN);
  f.set("text", `Kak, laporan harian ${tanggal} gagal diambil dari website. Saya coba lagi besok; laporan bisa diunduh manual di tim.ruangkonsul.id.`);
  await telegram("sendMessage", f);
  process.exit(1);
}
const f = new FormData();
f.set("chat_id", TUJUAN);
f.set("caption", (hasil.ringkasan || `Laporan harian ${tanggal}`).slice(0, 1000));
f.set("document", new Blob([hasil.pdf], { type: "application/pdf" }), `laporan-rks-${tanggal}.pdf`);
await telegram("sendDocument", f);
console.log("Laporan", tanggal, "terkirim ke Telegram.");
