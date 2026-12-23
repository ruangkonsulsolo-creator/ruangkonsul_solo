"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, tglWib } from "./api";
import { cn } from "@/lib/utils";
import { Loader2, RefreshCw, Megaphone } from "lucide-react";

type Template = { nama: string; bahasa: string; kategori: string | null; status: string | null; isi: string | null };
type Bc = {
  id: string; judul: string; template_nama: string; template_bahasa: string; variabel: string[]; segmen: { label?: string[]; aktif_hari?: number };
  status: string; total: number; terkirim: number; gagal: number; created_at: string; pembuat: { full_name: string | null } | null;
};
const STATUS: Record<string, string> = {
  menunggu_owner: "Menunggu owner", disetujui: "Disetujui", berjalan: "Sedang dikirim", selesai: "Selesai", ditolak: "Ditolak", batal: "Batal",
};

function jumlahVar(isi: string | null) {
  return Math.max(0, ...((isi ?? "").match(/\{\{\s*(\d+)\s*\}\}/g) ?? []).map((s) => Number(s.replace(/\D/g, ""))));
}

export function BroadcastArel() {
  const [template, setTemplate] = useState<Template[]>([]);
  const [label, setLabel] = useState<{ nama: string; jumlah: number }[]>([]);
  const [daftar, setDaftar] = useState<Bc[]>([]);
  const [owner, setOwner] = useState(false);
  const [judul, setJudul] = useState("");
  const [tpl, setTpl] = useState("");
  const [vars, setVars] = useState<string[]>([]);
  const [pilihLabel, setPilihLabel] = useState<string[]>(["hot"]);
  const [aktifHari, setAktifHari] = useState(0);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [sibuk, setSibuk] = useState<string | null>(null);

  const muat = useCallback(async () => {
    const [t, l, b] = await Promise.all([
      api<{ template: Template[] }>("/api/admin/tim/arel?aksi=template"),
      api<{ label: { nama: string; jumlah: number }[] }>("/api/admin/tim/arel?aksi=label"),
      api<{ broadcast: Bc[]; owner: boolean }>("/api/admin/tim/arel?aksi=broadcast"),
    ]).catch((e) => { setPesan({ ok: false, teks: e.message }); return [null, null, null] as const; });
    if (t) setTemplate(t.template);
    if (l) setLabel(l.label);
    if (b) { setDaftar(b.broadcast); setOwner(b.owner); }
  }, []);
  useEffect(() => { muat(); }, [muat]);

  const disetujuiMeta = template.filter((t) => (t.status ?? "").toUpperCase() === "APPROVED" && (t.kategori ?? "").toUpperCase() === "MARKETING");
  const dipilih = useMemo(() => template.find((t) => `${t.nama}|${t.bahasa}` === tpl), [template, tpl]);
  useEffect(() => { setVars(Array.from({ length: jumlahVar(dipilih?.isi ?? null) }, (_, i) => (i === 0 ? "{nama}" : ""))); }, [dipilih]);
  const pratinjau = useMemo(() => (dipilih?.isi ?? "").replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => (vars[Number(n) - 1] || `{{${n}}}`).replaceAll("{nama}", "Rina")), [dipilih, vars]);

  async function sinkron() {
    setSibuk("sinkron"); setPesan(null);
    try { const j = await api<{ jumlah: number }>("/api/admin/tim/arel", { aksi: "sinkron_template" }); setPesan({ ok: true, teks: `${j.jumlah} template disinkronkan dari WhatsApp.` }); await muat(); }
    catch (e: any) { setPesan({ ok: false, teks: e.message }); }
    finally { setSibuk(null); }
  }

  async function buat() {
    if (!dipilih) return;
    setSibuk("buat"); setPesan(null);
    try {
      const j = await api<{ total: number }>("/api/admin/tim/arel", { aksi: "buat_broadcast", judul, template: dipilih.nama, bahasa: dipilih.bahasa, variabel: vars, label: pilihLabel, aktif_hari: aktifHari });
      setPesan({ ok: true, teks: `Broadcast disimpan untuk ${j.total} kontak. ${owner ? "Setujui di daftar di bawah untuk mulai mengirim." : "Menunggu persetujuan owner."}` });
      setJudul(""); setTpl(""); await muat();
    } catch (e: any) { setPesan({ ok: false, teks: e.message }); }
    finally { setSibuk(null); }
  }

  async function putus(id: string, setuju: boolean) {
    setSibuk(id);
    try { await api("/api/admin/tim/arel", { aksi: "putus_broadcast", id, setuju }); await muat(); }
    catch (e: any) { setPesan({ ok: false, teks: e.message }); }
    finally { setSibuk(null); }
  }

  /** Kirim bertahap 40 kontak per panggilan sampai habis (halaman harus tetap terbuka). */
  async function jalankan(id: string) {
    setSibuk(id); setPesan(null);
    try {
      for (let i = 0; i < 500; i++) {
        const j = await api<{ sisa: number; terkirim: number; gagal: number; total: number }>("/api/admin/tim/arel", { aksi: "jalan_broadcast", id });
        setDaftar((d) => d.map((b) => (b.id === id ? { ...b, status: j.sisa ? "berjalan" : "selesai", terkirim: j.terkirim, gagal: j.gagal } : b)));
        if (!j.sisa) { setPesan({ ok: true, teks: `Selesai: ${j.terkirim} terkirim, ${j.gagal} gagal.` }); break; }
      }
    } catch (e: any) { setPesan({ ok: false, teks: e.message }); }
    finally { setSibuk(null); muat(); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Broadcast promo</h1>
          <p className="text-sm text-slate-500">Kirim promo ke hot leads lewat template resmi WhatsApp. Hanya kontak yang <b>setuju menerima promo</b> yang dikirimi.</p>
        </div>
        <button onClick={sinkron} disabled={sibuk === "sinkron"} className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
          <RefreshCw className={cn("h-4 w-4", sibuk === "sinkron" && "animate-spin")} /> Sinkron template
        </button>
      </div>

      {pesan && <p className={cn("rounded-lg px-3 py-2 text-sm", pesan.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{pesan.teks}</p>}

      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-slate-600">Judul (untuk catatan internal)</span>
            <input value={judul} onChange={(e) => setJudul(e.target.value)} placeholder="Promo wisuda Januari" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">Template promo (disetujui Meta)</span>
            <select value={tpl} onChange={(e) => setTpl(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="">Pilih…</option>
              {disetujuiMeta.map((t) => <option key={`${t.nama}|${t.bahasa}`} value={`${t.nama}|${t.bahasa}`}>{t.nama} · {t.bahasa}</option>)}
            </select>
            {!disetujuiMeta.length && <span className="mt-1 block text-xs text-slate-500">Belum ada template marketing yang disetujui. Buat template di dashboard penyedia WhatsApp (360dialog / WhatsApp Manager), lalu tekan Sinkron template.</span>}
          </label>
          {vars.map((v, i) => (
            <label key={i} className="block text-sm">
              <span className="text-slate-600">Isi {`{{${i + 1}}}`} {i === 0 && <span className="text-xs text-slate-400">— ketik {"{nama}"} untuk nama depan klien</span>}</span>
              <input value={v} onChange={(e) => setVars(vars.map((x, j) => (j === i ? e.target.value : x)))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            </label>
          ))}
          <div className="text-sm">
            <span className="text-slate-600">Kirim ke label</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {(label.length ? label : [{ nama: "hot", jumlah: 0 }]).map((l) => {
                const ada = pilihLabel.includes(l.nama);
                return (
                  <button key={l.nama} onClick={() => setPilihLabel(ada ? pilihLabel.filter((x) => x !== l.nama) : [...pilihLabel, l.nama])}
                    className={cn("rounded-full px-2.5 py-1 text-xs capitalize", ada ? "bg-brand text-white" : "bg-slate-100 text-slate-600")}>
                    {l.nama} ({l.jumlah})
                  </button>
                );
              })}
            </div>
            <span className="mt-1 block text-xs text-slate-400">Kosongkan semua label = semua kontak yang setuju promo.</span>
          </div>
          <label className="block text-sm">
            <span className="text-slate-600">Hanya yang aktif chat dalam … hari (0 = semua)</span>
            <input type="number" min={0} value={aktifHari} onChange={(e) => setAktifHari(Number(e.target.value) || 0)} className="mt-1 w-28 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <button onClick={buat} disabled={!dipilih || judul.trim().length < 3 || sibuk === "buat"}
            className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
            {sibuk === "buat" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
            {owner ? "Simpan broadcast" : "Ajukan ke owner"}
          </button>
        </div>
        <div>
          <p className="text-sm text-slate-600">Pratinjau</p>
          <div className="mt-1 min-h-40 rounded-lg bg-[#efeae2] p-4">
            {dipilih ? <div className="max-w-xs whitespace-pre-wrap rounded-lg bg-white px-3 py-2 text-sm shadow-sm">{pratinjau}</div>
              : <p className="text-xs text-slate-500">Pilih template untuk melihat pratinjau.</p>}
          </div>
          <p className="mt-2 text-xs text-slate-500">Biaya Meta untuk pesan marketing di Indonesia sekitar Rp586 per pesan terkirim (+PPN). Contoh: 200 kontak ≈ Rp130 ribu.</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-900">Riwayat broadcast</h2>
        <ul className="divide-y divide-slate-100">
          {daftar.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{b.judul}</p>
                <p className="text-xs text-slate-500">
                  {b.template_nama} · {b.total} kontak{b.segmen?.label?.length ? ` · label ${b.segmen.label.join(", ")}` : ""} · {b.pembuat?.full_name ?? "-"} · {tglWib.format(new Date(b.created_at))}
                </p>
                {(b.terkirim > 0 || b.gagal > 0) && (
                  <div className="mt-1.5 h-1.5 w-56 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-emerald-500" style={{ width: `${Math.round(((b.terkirim + b.gagal) / Math.max(1, b.total)) * 100)}%` }} />
                  </div>
                )}
              </div>
              <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{STATUS[b.status] ?? b.status}</span>
              {(b.terkirim > 0 || b.gagal > 0) && <span className="text-xs text-slate-500">{b.terkirim} terkirim · {b.gagal} gagal</span>}
              {owner && b.status === "menunggu_owner" && (
                <>
                  <button onClick={() => putus(b.id, false)} disabled={sibuk === b.id} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600">Tolak</button>
                  <button onClick={() => putus(b.id, true)} disabled={sibuk === b.id} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white">Setujui</button>
                </>
              )}
              {["disetujui", "berjalan"].includes(b.status) && (
                <button onClick={() => jalankan(b.id)} disabled={!!sibuk}
                  className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40">
                  {sibuk === b.id && <Loader2 className="h-3 w-3 animate-spin" />} {b.status === "berjalan" ? "Lanjutkan kirim" : "Kirim sekarang"}
                </button>
              )}
            </li>
          ))}
          {!daftar.length && <li className="px-5 py-6 text-center text-sm text-slate-400">Belum ada broadcast.</li>}
        </ul>
      </div>
    </div>
  );
}
