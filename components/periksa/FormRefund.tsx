"use client";

import { useState } from "react";
import { CheckCircle2, Landmark, Loader2, User, X } from "lucide-react";
import { formatRupiah } from "@/lib/utils/format-currency";

const BANK = [
  "BCA", "BRI", "BNI", "Mandiri", "BSI", "CIMB Niaga", "Permata", "BTN", "Danamon", "Bank Jago", "SeaBank",
  "GoPay", "OVO", "DANA", "ShopeePay", "LinkAja",
];

export function IkonWhatsApp({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="#25D366" className={className} aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

const kelasInput =
  "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

/**
 * Form pencairan biaya pemeriksaan yang gagal ke rekening / e-wallet.
 * Dipakai di panel galat Cek AI/Parafrase dan di Riwayat Pesanan.
 */
export function FormRefund({
  pemeriksaanId,
  jumlah,
  waAwal = "",
  onSelesai,
  onTutup,
}: {
  pemeriksaanId: string;
  jumlah: number;
  waAwal?: string;
  onSelesai?: () => void;
  onTutup?: () => void;
}) {
  const [nama, setNama] = useState("");
  const [wa, setWa] = useState(waAwal);
  const [bank, setBank] = useState("");
  const [rekening, setRekening] = useState("");
  const [atasNama, setAtasNama] = useState("");
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [beres, setBeres] = useState(false);

  async function ajukan(e: React.FormEvent) {
    e.preventDefault();
    setKirim(true);
    setGalat(null);
    try {
      const res = await fetch("/api/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pemeriksaan_id: pemeriksaanId,
          nama_customer: nama,
          no_whatsapp: wa,
          bank,
          no_rekening: rekening,
          atas_nama: atasNama,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Gagal mengajukan refund.");
      setBeres(true);
      onSelesai?.();
    } catch (err) {
      setGalat(err instanceof Error ? err.message : "Gagal mengajukan refund.");
    } finally {
      setKirim(false);
    }
  }

  if (beres) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="flex items-center gap-2 font-bold">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Permintaan refund {formatRupiah(jumlah)} terkirim
        </p>
        <p className="mt-1">
          Dana ditransfer ke {bank} a.n. {atasNama} maks. 1×24 jam hari kerja. Kabar kami kirim ke WhatsApp {wa}.
          Statusnya bisa dilihat di Riwayat Pesanan.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={ajukan} className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-extrabold text-slate-900">Refund {formatRupiah(jumlah)} ke rekening / e-wallet</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Saldo sebesar ini dipindah ke permintaan refund, lalu ditransfer admin maks. 1×24 jam hari kerja.
          </p>
        </div>
        {onTutup && (
          <button type="button" onClick={onTutup} aria-label="Tutup form refund" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold text-slate-700">
          Nama customer
          <span className="relative mt-1 block">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input required value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama lengkap" maxLength={100} className={kelasInput} />
          </span>
        </label>
        <label className="block text-xs font-bold text-slate-700">
          No. WhatsApp
          <span className="relative mt-1 block">
            <IkonWhatsApp className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
            <input required inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} placeholder="0812xxxxxxxx" maxLength={20} className={kelasInput} />
          </span>
        </label>
        <label className="block text-xs font-bold text-slate-700">
          Bank / e-wallet
          <span className="relative mt-1 block">
            <Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input required list="daftar-bank-refund" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="BCA, BRI, DANA…" maxLength={50} className={kelasInput} />
            <datalist id="daftar-bank-refund">
              {BANK.map((b) => <option key={b} value={b} />)}
            </datalist>
          </span>
        </label>
        <label className="block text-xs font-bold text-slate-700">
          Nomor rekening / e-wallet
          <span className="relative mt-1 block">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400" aria-hidden="true">#</span>
            <input required inputMode="numeric" value={rekening} onChange={(e) => setRekening(e.target.value)} placeholder="1234567890" maxLength={24} className={kelasInput} />
          </span>
        </label>
        <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
          Atas nama rekening
          <span className="relative mt-1 block">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input required value={atasNama} onChange={(e) => setAtasNama(e.target.value)} placeholder="Sesuai buku tabungan / aplikasi" maxLength={100} className={kelasInput} />
          </span>
        </label>
      </div>

      {galat && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{galat}</p>}

      <button type="submit" disabled={kirim}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-light disabled:opacity-60">
        {kirim && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Ajukan refund {formatRupiah(jumlah)}
      </button>
      <p className="mt-2 text-center text-[11px] text-slate-500">
        Pastikan nomor dan nama pemilik rekening benar. Transfer ke rekening yang salah tidak bisa kami tarik kembali.
      </p>
    </form>
  );
}
