"use client";

import { useMemo, useState } from "react";
import type { DataArel, Klien } from "@/lib/arel/data";
import { buatBalasan, linkWa, LABEL_BALASAN, type JenisBalasan } from "@/lib/arel/template";
import { normalizeWhatsApp, formatWhatsApp } from "@/lib/validators/whatsapp";

const JENIS = Object.keys(LABEL_BALASAN) as JenisBalasan[];
const SUMBER: Record<Klien["sumber"], string> = { lead: "Lead", tagihan: "Belum bayar", bayar: "Lunas" };
const tgl = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

export function BalasCepat({ data }: { data: DataArel }) {
  const [nama, setNama] = useState("");
  const [nomor, setNomor] = useState("");
  const [klien, setKlien] = useState<Klien | null>(null);
  const [jenis, setJenis] = useState<JenisBalasan>("sapaan");
  const [grup, setGrup] = useState<string[]>(data.grup.map((g) => g.kunci));
  const [item, setItem] = useState<string[]>([]);
  const [teks, setTeks] = useState<string | null>(null);
  const [cari, setCari] = useState("");
  const [chat, setChat] = useState("");
  const [saran, setSaran] = useState<string[]>([]);
  const [muat, setMuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salin, setSalin] = useState(false);

  const semuaItem = useMemo(() => data.grup.flatMap((g) => g.item.map((i) => ({ ...i, kunci: `${g.kunci}|${i.nama}`, grup: g.nama }))), [data.grup]);

  const otomatis = useMemo(
    () =>
      buatBalasan(jenis, {
        nama,
        situs: data.situs,
        grupDipilih: data.grup.filter((g) => grup.includes(g.kunci)),
        itemDipilih: semuaItem.filter((i) => item.includes(i.kunci)),
        jumlah: klien?.jumlah,
        paymentId: klien?.sumber === "bayar" ? klien.payment_id : undefined,
        receiptNumber: klien?.receipt_number,
      }),
    [jenis, nama, data, grup, item, semuaItem, klien],
  );
  const isi = teks ?? otomatis;
  const wa = normalizeWhatsApp(nomor);
  const klienTersaring = data.klien.filter((k) => !cari || `${k.nama} ${k.wa ?? ""} ${k.keterangan}`.toLowerCase().includes(cari.toLowerCase()));

  function pilihKlien(k: Klien) {
    setKlien(k);
    setNama(k.nama === "Tanpa nama" ? "" : k.nama);
    setNomor(k.wa ? formatWhatsApp(k.wa) : "");
    setTeks(null);
    if (k.sumber === "bayar") setJenis("kwitansi");
    else if (k.sumber === "tagihan") setJenis("followup");
    else setJenis("sapaan");
  }

  async function mintaSaran() {
    setMuat(true);
    setGalat(null);
    setSaran([]);
    try {
      const r = await fetch("/api/admin/arel/saran", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat, nama }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Gagal meminta saran.");
      setSaran(j.saran ?? []);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal meminta saran.");
    } finally {
      setMuat(false);
    }
  }

  async function salinTeks() {
    try {
      await navigator.clipboard.writeText(isi);
      setSalin(true);
      setTimeout(() => setSalin(false), 1500);
    } catch {
      /* clipboard ditolak browser: admin bisa salin manual */
    }
  }

  const kartu = "rounded-2xl border bg-white p-4";
  const tombol = (aktif: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${aktif ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-slate-700 hover:border-brand hover:text-brand"}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      {/* Kolom kiri: klien */}
      <div className="space-y-4">
        <div className={kartu}>
          <h2 className="mb-3 font-bold text-slate-900">Klien</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-500">
              Nama
              <input value={nama} onChange={(e) => { setNama(e.target.value); setTeks(null); }} placeholder="Nama klien" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal text-slate-900" />
            </label>
            <label className="text-xs font-semibold text-slate-500">
              No. WhatsApp
              <input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="0812xxxxxxxx" inputMode="tel" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal text-slate-900" />
            </label>
          </div>
          {nomor && !wa && <p className="mt-1 text-xs text-amber-700">Nomor belum valid. WhatsApp akan meminta Anda memilih kontak.</p>}
          {klien && (
            <p className="mt-2 text-xs text-slate-500">
              Dipilih dari daftar: <b>{SUMBER[klien.sumber]}</b> · {klien.keterangan}{" "}
              <button type="button" onClick={() => setKlien(null)} className="ml-1 font-semibold text-brand hover:underline">lepas</button>
            </p>
          )}
        </div>

        <div className={kartu}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">Klien terbaru</h2>
            <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari…" className="w-36 rounded-lg border px-2 py-1 text-sm" />
          </div>
          <p className="mb-2 text-xs text-slate-500">Lead booking yang belum diproses, tagihan 3 hari terakhir, dan pembayaran lunas 30 hari terakhir.</p>
          <ul className="max-h-80 divide-y overflow-y-auto">
            {klienTersaring.length === 0 && <li className="py-4 text-center text-sm text-slate-400">Belum ada.</li>}
            {klienTersaring.map((k, i) => (
              <li key={`${k.sumber}-${i}`}>
                <button type="button" onClick={() => pilihKlien(k)} className="w-full py-2 text-left hover:bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{k.nama}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${k.sumber === "bayar" ? "bg-emerald-50 text-emerald-700" : k.sumber === "tagihan" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>{SUMBER[k.sumber]}</span>
                  </div>
                  <div className="truncate text-xs text-slate-500">{k.wa ? formatWhatsApp(k.wa) : "tanpa nomor"} · {k.keterangan} · {tgl.format(new Date(k.waktu))}</div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={kartu}>
          <h2 className="mb-1 font-bold text-slate-900">Saran AI dari chat klien</h2>
          <p className="mb-2 text-xs text-slate-500">Tempel isi chat terakhir klien, lalu Arel menyarankan 3 balasan berdasarkan katalog & harga di website.</p>
          <textarea value={chat} onChange={(e) => setChat(e.target.value)} rows={4} placeholder="Contoh: kak mau tanya cek turnitin buat skripsi 80 halaman berapa ya?" className="w-full rounded-lg border px-3 py-2 text-sm" />
          <button type="button" disabled={!data.aiSiap || muat || chat.trim().length < 2} onClick={mintaSaran} className="mt-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {muat ? "Arel sedang berpikir…" : "Minta saran"}
          </button>
          {!data.aiSiap && <p className="mt-2 text-xs text-amber-700">Saran AI aktif setelah ANTHROPIC_API_KEY ditambahkan di Vercel. Template di samping sudah bisa dipakai.</p>}
          {galat && <p className="mt-2 text-xs text-red-600">{galat}</p>}
          <div className="mt-3 space-y-2">
            {saran.map((s, i) => (
              <button key={i} type="button" onClick={() => setTeks(s)} className="block w-full whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-sm text-slate-700 hover:border-brand">
                <span className="mb-1 block text-[10px] font-bold uppercase text-brand">Saran {i + 1} · klik untuk pakai</span>
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Kolom kanan: balasan */}
      <div className="space-y-4">
        <div className={kartu}>
          <h2 className="mb-3 font-bold text-slate-900">Jenis balasan</h2>
          <div className="flex flex-wrap gap-2">
            {JENIS.map((j) => (
              <button key={j} type="button" onClick={() => { setJenis(j); setTeks(null); }} className={tombol(jenis === j && teks === null)}>
                {LABEL_BALASAN[j]}
              </button>
            ))}
          </div>

          {jenis === "pricelist" && (
            <div className="mt-3 flex flex-wrap gap-2">
              {data.grup.map((g) => (
                <label key={g.kunci} className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs">
                  <input type="checkbox" checked={grup.includes(g.kunci)} onChange={(e) => { setTeks(null); setGrup((s) => (e.target.checked ? [...s, g.kunci] : s.filter((x) => x !== g.kunci))); }} />
                  {g.nama} ({g.item.length})
                </label>
              ))}
            </div>
          )}

          {(jenis === "offering" || jenis === "bayar") && (
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto">
              {data.grup.map((g) => (
                <div key={g.kunci}>
                  <div className="text-[11px] font-bold uppercase text-slate-400">{g.nama}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {g.item.map((i) => {
                      const k = `${g.kunci}|${i.nama}`;
                      const on = item.includes(k);
                      return (
                        <button key={k} type="button" onClick={() => { setTeks(null); setItem((s) => (on ? s.filter((x) => x !== k) : [...s, k])); }} className={`rounded-lg border px-2 py-1 text-xs ${on ? "border-brand bg-brand-50 font-semibold text-brand" : "border-slate-200 text-slate-600"}`}>
                          {i.nama}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {jenis === "kwitansi" && klien?.sumber !== "bayar" && (
            <p className="mt-3 text-xs text-amber-700">Pilih klien berlabel <b>Lunas</b> di daftar &quot;Klien terbaru&quot; supaya link kwitansinya terisi.</p>
          )}
        </div>

        <div className={kartu}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Pesan</h2>
            {teks !== null && <button type="button" onClick={() => setTeks(null)} className="text-xs font-semibold text-brand hover:underline">Kembalikan ke template</button>}
          </div>
          <textarea value={isi} onChange={(e) => setTeks(e.target.value)} rows={16} className="w-full rounded-lg border px-3 py-2 font-mono text-[13px] leading-relaxed text-slate-800" />
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={linkWa(wa, isi)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700">
              Buka di WhatsApp{wa ? ` (${formatWhatsApp(wa)})` : ""}
            </a>
            <button type="button" onClick={salinTeks} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand">
              {salin ? "Tersalin ✓" : "Salin teks"}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Arel tidak mengirim pesan sendiri. WhatsApp terbuka dengan teks siap kirim, lalu Anda yang menekan kirim.</p>
        </div>
      </div>
    </div>
  );
}
