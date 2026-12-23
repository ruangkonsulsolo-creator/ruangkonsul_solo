"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, tglWib, waktuSingkat } from "./api";
import { buatBalasan, linkWa, LABEL_BALASAN, type JenisBalasan } from "@/lib/arel/template";
import type { GrupHarga } from "@/lib/arel/data";
import { cn } from "@/lib/utils";
import { Sparkles, Send, Search, Check, CheckCheck, Smartphone, AlertCircle, Loader2, ExternalLink } from "lucide-react";

type Kontak = {
  id: string; wa_id: string; nama: string | null; label: string[]; opt_in_promo: boolean; sumber: string;
  catatan: string | null; last_inbound_at: string | null; last_message_at: string | null; last_preview: string | null; unread: number;
};
type Pesan = { id: string; arah: "masuk" | "keluar"; via: string; jenis: string; isi: string | null; status: string | null; error: string | null; waktu: string };
type Template = { nama: string; bahasa: string; kategori: string | null; status: string | null; isi: string | null };

const LABEL_CEPAT = ["hot", "warm", "cold", "klien"];
const WARNA: Record<string, string> = { hot: "bg-red-100 text-red-700", warm: "bg-amber-100 text-amber-700", cold: "bg-sky-100 text-sky-700", klien: "bg-emerald-100 text-emerald-700" };
const BALAS_CEPAT: JenisBalasan[] = ["sapaan", "pricelist", "terimakasih", "followup"];

function jumlahVar(isi: string | null) {
  return Math.max(0, ...((isi ?? "").match(/\{\{\s*(\d+)\s*\}\}/g) ?? []).map((s) => Number(s.replace(/\D/g, ""))));
}

