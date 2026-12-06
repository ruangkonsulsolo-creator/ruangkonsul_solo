import type { MetadataRoute } from "next";
import { urlSitus } from "@/lib/seo/situs";

export default function robots(): MetadataRoute.Robots {
  const base = urlSitus();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Halaman pribadi / transaksi tidak untuk diindeks.
      disallow: [
        "/admin", "/dashboard", "/mentor$", "/mentor/", "/api/", "/auth/", "/login", "/register",
        "/lupa-password", "/lengkapi-profil", "/receipt/", "/verify/", "/periksa/",
        "/cek-plagiarisme/pesanan/", "/cek-plagiarisme/hasil/",
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
