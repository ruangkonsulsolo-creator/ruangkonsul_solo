"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2, Star, Wallet } from "lucide-react";
import { hitungBonus } from "@/lib/saldo/bonus";
import { formatRupiah } from "@/lib/utils/format-currency";
import { useSnapCheckout } from "@/lib/payment/use-snap";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";

type Paket = { id: string; nama: string; harga_idr: number; saldo_idr: number; is_populer: boolean };

/** Kartu paket isi saldo → bayar QRIS → saldo bertambah setelah lunas. */
export function BeliSaldo({
  paket,
  bonusAktif = false,
  kembaliKe = "/isi-saldo",
}: {
  paket: Paket[];
  /** Pengguna masih berhak bonus 20% isi saldo pertama. */
  bonusAktif?: boolean;
  /** Halaman tujuan setelah login. */
  kembaliKe?: "/isi-saldo" | "/dashboard/isi-saldo";
}) {
  const router = useRouter();
  const { pay, busy, reset } = useSnapCheckout();
  const [bolehBatal, setBolehBatal] = useState(false);
  const [aktif, setAktif] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [nominal, setNominal] = useState("");
  // Bila pembayaran terlihat macet (popup sudah ditutup tapi tombol masih
  // memuat), tampilkan tombol Batalkan setelah beberapa detik.
  useEffect(() => {
    if (aktif === null) { setBolehBatal(false); return; }
    const t = setTimeout(() => setBolehBatal(true), 6000);
    return () => clearTimeout(t);
  }, [aktif]);

  function batalkan() {
    reset();
    setAktif(null);
    setInfo("Pembayaran dibatalkan. Klik paketnya lagi bila ingin melanjutkan — QRIS yang sama masih bisa dipakai.");
  }

  const angkaNominal = Number(nominal.replace(/\D/g, "")) || 0;
  const nominalValid = angkaNominal >= 10_000 && angkaNominal <= 5_000_000;

  async function beli(p: Paket | { id: "nominal"; harga_idr: number; saldo_idr: number }) {
    setAktif(p.id);
    setGalat(null);
    setInfo(null);
    try {
      const res = await fetch("/api/payment/saldo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p.id === "nominal" ? { nominal: p.harga_idr, kembali: kembaliKe } : { paket_id: p.id }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) {
        // Top up wajib akun terdaftar → halaman daftar (ada tautan "Masuk" bila sudah punya akun).
        router.push(`/daftar?next=${encodeURIComponent(kembaliKe)}`);
        return;
      }
      if (j.data?.sudah_lunas) {
        setInfo("Pembayaran sebelumnya ternyata sudah lunas — saldomu sudah ditambahkan.");
        router.refresh();
        return;
      }
      if (!res.ok || !j.data?.snap_token) {
        setGalat(j.error ?? "Gagal memulai pembayaran.");
        return;
      }
      const { outcome, status } = await pay(j.data.snap_token, j.data.payment_id);
      if (status === "paid") {
        try { window.sessionStorage.setItem("rk_sudah_topup", "1"); } catch { /* abaikan */ }
        const b = bonusAktif ? hitungBonus(p.harga_idr) : 0;
        setInfo(`Pembayaran diterima — saldo bertambah ${formatRupiah(p.saldo_idr)}${b > 0 ? ` + bonus ${formatRupiah(b)}` : ""}.`);
        router.refresh();
      } else if (outcome === "closed") {
        setInfo("Pembayaran belum selesai. Klik paketnya lagi untuk melanjutkan.");
      } else {
        setInfo("Menunggu konfirmasi pembayaran… saldo akan bertambah otomatis.");
        setTimeout(() => router.refresh(), 4000);
      }
    } catch {
      setGalat("Koneksi gagal. Coba lagi.");
    } finally {
      setAktif(null);
    }
  }

  if (paket.length === 0) {
    return <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">Paket isi saldo belum tersedia.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {paket.map((p) => {
          const bonus = p.saldo_idr - p.harga_idr;
          return (
            <button
              key={p.id}
              type="button"
              disabled={busy || aktif !== null}
              onClick={() => beli(p)}
              className={`relative flex flex-col items-start gap-1 rounded-2xl border bg-white p-5 text-left transition-colors hover:border-brand hover:bg-brand-50 disabled:opacity-60 ${
                p.is_populer ? "border-brand ring-1 ring-brand" : "border-slate-200"
              }`}
            >
              {p.is_populer && (
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                  <Star className="h-3 w-3" aria-hidden="true" /> Populer
                </span>
              )}
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{p.nama}</span>
              <span className="text-2xl font-extrabold text-slate-900">{formatRupiah(p.saldo_idr)}</span>
              <span className="text-xs text-slate-500">saldo cek naskah</span>
              {bonus > 0 && <span className="text-xs font-bold text-green-700">Bonus paket {formatRupiah(bonus)}</span>}
              {bonusAktif && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  <Gift className="h-3 w-3" aria-hidden="true" /> +{formatRupiah(hitungBonus(p.harga_idr))} bonus isi pertama
                </span>
              )}
              <span className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-bold text-white">
                {aktif === p.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wallet className="h-4 w-4" aria-hidden="true" />}
                Bayar {formatRupiah(p.harga_idr)}
              </span>
            </button>
          );
        })}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm font-bold text-slate-900">Isi nominal bebas</p>
        <p className="text-xs text-slate-500">Minimal Rp10.000, maksimal Rp5.000.000.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Nominal isi saldo</span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">Rp</span>
            <input
              inputMode="numeric"
              value={nominal ? Number(nominal).toLocaleString("id-ID") : ""}
              onChange={(e) => setNominal(e.target.value.replace(/\D/g, "").slice(0, 7))}
              placeholder="50.000"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm font-semibold text-slate-900 outline-none focus:border-brand"
            />
          </label>
          <button
            type="button"
            disabled={!nominalValid || busy || aktif !== null}
            onClick={() => beli({ id: "nominal", harga_idr: angkaNominal, saldo_idr: angkaNominal })}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {aktif === "nominal" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wallet className="h-4 w-4" aria-hidden="true" />}
            Bayar {angkaNominal > 0 ? formatRupiah(angkaNominal) : ""}
          </button>
        </div>
        {bonusAktif && nominalValid && (
          <p className="mt-2 text-xs font-bold text-amber-800">Dapat bonus isi pertama {formatRupiah(hitungBonus(angkaNominal))} → total saldo {formatRupiah(angkaNominal + hitungBonus(angkaNominal))}</p>
        )}
      </div>
      {bolehBatal && aktif !== null && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          Sudah menutup jendela pembayaran?
          <button type="button" onClick={batalkan} className="font-bold text-brand underline">Batalkan</button>
        </p>
      )}
      {galat && <p role="alert" className="text-sm text-red-600">{galat}</p>}
      {info && <p className="text-sm text-slate-700">{info}</p>}
      <p className="text-xs text-slate-500">Pembayaran QRIS (semua m-banking &amp; e-wallet) diproses aman oleh {NAMA_GATEWAY}. Saldo tidak dapat diuangkan kembali.</p>
    </div>
  );
}
