import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, BarChart3, BookOpen, Check, GraduationCap, Layers, Lightbulb, LineChart, Presentation,
  type LucideIcon,
} from "lucide-react";
import { formatRupiah } from "@/lib/utils/format-currency";
import type { Produk } from "@/lib/katalog/tipe";

/** Tahap riset ditebak dari nama paket, untuk label & ikon kartu. */
function tahap(nama: string): { label: string; Ikon: LucideIcon } {
  const n = nama.toLowerCase();
  if (n.includes("full")) return { label: "Menyeluruh BAB 1–5", Ikon: Layers };
  if (n.includes("simulasi") || n.includes("sidang")) return { label: "Jelang sidang", Ikon: Presentation };
  if (n.includes("4-5") || n.includes("4–5")) return { label: "Hasil & pembahasan", Ikon: LineChart };
  if (n.includes("metode") || n.includes("olah data")) return { label: "Metodologi", Ikon: BarChart3 };
  if (n.includes("1-3") || n.includes("1–3")) return { label: "Proposal", Ikon: BookOpen };
  if (n.includes("judul")) return { label: "Mulai dari sini", Ikon: Lightbulb };
  return { label: "Bimbingan harian", Ikon: GraduationCap };
}

/** "Paket Daily Bimbingan Online BAB 1-3" → "BAB 1-3". */
function namaPendek(nama: string) {
  return nama.replace(/^paket\s+daily\s+bimbingan\s+online\s*/i, "").trim() || nama;
}

const MAKS_FITUR = 4;

export function KartuBimbinganHarian({ produk: p }: { produk: Produk }) {
  const { label, Ikon } = tahap(p.nama);
  const unggulan = Boolean(p.badge);
  const sisa = p.fitur.length - MAKS_FITUR;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover ${
        unggulan ? "border-brand ring-2 ring-brand/15 shadow-card" : "border-slate-200 hover:border-brand-200"
      }`}
    >
      {/* Poster 16:9 — bingkai mengikuti bentuk poster, tidak ada ruang kosong */}
      <Link href={`/produk/${p.slug}`} className="relative block aspect-video overflow-hidden bg-brand-50" tabIndex={-1}>
        {p.gambar[0] ? (
          <Image
            src={p.gambar[0]}
            alt={p.nama}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <span className="flex h-full items-center justify-center">
            <Ikon className="h-12 w-12 text-brand-200" aria-hidden="true" />
          </span>
        )}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-brand shadow-sm backdrop-blur">
          <Ikon className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </span>
        {p.badge && (
          <span className="absolute right-3 top-3 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-brand shadow-sm">
            {p.badge}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Bimbingan harian · privat 1-on-1</p>
        <h3 className="mt-1 text-xl font-extrabold leading-snug text-slate-900">
          <Link href={`/produk/${p.slug}`} className="transition-colors hover:text-brand">
            {namaPendek(p.nama)}
          </Link>
        </h3>
        {p.subjudul && <p className="mt-1 text-sm text-slate-500">{p.subjudul}</p>}

        <div className="mt-4 flex items-baseline gap-1.5 rounded-2xl bg-brand-50 px-4 py-3">
          {p.harga_mulai && <span className="text-xs font-semibold text-slate-500">mulai</span>}
          <span className="text-2xl font-extrabold tracking-tight text-brand">{formatRupiah(p.harga)}</span>
          {p.satuan && <span className="text-sm font-medium text-slate-500">/ {p.satuan.replace(/^per\s*/i, "")}</span>}
          {p.harga_coret && p.harga_coret > p.harga && (
            <span className="ml-auto text-xs font-medium text-slate-400 line-through">{formatRupiah(p.harga_coret)}</span>
          )}
        </div>

        {p.fitur.length > 0 && (
          <ul className="mt-4 space-y-2.5">
            {p.fitur.slice(0, MAKS_FITUR).map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm leading-snug text-slate-700">
                <span className="mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-brand text-white">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                </span>
                {f}
              </li>
            ))}
            {sisa > 0 && <li className="pl-[1.625rem] text-xs font-semibold text-brand">+{sisa} benefit lainnya</li>}
          </ul>
        )}

        <div className="mt-auto pt-5">
          <Link
            href={`/produk/${p.slug}`}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-light"
          >
            Pilih Mentor &amp; Jadwal <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <p className="mt-2 text-center text-[11px] text-slate-400">Bayar QRIS · jadwal langsung terkunci</p>
        </div>
      </div>
    </article>
  );
}
