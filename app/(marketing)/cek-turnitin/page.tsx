import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";

export const metadata: Metadata = {
  title: "Cek Turnitin Plagiasi Skripsi & Tesis",
  description: "Jasa cek plagiasi Turnitin untuk skripsi, tesis dan jurnal. Laporan similarity PDF dari mesin aslinya, bayar QRIS tanpa daftar akun.",
  alternates: { canonical: "/cek-turnitin" },
  openGraph: { title: "Cek Turnitin Plagiasi Skripsi & Tesis", description: "Jasa cek plagiasi Turnitin untuk skripsi, tesis dan jurnal. Laporan similarity PDF dari mesin aslinya, bayar QRIS tanpa daftar akun.", url: "/cek-turnitin" },
};

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <HalamanCek label="Cek Turnitin" judul="Cek plagiasi Turnitin" awalTab="plagiasi">
      <p>Unggah naskahmu, bayar lewat QRIS, dan terima laporan similarity Turnitin dalam bentuk PDF. Laporan bisa dibuka lagi di Riwayat Pesanan.</p>
    </HalamanCek>
  );
}
