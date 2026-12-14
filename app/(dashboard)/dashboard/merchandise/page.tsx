import Link from "next/link";
import { Receipt, ShieldCheck, Truck } from "lucide-react";
import { IsiEtalase } from "@/components/katalog/IsiEtalase";
import { ambilEtalase } from "@/lib/katalog/baca";
import { ETALASE } from "@/lib/katalog/tipe";
import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";

export const metadata: Metadata = { title: `Merchandise` };

/**
 * Merchandise di dashboard customer.
 *
 * Dulu halaman ini berisi daftar produk contoh yang ditulis di kode (tidak bisa
 * dibeli). Sekarang isinya etalase "merchandise" yang sama dengan /merchandise:
 * produk, harga, dan stok dikelola admin di Katalog Produk, dan setiap produk
 * dibayar langsung via Midtrans (alamat, ongkir, reservasi stok, receipt,
 * lalu "Konfirmasi via WhatsApp").
 */
export default async function MerchandisePage() {
  const { etalase, kategori, produk } = await ambilEtalase(ETALASE.merchandise);

  return (
    <div className="max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Merchandise {BRAND.shortName}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {etalase?.deskripsi?.split("\n")[0] || "Pilih produk, bayar langsung, dan pantau pengirimannya di sini."}
          </p>
        </div>
        <Link
          href="/dashboard/pesanan-produk"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:border-brand hover:text-brand"
        >
          <Receipt className="h-4 w-4" aria-hidden="true" />
          Pesanan saya
        </Link>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          Bayar aman via {NAMA_GATEWAY} (QRIS, VA, e-wallet)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Truck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          Nomor resi dikirim lewat WhatsApp
        </span>
      </div>

      {etalase ? (
        <div className="-mx-4 [&>div:first-child]:py-4">
          <IsiEtalase etalase={etalase} kategori={kategori} produk={produk} tanpaKepala tanpaPenutup />
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
          <p className="font-semibold text-slate-900">Katalog merchandise sedang disiapkan</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            Admin bisa menambah produk lewat Admin → Katalog Produk, etalase &quot;merchandise&quot;.
          </p>
        </div>
      )}
    </div>
  );
}
