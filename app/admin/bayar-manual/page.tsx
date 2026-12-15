import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatRupiah } from "@/lib/utils/format-currency";
import { formatWhatsApp } from "@/lib/validators/whatsapp";
import { ambilPengaturanBayar, pakaiManual } from "@/lib/payment/manual";
import { FormQris, AksiBayarManual } from "@/components/admin/KelolaBayarManual";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bayar Manual · Admin" };

const JENIS: Record<string, string> = { order: "Cek Naskah", produk: "Produk", booking: "Sesi Bimbingan", saldo: "Isi Saldo" };
const waktu = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

type Baris = {
  id: string; midtrans_order_id: string; purpose: string; amount_idr: number; kode_unik: number;
  created_at: string; klaim_bayar_at: string | null;
  customer_snapshot: { name?: string | null; whatsapp?: string | null; email?: string | null } | null;
};

// Akses dijaga app/admin/layout.tsx (khusus staf).
export default async function BayarManualPage() {
  const admin = createAdminClient();
  const sejak = new Date(Date.now() - 48 * 3600_000).toISOString();
  const [set, { data }] = await Promise.all([
    ambilPengaturanBayar(),
    admin
      .from("payments")
      .select("id, midtrans_order_id, purpose, amount_idr, kode_unik, created_at, klaim_bayar_at, customer_snapshot")
      .eq("status", "pending")
      .not("kode_unik", "is", null)
      .gte("created_at", sejak)
      .order("klaim_bayar_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const baris = (data ?? []) as Baris[];
  const diklaim = baris.filter((b) => b.klaim_bayar_at);
  const belum = baris.filter((b) => !b.klaim_bayar_at);

  const Tabel = ({ isi, kosong }: { isi: Baris[]; kosong: string }) => (
    <div className="overflow-x-auto rounded-2xl border bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr><th className="px-4 py-3">Total masuk</th><th className="px-4 py-3">Untuk</th><th className="px-4 py-3">Pembeli</th><th className="px-4 py-3">Waktu</th><th className="px-4 py-3 text-right">Aksi</th></tr>
        </thead>
        <tbody>
          {isi.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">{kosong}</td></tr>}
          {isi.map((b) => {
            const total = b.amount_idr + b.kode_unik;
            return (
              <tr key={b.id} className="border-t align-top">
                <td className="px-4 py-3">
                  <div className="text-base font-bold text-slate-900">{formatRupiah(total)}</div>
                  <div className="text-xs text-slate-500">{formatRupiah(b.amount_idr)} + kode {b.kode_unik}</div>
                </td>
                <td className="px-4 py-3">{JENIS[b.purpose] ?? b.purpose}<div className="font-mono text-[11px] text-slate-400">{b.midtrans_order_id}</div></td>
                <td className="px-4 py-3">
                  {b.customer_snapshot?.name ?? "—"}
                  {b.customer_snapshot?.whatsapp && <div className="text-xs text-slate-500">{formatWhatsApp(b.customer_snapshot.whatsapp)}</div>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  Dibuat {waktu.format(new Date(b.created_at))}
                  {b.klaim_bayar_at && <div className="font-semibold text-amber-700">Klaim bayar {waktu.format(new Date(b.klaim_bayar_at))}</div>}
                </td>
                <td className="px-4 py-3 text-right"><AksiBayarManual paymentId={b.id} total={formatRupiah(total)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Bayar Manual (QRIS)</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cocokkan <b>total masuk</b> (nominal + kode unik) dengan riwayat di aplikasi QRIS Anda, lalu klik Konfirmasi.
          {!pakaiManual && <span className="ml-1 font-semibold text-amber-700">Mode bayar manual sedang tidak aktif (PAYMENT_PROVIDER bukan &quot;manual&quot;).</span>}
        </p>
      </div>
      <FormQris qris_url={set.qris_url} nama_penerima={set.nama_penerima} jam_konfirmasi={set.jam_konfirmasi} />
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Menunggu konfirmasi ({diklaim.length})</h2>
        <Tabel isi={diklaim} kosong="Belum ada pembeli yang menandai sudah bayar." />
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Tagihan belum diklaim ({belum.length})</h2>
        <p className="text-xs text-slate-500">Pembeli belum menekan &quot;Saya sudah bayar&quot;. Tetap bisa dikonfirmasi bila uangnya sudah masuk. Kedaluwarsa otomatis 24 jam.</p>
        <Tabel isi={belum} kosong="Tidak ada." />
      </section>
    </div>
  );
}
