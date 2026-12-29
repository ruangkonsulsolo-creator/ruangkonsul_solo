import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  ArrowLeft, CalendarDays, Clock, ArrowRight, MessageCircle, Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import { NavbarUtama } from "@/components/ui/NavbarUtama";
import { createPublicClient as createClient } from "@/lib/supabase/publik";
import { BRAND, waLink } from "@/lib/brand";

export const revalidate = 120;

/* ─── Same seed data ─── */
const articles: Record<string, {
  title: string; excerpt: string; cover: string; category: string;
  readTime: string; date: string; author: string; content: string;
}> = {};

type Artikel = {
  title: string; excerpt: string; cover: string; category: string;
  readTime: string; date: string; author: string; content: string;
};

function tanggalId(nilai: string | null): string {
  if (!nilai) return "";
  const d = new Date(nilai);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric",
  });
}

/**
 * Artikel dari basis data lebih dulu, baru artikel bawaan.
 *
 * Sebelumnya halaman ini sama sekali tidak menyentuh blog_posts — isinya
 * hanya objek `articles` di berkas ini. Akibatnya artikel yang ditulis admin
 * muncul di daftar /blog tapi halamannya 404: daftarnya baca basis data,
 * halamannya tidak. Artikel bawaan tetap dipertahankan sebagai cadangan
 * supaya /blog tidak kosong sebelum ada tulisan sungguhan.
 */
async function ambilArtikel(slug: string): Promise<Artikel | null> {
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from("blog_posts")
      .select("title, excerpt, content, cover_url, category, read_time, author, published_at")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();

    if (data) {
      return {
        title: data.title,
        excerpt: data.excerpt ?? "",
        cover: data.cover_url ?? "/promo-bimbingan.jpeg",
        category: data.category,
        readTime: data.read_time,
        date: tanggalId(data.published_at),
        author: data.author,
        content: data.content,
      };
    }
  } catch (e) {
    console.error("[blog]", e);
  }
  return articles[slug] ?? null;
}

/** Artikel lain untuk sidebar: basis data dulu, lalu dilengkapi bawaan. */
async function ambilLainnya(kecuali: string, batas = 4) {
  const hasil: { slug: string; title: string; category: string; date: string }[] = [];
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from("blog_posts")
      .select("slug, title, category, published_at")
      .eq("is_published", true)
      .neq("slug", kecuali)
      .order("published_at", { ascending: false })
      .limit(batas);
    for (const a of data ?? []) {
      hasil.push({
        slug: a.slug, title: a.title, category: a.category,
        date: tanggalId(a.published_at),
      });
    }
  } catch {
    // Basis data tidak terjangkau — cukup pakai artikel bawaan di bawah.
  }

  for (const [slug, a] of Object.entries(articles)) {
    if (hasil.length >= batas) break;
    if (slug === kecuali || hasil.some((h) => h.slug === slug)) continue;
    hasil.push({ slug, title: a.title, category: a.category, date: a.date });
  }
  return hasil;
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const article = await ambilArtikel(params.slug);
  if (!article) return { title: `Artikel tidak ditemukan` };
  return {
    title: `${article.title}`,
    description: article.excerpt,
  };
}

/* Simple markdown → HTML renderer (no external deps) */
function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Hanya tautan http(s), mailto, wa.me, atau path internal yang boleh dirender. */
function hrefAman(url: string): string {
  const u = url.trim();
  if (/^(https?:\/\/|mailto:)/i.test(u) || (u.startsWith("/") && !u.startsWith("//"))) return u;
  return "#";
}

