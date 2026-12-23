"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, waktuSingkat } from "./api";
import { cn } from "@/lib/utils";
import { Upload, Download, Loader2 } from "lucide-react";

type Kontak = { id: string; wa_id: string; nama: string | null; label: string[]; opt_in_promo: boolean; sumber: string; last_message_at: string | null };
const LABEL = ["hot", "warm", "cold", "klien", "alumni"];
const SUHU = ["hot", "warm", "cold"];

/** Pecah satu baris CSV (mendukung tanda kutip). */
function barisCsv(s: string): string[] {
  const out: string[] = []; let cur = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === "," || c === ";") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/** Baca vCard (.vcf) hasil ekspor kontak Android / iPhone / iCloud. */
function bacaVcf(teks: string): { nama: string; wa: string }[] {
  const hasil: { nama: string; wa: string }[] = [];
  // Baris lanjutan vCard diawali spasi → gabungkan dulu.
  for (const kartu of teks.replace(/\r/g, "").replace(/\n[ \t]/g, "").split(/BEGIN:VCARD/i).slice(1)) {
    const baris = kartu.split("\n");
    const fn = baris.find((b) => /^FN[;:]/i.test(b));
    const n = baris.find((b) => /^N[;:]/i.test(b));
    let nama = fn ? fn.slice(fn.indexOf(":") + 1) : n ? n.slice(n.indexOf(":") + 1).split(";").filter(Boolean).reverse().join(" ") : "";
    nama = nama.replace(/\\,/g, ",").trim();
    for (const b of baris.filter((x) => /^(item\d+\.)?TEL[;:]/i.test(x))) {
      const wa = b.slice(b.lastIndexOf(":") + 1).trim();
      if (wa) hasil.push({ nama, wa });
    }
  }
  return hasil;
}

/** Baca CSV Google Contacts / ekspor HP / daftar "nama, nomor" / vCard. */
function bacaKontak(teks: string): { nama: string; wa: string }[] {
  if (/BEGIN:VCARD/i.test(teks)) return bacaVcf(teks);
  const baris = teks.replace(/\r/g, "").split("\n").filter((b) => b.trim());
  if (!baris.length) return [];
  const kepala = barisCsv(baris[0]).map((h) => h.toLowerCase());
  const iTel = kepala.findIndex((h) => /phone.*value|telepon|nomor|whatsapp|^wa$|mobile|^phone/.test(h));
  if (iTel < 0) {
    // Tanpa kepala: "nama, nomor" atau hanya nomor per baris.
    return baris.map((b) => { const k = barisCsv(b); return k.length > 1 ? { nama: k[0], wa: k[1] } : { nama: "", wa: k[0] }; });
  }
  const iNama = kepala.findIndex((h) => h === "name" || h === "nama" || h === "display name");
  const iDepan = kepala.findIndex((h) => h === "first name" || h === "given name");
  const iBelakang = kepala.findIndex((h) => h === "last name" || h === "family name");
  return baris.slice(1).map((b) => {
    const k = barisCsv(b);
    const nama = iNama >= 0 ? k[iNama] : [k[iDepan] ?? "", k[iBelakang] ?? ""].join(" ").trim();
    return { nama: nama ?? "", wa: (k[iTel] ?? "").split(":::")[0] };
  }).filter((x) => x.wa);
}

