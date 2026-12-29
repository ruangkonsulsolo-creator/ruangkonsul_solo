"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, Lock, Unlock } from "lucide-react";
import { LAYANAN_24JAM, type TabLayanan } from "@/lib/periksa/stok";

type Baris = { slug: string; stok_habis?: boolean | null };

/**
 * Panel buka/tutup layanan 24 jam. "Tutup" = stok habis: di halaman customer
 * tab layanan tetap tampil tetapi abu-abu, bertuliskan "Habis", tidak bisa
 * diklik, dan server menolak ordernya. Tersimpan langsung sekali klik.
 */
export function StatusStokLayanan({ rows }: { rows: Baris[] }) {
  const supabase = createClient();
  const kolomAda = rows.some((r) => r.stok_habis !== undefined);
  const awal = Object.fromEntries(
    LAYANAN_24JAM.map((l) => [l.tab, l.slugs.some((sl) => rows.find((r) => r.slug === sl)?.stok_habis === true)])
  ) as Record<TabLayanan, boolean>;
  const [habis, setHabis] = useState(awal);
  const [proses, setProses] = useState<TabLayanan | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  async function ubah(tab: TabLayanan) {
    const l = LAYANAN_24JAM.find((x) => x.tab === tab)!;
    const baru = !habis[tab];
    setProses(tab);
    setGalat(null);
    // Saat dibuka, layanan juga diaktifkan supaya tab-nya pasti tampil di halaman customer
    // (slug "parafrase" lama = jalur instan yang sudah ditutup, tidak ikut diaktifkan).
    const { error } = await supabase
      .from("services")
      .update({ stok_habis: baru, ...(baru ? {} : { is_active: true }), updated_at: new Date().toISOString() })
      .in("slug", baru ? l.slugs : l.slugs.filter((sl) => sl !== "parafrase"));
    if (error) setGalat(`Gagal mengubah ${l.label}: ${error.message}`);
    else setHabis((h) => ({ ...h, [tab]: baru }));
    setProses(null);
  }

  return (
    <section className="rounded-2xl border bg-white shadow-card">
      <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
        <h3 className="font-bold text-slate-900">Status Layanan 24 Jam</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Tutup layanan saat stok/kuota habis. Tab di halaman customer tetap tampil, tetapi abu-abu bertuliskan
          &quot;Habis&quot; dan tidak bisa diklik. Buka lagi kapan saja; perubahan langsung berlaku.
        </p>
      </div>
      {!kolomAda ? (
        <p className="m-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Fitur ini butuh migration <b>052_stok_habis_layanan.sql</b>. Jalankan dulu di Supabase SQL Editor, lalu muat ulang halaman.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {LAYANAN_24JAM.map((l) => {
            const tutup = habis[l.tab];
            return (
              <div
                key={l.tab}
                className={`flex flex-col gap-3 rounded-xl border p-4 ${tutup ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">{l.label}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                      tutup ? "bg-red-600 text-white" : "bg-emerald-600 text-white"
                    }`}
                  >
                    {tutup ? "Habis" : "Buka"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => ubah(l.tab)}
                  disabled={proses !== null}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold transition-colors disabled:opacity-60 ${
                    tutup
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-red-600 text-white hover:bg-red-700"
                  }`}
                >
                  {proses === l.tab ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : tutup ? (
                    <Unlock className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  {tutup ? "Buka Lagi" : "Tutup (Stok Habis)"}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {galat && <p className="px-5 pb-4 text-sm font-semibold text-red-600">{galat}</p>}
    </section>
  );
}
