"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Upload, Loader2 } from "lucide-react";
import { unggahGambarPublik } from "@/lib/admin/unggah-gambar";

async function kirim(body: unknown): Promise<string | null> {
  const res = await fetch("/api/admin/bayar-manual", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  return res.ok ? null : j.error ?? "Gagal.";
}

/** Form QRIS statis toko (gambar + nama penerima + jam konfirmasi). */
export function FormQris(props: { qris_url: string | null; nama_penerima: string | null; jam_konfirmasi: string | null }) {
  const router = useRouter();
  const [url, setUrl] = useState(props.qris_url ?? "");
  const [nama, setNama] = useState(props.nama_penerima ?? "");
  const [jam, setJam] = useState(props.jam_konfirmasi ?? "08.00–22.00 WIB");
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">QRIS toko</h2>
      <p className="mt-1 text-sm text-slate-500">Gambar QRIS statis yang dipindai pembeli. Pakai QRIS atas nama usaha/rekening Anda sendiri.</p>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row">
        <div className="w-48 shrink-0">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="QRIS toko" className="w-48 rounded-lg border" />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center rounded-lg border border-dashed text-xs text-slate-400">Belum ada QRIS</div>
          )}
          <label className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-sm hover:bg-slate-50">
            <Upload className="h-4 w-4" aria-hidden="true" /> Unggah QRIS
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBusy(true);
                const r = await unggahGambarPublik(f, "qris");
                setBusy(false);
                if (r.error) setPesan(r.error);
                else if (r.url) { setUrl(r.url); setPesan("Gambar terunggah. Klik Simpan."); }
              }}
            />
          </label>
        </div>
        <div className="flex-1 space-y-3">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Nama penerima (tertera di QRIS)</span>
            <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={80} className="mt-1 w-full rounded-md border px-3 py-2" placeholder="RUANG KONSUL SOLO" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Jam konfirmasi admin</span>
            <input value={jam} onChange={(e) => setJam(e.target.value)} maxLength={60} className="mt-1 w-full rounded-md border px-3 py-2" />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const e = await kirim({ aksi: "pengaturan", qris_url: url, nama_penerima: nama, jam_konfirmasi: jam });
              setBusy(false);
              setPesan(e ?? "Tersimpan.");
              if (!e) router.refresh();
            }}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
          {pesan && <p className="text-sm text-slate-600">{pesan}</p>}
        </div>
      </div>
    </div>
  );
}

/** Tombol Konfirmasi / Tolak untuk satu pembayaran manual. */
export function AksiBayarManual({ paymentId, total }: { paymentId: string; total: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"konfirmasi" | "tolak" | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  const jalan = async (aksi: "konfirmasi" | "tolak") => {
    const tanya =
      aksi === "konfirmasi"
        ? `Uang ${total} sudah benar-benar masuk di aplikasi QRIS? Pesanan/saldo akan langsung aktif.`
        : "Tolak pembayaran ini? Gunakan bila uang tidak masuk.";
    if (!window.confirm(tanya)) return;
    setBusy(aksi);
    const e = await kirim({ aksi, payment_id: paymentId });
    setBusy(null);
    if (e) setGalat(e);
    else router.refresh();
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" disabled={!!busy} onClick={() => jalan("konfirmasi")}
          className="inline-flex items-center gap-1 rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          {busy === "konfirmasi" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Konfirmasi
        </button>
        <button type="button" disabled={!!busy} onClick={() => jalan("tolak")}
          className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-60">
          {busy === "tolak" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />} Tolak
        </button>
      </div>
      {galat && <span className="text-xs text-red-600">{galat}</span>}
    </div>
  );
}
