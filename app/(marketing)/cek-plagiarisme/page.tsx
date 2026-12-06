import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";
import type { Tab } from "@/components/periksa/KotakPeriksa";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: "Cek Turnitin & AI ZeroGPT mulai 5 Ribuan, No Repository" },
  description:
    "Cek plagiasi Turnitin & DrillBit dan deteksi AI ZeroGPT untuk skripsi, tesis, dan jurnal mulai Rp5.000, No Repository (naskah tidak disimpan di database Turnitin). Bayar QRIS tanpa daftar akun, laporan PDF bisa diunduh lagi kapan saja.",
  alternates: { canonical: "/cek-plagiarisme" },
  openGraph: { title: "Cek Turnitin & AI ZeroGPT mulai 5 Ribuan, No Repository", description: "Cek plagiasi Turnitin & DrillBit dan deteksi AI ZeroGPT untuk skripsi, tesis, dan jurnal mulai Rp5.000, No Repository (naskah tidak disimpan di database Turnitin). Bayar QRIS tanpa daftar akun, laporan PDF bisa diunduh lagi kapan saja.", url: "/cek-plagiarisme" },
};

// Dinamis: ?tab=riwayat membuka sub tab Riwayat Pesanan; ?tab=ai dst membuka tab layanan.
export const dynamic = "force-dynamic";

const TAB_SAH: Tab[] = ["plagiasi", "ai", "drillbit", "parafrase"];

export default async function CekPlagiarismePage(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const t = searchParams.tab as Tab | undefined;
  return <HalamanCek awalRiwayat={searchParams.tab === "riwayat"} awalTab={t && TAB_SAH.includes(t) ? t : undefined} />;
}
