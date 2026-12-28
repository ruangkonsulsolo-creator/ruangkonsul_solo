import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";

export const metadata: Metadata = {
  title: { absolute: "Jasa Parafrase File & Proposal" },
  description:
    "Parafrase file skripsi, proposal, dan jurnal tanpa mengubah makna dan tanpa menghapus sitasi. Dikerjakan manual oleh tim, hasil file Word dikirim via WhatsApp maks. 1×24 jam.",
  alternates: { canonical: "/parafrase" },
  openGraph: { title: "Jasa Parafrase File & Proposal", description: "Parafrase file skripsi, proposal, dan jurnal tanpa mengubah makna dan tanpa menghapus sitasi. Dikerjakan manual oleh tim, hasil file Word dikirim via WhatsApp maks. 1×24 jam.", url: "/parafrase" },
};

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <HalamanCek label="Jasa Parafrase" judul="Parafrase manual tanpa mengubah makna" awalTab="parafrase">
      <p>Naskahmu diparafrase manual oleh tim kami; sitasi, angka dan istilah teknis tetap dipertahankan. Upload hingga 5 file Word, bayar QRIS, dan hasilnya dikirim ke WhatsApp-mu maks. 1×24 jam.</p>
    </HalamanCek>
  );
}
