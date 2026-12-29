import { Star } from "lucide-react";
import type { TestimoniTeks } from "@/lib/landing/testimoni-teks";

/** Kotak testimoni teks, gaya sama dengan beranda. Tidak tampil kalau daftarnya kosong. */
export function KotakTestimoni({ daftar, judul = "Kata Mereka yang Sudah Pakai" }: { daftar: TestimoniTeks[]; judul?: string }) {
  if (!daftar.length) return null;
  const inisial = (n: string) => n.split(/\s+/).map((k) => k[0]).join("").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
  return (
    <section className="mx-auto max-w-5xl px-4 py-12">
      <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-brand">
        <span className="h-0.5 w-8 rounded-full bg-brand" aria-hidden="true" /> Testimoni
      </p>
      <h2 className="mb-8 mt-2 text-2xl font-extrabold text-slate-900">{judul}</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {daftar.map((t, i) => {
          const bintang = Math.min(5, Math.max(1, t.bintang ?? 5));
          return (
            <div key={`${t.nama}-${i}`} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-3 flex gap-0.5" aria-label={`${bintang} bintang`}>
                {Array.from({ length: bintang }).map((_, k) => (
                  <Star key={k} className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                ))}
              </div>
              <p className="mb-4 text-sm leading-relaxed text-slate-700">&ldquo;{t.teks}&rdquo;</p>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{inisial(t.nama)}</div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{t.nama}</p>
                  <p className="text-xs text-slate-500">{[t.kampus, t.layanan].filter(Boolean).join(" · ")}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
