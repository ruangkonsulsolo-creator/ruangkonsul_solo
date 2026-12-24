import Link from "next/link";
import { halamanTim } from "@/lib/tim/akses";
import { createAdminClient } from "@/lib/supabase/admin";
import { waSiap } from "@/lib/wa/klien";

export const dynamic = "force-dynamic";

function Kartu({ judul, nilai, catatan, href }: { judul: string; nilai: string | number; catatan?: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-brand/40 hover:shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{judul}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{nilai}</p>
      {catatan && <p className="mt-1 text-xs text-slate-500">{catatan}</p>}
    </Link>
  );
}

function Status({ ok, label, ket }: { ok: boolean; label: string; ket: string }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-400"}`} />
      <div>
        <p className="text-sm font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{ket}</p>
      </div>
    </li>
  );
}

export default async function BerandaTim() {
  const a = await halamanTim();
  const db = createAdminClient();
  const hitung = async (tabel: string, f: (q: any) => any) => (await f(db.from(tabel).select("*", { count: "exact", head: true }))).count ?? 0;
  const [belum, bcMenunggu, tugasMenunggu, kandidatBaru, kontak, st] = await Promise.all([
    hitung("wa_kontak", (q) => q.gt("unread", 0)),
    hitung("wa_broadcast", (q) => q.eq("status", "menunggu_owner")),
    hitung("callista_tugas", (q) => (a.owner ? q.eq("status", "menunggu_owner") : q.eq("status", "menunggu_owner").eq("diminta_oleh", a.uid))),
    hitung("tim_kandidat", (q) => q.eq("tahap", "baru")),
    hitung("wa_kontak", (q) => q),
    db.from("callista_status").select("terakhir_at").eq("id", 1).maybeSingle(),
  ]);
  const terakhir = st.data?.terakhir_at ? new Date(st.data.terakhir_at).getTime() : 0;
  const callistaOnline = Date.now() - terakhir < 3 * 60_000;
  const wa = waSiap();
  const ai = Boolean(process.env.ANTHROPIC_API_KEY);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Beranda Tim AI</h1>
        <p className="text-sm text-slate-500">Arel membantu chat & broadcast WhatsApp, Callista mengatur tugas, Calva mengurus tim.</p>
        {a.owner && (
          <a href="/api/admin/tim/laporan" target="_blank" rel="noopener" className="mt-2 inline-block rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-brand/40">
            📄 Laporan harian hari ini (PDF) — otomatis ke Telegram pukul 20.00 WIB
          </a>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kartu judul="Chat belum dibaca" nilai={belum} catatan={`${kontak} kontak tersimpan`} href="/admin/tim/arel" />
        <Kartu judul="Broadcast menunggu" nilai={bcMenunggu} catatan={a.owner ? "Perlu persetujuan Anda" : "Menunggu owner"} href="/admin/tim/arel/broadcast" />
        <Kartu judul="Tugas menunggu" nilai={tugasMenunggu} catatan={a.owner ? "Ajuan admin ke Callista" : "Ajuan Anda"} href="/admin/tim/callista" />
        <Kartu judul="Kandidat baru" nilai={kandidatBaru} catatan="Rekrutmen mentor (Calva)" href="/admin/tim/calva?tab=rekrutmen" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Status sambungan</h2>
        <ul className="mt-2 divide-y divide-slate-100">
          <Status ok={wa} label="WhatsApp Business API (Arel)" ket={wa ? "Tersambung. Chat masuk tampil di Inbox, kirim & broadcast dari web aktif." : "Belum tersambung. Inbox akan terisi setelah nomor WA Business disambungkan ke API resmi."} />
          <Status ok={ai} label="Saran balasan AI (Arel)" ket={ai ? "Aktif (Claude)." : "ANTHROPIC_API_KEY belum disetel di Vercel."} />
          <Status ok={callistaOnline} label="Callista (server VPS)" ket={callistaOnline ? "Online, siap menerima perintah dari web." : terakhir ? `Terakhir terlihat ${new Date(terakhir).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}. Jembatan di VPS mungkin mati.` : "Jembatan web ↔ Callista belum dipasang di VPS."} />
        </ul>
      </div>
    </div>
  );
}
