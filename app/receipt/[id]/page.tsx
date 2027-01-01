import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getReceiptForViewer } from "@/lib/receipt/access";
import { formatDateTimeWIB } from "@/lib/receipt/data";
import { formatRupiah } from "@/lib/utils/format-currency";
import { formatWhatsApp } from "@/lib/validators/whatsapp";
import { BRAND } from "@/lib/brand";
import { PrintButton } from "@/components/payment/PrintButton";
import { KonfirmasiWhatsApp } from "@/components/payment/KonfirmasiWhatsApp";
import { KonfirmasiWaBooking } from "@/components/payment/KonfirmasiWaBooking";
import { ReceiptPendingSync } from "@/components/payment/ReceiptPendingSync";
import type { Metadata } from "next";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Receipt`, robots: { index: false } };

export default async function ReceiptPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ konfirmasi?: string }> }) {
  const params = await props.params;
  const sp = await props.searchParams;
  const res = await getReceiptForViewer(params.id);
  if (!res.ok) {
    if (res.status === 401) redirect(`/login?next=/receipt/${params.id}`);
    notFound();
  }
  const r = res.receipt;
  const paid = r.status === "paid" || r.status === "refunded";
  const itemTampil = r.items.filter((i) => i.id !== "ongkir");
  const perluKonfirmasi = r.status === "paid" && !!r.receiptNumber && r.purpose !== "saldo" && !res.viewerStaff;

  const info: [string, string, boolean?][] = [
    ["Nama Customer", r.customer.name],
    ["Email", r.customer.email ?? "-"],
    ["WhatsApp", formatWhatsApp(r.customer.whatsapp)],
    ["Jenis Transaksi", r.purposeLabel],
    ["No. Referensi", r.referenceLabel ?? "-", true],
    [`Order ID ${NAMA_GATEWAY}`, r.midtransOrderId, true],
    ["ID Transaksi", r.transactionId ?? "-", true],
    ["Metode Pembayaran", r.paymentType ?? "-"],
  ];

  return (
    <main className="min-h-screen bg-slate-100 px-3 py-6 sm:px-4 sm:py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          {res.viewerStaff ? (
            <Link href="/admin/pesanan-produk" className="text-sm font-semibold text-slate-600 hover:underline">← Panel admin</Link>
          ) : (
            <Link href="/dashboard/receipt" className="text-sm font-semibold text-slate-600 hover:underline">← Semua receipt</Link>
          )}
          <div className="flex gap-2">
            <PrintButton />
            {paid && (
              <a href={`/api/receipt/${r.paymentId}/pdf`} className="rounded-lg bg-[#8B0000] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90">
                Unduh Receipt (PDF)
              </a>
            )}
          </div>
        </div>

        {perluKonfirmasi && r.purpose === "booking" && r.booking ? (
          <KonfirmasiWaBooking
            bookingId={r.booking.id}
            nama={r.customer.name}
            tanggal={r.booking.tanggal}
            mulai={r.booking.mulai}
            selesai={r.booking.selesai}
            mentor={r.booking.mentor}
            kode={r.referenceLabel ?? r.receiptNumber!}
            sudahKonfirmasi={!!r.booking.konfirmasiWaAt}
            otomatis={sp.konfirmasi === "1"}
          />
        ) : perluKonfirmasi && (
          <KonfirmasiWhatsApp
            jenis={r.perluKirim ? "kirim" : "layanan"}
            nama={r.customer.name}
            produk={itemTampil.map((i) => i.name)}
            kode={r.receiptNumber!}
          />
        )}

        <article className="overflow-hidden rounded-2xl bg-white shadow-sm print:shadow-none print:rounded-none">
          <header className="flex items-start justify-between gap-3 bg-[#8B0000] px-4 py-5 text-white sm:px-6">
            <div>
              <p className="text-lg font-extrabold">{BRAND.name}</p>
              <p className="text-xs text-white/70">{BRAND.domain}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold tracking-wide">RECEIPT / KWITANSI</p>
              <p className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${paid ? "bg-white text-[#8B0000]" : "bg-amber-200 text-amber-900"}`}>
                {r.status === "paid" ? "LUNAS" : r.status === "refunded" ? "REFUND" : r.status.toUpperCase()}
              </p>
            </div>
          </header>

          <div className="space-y-6 p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-500">No. Receipt</p>
                <p className="font-mono text-xl font-bold text-slate-900">{r.receiptNumber ?? "— menunggu pembayaran —"}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">Tanggal Bayar</p>
                <p className="text-sm font-semibold text-slate-900">{formatDateTimeWIB(r.paidAt)}</p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-y border-slate-100 py-4 sm:grid-cols-2">
              {info.map(([k, v, mono]) => (
                <div key={k}>
                  <dt className="text-[11px] text-slate-500">{k}</dt>
                  <dd className={`text-sm font-semibold text-slate-900 break-all ${mono ? "font-mono text-xs" : ""}`}>{v}</dd>
                </div>
              ))}
            </dl>

            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2">Item</th>
                  <th className="hidden py-2 text-right sm:table-cell">Qty</th>
                  <th className="hidden py-2 text-right sm:table-cell">Harga</th>
                  <th className="py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((it, i) => (
                  <tr key={`${it.id}-${i}`} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3">
                      {it.name}
                      <span className="block text-xs text-slate-500 sm:hidden">{it.quantity} × {formatRupiah(it.price)}</span>
                    </td>
                    <td className="hidden py-2.5 text-right sm:table-cell">{it.quantity}</td>
                    <td className="hidden py-2.5 text-right sm:table-cell">{formatRupiah(it.price)}</td>
                    <td className="whitespace-nowrap py-2.5 text-right font-medium">{formatRupiah(it.price * it.quantity)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="hidden pt-4 text-right text-xs font-bold uppercase tracking-wide text-slate-500 sm:table-cell">Total Dibayar</td>
                  <td className="pt-4 text-left text-xs font-bold uppercase tracking-wide text-slate-500 sm:hidden">Total Dibayar</td>
                  <td className="whitespace-nowrap pt-4 text-right text-lg font-extrabold text-[#8B0000]">{formatRupiah(r.amountIdr)}</td>
                </tr>
              </tfoot>
            </table>

            {r.status === "pending" && <ReceiptPendingSync paymentId={r.paymentId} />}

            {r.receiptNumber && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                Verifikasi keaslian receipt:{" "}
                <Link href={`/verify/${r.receiptNumber}`} className="font-mono font-semibold text-[#8B0000] hover:underline">
                  {BRAND.domain}/verify/{r.receiptNumber}
                </Link>
                <p className="mt-1">Pembayaran diproses oleh {NAMA_GATEWAY}. Simpan receipt ini sebagai bukti transaksi yang sah.</p>
              </div>
            )}
          </div>
        </article>
      </div>
    </main>
  );
}
