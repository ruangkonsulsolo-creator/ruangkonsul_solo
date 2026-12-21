import type { Metadata } from "next";
import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { IsiEtalase } from "@/components/katalog/IsiEtalase";
import { ambilEtalase } from "@/lib/katalog/baca";
import { ETALASE } from "@/lib/katalog/tipe";

export const revalidate = 120;

export const metadata: Metadata = {
  title: { absolute: "Jasa Olah Data, Tools & Interpretasi Proposal dan Jurnal" },
  description:
    "Olah data, tools statistik, dan interpretasi hasil analisis untuk proposal dan jurnal, plus pendampingan tatap muka di Solo dan Jogja bersama mentor Ruang Konsul Solo.",
  alternates: { canonical: "/layanan" },
  openGraph: { title: "Jasa Olah Data, Tools & Interpretasi Proposal dan Jurnal", description: "Olah data, tools statistik, dan interpretasi hasil analisis untuk proposal dan jurnal, plus pendampingan tatap muka di Solo dan Jogja bersama mentor Ruang Konsul Solo.", url: "/layanan" },
};

/**
 * Layanan utama, dibaca dari katalog.
 *
 * Daftar harga yang dulu ditulis di berkas ini sudah dihapus. Satu daftar
 * harga di satu tempat — kalau ada dua, cepat atau lambat keduanya berbeda
 * dan pelanggan yang menemukannya.
 */
export default async function HalamanLayanan() {
  const { etalase, kategori, produk } = await ambilEtalase(ETALASE.layananUtama);

  if (!etalase) {
    return (
      <div className="min-h-screen bg-white">
        <NavbarUtama />
        <div className="mx-auto max-w-2xl px-4 py-24 text-center">
          <h1 className="text-2xl font-extrabold text-slate-900">Layanan Utama</h1>
          <p className="mt-2 leading-relaxed text-slate-600">
            Katalognya sedang disiapkan. Hubungi kami lewat WhatsApp untuk
            menanyakan layanan yang tersedia.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <NavbarUtama />
      <IsiEtalase etalase={etalase} kategori={kategori} produk={produk} />
    </div>
  );
}
