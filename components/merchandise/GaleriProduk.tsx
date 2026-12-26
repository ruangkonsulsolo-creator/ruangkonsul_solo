"use client";

import { useState } from "react";
import Image from "next/image";
import { ImagePlus } from "lucide-react";

/**
 * Galeri foto produk: satu foto besar dengan deretan thumbnail di bawahnya.
 *
 * Client component karena pemilihan thumbnail perlu state. Daftar fotonya
 * sendiri dipindai di server (lib/merchandise/foto.ts) lalu dioper ke sini,
 * supaya komponen ini tidak menyentuh berkas sama sekali.
 */
export function GaleriProduk({
  foto,
  nama,
}: {
  foto: string[];
  nama: string;
}) {
  const [aktif, setAktif] = useState(0);
  // Rasio asli tiap foto (lebar/tinggi), diisi saat gambar selesai dimuat,
  // supaya bingkai mengikuti bentuk gambar: poster 16:9 tidak lagi dikelilingi
  // ruang putih, foto merchandise persegi tetap persegi.
  const [rasio, setRasio] = useState<Record<string, number>>({});

  if (foto.length === 0) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 p-6 text-center lg:aspect-square">
        <ImagePlus className="h-10 w-10 text-brand-200" aria-hidden="true" />
        <p className="max-w-xs text-lg font-extrabold leading-snug text-brand">{nama}</p>
      </div>
    );
  }

  const terpilih = foto[Math.min(aktif, foto.length - 1)];

  return (
    <div>
      <div
        className="relative w-full overflow-hidden rounded-3xl bg-gradient-to-br from-brand-50 to-white shadow-card ring-1 ring-slate-200/80 transition-[aspect-ratio] duration-300"
        style={{ aspectRatio: String(Math.min(Math.max(rasio[terpilih] ?? 1, 0.75), 1.9)) }}
      >
        <Image
          src={terpilih}
          alt={`${nama} — foto ${aktif + 1}`}
          fill
          sizes="(min-width: 1024px) 560px, 100vw"
          className="object-cover"
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            if (w && h) setRasio((r) => (r[terpilih] ? r : { ...r, [terpilih]: w / h }));
          }}
          priority
        />
      </div>

      {foto.length > 1 && (
        <ul className="mt-3 flex flex-wrap gap-3">
          {foto.map((src, i) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setAktif(i)}
                aria-label={`Lihat foto ${i + 1} dari ${foto.length}`}
                aria-current={i === aktif}
                className={`relative block h-16 overflow-hidden rounded-xl border-2 transition-colors ${
                  (rasio[src] ?? 1) > 1.2 ? "w-28" : "w-16"
                } ${
                  i === aktif
                    ? "border-brand"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
