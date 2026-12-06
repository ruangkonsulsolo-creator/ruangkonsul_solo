import { createClient } from "@/lib/supabase/server";
import { hitungPengguna } from "@/lib/admin/saring-tamu";
import { awalHariWIB } from "@/lib/admin/omzet";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { ClipboardList, Users, TrendingUp, Clock } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { StatusStokLayanan } from "@/components/admin/StatusStokLayanan";
import { LAYANAN_24JAM } from "@/lib/periksa/stok";
import type { Metadata } from "next";
import { formatRupiah } from "@/lib/utils/format-currency";
export const metadata: Metadata = { title: `Admin Dashboard | ${BRAND.name}` };

function fmt(n: number) { return formatRupiah(n); }

const STATUS_BADGE: Record<string, { label: string; variant: "success"|"warning"|"info"|"destructive"|"secondary" }> = {
  menunggu_pembayaran: { label: "Menunggu", variant: "warning" },
  dibayar:    { label: "Dibayar",   variant: "info" },
  diproses:   { label: "Diproses",  variant: "info" },
  selesai:    { label: "Selesai",   variant: "success" },
  dibatalkan: { label: "Batal",     variant: "destructive" },
};

export default async function AdminDashboardPage() {
  const supabase = createClient();
  const awalHari = awalHariWIB().toISOString();
  const [{ count: totalOrders }, { count: pendingOrders }, { count: todayOrders }, totalUsers, revenueResult, recentOrders, layanan24] = await Promise.all([
    supabase.from("orders").select("*", { count: "exact", head: true }),
    supabase.from("orders").select("*", { count: "exact", head: true }).eq("status", "diproses"),
    supabase.from("orders").select("*", { count: "exact", head: true }).gte("created_at", awalHari),
    hitungPengguna(supabase),
    supabase.rpc("omzet_harian", { p_dari: awalHari }),
    supabase.from("orders").select("id, order_number, status, created_at, services(name), profiles:profiles!orders_user_id_fkey(full_name)").order("created_at", { ascending: false }).limit(8),
    supabase.from("services").select("*").in("slug", LAYANAN_24JAM.flatMap((l) => l.slugs)),
  ]);
  // Semua pembayaran lunas hari ini (WIB): cek naskah, bimbingan, produk, isi saldo.
  const todayRevenue = ((revenueResult.data ?? []) as { jumlah: number }[]).reduce((s, t) => s + Number(t.jumlah ?? 0), 0);
  const stats = [
    { label: "Pesanan Hari Ini", value: todayOrders ?? 0, icon: ClipboardList, color: "text-brand bg-brand-50" },
    { label: "Perlu Diproses",   value: pendingOrders ?? 0, icon: Clock, color: "text-amber-600 bg-amber-50" },
    { label: "Revenue Hari Ini", value: fmt(todayRevenue), icon: TrendingUp, color: "text-brand bg-brand-100" },
    { label: "Total Pengguna",   value: totalUsers ?? 0, icon: Users, color: "text-brand-dark bg-brand-50" },
  ];
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900">Dashboard Admin</h2>
      <StatusStokLayanan rows={layanan24.data ?? []} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardContent className="flex items-center gap-4 p-5">
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${s.color}`}><Icon className="h-5 w-5" /></div>
                <div><p className="text-2xl font-bold text-slate-900">{s.value}</p><p className="text-xs text-muted-foreground">{s.label}</p></div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base font-semibold">Pesanan Terbaru</CardTitle>
          <Link href="/admin/pesanan" className="text-xs text-brand hover:underline">Lihat semua →</Link>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead><tr className="border-b bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2.5">No. Pesanan</th><th className="px-4 py-2.5">User</th><th className="px-4 py-2.5">Layanan</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Waktu</th><th className="px-4 py-2.5">Aksi</th>
            </tr></thead>
            <tbody className="divide-y">
              {(recentOrders.data ?? []).map((order) => {
                const s = STATUS_BADGE[order.status] ?? { label: order.status, variant: "secondary" as const };
                const profile = order.profiles as any;
                const service = order.services as any;
                return (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{order.order_number}</td>
                    <td className="px-4 py-2.5 text-slate-600">{profile?.full_name ?? "-"}</td>
                    <td className="px-4 py-2.5">{service?.name ?? "-"}</td>
                    <td className="px-4 py-2.5"><Badge variant={s.variant}>{s.label}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="px-4 py-2.5"><Link href={`/admin/pesanan/${order.id}`} className="text-xs text-brand hover:underline">Detail</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