export function KontakArel() {
  const [kontak, setKontak] = useState<Kontak[]>([]);
  const [saring, setSaring] = useState("");
  const [cari, setCari] = useState("");
  const [calon, setCalon] = useState<{ nama: string; wa: string }[]>([]);
  const [labelImpor, setLabelImpor] = useState<string[]>(["hot"]);
  const [optIn, setOptIn] = useState(false);
  const [sibuk, setSibuk] = useState<string | null>(null);
  const [info, setInfo] = useState<{ ok: boolean; teks: string } | null>(null);
  const [mNama, setMNama] = useState("");
  const [mWa, setMWa] = useState("");
  const [mSuhu, setMSuhu] = useState<"hot" | "warm" | "cold">("hot");
  const [mKlien, setMKlien] = useState(false);
  const [mPromo, setMPromo] = useState(false);
  const [mCatatan, setMCatatan] = useState("");
  const [jumlahSesi, setJumlahSesi] = useState(0);
  const namaRef = useRef<HTMLInputElement>(null);

  const muat = useCallback(async () => {
    const q = new URLSearchParams({ aksi: "kontak" });
    if (saring) q.set("label", saring);
    if (cari.trim()) q.set("q", cari.trim());
    try { setKontak((await api<{ kontak: Kontak[] }>(`/api/admin/tim/arel?${q}`)).kontak); } catch (e: any) { setInfo({ ok: false, teks: e.message }); }
  }, [saring, cari]);
  useEffect(() => { const t = setTimeout(muat, 250); return () => clearTimeout(t); }, [muat]);

  async function pilihFile(f: File | null) {
    if (!f) return;
    setCalon(bacaKontak(await f.text()));
  }

  async function impor() {
    setSibuk("impor"); setInfo(null);
    try {
      const j = await api<{ masuk: number; baru: number; dilewati: number }>("/api/admin/tim/arel", { aksi: "impor", baris: calon, label: labelImpor, opt_in: optIn });
      setInfo({ ok: true, teks: `${j.masuk} kontak tersimpan (${j.baru} baru). ${j.dilewati ? `${j.dilewati} baris dilewati karena nomornya tidak valid atau ganda.` : ""}` });
      setCalon([]); muat();
    } catch (e: any) { setInfo({ ok: false, teks: e.message }); }
    finally { setSibuk(null); }
  }

  /** Simpan satu kontak manual, lalu kosongkan form untuk kontak berikutnya. */
  async function simpanManual(e: React.FormEvent) {
    e.preventDefault();
    if (!mWa.trim()) return;
    setSibuk("manual"); setInfo(null);
    try {
      const j = await api<{ masuk: number; baru: number }>("/api/admin/tim/arel", {
        aksi: "impor", sumber: "manual", ganti_suhu: true,
        baris: [{ nama: mNama, wa: mWa }],
        label: [mSuhu, ...(mKlien ? ["klien"] : [])],
        opt_in: mPromo, catatan: mCatatan || undefined,
      });
      setJumlahSesi((n) => n + 1);
      setInfo({ ok: true, teks: `${mNama || mWa} tersimpan sebagai ${mSuhu.toUpperCase()}${j.baru ? "" : " (kontak lama, label diperbarui)"}.` });
      setMNama(""); setMWa(""); setMCatatan("");
      namaRef.current?.focus();
      muat();
    } catch (err: any) { setInfo({ ok: false, teks: err.message }); }
    finally { setSibuk(null); }
  }

  async function tarikWeb() {
    setSibuk("web"); setInfo(null);
    try {
      const j = await api<{ masuk: number; baru?: number }>("/api/admin/tim/arel", { aksi: "tarik_web" });
      setInfo({ ok: true, teks: `${j.masuk} kontak dari website diperbarui (${j.baru ?? 0} baru). Leads & tagihan diberi label "hot", yang sudah bayar "klien".` });
      muat();
    } catch (e: any) { setInfo({ ok: false, teks: e.message }); }
    finally { setSibuk(null); }
  }

  async function ubah(k: Kontak, isi: Partial<Kontak>) {
    setKontak((d) => d.map((x) => (x.id === k.id ? { ...x, ...isi } : x)));
    try { await api("/api/admin/tim/arel", { aksi: "ubah_kontak", id: k.id, ...isi }); } catch (e: any) { setInfo({ ok: false, teks: e.message }); muat(); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Kontak & hot leads</h1>
        <p className="text-sm text-slate-500">Kontak dari chat WhatsApp masuk otomatis. Tambahkan kontak dari HP lewat file CSV, atau tarik leads dari website.</p>
      </div>
      {info && <p className={cn("rounded-lg px-3 py-2 text-sm", info.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{info.teks}</p>}

      <form onSubmit={simpanManual} className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Tambah kontak manual</h2>
          {jumlahSesi > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{jumlahSesi} ditambahkan</span>}
          <span className="ml-auto text-xs text-slate-400">Tekan Enter untuk simpan & lanjut ke kontak berikutnya</span>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <input ref={namaRef} value={mNama} onChange={(e) => setMNama(e.target.value)} placeholder="Nama klien" className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand" />
          <input value={mWa} onChange={(e) => setMWa(e.target.value)} placeholder="No. WhatsApp (08…)" inputMode="tel" required className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand" />
          <div className="flex overflow-hidden rounded-lg border border-slate-200 text-sm">
            {(["hot", "warm", "cold"] as const).map((x) => (
              <button type="button" key={x} onClick={() => setMSuhu(x)}
                className={cn("px-3 py-2 capitalize", mSuhu === x ? (x === "hot" ? "bg-red-600 text-white" : x === "warm" ? "bg-amber-500 text-white" : "bg-sky-600 text-white") : "bg-white text-slate-600 hover:bg-slate-50")}>
                {x === "hot" ? "🔥 Hot" : x === "warm" ? "Warm" : "❄️ Cold"}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <input value={mCatatan} onChange={(e) => setMCatatan(e.target.value)} placeholder="Catatan (opsional), mis. tanya bimbingan skripsi, UNS" className="min-w-60 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand" />
          <label className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={mKlien} onChange={(e) => setMKlien(e.target.checked)} /> Sudah pernah order</label>
          <label className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={mPromo} onChange={(e) => setMPromo(e.target.checked)} /> Setuju terima promo</label>
          <button type="submit" disabled={sibuk === "manual" || !mWa.trim()} className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
            {sibuk === "manual" && <Loader2 className="h-4 w-4 animate-spin" />} Simpan
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500"><b>Hot</b>: sedang tanya harga/serius mau order · <b>Warm</b>: tertarik tapi belum pasti · <b>Cold</b>: lama tidak aktif / sekadar tanya.</p>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Impor kontak dari HP</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-600">
            <li><b>Android:</b> aplikasi Kontak → ⋮ / Kelola kontak → <b>Ekspor</b> → simpan file <b>.vcf</b>.</li>
            <li><b>iPhone:</b> aplikasi Kontak → Daftar → tahan “Semua Kontak” → <b>Ekspor</b> (.vcf).</li>
            <li><b>Google:</b> contacts.google.com → Ekspor → Google CSV.</li>
            <li>Kirim file itu ke laptop (WA / email / Drive), lalu pilih di bawah. Ratusan kontak masuk sekaligus.</li>
          </ol>
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-200 p-4 text-sm text-slate-500 hover:border-brand/40">
            <Upload className="h-4 w-4" /> Pilih file kontak (.vcf atau .csv)
            <input type="file" accept=".csv,.txt,.vcf,text/csv,text/vcard,text/x-vcard" className="hidden" onChange={(e) => pilihFile(e.target.files?.[0] ?? null)} />
          </label>
          {calon.length > 0 && (
            <div className="mt-3 space-y-2 text-sm">
              <p className="text-slate-700">{calon.length} baris terbaca. Contoh: {calon.slice(0, 3).map((c) => `${c.nama || "(tanpa nama)"} ${c.wa}`).join(" · ")}</p>
              <div className="flex flex-wrap gap-1.5">
                {LABEL.map((l) => (
                  <button key={l} onClick={() => setLabelImpor(labelImpor.includes(l) ? labelImpor.filter((x) => x !== l) : [...labelImpor, l])}
                    className={cn("rounded-full px-2.5 py-1 text-xs capitalize", labelImpor.includes(l) ? "bg-brand text-white" : "bg-slate-100 text-slate-600")}>{l}</button>
                ))}
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} className="mt-0.5" />
                Kontak-kontak ini sudah setuju menerima info promo dari Ruang Konsul (wajib menurut aturan WhatsApp untuk broadcast).
              </label>
              <button onClick={impor} disabled={sibuk === "impor"} className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
                {sibuk === "impor" && <Loader2 className="h-4 w-4 animate-spin" />} Simpan kontak
              </button>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Leads dari website</h2>
          <p className="mt-2 text-xs text-slate-600">Ambil nomor dari booking leads, tagihan yang belum dibayar (3 hari terakhir), dan pembayaran lunas (30 hari terakhir).</p>
          <button onClick={tarikWeb} disabled={sibuk === "web"} className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
            {sibuk === "web" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Tarik leads
          </button>
          <p className="mt-4 text-xs text-slate-500">
            Persetujuan promo bisa dicentang per kontak di tabel di bawah atau di Inbox, misalnya setelah klien membalas “iya, mau info promo”.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari…" className="w-48 rounded-lg border border-slate-200 px-3 py-1.5 text-sm" />
          {["", ...LABEL].map((l) => (
            <button key={l || "semua"} onClick={() => setSaring(l)} className={cn("rounded-full px-2.5 py-1 text-xs capitalize", saring === l ? "bg-brand text-white" : "bg-slate-100 text-slate-600")}>{l || "semua"}</button>
          ))}
          <span className="ml-auto text-xs text-slate-500">{kontak.length} kontak{kontak.length >= 300 ? " (300 teratas)" : ""} · {kontak.filter((k) => k.opt_in_promo).length} setuju promo</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr><th className="px-5 py-2">Nama</th><th className="px-3 py-2">Nomor</th><th className="px-3 py-2">Label</th><th className="px-3 py-2">Setuju promo</th><th className="px-3 py-2">Sumber</th><th className="px-3 py-2">Chat terakhir</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {kontak.map((k) => (
                <tr key={k.id}>
                  <td className="px-5 py-2 text-slate-900">{k.nama || "—"}</td>
                  <td className="px-3 py-2 text-slate-600">+{k.wa_id}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {LABEL.map((l) => {
                        const ada = k.label.includes(l);
                        return <button key={l} onClick={() => ubah(k, { label: ada ? k.label.filter((x) => x !== l) : [...k.label.filter((x) => !(SUHU.includes(l) && SUHU.includes(x))), l] })}
                          className={cn("rounded px-1.5 text-[11px] capitalize", ada ? "bg-brand-100 text-brand" : "text-slate-300 hover:text-slate-500")}>{l}</button>;
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2"><input type="checkbox" checked={k.opt_in_promo} onChange={(e) => ubah(k, { opt_in_promo: e.target.checked })} /></td>
                  <td className="px-3 py-2 text-xs capitalize text-slate-500">{k.sumber}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{waktuSingkat(k.last_message_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!kontak.length && <p className="p-6 text-center text-sm text-slate-400">Belum ada kontak.</p>}
        </div>
      </div>
    </div>
  );
}
