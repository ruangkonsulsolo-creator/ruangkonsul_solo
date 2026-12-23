import type { Metadata } from "next";
import { ambilDataArel } from "@/lib/arel/data";
import { BalasCepat } from "@/components/admin/BalasCepat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Balas Cepat (Arel) · Admin" };

// Akses dijaga app/admin/layout.tsx (khusus staf).
export default async function BalasCepatPage() {
  const data = await ambilDataArel();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Balas Cepat · Arel</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pilih klien, klik jenis balasan, sunting bila perlu, lalu buka di WhatsApp. Pricelist dan link selalu diambil dari katalog & tarif di website.
        </p>
      </div>
      <BalasCepat data={data} />
    </div>
  );
}