export function InboxArel({ situs, grup }: { situs: string; grup: GrupHarga[] }) {
  const [kontak, setKontak] = useState<Kontak[]>([]);
  const [waSiap, setWaSiap] = useState(true);
  const [cari, setCari] = useState("");
  const [saring, setSaring] = useState<string>("semua");
  const [pilih, setPilih] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ kontak: Kontak; pesan: Pesan[]; jendela: boolean } | null>(null);
  const [teks, setTeks] = useState("");
  const [saran, setSaran] = useState<string[]>([]);
  const [muatSaran, setMuatSaran] = useState(false);
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [template, setTemplate] = useState<Template[]>([]);
  const [tpl, setTpl] = useState("");
  const [vars, setVars] = useState<string[]>([]);
  const bawah = useRef<HTMLDivElement>(null);

  const muatKontak = useCallback(async () => {
    const q = new URLSearchParams({ aksi: "kontak" });
    if (cari.trim()) q.set("q", cari.trim());
    if (saring === "belum") q.set("belum", "1");
    else if (saring !== "semua") q.set("label", saring);
    try {
      const j = await api<{ kontak: Kontak[]; waSiap: boolean }>(`/api/admin/tim/arel?${q}`);
      setKontak(j.kontak); setWaSiap(j.waSiap);
    } catch (e: any) { setGalat(e.message); }
  }, [cari, saring]);

  const muatDetail = useCallback(async (id: string, gulir = false) => {
    try {
      const j = await api<{ kontak: Kontak; pesan: Pesan[]; jendela: boolean }>(`/api/admin/tim/arel?aksi=pesan&kontak=${id}`);
      setDetail((lama) => {
        if (gulir || !lama || lama.pesan.length !== j.pesan.length) setTimeout(() => bawah.current?.scrollIntoView({ block: "end" }), 30);
        return j;
      });
    } catch (e: any) { setGalat(e.message); }
  }, []);

  useEffect(() => { const t = setTimeout(muatKontak, 250); return () => clearTimeout(t); }, [muatKontak]);
  useEffect(() => { const t = setInterval(muatKontak, 8000); return () => clearInterval(t); }, [muatKontak]);
  useEffect(() => {
    if (!pilih) return;
    setSaran([]); setTeks(""); setGalat(null);
    muatDetail(pilih, true);
    const t = setInterval(() => muatDetail(pilih), 5000);
    return () => clearInterval(t);
  }, [pilih, muatDetail]);
  useEffect(() => { api<{ template: Template[] }>("/api/admin/tim/arel?aksi=template").then((j) => setTemplate(j.template)).catch(() => {}); }, []);

  const k = detail?.kontak;
  const tplDipilih = useMemo(() => template.find((t) => `${t.nama}|${t.bahasa}` === tpl), [template, tpl]);
  useEffect(() => { setVars(Array.from({ length: jumlahVar(tplDipilih?.isi ?? null) }, (_, i) => (i === 0 ? "{nama}" : ""))); }, [tplDipilih]);

  async function mintaSaran() {
    if (!pilih) return;
    setMuatSaran(true); setGalat(null);
    try { setSaran((await api<{ saran: string[] }>("/api/admin/tim/arel", { aksi: "saran", kontak_id: pilih })).saran); }
    catch (e: any) { setGalat(e.message); }
    finally { setMuatSaran(false); }
  }

  async function kirimPesan(isi?: string) {
    if (!pilih) return;
    const body = isi ?? teks;
    if (!body.trim()) return;
    setKirim(true); setGalat(null);
    try {
      await api("/api/admin/tim/arel", { aksi: "kirim", kontak_id: pilih, teks: body });
      setTeks(""); setSaran([]);
      await muatDetail(pilih, true); muatKontak();
    } catch (e: any) { setGalat(e.message); }
    finally { setKirim(false); }
  }

  async function kirimTpl() {
    if (!pilih || !tplDipilih) return;
    setKirim(true); setGalat(null);
    try {
      await api("/api/admin/tim/arel", { aksi: "kirim", kontak_id: pilih, template: tplDipilih.nama, bahasa: tplDipilih.bahasa, variabel: vars });
      setTpl(""); await muatDetail(pilih, true); muatKontak();
    } catch (e: any) { setGalat(e.message); }
    finally { setKirim(false); }
  }

  async function ubah(isi: Partial<Pick<Kontak, "label" | "opt_in_promo" | "nama" | "catatan">>) {
    if (!k) return;
    setDetail((d) => (d ? { ...d, kontak: { ...d.kontak, ...isi } } : d));
    try { await api("/api/admin/tim/arel", { aksi: "ubah_kontak", id: k.id, ...isi }); muatKontak(); }
    catch (e: any) { setGalat(e.message); }
  }

  function balasCepat(j: JenisBalasan) {
    setTeks(buatBalasan(j, { nama: k?.nama ?? "", situs, grupDipilih: grup, itemDipilih: [] }));
  }

  const tampil = (n: Kontak) => n.nama || `+${n.wa_id}`;

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[520px] overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Daftar chat */}
      <div className={cn("flex w-full flex-col border-r border-slate-200 md:w-80 md:shrink-0", pilih && "hidden md:flex")}>
        <div className="space-y-2 border-b border-slate-100 p-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama / nomor"
              className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-sm outline-none focus:border-brand" />
          </div>
          <div className="flex flex-wrap gap-1">
            {["semua", "belum", ...LABEL_CEPAT].map((s) => (
              <button key={s} onClick={() => setSaring(s)}
                className={cn("rounded-full px-2.5 py-1 text-xs capitalize", saring === s ? "bg-brand text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
                {s === "belum" ? "Belum dibaca" : s === "hot" ? "🔥 Hot leads" : s}
              </button>
            ))}
          </div>
        </div>
        {!waSiap && (
          <p className="m-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            WhatsApp API belum tersambung. Chat masuk akan muncul di sini setelah nomor WA Business disambungkan. Sementara ini kontak hasil impor tetap bisa dibalas lewat tombol “Buka di WA”.
          </p>
        )}
        <ul className="flex-1 overflow-y-auto">
          {kontak.map((n) => (
            <li key={n.id}>
              <button onClick={() => setPilih(n.id)}
                className={cn("flex w-full gap-3 border-b border-slate-50 px-3 py-2.5 text-left hover:bg-slate-50", pilih === n.id && "bg-brand-50")}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-600">
                  {tampil(n).replace("+", "").slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate text-sm", n.unread ? "font-bold text-slate-900" : "font-medium text-slate-800")}>{tampil(n)}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-400">{waktuSingkat(n.last_message_at)}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-xs text-slate-500">{n.last_preview ?? (n.sumber === "impor" ? "Kontak impor" : "")}</span>
                    {n.unread > 0 && <span className="ml-auto shrink-0 rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">{n.unread}</span>}
                  </span>
                  {n.label.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {n.label.slice(0, 3).map((l) => <span key={l} className={cn("rounded px-1.5 text-[10px] capitalize", WARNA[l] ?? "bg-slate-100 text-slate-600")}>{l}</span>)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {!kontak.length && <li className="p-6 text-center text-sm text-slate-400">Belum ada chat.</li>}
        </ul>
      </div>

      {/* Percakapan */}
      <div className={cn("flex min-w-0 flex-1 flex-col", !pilih && "hidden md:flex")}>
        {!k ? (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-slate-400">
            Pilih chat untuk mulai membalas. Arel akan menyiapkan saran balasan sekali klik.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
              <button onClick={() => setPilih(null)} className="text-sm text-slate-500 md:hidden">←</button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{tampil(k)}</p>
                <p className="text-xs text-slate-500">+{k.wa_id}</p>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1">
                {LABEL_CEPAT.map((l) => {
                  const ada = k.label.includes(l);
                  return (
                    <button key={l} onClick={() => ubah({ label: ada ? k.label.filter((x) => x !== l) : [...k.label.filter((x) => !(["hot", "warm", "cold"].includes(x) && ["hot", "warm", "cold"].includes(l))), l] })}
                      className={cn("rounded-full px-2 py-0.5 text-xs capitalize", ada ? WARNA[l] : "bg-slate-50 text-slate-400 hover:bg-slate-100")}>
                      {l}
                    </button>
                  );
                })}
                <label className="ml-1 flex cursor-pointer items-center gap-1 text-xs text-slate-600" title="Klien setuju menerima info promo (syarat broadcast WhatsApp)">
                  <input type="checkbox" checked={k.opt_in_promo} onChange={(e) => ubah({ opt_in_promo: e.target.checked })} />
                  Setuju promo
                </label>
                <a href={linkWa(k.wa_id, teks)} target="_blank" rel="noopener noreferrer" className="ml-1 flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50">
                  <ExternalLink className="h-3 w-3" /> Buka di WA
                </a>
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-4 py-3">
              {detail.pesan.map((m) => (
                <div key={m.id} className={cn("flex", m.arah === "keluar" ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[78%] whitespace-pre-wrap break-words rounded-lg px-3 py-1.5 text-sm shadow-sm",
                    m.arah === "keluar" ? "bg-[#d9fdd3] text-slate-900" : "bg-white text-slate-900")}>
                    {m.isi}
                    <span className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                      {m.via === "app" && <span title="Dikirim dari aplikasi WA Business di HP"><Smartphone className="h-3 w-3" /></span>}
                      {tglWib.format(new Date(m.waktu))}
                      {m.arah === "keluar" && (m.status === "read" ? <CheckCheck className="h-3 w-3 text-sky-500" /> : m.status === "delivered" ? <CheckCheck className="h-3 w-3" /> : m.status === "failed" ? <AlertCircle className="h-3 w-3 text-red-500" /> : <Check className="h-3 w-3" />)}
                    </span>
                    {m.error && <span className="block text-[11px] text-red-600">{m.error}</span>}
                  </div>
                </div>
              ))}
              {!detail.pesan.length && <p className="py-6 text-center text-xs text-slate-500">Belum ada pesan dengan kontak ini.</p>}
              <div ref={bawah} />
            </div>

            {/* Saran Arel */}
            {saran.length > 0 && (
              <div className="grid gap-2 border-t border-slate-100 bg-slate-50 p-3 md:grid-cols-3">
                {saran.map((s, i) => (
                  <div key={i} className="flex flex-col rounded-lg border border-slate-200 bg-white p-2.5">
                    <p className="flex-1 whitespace-pre-wrap text-xs text-slate-700">{s}</p>
                    <div className="mt-2 flex gap-1.5">
                      <button onClick={() => setTeks(s)} className="flex-1 rounded-md border border-slate-200 py-1 text-xs text-slate-600 hover:bg-slate-50">Sunting</button>
                      <button disabled={kirim || !detail.jendela || !waSiap} onClick={() => kirimPesan(s)}
                        className="flex-1 rounded-md bg-brand py-1 text-xs font-medium text-white disabled:opacity-40">Kirim</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-200 p-3">
              {galat && <p className="mb-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{galat}</p>}
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <button onClick={mintaSaran} disabled={muatSaran || !detail.pesan.length}
                  className="flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-40">
                  {muatSaran ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Saran Arel
                </button>
                {BALAS_CEPAT.map((j) => (
                  <button key={j} onClick={() => balasCepat(j)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200">{LABEL_BALASAN[j]}</button>
                ))}
              </div>

              {detail.jendela && waSiap ? (
                <div className="flex items-end gap-2">
                  <textarea value={teks} onChange={(e) => setTeks(e.target.value)} rows={teks.split("\n").length > 2 ? 5 : 2}
                    onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) kirimPesan(); }}
                    placeholder="Tulis balasan… (Ctrl/⌘+Enter untuk kirim)"
                    className="flex-1 resize-none rounded-lg border border-slate-200 p-2 text-sm outline-none focus:border-brand" />
                  <button onClick={() => kirimPesan()} disabled={kirim || !teks.trim()}
                    className="flex h-10 items-center gap-1 rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:opacity-40">
                    {kirim ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Kirim
                  </button>
                </div>
              ) : (
                <div className="space-y-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                  <p>
                    {waSiap
                      ? "Klien belum menulis dalam 24 jam terakhir. Aturan WhatsApp: hanya template resmi yang boleh dikirim dari web (berbayar), atau balas manual dari HP lewat tombol \"Buka di WA\"."
                      : "WhatsApp API belum tersambung. Pakai \"Buka di WA\" untuk mengirim teks di bawah dari HP/WA Web."}
                  </p>
                  {!waSiap && (
                    <textarea value={teks} onChange={(e) => setTeks(e.target.value)} rows={4}
                      className="w-full rounded border border-amber-200 bg-white p-2 text-sm text-slate-900" />
                  )}
                  {waSiap && (
                    <div className="flex flex-wrap items-end gap-2">
                      <select value={tpl} onChange={(e) => setTpl(e.target.value)} className="rounded border border-amber-200 bg-white px-2 py-1.5 text-xs">
                        <option value="">Pilih template…</option>
                        {template.filter((t) => (t.status ?? "").toUpperCase() === "APPROVED").map((t) => (
                          <option key={`${t.nama}|${t.bahasa}`} value={`${t.nama}|${t.bahasa}`}>{t.nama} ({t.kategori?.toLowerCase()})</option>
                        ))}
                      </select>
                      {vars.map((v, i) => (
                        <input key={i} value={v} onChange={(e) => setVars(vars.map((x, j) => (j === i ? e.target.value : x)))}
                          placeholder={`{{${i + 1}}}`} className="w-32 rounded border border-amber-200 bg-white px-2 py-1.5 text-xs" />
                      ))}
                      <button onClick={kirimTpl} disabled={!tplDipilih || kirim} className="rounded bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40">Kirim template</button>
                    </div>
                  )}
                  {tplDipilih?.isi && <p className="whitespace-pre-wrap rounded bg-white p-2 text-slate-700">{tplDipilih.isi}</p>}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
