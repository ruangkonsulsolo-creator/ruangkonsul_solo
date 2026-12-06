import Link from "next/link";
import { Gift, CheckCircle2 } from "lucide-react";
import { BONUS_MAKS, BONUS_PERSEN } from "@/lib/saldo/bonus";
import { formatRupiah } from "@/lib/utils/format-currency";
import type { StatusBonus } from "@/lib/saldo/bonus-server";

/** Info bonus isi saldo pertama, disesuaikan dengan status pengguna. */
export function BannerBonusSaldo({ status, kembaliKe }: { status: StatusBonus; kembaliKe: string }) {
  if (status === "sudah") {
    return (
      <p className="flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
        <CheckCircle2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
        Bonus {BONUS_PERSEN}% isi saldo pertama sudah kamu terima. Terima kasih!
      </p>
    );
  }
  void kembaliKe;
  const daftar = "/daftar";
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-400 text-white">
          <Gift className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-extrabold text-slate-900">
            Bonus {BONUS_PERSEN}% untuk isi saldo pertama
          </p>
          <p className="text-sm text-slate-700">
            {status === "layak"
              ? `Akunmu berhak! Isi saldo sekarang dan dapat tambahan ${BONUS_PERSEN}% (maks. ${formatRupiah(BONUS_MAKS)}), otomatis masuk setelah bayar.`
              : `Khusus akun terdaftar, sekali per akun (maks. ${formatRupiah(BONUS_MAKS)}). Daftar gratis dulu, lalu isi saldo.`}
          </p>
        </div>
      </div>
      {status !== "layak" && (
        <Link href={daftar} className="inline-flex flex-shrink-0 items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white">
          Daftar gratis
        </Link>
      )}
    </div>
  );
}
