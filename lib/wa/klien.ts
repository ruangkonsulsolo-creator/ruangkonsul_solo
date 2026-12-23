import "server-only";

/**
 * Klien WhatsApp Business Platform (Cloud API) resmi.
 *
 * Dua penyedia, payload sama (format Cloud API Meta):
 *   WA_PROVIDER=360dialog → https://waba-v2.360dialog.io, header D360-API-KEY
 *                           (jalur coexistence untuk nomor WA Business yang sekarang)
 *   WA_PROVIDER=meta      → graph.facebook.com/{versi}/{WA_PHONE_NUMBER_ID}, Bearer WA_ACCESS_TOKEN
 *   WA_PROVIDER=dualhook  → api.dualhook.com/{versi}/{WA_PHONE_NUMBER_ID}, Bearer DUALHOOK_API_KEY (dh_live_…)
 *
 * Semua kunci hanya di server (env Vercel), tidak pernah NEXT_PUBLIC_.
 */

type Penyedia = "360dialog" | "meta" | "dualhook";

function penyedia(): Penyedia {
  const p = process.env.WA_PROVIDER;
  return p === "meta" || p === "dualhook" ? p : "360dialog";
}

export function waSiap(): boolean {
  if (penyedia() === "meta") return Boolean(process.env.WA_ACCESS_TOKEN && process.env.WA_PHONE_NUMBER_ID);
  if (penyedia() === "dualhook") return Boolean(process.env.DUALHOOK_API_KEY && process.env.WA_PHONE_NUMBER_ID);
  return Boolean(process.env.D360_API_KEY);
}

const VERSI = () => process.env.WA_GRAPH_VERSION || "v23.0";

function tujuan(jalur: "messages" | "templates"): { url: string; headers: Record<string, string> } {
  if (penyedia() === "dualhook") {
    // Dualhook: payload Cloud API yang sama, host api.dualhook.com, kunci dh_live per koneksi.
    const h = { Authorization: `Bearer ${process.env.DUALHOOK_API_KEY}`, "Content-Type": "application/json" };
    const v = process.env.WA_GRAPH_VERSION || "v25.0";
    if (jalur === "messages") return { url: `https://api.dualhook.com/${v}/${process.env.WA_PHONE_NUMBER_ID}/messages`, headers: h };
    return { url: `https://api.dualhook.com/${v}/${process.env.WA_WABA_ID}/message_templates?limit=200`, headers: h };
  }
  if (penyedia() === "meta") {
    const h = { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}`, "Content-Type": "application/json" };
    if (jalur === "messages") return { url: `https://graph.facebook.com/${VERSI()}/${process.env.WA_PHONE_NUMBER_ID}/messages`, headers: h };
    return { url: `https://graph.facebook.com/${VERSI()}/${process.env.WA_WABA_ID}/message_templates?limit=200`, headers: h };
  }
  const h = { "D360-API-KEY": process.env.D360_API_KEY || "", "Content-Type": "application/json" };
  if (jalur === "messages") return { url: "https://waba-v2.360dialog.io/messages", headers: h };
  return { url: "https://waba-v2.360dialog.io/v1/configs/templates", headers: h };
}

export type HasilKirim = { ok: true; wamid: string } | { ok: false; error: string };

async function kirim(payload: Record<string, unknown>): Promise<HasilKirim> {
  if (!waSiap()) return { ok: false, error: "WhatsApp API belum tersambung (kunci belum disetel)." };
  const { url, headers } = tujuan("messages");
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...payload }),
      cache: "no-store",
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = json?.error;
      return { ok: false, error: e?.error_data?.details || e?.message || json?.meta?.developer_message || `HTTP ${res.status}` };
    }
    const wamid = json?.messages?.[0]?.id;
    return wamid ? { ok: true, wamid } : { ok: false, error: "Respons tanpa id pesan." };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Gagal menghubungi WhatsApp API." };
  }
}

export function kirimTeks(ke: string, teks: string) {
  return kirim({ to: ke, type: "text", text: { body: teks, preview_url: true } });
}

/** Template dengan variabel body {{1}}, {{2}}, ... */
export function kirimTemplate(ke: string, nama: string, bahasa: string, variabel: string[]) {
  const komponen = variabel.length
    ? [{ type: "body", parameters: variabel.map((v) => ({ type: "text", text: v || "-" })) }]
    : [];
  return kirim({ to: ke, type: "template", template: { name: nama, language: { code: bahasa }, components: komponen } });
}

export type TemplateWa = { nama: string; bahasa: string; kategori: string | null; status: string | null; isi: string; komponen: unknown };

export async function ambilTemplate(): Promise<TemplateWa[]> {
  if (!waSiap()) throw new Error("WhatsApp API belum tersambung.");
  const { url, headers } = tujuan("templates");
  const res = await fetch(url, { headers, cache: "no-store" });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  const daftar: any[] = json?.waba_templates ?? json?.data ?? [];
  return daftar.map((t) => ({
    nama: t.name,
    bahasa: t.language,
    kategori: t.category ?? null,
    status: t.status ?? null,
    isi: (t.components ?? []).find((c: any) => c.type === "BODY" || c.type === "body")?.text ?? "",
    komponen: t.components ?? [],
  }));
}

/** Jumlah variabel {{n}} di isi template. */
export function jumlahVariabel(isi: string): number {
  const m = isi.match(/\{\{\s*(\d+)\s*\}\}/g) ?? [];
  return m.reduce((maks, s) => Math.max(maks, Number(s.replace(/\D/g, ""))), 0);
}

/** Jendela layanan 24 jam: pesan bebas hanya boleh bila klien terakhir menulis < 24 jam lalu. */
export function jendelaTerbuka(lastInbound: string | null | undefined): boolean {
  return Boolean(lastInbound && Date.now() - new Date(lastInbound).getTime() < 24 * 3600_000);
}
