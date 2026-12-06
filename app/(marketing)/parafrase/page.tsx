import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";

export const metadata: Metadata = {
  title: { absolute: "Jasa Parafrase File & Proposal" },
  description:
    "Parafrase file skripsi, proposal, dan jurnal tanpa mengubah makna dan tanpa menghapus sitasi. Hasil 1–5 menit, unduh sebagai file Word.",
  alternates: { canonical: "/parafrase" },
  openGraph: { title: "Jasa Parafrase File & Proposal", description: "Parafrase file skripsi, proposal, dan jurnal tanpa mengubah makna dan tanpa menghapus sitasi. Hasil 1–5 menit, unduh sebagai file Word.", url: "/parafrase" },
};

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <HalamanCek label="Jasa Parafrase" judul="Parafrase tanpa mengubah makna" awalTab="parafrase">
      <p>Susun ulang kalimat dengan bahasa yang berbeda; sitasi, angka dan istilah teknis tetap dipertahankan. Hasilnya bisa disalin atau diunduh sebagai file Word.</p>
    </HalamanCek>
  );
}
