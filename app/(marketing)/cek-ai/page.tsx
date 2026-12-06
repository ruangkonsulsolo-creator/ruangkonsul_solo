import type { Metadata } from "next";
import { HalamanCek } from "@/components/periksa/HalamanCek";

export const metadata: Metadata = {
  title: "Cek AI Detector (ZeroGPT) Skripsi & Tesis",
  description: "Deteksi tulisan AI di naskah skripsi, tesis dan jurnal dengan ZeroGPT. Hasil instan beserta laporan PDF resmi, bayar per kata lewat QRIS.",
  alternates: { canonical: "/cek-ai" },
  openGraph: { title: "Cek AI Detector (ZeroGPT) Skripsi & Tesis", description: "Deteksi tulisan AI di naskah skripsi, tesis dan jurnal dengan ZeroGPT. Hasil instan beserta laporan PDF resmi, bayar per kata lewat QRIS.", url: "/cek-ai" },
};

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <HalamanCek label="Cek AI" judul="Cek AI detector naskahmu" awalTab="ai">
      <p>Lihat persentase dan kalimat yang terdeteksi ditulis AI, lengkap dengan laporan PDF resmi ZeroGPT. Hasil keluar dalam hitungan menit.</p>
    </HalamanCek>
  );
}
