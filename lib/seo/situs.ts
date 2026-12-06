import { BRAND } from "@/lib/brand";

/**
 * Alamat publik situs (tanpa garis miring di akhir), untuk canonical,
 * sitemap, robots dan data terstruktur Google.
 * Urutan: NEXT_PUBLIC_APP_URL → domain produksi Vercel (otomatis jadi
 * domain kustom begitu ruangkonsul.id dipasang) → domain brand.
 */
export function urlSitus(): string {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  if (env) return env.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return `https://${BRAND.domain}`;
}
