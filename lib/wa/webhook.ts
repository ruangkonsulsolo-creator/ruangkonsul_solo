import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Memproses webhook Cloud API (Meta langsung maupun 360dialog, formatnya sama):
 *   messages            → pesan masuk dari klien + status kirim (sent/delivered/read/failed)
 *   smb_message_echoes  → pesan yang admin kirim dari aplikasi WA Business di HP (coexistence)
 *   history             → riwayat chat 6 bulan, dikirim sekali saat onboarding coexistence
 *   smb_app_state_sync  → kontak yang tersimpan di aplikasi WA Business
 */

type Pesan = {
  wa_id: string;
  nama?: string | null;
  wamid: string;
  arah: "masuk" | "keluar";
  via: "api" | "app" | "riwayat";
  jenis: string;
  isi: string | null;
  media: unknown;
  waktu: string;
};

function digit(s: unknown): string {
  return String(s ?? "").replace(/\D/g, "");
}

function waktuDari(ts: unknown): string {
  const n = Number(ts);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : new Date().toISOString();
}

export function isiPesan(m: any): { jenis: string; isi: string | null; media: unknown } {
  const jenis = String(m?.type || "text");
  switch (jenis) {
    case "text": return { jenis, isi: m.text?.body ?? null, media: null };
    case "image": case "video": case "document": case "audio": case "sticker": {
      const x = m[jenis] ?? {};
      const label = { image: "📷 Foto", video: "🎬 Video", document: "📄 Dokumen", audio: "🎤 Pesan suara", sticker: "Stiker" }[jenis];
      return { jenis, isi: [label, x.filename, x.caption].filter(Boolean).join(" · "), media: { id: x.id, mime: x.mime_type, nama: x.filename } };
    }
    case "button": return { jenis, isi: m.button?.text ?? null, media: null };
    case "interactive": return { jenis, isi: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "(pilihan)", media: null };
    case "location": return { jenis, isi: `📍 Lokasi ${m.location?.name ?? ""}`.trim(), media: m.location ?? null };
    case "contacts": return { jenis, isi: "👤 Kartu kontak", media: null };
    case "reaction": return { jenis, isi: `Reaksi ${m.reaction?.emoji ?? ""}`.trim(), media: null };
    case "template": return { jenis, isi: `[Template] ${m.template?.name ?? ""}`.trim(), media: null };
    case "errors": case "unsupported": return { jenis, isi: "⚠️ Pesan tidak didukung (buka di HP)", media: null };
    case "media_placeholder": return { jenis, isi: "📎 Media (lihat di HP)", media: null };
    default: return { jenis, isi: `(${jenis})`, media: null };
  }
}

