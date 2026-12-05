"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, X } from "lucide-react";

/** Salin nomor rekening dengan satu klik (untuk transfer manual). */
export function SalinTeks({ teks }: { teks: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => { void navigator.clipboard?.writeText(teks); setOk(true); setTimeout(() => setOk(false), 1500); }}
      className="ml-1 inline-flex items-center rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      title="Salin"
      aria-label="Salin nomor rekening"
    >
      {ok ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

/** Admin: tandai refund sudah ditransfer, atau tolak (saldo customer dikembalikan). */
export function AksiRefund({ id }: { id: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<null | "selesai" | "ditolak">(null);
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function kirim(status: "selesai" | "ditolak") {
    setBusy(true);
    setGalat(null);
    const res = await fetch("/api/admin/refund", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, catatan }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setGalat(json.error ?? "Gagal menyimpan."); return; }
    router.refresh();
  }

  if (!mode) {
    return (
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => setMode("selesai")}
          className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-green-700">
          <Check className="h-3 w-3" /> Sudah ditransfer
        </button>
        <button type="button" onClick={() => setMode("ditolak")}
          className="inline-flex items-center gap-1 rounded-md border bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">
          <X className="h-3 w-3" /> Tolak
        </button>
      </div>
    );
  }

  return (
    <div className="ml-auto w-64 space-y-1.5 text-left">
      <input
        value={catatan}
        onChange={(e) => setCatatan(e.target.value)}
        maxLength={300}
        placeholder={mode === "selesai" ? "Catatan (opsional), mis. ref. transfer" : "Alasan penolakan (wajib)"}
        className="w-full rounded-md border px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand"
      />
      {galat && <p className="text-[11px] text-red-700">{galat}</p>}
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => setMode(null)} className="rounded-md border px-2 py-1 text-xs">Batal</button>
        <button type="button" disabled={busy} onClick={() => void kirim(mode)}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold text-white disabled:opacity-60 ${mode === "selesai" ? "bg-green-600" : "bg-red-600"}`}>
          {busy && <Loader2 className="h-3 w-3 animate-spin" />}
          {mode === "selesai" ? "Konfirmasi transfer" : "Tolak & kembalikan saldo"}
        </button>
      </div>
    </div>
  );
}
