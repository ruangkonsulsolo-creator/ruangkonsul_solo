import Link from "next/link";
import type { Metadata } from "next";
import { Gift, ShieldCheck, Wallet, Zap } from "lucide-react";
import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { BeliSaldo } from "@/components/saldo/BeliSaldo";
import { BannerBonusSaldo } from "@/components/saldo/BannerBonusSaldo";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { statusBonus } from "@/lib/saldo/bonus-server";
import { ambilTarifPeriksa } from "@/lib/periksa/tarif";
import { formatRupiah } from "@/lib/utils/format-currency";
import { BONUS_PERSEN } from "@/lib/saldo/bonus";
import { BRAND } from "@/lib/brand";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: `Isi Saldo Cek Naskah — Bonus ${BONUS_PERSEN}% Isi Pertama | ${BRAND.name}` },
  description: `Isi saldo untuk Cek AI ZeroGPT dan Jasa Parafrase. Akun baru dapat bonus ${BONUS_PERSEN}% di isi saldo pertama. Bayar QRIS, saldo masuk otomatis.`,
  alternates: { canonical: "/isi-saldo" },
};

export default async function HalamanIsiSaldo() {
  const supabase = createClient({ tamu: true });
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const [{ data: paket }, { data: profil }, status, { tarif }] = await Promise.all([
    admin.from("paket_saldo").select("id, nama, harga_idr, saldo_idr, is_populer").eq("is_active", true).order("urutan"),
    user ? admin.from("profiles").select("credit_balance").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    statusBonus(user ? { id: user.id, is_anonymous: user.is_anonymous } : null),
    ambilTarifPeriksa(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <NavbarUtama />
      <main className="mx-auto max-w-4xl px-4 pb-16 pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand">Saldo akun</p>
            <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Isi Saldo Cek Naskah</h1>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              Dipakai untuk Cek AI ({formatRupiah(tarif.ai)}) dan Jasa Parafrase ({formatRupiah(tarif.parafrase)}) per 1.000 kata.
              Saldo masuk otomatis setelah pembayaran QRIS lunas.
            </p>
          </div>
          {user && !user.is_anonymous && (
            <div className="rounded-2xl border border-brand-200 bg-white px-5 py-3 text-right">
              <p className="flex items-center justify-end gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Saldo sekarang
              </p>
              <p className="text-2xl font-extrabold text-slate-900">{formatRupiah(profil?.credit_balance ?? 0)}</p>
            </div>
          )}
        </div>

        <div className="mt-6">
          <BannerBonusSaldo status={status} kembaliKe="/isi-saldo" />
        </div>

        <div className="mt-6">
          <BeliSaldo paket={paket ?? []} bonusAktif={status === "layak"} kembaliKe="/isi-saldo" />
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          {[
            { ikon: Zap, j: "Masuk otomatis", d: "Saldo bertambah begitu QRIS terbayar, tanpa konfirmasi manual." },
            { ikon: ShieldCheck, j: "Pembayaran aman", d: `Diproses ${NAMA_GATEWAY}. Semua m-banking & e-wallet bisa.` },
            { ikon: Gift, j: `Bonus ${BONUS_PERSEN}% isi pertama`, d: "Sekali per akun terdaftar, langsung masuk bersama saldo." },
          ].map(({ ikon: Ikon, j, d }) => (
            <div key={j} className="rounded-2xl border border-slate-200 bg-white p-4">
              <Ikon className="h-5 w-5 text-brand" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-slate-900">{j}</p>
              <p className="mt-0.5 text-xs text-slate-600">{d}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-slate-600">
          {user && !user.is_anonymous ? (
            <Link href="/dashboard/isi-saldo" className="font-semibold text-brand hover:underline">Lihat riwayat saldo →</Link>
          ) : (
            <>Sudah punya akun? <Link href="/login?next=/isi-saldo" className="font-semibold text-brand hover:underline">Masuk</Link></>
          )}
          {" · "}
          <Link href="/cek-plagiarisme" className="font-semibold text-brand hover:underline">Mulai cek naskah</Link>
        </p>
      </main>
    </div>
  );
}
