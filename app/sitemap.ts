import type { MetadataRoute } from "next";
import { createPublicClient } from "@/lib/supabase/publik";
import { urlSitus } from "@/lib/seo/situs";

export const revalidate = 3600;

/** Peta situs untuk Google: halaman publik + produk, etalase, mentor, blog. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = urlSitus();
  const statis: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"]][] = [
    ["", 1, "daily"],
    ["/cek-plagiarisme", 1, "weekly"],
    ["/cek-turnitin", 0.9, "weekly"],
    ["/cek-ai", 0.9, "weekly"],
    ["/cek-drillbit", 0.9, "weekly"],
    ["/parafrase", 0.9, "weekly"],
    ["/layanan", 0.9, "weekly"],
    ["/bimbingan", 0.9, "weekly"],
    ["/paket-hemat", 0.8, "weekly"],
    ["/isi-saldo", 0.7, "weekly"],
    ["/mentor-kami", 0.8, "weekly"],
    ["/booking", 0.95, "weekly"],
    ["/merchandise", 0.85, "weekly"],
    ["/blog", 0.85, "weekly"],
    ["/kontak", 0.6, "monthly"],
    ["/referral", 0.4, "monthly"],
    ["/syarat", 0.5, "yearly"],
    ["/kebijakan-privasi", 0.2, "yearly"],
    ["/faq", 0.45, "monthly"],
    ["/kebijakan-refund", 0.2, "yearly"],
  ];
  const hasil: MetadataRoute.Sitemap = statis.map(([p, priority, changeFrequency]) => ({
    url: `${base}${p}`,
    lastModified: new Date(),
    changeFrequency,
    priority,
  }));

  try {
    const db = createPublicClient();
    const [produk, etalase, mentor, blog] = await Promise.all([
      db.from("produk").select("slug, updated_at").eq("is_active", true).limit(1000),
      db.from("etalase").select("slug").eq("is_active", true).limit(200),
      db.from("mentor_profiles").select("id").limit(500),
      db.from("blog_posts").select("slug, published_at").eq("is_published", true).limit(1000),
    ]);
    for (const p of produk.data ?? []) hasil.push({ url: `${base}/produk/${p.slug}`, lastModified: p.updated_at ?? undefined, priority: 0.6 });
    for (const e of etalase.data ?? []) hasil.push({ url: `${base}/etalase/${e.slug}`, priority: 0.6 });
    for (const m of mentor.data ?? []) hasil.push({ url: `${base}/mentor-kami/${m.id}`, priority: 0.5 });
    for (const b of blog.data ?? []) hasil.push({ url: `${base}/blog/${b.slug}`, lastModified: b.published_at ?? undefined, priority: 0.5 });
  } catch (e) {
    console.error("[sitemap]", e);
  }
  return hasil;
}
