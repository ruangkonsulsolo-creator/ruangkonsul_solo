import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { KotakPeriksa, type Tab } from "@/components/periksa/KotakPeriksa";
import { ambilTarifPeriksa } from "@/lib/periksa/tarif";

/**
 * Kerangka halaman pemeriksa naskah. Dipakai /cek-plagiarisme dan halaman
 * layanan (/cek-turnitin, /cek-ai, /cek-drillbit, /parafrase) supaya tiap
 * layanan punya alamat sendiri yang bisa muncul di Google.
 */
export async function HalamanCek({
  label = "Cek Plagiarisme",
  judul = "Cek tulisanmu sebelum diserahkan",
  awalTab,
  awalRiwayat = false,
  children,
}: {
  label?: string;
  judul?: string;
  awalTab?: Tab;
  awalRiwayat?: boolean;
  children?: React.ReactNode;
}) {
  const tarif = await ambilTarifPeriksa();
  return (
    <div className="min-h-screen bg-slate-50">
      <NavbarUtama />
      <main id="periksa" className="px-4 pb-16 pt-10 lg:pt-14">
        <div className="mx-auto max-w-6xl">
          <div className="mb-3 flex items-center justify-center gap-2">
            <span className="h-0.5 w-8 rounded-full bg-brand" />
            <span className="text-xs font-bold uppercase tracking-widest text-brand">{label}</span>
            <span className="h-0.5 w-8 rounded-full bg-brand" />
          </div>
          <h1 className="text-center text-2xl font-extrabold text-slate-900 lg:text-4xl">{judul}</h1>
          <div className="mx-auto mb-10 mt-3 max-w-2xl text-center font-medium text-slate-600">
            {children ?? (
              <p>
                Plagiasi (Turnitin/DrillBit), deteksi AI, dan parafrase. Lihat bagian mana yang perlu sitasi
                atau ditulis ulang dengan kalimatmu sendiri — tujuannya memperbaiki cara mengutip, bukan
                mengakali pemeriksaan kampus. <b className="text-slate-800">Tidak perlu daftar akun.</b>
              </p>
            )}
          </div>
          <KotakPeriksa
            tarif={tarif.tarif}
            aktif={tarif.aktif}
            manual={tarif.manual}
            minimum={tarif.minimum}
            parafraseSiap={tarif.parafraseSiap}
            habis={tarif.habis}
            awalRiwayat={awalRiwayat}
            awalTab={awalTab}
          />
          <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-relaxed text-slate-400">
            Turnitin, DrillBit, ZeroGPT, dan GPTZero adalah merek milik pemiliknya masing-masing. Ruang Konsul Solo
            tidak berafiliasi dengan, dan tidak disponsori oleh, pemilik merek tersebut.
          </p>
        </div>
      </main>
    </div>
  );
}
