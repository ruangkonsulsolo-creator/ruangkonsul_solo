import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";

export const metadata: Metadata = {
  title: "Cek DrillBit Plagiasi & AI",
  description: "Jasa cek plagiasi DrillBit untuk skripsi dan tesis kampus yang memakai DrillBit. Laporan PDF, bayar QRIS tanpa daftar akun.",
  alternates: { canonical: "/cek-drillbit" },
  openGraph: { title: "Cek DrillBit Plagiasi & AI", description: "Jasa cek plagiasi DrillBit untuk skripsi dan tesis kampus yang memakai DrillBit. Laporan PDF, bayar QRIS tanpa daftar akun.", url: "/cek-drillbit" },
};

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <HalamanCek label="Cek DrillBit" judul="Cek plagiasi DrillBit" awalTab="drillbit">
      <p>Untuk kampus yang memakai DrillBit: unggah naskah, bayar lewat QRIS, dan terima laporan similarity PDF.</p>
    </HalamanCek>
  );
}