export async function prosesWebhook(body: any): Promise<{ pesan: number; status: number; kontak: number }> {
  const pesan: Pesan[] = [];
  const status: { wamid: string; status: string; error: string | null }[] = [];
  const kontakSinkron: { wa_id: string; nama: string | null }[] = [];

  for (const entry of body?.entry ?? []) {
    for (const ch of entry?.changes ?? []) {
      const v = ch?.value ?? {};
      const nomorBisnis = digit(v?.metadata?.display_phone_number);
      const namaDari = new Map<string, string>();
      for (const c of v.contacts ?? []) if (c?.wa_id) namaDari.set(digit(c.wa_id), c?.profile?.name ?? "");

      if (ch.field === "messages") {
        for (const m of v.messages ?? []) {
          const wa = digit(m.from);
          pesan.push({ wa_id: wa, nama: namaDari.get(wa) || null, wamid: m.id, arah: "masuk", via: "api", ...isiPesan(m), waktu: waktuDari(m.timestamp) });
        }
        for (const s of v.statuses ?? []) {
          const err = s.errors?.[0];
          status.push({ wamid: s.id, status: s.status, error: err ? `${err.title ?? ""} ${err.error_data?.details ?? err.message ?? ""}`.trim() : null });
        }
      } else if (ch.field === "smb_message_echoes") {
        for (const m of v.message_echoes ?? []) {
          pesan.push({ wa_id: digit(m.to), wamid: m.id, arah: "keluar", via: "app", ...isiPesan(m), waktu: waktuDari(m.timestamp) });
        }
      } else if (ch.field === "history") {
        for (const h of v.history ?? []) {
          for (const th of h.threads ?? []) {
            const wa = digit(th.id);
            for (const m of th.messages ?? []) {
              const keluar = nomorBisnis ? digit(m.from) === nomorBisnis : digit(m.from) !== wa;
              pesan.push({ wa_id: wa, wamid: m.id, arah: keluar ? "keluar" : "masuk", via: "riwayat", ...isiPesan(m), waktu: waktuDari(m.timestamp) });
            }
          }
        }
      } else if (ch.field === "smb_app_state_sync") {
        for (const s of v.state_sync ?? []) {
          if (s?.type !== "contact" || s?.action === "remove") continue;
          const wa = digit(s.contact?.phone_number);
          if (wa) kontakSinkron.push({ wa_id: wa, nama: s.contact?.full_name || s.contact?.first_name || null });
        }
      }
    }
  }

  const db = createAdminClient();

  // Kontak dari daftar kontak aplikasi WA Business.
  if (kontakSinkron.length) {
    await db.from("wa_kontak").upsert(
      kontakSinkron.map((k) => ({ wa_id: k.wa_id, nama: k.nama, sumber: "whatsapp" })),
      { onConflict: "wa_id", ignoreDuplicates: false }
    );
  }

  // Pesan: pastikan kontak ada, lalu simpan (wamid unik → aman bila webhook terkirim ulang).
  if (pesan.length) {
    const nomor = [...new Set(pesan.map((p) => p.wa_id).filter(Boolean))];
    const { data: ada } = await db.from("wa_kontak").select("id, wa_id, nama, last_inbound_at, last_message_at").in("wa_id", nomor);
    const peta = new Map((ada ?? []).map((k: any) => [k.wa_id, k]));
    const baru = nomor.filter((n) => !peta.has(n)).map((n) => ({
      wa_id: n,
      nama: pesan.find((p) => p.wa_id === n && p.nama)?.nama ?? null,
      sumber: "whatsapp",
    }));
    if (baru.length) {
      const { data: dibuat } = await db.from("wa_kontak").upsert(baru, { onConflict: "wa_id" }).select("id, wa_id, nama, last_inbound_at, last_message_at");
      for (const k of dibuat ?? []) peta.set(k.wa_id, k);
    }

    const baris = pesan.filter((p) => p.wamid && peta.has(p.wa_id)).map((p) => ({
      kontak_id: peta.get(p.wa_id).id, wamid: p.wamid, arah: p.arah, via: p.via,
      jenis: p.jenis, isi: p.isi, media: p.media, waktu: p.waktu,
    }));
    for (let i = 0; i < baris.length; i += 500) {
      await db.from("wa_pesan").upsert(baris.slice(i, i + 500), { onConflict: "wamid", ignoreDuplicates: true });
    }

    // Ringkasan per kontak untuk daftar inbox.
    for (const [wa, k] of peta) {
      const milik = pesan.filter((p) => p.wa_id === wa).sort((a, b) => a.waktu.localeCompare(b.waktu));
      if (!milik.length) continue;
      const akhir = milik[milik.length - 1];
      const masukAkhir = milik.filter((p) => p.arah === "masuk").pop();
      const ubah: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (!k.last_message_at || akhir.waktu > k.last_message_at) {
        ubah.last_message_at = akhir.waktu;
        ubah.last_preview = (akhir.arah === "keluar" ? "Anda: " : "") + (akhir.isi ?? "").slice(0, 120);
      }
      if (masukAkhir && (!k.last_inbound_at || masukAkhir.waktu > k.last_inbound_at)) ubah.last_inbound_at = masukAkhir.waktu;
      const namaBaru = milik.find((p) => p.nama)?.nama;
      if (namaBaru && !k.nama) ubah.nama = namaBaru;
      await db.from("wa_kontak").update(ubah).eq("id", k.id);
      const belumDibaca = milik.filter((p) => p.arah === "masuk" && p.via === "api").length;
      const dibalasDariHp = milik.some((p) => p.arah === "keluar" && p.via === "app" && (!masukAkhir || p.waktu > masukAkhir.waktu));
      if (dibalasDariHp) await db.from("wa_kontak").update({ unread: 0 }).eq("id", k.id);
      else if (belumDibaca) await db.rpc("tambah_unread_wa", { p_kontak: k.id, p_n: belumDibaca });
    }
  }

  for (const s of status) {
    await db.from("wa_pesan").update({ status: s.status, error: s.error }).eq("wamid", s.wamid);
  }

  return { pesan: pesan.length, status: status.length, kontak: kontakSinkron.length };
}