function renderMarkdown(md: string): string {
  // Konten di-escape dulu: tag HTML / skrip yang ditulis di artikel tampil
  // sebagai teks, bukan dijalankan (mencegah stored XSS dari akun admin).
  return escapeHtml(md)
    .trim()
    .replace(/^## (.+)$/gm, '<h2 class="text-xl font-extrabold text-slate-900 mt-8 mb-3">$1</h2>')
    .replace(/^### (.+)$/gm, '<h3 class="text-base font-bold text-slate-800 mt-5 mb-2">$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>')
    .replace(/\[(.+?)\]\((.+?)\)/g, (_m, teks: string, url: string) => `<a href="${hrefAman(url.replace(/&amp;/g, "&"))}" rel="noopener nofollow" class="font-semibold text-brand hover:underline">${teks}</a>`)
    .replace(/^- \[ \] (.+)$/gm, '<li class="flex items-start gap-2 text-slate-700"><span class="mt-1 h-4 w-4 rounded border border-slate-300 flex-shrink-0 inline-block"></span><span>$1</span></li>')
    .replace(/^✅ (.+)$/gm, '<li class="flex items-start gap-2 text-slate-700"><span class="text-brand mt-0.5">✓</span><span>$1</span></li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="flex items-start gap-2 text-slate-700"><span class="font-bold text-brand flex-shrink-0">$1.</span><span>$2</span></li>')
    .replace(/^- (.+)$/gm, '<li class="flex items-start gap-2 text-slate-700"><span class="mt-2 h-1.5 w-1.5 rounded-full bg-brand flex-shrink-0 inline-block"></span><span>$1</span></li>')
    .replace(/(<li .+<\/li>\n?)+/g, (match) => `<ul class="space-y-2 my-4 pl-1">${match}</ul>`)
    .replace(/\n\n/g, '</p><p class="text-slate-600 leading-relaxed my-3">')
    .replace(/^(?!<[h|u|l])(.+)$/gm, (line) =>
      line.startsWith("<") ? line : `<p class="text-slate-600 leading-relaxed my-3">${line}</p>`
    );
}

export default async function BlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const article = await ambilArtikel(params.slug);
  if (!article) return notFound();

  const lainnya = await ambilLainnya(params.slug);

  return (
    <div className="min-h-screen bg-white">
      <NavbarUtama />

      {/*
        Dua kolom: isi artikel dan sisi kanan yang ikut menggulir.

        Satu kolom sempit di tengah membuat seluruh ajakan — bimbingan,
        konsultasi, artikel lain — baru muncul setelah pembaca sampai ke
        dasar halaman, dan sebagian besar pembaca tidak sampai ke sana.
        Sisi kanan yang lengket membuatnya terlihat sepanjang bacaan tanpa
        memotong tulisannya.
      */}
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <article className="min-w-0">
          <Link
            href="/blog"
            className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-brand"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Blog
          </Link>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">
              {article.category}
            </span>
            {article.date && (
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {article.date}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {article.readTime}
            </span>
          </div>

          <h1 className="mb-4 text-2xl font-extrabold leading-snug text-slate-900 lg:text-4xl">
            {article.title}
          </h1>

          {article.excerpt && (
            <p className="mb-6 text-lg leading-relaxed text-slate-600">
              {article.excerpt}
            </p>
          )}

          <div className="mb-6 flex items-center gap-2 border-b border-slate-100 pb-6">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
              {article.author.trim().charAt(0).toUpperCase() || "R"}
            </span>
            <span className="text-sm font-medium text-slate-700">{article.author}</span>
          </div>

          <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-2xl shadow-card">
            <Image
              src={article.cover}
              alt={article.title}
              fill
              className="object-cover object-top"
              sizes="(max-width: 1023px) 100vw, 760px"
              priority
            />
          </div>

          <div
            className="prose-kalibri leading-relaxed text-slate-600"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(article.content) }}
          />

          <div className="mt-10 rounded-2xl bg-brand p-6 text-center shadow-card">
            <p className="mb-1 text-lg font-extrabold text-white">
              Mentok di bagian yang dibahas tadi?
            </p>
            <p className="mb-4 text-sm text-white/75">
              Bimbingan privat per jam, mulai Rp60.000. Ambil hanya bagian yang
              sedang kamu butuhkan.
            </p>
            <Link
              href="/jadwal"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-brand shadow-md transition-colors hover:bg-brand-50"
            >
              Lihat paket bimbingan <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </article>

        {/* ── Sisi kanan ── */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="space-y-5">
            <div className="rounded-2xl border border-brand-200 bg-brand-50 p-5">
              <span className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Bimbingan
              </span>
              <p className="font-extrabold leading-snug text-slate-900">
                Dibimbing sampai sanggup menulisnya sendiri
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Skripsi, tesis, dan disertasi. Privat per jam atau langganan
                sebulan penuh.
              </p>
              <Link
                href="/jadwal"
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-light"
              >
                Lihat paket <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <a
              href={waLink(`Halo ${BRAND.name}, saya mau konsultasi.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 transition-colors hover:border-brand"
            >
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-50">
                <MessageCircle className="h-5 w-5 text-brand" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-bold text-slate-900">
                  Konsultasi awal gratis
                </span>
                <span className="block text-xs text-slate-500">
                  Tanya dulu lewat WhatsApp
                </span>
              </span>
            </a>

            {lainnya.length > 0 && (
              <div className="rounded-2xl border border-slate-200 p-5">
                <h2 className="mb-3 text-sm font-extrabold text-slate-900">
                  Artikel lainnya
                </h2>
                <ul className="space-y-3">
                  {lainnya.map((a) => (
                    <li key={a.slug}>
                      <Link href={`/blog/${a.slug}`} className="group block">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-brand">
                          {a.category}
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold leading-snug text-slate-800 transition-colors group-hover:text-brand">
                          {a.title}
                        </span>
                        {a.date && (
                          <span className="mt-0.5 block text-[11px] text-slate-400">
                            {a.date}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/blog"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  Lihat semua artikel <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
