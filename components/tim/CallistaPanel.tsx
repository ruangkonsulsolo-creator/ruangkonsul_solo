"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, tglWib } from "./api";
import { cn } from "@/lib/utils";
import { Loader2, Send, Sparkles } from "lucide-react";

type Pesan = { id: string; peran: "owner" | "callista"; isi: string; status: string; tugas_id: string | null; created_at: string };
type Tugas = { id: string; judul: string; rincian: string | null; status: string; catatan_owner: string | null; created_at: string; peminta: { full_name: string | null } | null };

const STATUS_TUGAS: Record<string, string> = { menunggu_owner: "Menunggu owner", dikirim: "Dikerjakan Callista", ditolak: "Ditolak", selesai: "Selesai" };
const CONTOH = [
  "Ringkas chat WhatsApp yang belum dibalas hari ini",
  "Buat draf promo wisuda untuk broadcast hot leads",
  "Minta Rissa cek kenapa halaman booking lambat",
];

export function CallistaPanel({ owner }: { owner: boolean }) {
  const [pesan, setPesan] = useState<Pesan[]>([]);
  const [online, setOnline] = useState<string | null>(null);
  const [tugas, setTugas] = useState<Tugas[]>([]);
  const [teks, setTeks] = useState("");
  const [judul, setJudul] = useState("");
  const [rincian, setRincian] = useState("");
  const [catatan, setCatatan] = useState<Record<string, string>>({});
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const bawah = useRef<HTMLDivElement>(null);

  const muat = useCallback(async () => {
    try {
      if (owner) {
        const j = await api<{ pesan: Pesan[]; jembatan: string | null }>("/api/admin/tim/callista?aksi=pesan");
        setPesan((lama) => { if (lama.length !== j.pesan.length) setTimeout(() => bawah.current?.scrollIntoView({ block: "end" }), 30); return j.pesan; });
        setOnline(j.jembatan);
      }
      setTugas((await api<{ tugas: Tugas[] }>("/api/admin/tim/callista?aksi=tugas")).tugas);
    } catch (e: any) { setGalat(e.message); }
  }, [owner]);
  useEffect(() => { muat(); const t = setInterval(muat, 4000); return () => clearInterval(t); }, [muat]);

  async function kirim(isi = teks) {
    if (!isi.trim()) return;
    setSibuk("kirim"); setGalat(null);
    try { await api("/api/admin/tim/callista", { aksi: "kirim", isi }); setTeks(""); await muat(); }
    catch (e: any) { setGalat(e.message); }
    finally { setSibuk(null); }
  }
  async function ajukan() {
    setSibuk("ajukan"); setGalat(null);
    try { await api("/api/admin/tim/callista", { aksi: "ajukan", judul, rincian }); setJudul(""); setRincian(""); await muat(); }
    catch (e: any) { setGalat(e.message); }
    finally { setSibuk(null); }
  }
  async function putus(id: string, setuju: boolean) {
    setSibuk(id);
    try { await api("/api/admin/tim/callista", { aksi: "putus_tugas", id, setuju, catatan: catatan[id] ?? "" }); await muat(); }
    catch (e: any) { setGalat(e.message); }
    finally { setSibuk(null); }
  }

  const aktif = online && Date.now() - new Date(online).getTime() < 3 * 60_000;
  const menungguBalas = pesan.some((p) => p.peran === "owner" && (p.status === "antri" || p.status === "diproses"));
  const menunggu = tugas.filter((t) => t.status === "menunggu_owner");

  const FormAjukan = (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-slate-900">Ajukan tugas ke Callista</h2>
      {<p className="mt-1 text-xs text-slate-500">Tugas Anda dikirim ke Callista setelah disetujui owner.</p>}
      <input value={judul} onChange={(e) => setJudul(e.target.value)} placeholder="Judul tugas, mis. Rekap leads minggu ini" className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
      <textarea value={rincian} onChange={(e) => setRincian(e.target.value)} rows={3} placeholder="Rincian (opsional)" className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
      <button onClick={ajukan} disabled={judul.trim().length < 3 || sibuk === "ajukan"} className="mt-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-40">Ajukan</button>
    </div>
  );

  const DaftarTugas = (
    <div className="rounded-xl border border-slate-200 bg-white">
      <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-900">{owner ? `Ajuan admin (${menunggu.length} menunggu)` : "Ajuan saya"}</h2>
      <ul className="divide-y divide-slate-100">
        {tugas.map((t) => (
          <li key={t.id} className="space-y-1.5 px-5 py-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{t.judul}</p>
                <p className="text-xs text-slate-500">{t.peminta?.full_name ?? "-"} · {tglWib.format(new Date(t.created_at))}</p>
              </div>
              <span className="ml-auto shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{STATUS_TUGAS[t.status] ?? t.status}</span>
            </div>
            {t.rincian && <p className="whitespace-pre-wrap text-xs text-slate-600">{t.rincian}</p>}
            {t.catatan_owner && <p className="text-xs text-slate-500">Catatan owner: {t.catatan_owner}</p>}
            {owner && t.status === "menunggu_owner" && (
              <div className="flex flex-wrap gap-2">
                <input value={catatan[t.id] ?? ""} onChange={(e) => setCatatan({ ...catatan, [t.id]: e.target.value })} placeholder="Catatan untuk Callista (opsional)" className="min-w-40 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs" />
                <button onClick={() => putus(t.id, false)} disabled={sibuk === t.id} className="rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600">Tolak</button>
                <button onClick={() => putus(t.id, true)} disabled={sibuk === t.id} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white">Setujui & kirim</button>
              </div>
            )}
          </li>
        ))}
        {!tugas.length && <li className="px-5 py-6 text-center text-sm text-slate-400">Belum ada tugas.</li>}
      </ul>
    </div>
  );

  if (!owner) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Ajukan tugas ke Callista</h1>
        {galat && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p>}
        {FormAjukan}
        {DaftarTugas}
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[1fr_360px]">
      <div className="flex h-[calc(100vh-8.5rem)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <Sparkles className="h-4 w-4 text-brand" />
          <p className="text-sm font-semibold text-slate-900">Callista · Orkestrator</p>
          <span className={cn("ml-auto flex items-center gap-1.5 text-xs", aktif ? "text-emerald-600" : "text-amber-600")}>
            <span className={cn("h-2 w-2 rounded-full", aktif ? "bg-emerald-500" : "bg-amber-400")} />
            {aktif ? "Online" : "Offline (jembatan VPS belum jalan)"}
          </span>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {pesan.map((p) => (
            <div key={p.id} className={cn("flex", p.peran === "owner" ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm",
                p.peran === "owner" ? "bg-brand text-white" : p.status === "gagal" ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-900")}>
                {p.isi}
                <span className={cn("mt-1 block text-[10px]", p.peran === "owner" ? "text-white/70" : "text-slate-400")}>
                  {tglWib.format(new Date(p.created_at))}{p.peran === "owner" && p.status === "antri" ? " · antre" : p.status === "diproses" ? " · Callista sedang mengerjakan…" : ""}
                </span>
              </div>
            </div>
          ))}
          {!pesan.length && (
            <div className="space-y-2 py-8 text-center">
              <p className="text-sm text-slate-500">Beri perintah ke Callista. Ia membagi tugas ke Rissa dan tim, dan meminta persetujuan Anda untuk hal penting.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {CONTOH.map((c) => <button key={c} onClick={() => setTeks(c)} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600 hover:bg-slate-200">{c}</button>)}
              </div>
            </div>
          )}
          {menungguBalas && <p className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="h-3 w-3 animate-spin" /> Callista sedang berpikir…</p>}
          <div ref={bawah} />
        </div>
        <div className="border-t border-slate-200 p-3">
          {galat && <p className="mb-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{galat}</p>}
          <div className="flex items-end gap-2">
            <textarea value={teks} onChange={(e) => setTeks(e.target.value)} rows={2}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) kirim(); }}
              placeholder="Perintah untuk Callista… (Ctrl/⌘+Enter)" className="flex-1 resize-none rounded-lg border border-slate-200 p-2 text-sm outline-none focus:border-brand" />
            <button onClick={() => kirim()} disabled={!teks.trim() || sibuk === "kirim"} className="flex h-10 items-center gap-1 rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:opacity-40">
              <Send className="h-4 w-4" /> Kirim
            </button>
          </div>
        </div>
      </div>
      <div className="space-y-4">{DaftarTugas}</div>
    </div>
  );
}
