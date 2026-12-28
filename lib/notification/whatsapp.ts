// Notifikasi WhatsApp otomatis (status pesanan, refund, notifikasi admin).
//
// Jalur utama: WhatsApp Business Platform resmi (Dualhook/360dialog/Meta, lihat lib/wa/klien.ts).
//   - Penerima menulis ke kita < 24 jam lalu → pesan teks biasa (gratis, pesan layanan).
//   - Di luar 24 jam → template utility resmi WA_TEMPLATE_NOTIF (default "rks_notifikasi"),
//     isi notifikasi dimasukkan ke variabel {{1}}.
// Cadangan: Fonnte hanya bila API resmi belum dikonfigurasi. Jangan pakai Fonnte pada nomor
// yang sudah tersambung ke API resmi (coexistence), karena itu jalur tidak resmi dan berisiko blokir.
import "server-only";
import { urlSitus } from "@/lib/seo/situs";
import { BRAND } from "@/lib/brand";
import { normalizeWhatsApp } from "@/lib/validators/whatsapp";
import { jendelaTerbuka, kirimTemplate, kirimTeks, waSiap } from "@/lib/wa/klien";
import { createAdminClient } from "@/lib/supabase/admin";

const FONNTE_API_URL = "https://api.fonnte.com/send";

/** Variabel template tidak boleh berisi baris baru, tab, atau >4 spasi berurutan (aturan Meta). */
function jadikanSatuBaris(pesan: string): string {
  return pesan
    .replace(new RegExp(`^[^\\n]*\\*${BRAND.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*[^\\n]*\\n+`), "") // judul "✅ *Ruang Konsul Solo*"
    .replace(/\s*\n\s*\n\s*/g, " — ")
    .replace(/\s*\n\s*/g, " ")
    .replace(/\t/g, " ")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, 900);
}

async function catatKeInbox(wa: string, isi: string, wamid: string, jenis: "text" | "template") {
  try {
    const db = createAdminClient();
    const { data: k } = await db.from("wa_kontak").upsert({ wa_id: wa, sumber: "whatsapp" }, { onConflict: "wa_id", ignoreDuplicates: true }).select("id").maybeSingle();
    const kontak = k ?? (await db.from("wa_kontak").select("id").eq("wa_id", wa).maybeSingle()).data;
    if (!kontak) return;
    const waktu = new Date().toISOString();
    await db.from("wa_pesan").upsert({ kontak_id: kontak.id, wamid, arah: "keluar", via: "api", jenis, isi: `🤖 ${isi}`, status: "sent", waktu }, { onConflict: "wamid" });
    await db.from("wa_kontak").update({ last_message_at: waktu, last_preview: "Anda: 🤖 " + isi.slice(0, 110) }).eq("id", kontak.id);
  } catch (e) {
    console.error("[wa] gagal mencatat ke inbox:", e);
  }
}

async function lewatApiResmi(target: string, message: string): Promise<boolean> {
  let lastInbound: string | null = null;
  try {
    const { data } = await createAdminClient().from("wa_kontak").select("last_inbound_at").eq("wa_id", target).maybeSingle();
    lastInbound = data?.last_inbound_at ?? null;
  } catch { /* tabel belum ada / gangguan: anggap jendela tertutup */ }

  if (jendelaTerbuka(lastInbound)) {
    const h = await kirimTeks(target, message);
    if (h.ok) { await catatKeInbox(target, message, h.wamid, "text"); return true; }
    console.error("[wa] kirim teks gagal, coba template:", h.error);
  }
  const nama = process.env.WA_TEMPLATE_NOTIF || "rks_notifikasi";
  const bahasa = process.env.WA_TEMPLATE_NOTIF_LANG || "id";
  const isi = jadikanSatuBaris(message);
  const h = await kirimTemplate(target, nama, bahasa, [isi]);
  if (h.ok) { await catatKeInbox(target, isi, h.wamid, "template"); return true; }
  console.error(`[wa] template ${nama} gagal:`, h.error);
  return false;
}

async function lewatFonnte(target: string, message: string): Promise<boolean> {
  const token = process.env.FONNTE_API_KEY;
  if (!token) {
    console.info("[wa] WhatsApp API resmi & FONNTE_API_KEY belum diisi — WhatsApp tidak dikirim.");
    return false;
  }
  try {
    const res = await fetch(FONNTE_API_URL, {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json" },
      body: JSON.stringify({ target, message, countryCode: "62" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) { console.error(`[wa] Fonnte ${res.status}: ${res.statusText}`); return false; }
    return true;
  } catch (e) {
    console.error("[wa] gagal kirim:", e);
    return false;
  }
}

/**
 * Kirim notifikasi WhatsApp. Tidak pernah melempar error: notifikasi adalah pelengkap,
 * jadi kegagalannya hanya dicatat dan tidak menggagalkan proses utama (pembayaran, laporan).
 */
export async function sendWhatsApp(params: {
  to: string | null | undefined; // 08xx / 628xx / +62 8xx
  message: string;
}): Promise<boolean> {
  const target = normalizeWhatsApp(params.to);
  if (!target) return false;
  try {
    return waSiap() ? await lewatApiResmi(target, params.message) : await lewatFonnte(target, params.message);
  } catch (e) {
    console.error("[wa] gagal kirim:", e);
    return false;
  }
}

export function appUrl() {
  return urlSitus();
}

// Template pesan
export const waTemplates = {
  orderReceived: (orderNumber: string, layanan = "Pesanan") =>
    `✅ *${BRAND.name}*\n\n${layanan} *${orderNumber}* sudah dibayar dan masuk antrean tim. ` +
    `Laporan dikirim maksimal 1×24 jam — kami kabari lagi lewat WhatsApp ini.`,

  orderCompleted: (orderNumber: string, linkOrId: string, persen?: number | null) =>
    `🎉 *${BRAND.name}*\n\nLaporan pesanan *${orderNumber}* sudah siap` +
    (persen != null ? ` — similarity *${persen}%*` : "") +
    `.\n\nLihat & unduh di sini:\n${linkOrId.startsWith("http") ? linkOrId : `${appUrl()}/cek-plagiarisme/pesanan/${linkOrId}`}\n\n` +
    `Laporan tersimpan di Riwayat Pesanan dan bisa diunduh lagi kapan saja.`,

  parafraseSelesai: (orderNumber: string, link: string) =>
    `🎉 *${BRAND.name}*\n\nHasil *Jasa Parafrase* pesanan *${orderNumber}* sudah selesai dikerjakan tim kami.` +
    `\n\nUnduh file Word-nya di sini:\n${link}\n\n` +
    `Baca ulang hasilnya sebelum dipakai, dan tetap cantumkan sitasi untuk gagasan dari sumber lain.`,

  referralCredited: (jumlah: string) =>
    `🎁 *${BRAND.name}*\n\nTemanmu baru saja menyelesaikan pembayaran pertamanya. ` +
    `Komisi referral *${jumlah}* sudah masuk ke saldomu.\n\nCek saldo: ${appUrl()}/dashboard`,
};
