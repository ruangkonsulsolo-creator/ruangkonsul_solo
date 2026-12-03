import { createClient } from "@/lib/supabase/server";
import { formatRupiah } from "@/lib/utils/format-currency";
import { formatWhatsApp } from "@/lib/validators/whatsapp";
import { PaymentSyncButton } from "@/components/admin/PaymentSyncButton";
import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Pembayaran | Admin ${BRAND.name}` };

const STATUS: Record<string, { label: string; cls: string }> = {
  pending:   { label: "Menunggu",    cls: "bg-amber-50 text-amber-800 border-amber-200" },
  paid:      { label: "Lunas",       cls: "bg-green-50 text-green-800 border-green-200" },
  failed:    { label: "Gagal",       cls: "bg-red-50 text-red-700 border-red-200" },
  expired:   { label: "Kedaluwarsa", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  cancelled: { label: "Dibatalkan",  cls: "bg-slate-100 text-slate-600 border-slate-200" },
  refunded:  { label: "Refund",      cls: "bg-blue-50 text-blue-800 border-blue-200" },
};

const JENIS: Record<string, string> = {
  order: "Cek Naskah",
  produk: "Produk Katalog",
  booking: "Sesi Bimbingan",
  saldo: "Isi Saldo",
};

/** Ke mana admin diarahkan untuk mengurus pesanan di balik pembayaran. */
const HALAMAN_JENIS: Record<string, string> = {
  order: "/admin/pesanan",
  produk: "/admin/pesanan-produk",
  booking: "/admin/sesi",
};

const METODE: Record<string, string> = {
  qris: "QRIS",
  gopay: "GoPay",
  shopeepay: "ShopeePay",
  bank_transfer: "Transfer VA",
  echannel: "Mandiri Bill",
  permata_va: "Permata VA",
  credit_card: "Kartu Kredit",
  cstore: "Gerai Retail",
  akulaku: "Akulaku",
  kredivo: "Kredivo",
};

const UKURAN_HALAMAN = 30;

type Baris = {
  id: string;
  receipt_number: string | null;
  midtrans_order_id: string;
  purpose: string;
  amount_idr: number;
  status: string;
  payment_type: string | null;
  raw_notification: { va_numbers?: { bank?: string }[]; issuer?: string; store?: string } | null;
  customer_snapshot: { name?: string | null; whatsapp?: string | null; email?: string | null } | null;
  paid_at: string | null;
  created_at: string;
};

/** "Transfer VA BCA", "QRIS (gopay)", dst. */
function labelMetode(p: Baris): string {
  if (!p.payment_type) return "—";
  const dasar = METODE[p.payment_type] ?? p.payment_type.replace(/_/g, " ");
  const bank = p.raw_notification?.va_numbers?.[0]?.bank;
  if (bank) return `${dasar} ${bank.toUpperCase()}`;
  if (p.payment_type === "qris" && p.raw_notification?.issuer) return `${dasar} (${p.raw_notification.issuer})`;
  if (p.raw_notification?.store) return `${dasar} ${p.raw_notification.store}`;
  return dasar;
}

/** Tengah malam WIB hari ini, dalam ISO (UTC). */
function awalHariIniWib(): string {
  const tgl = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  return new Date(`${tgl}T00:00:00+07:00`).toISOString();
}

const waktu = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
});

export default async function AdminPembayaranPage({
  searchParams,
}: {
  searchParams: { status?: string; jenis?: string; q?: string; hal?: string };
}) {
  // Akses admin/superadmin sudah dijaga app/admin/layout.tsx + RLS payments_select_staff.
  const supabase = createClient();
  const status = STATUS[searchParams.status ?? ""] ? searchParams.status! : "";
  const jenis = JENIS[searchParams.jenis ?? ""] ? searchParams.jenis! : "";
  // Cari berdasarkan Order ID Midtrans / nomor receipt. Hanya huruf, angka, dan "-"
  // supaya tidak bisa menyisipkan sintaks filter PostgREST.
  const cari = (searchParams.q ?? "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40);
  const hal = Math.max(1, parseInt(searchParams.hal ?? "1", 10) || 1);

  let q = supabase
    .from("payments")
    .select(
      "id, receipt_number, midtrans_order_id, purpose, amount_idr, status, payment_type, raw_notification, customer_snapshot, paid_at, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range((hal - 1) * UKURAN_HALAMAN, hal * UKURAN_HALAMAN - 1);
  if (status) q = q.eq("status", status);
  if (jenis) q = q.eq("purpose", jenis);
  if (cari) q = q.or(`midtrans_order_id.ilike.%${cari}%,receipt_number.ilike.%${cari}%`);

  const awal = awalHariIniWib();
  const [{ data, count, error }, { data: lunasHariIni }, { count: jumlahPending }] = await Promise.all([
    q,
    supabase.from("payments").select("amount_idr").eq("status", "paid").gte("paid_at", awal),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const baris = (data ?? []) as Baris[];
  const omzetHariIni = (lunasHariIni ?? []).reduce((s, p) => s + (p.amount_idr ?? 0), 0);
  const totalHal = Math.max(1, Math.ceil((count ?? 0) / UKURAN_HALAMAN));

  const tautan = (ubah: Record<string, string | undefined>) => {
    const isi = { status, jenis, q: cari, ...ubah };
    const qs = new URLSearchParams(Object.entries(isi).filter(([, v]) => v) as [string, string][]).toString();
    return qs ? `?${qs}` : "?";
  };
  const chip = (aktif: boolean) =>
    `rounded-full border px-3 py-1 ${aktif ? "bg-slate-900 text-white border-slate-900" : "bg-white hover:bg-slate-50"}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Pembayaran Midtrans</h2>
          <p className="text-sm text-slate-500">
            Semua transaksi: cek naskah, produk katalog, sesi bimbingan, dan isi saldo. Tombol <b>Cek</b> menarik
            status terbaru dari Midtrans bila notifikasi webhook terlewat.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">Lunas hari ini</p>
            <p className="text-lg font-extrabold text-brand">{formatRupiah(omzetHariIni)}</p>
          </div>
          <a href={tautan({ status: "pending", hal: undefined })} className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 hover:bg-slate-50">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">Menunggu bayar</p>
            <p className="text-lg font-extrabold text-amber-700">{jumlahPending ?? 0}</p>
          </a>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-center gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        {jenis && <input type="hidden" name="jenis" value={jenis} />}
        <input
          name="q"
          defaultValue={cari}
          placeholder="Cari Order ID / No. Receipt"
          className="w-64 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
        />
        <button className="rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold hover:bg-slate-50">Cari</button>
        {cari && <a href={tautan({ q: undefined, hal: undefined })} className="text-xs text-slate-500 hover:underline">hapus pencarian</a>}
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        <a href={tautan({ status: undefined, hal: undefined })} className={chip(!status)}>Semua status</a>
        {Object.entries(STATUS).map(([k, v]) => (
          <a key={k} href={tautan({ status: k, hal: undefined })} className={chip(status === k)}>{v.label}</a>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <a href={tautan({ jenis: undefined, hal: undefined })} className={chip(!jenis)}>Semua jenis</a>
        {Object.entries(JENIS).map(([k, v]) => (
          <a key={k} href={tautan({ jenis: k, hal: undefined })} className={chip(jenis === k)}>{v}</a>
        ))}
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Gagal memuat pembayaran: {error.message}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Order ID / Receipt</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3 text-right">Jumlah</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Waktu (WIB)</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {baris.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">Tidak ada transaksi.</td>
                </tr>
              )}
              {baris.map((p) => {
                const st = STATUS[p.status] ?? { label: p.status, cls: "" };
                const c = p.customer_snapshot ?? {};
                const halaman = HALAMAN_JENIS[p.purpose];
                return (
                  <tr key={p.id} className="align-top hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">
                      {p.midtrans_order_id}
                      {p.receipt_number && <div className="text-[11px] font-semibold text-brand">{p.receipt_number}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">{c.name || "—"}</p>
                      {c.whatsapp && (
                        <a className="text-green-700 hover:underline" href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noopener noreferrer">
                          {formatWhatsApp(c.whatsapp)}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {halaman ? <a href={halaman} className="hover:underline">{JENIS[p.purpose]}</a> : JENIS[p.purpose] ?? p.purpose}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{formatRupiah(p.amount_idr)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{labelMetode(p)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.label}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <div>Dibuat {waktu.format(new Date(p.created_at))}</div>
                      {p.paid_at && <div className="text-green-700">Lunas {waktu.format(new Date(p.paid_at))}</div>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {p.status === "pending" && <PaymentSyncButton paymentId={p.id} />}
                      {p.receipt_number && (
                        <a href={`/receipt/${p.id}`} className="ml-2 text-xs font-semibold text-brand hover:underline">Receipt</a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {totalHal > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3 text-xs">
            <span className="text-slate-500">Halaman {hal} dari {totalHal} · {count} transaksi</span>
            <div className="flex gap-2">
              {hal > 1 && <a href={tautan({ hal: String(hal - 1) })} className="rounded-md border px-3 py-1 hover:bg-slate-50">← Sebelumnya</a>}
              {hal < totalHal && <a href={tautan({ hal: String(hal + 1) })} className="rounded-md border px-3 py-1 hover:bg-slate-50">Berikutnya →</a>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
