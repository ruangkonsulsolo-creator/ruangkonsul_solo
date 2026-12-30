import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { urlSitus } from "@/lib/seo/situs";
import { Analytics } from "@vercel/analytics/next";
import { Suspense } from "react";
import { ProgresNavigasi } from "@/components/ui/ProgresNavigasi";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — ${BRAND.taglineShort}`,
    template: `%s | ${BRAND.name}`,
  },
  description:
    "Bimbingan skripsi, tesis dan disertasi bersama mentor berpengalaman. " +
    "Pilih mentor, pesan jadwal, dan kerjakan tulisanmu sendiri dengan arahan " +
    "yang jelas. Melayani Solo, Jogja, Jakarta dan Bekasi.",
  metadataBase: new URL(urlSitus()),
  keywords: [
    "bimbingan skripsi solo",
    "bimbingan tesis jogja",
    "mentor skripsi",
    "konsultasi akademik",
    "ruang konsul solo",
    "bimbingan metodologi penelitian",
  ],
  applicationName: BRAND.name,
  appleWebApp: { capable: true, title: "Ruang Konsul", statusBarStyle: "default" },
  icons: {
    // Google memakai favicon berkelipatan 48px untuk ikon di hasil pencarian.
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/pwa/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/pwa/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/pwa/apple-180.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: BRAND.name,
    description: BRAND.tagline,
    url: urlSitus(),
    siteName: "ruangkonsul.id",
    locale: "id_ID",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#8B0000",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className={`${jakarta.className} antialiased`}>
        <Suspense fallback={null}><ProgresNavigasi /></Suspense>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
