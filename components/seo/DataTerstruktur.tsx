import { BRAND } from "@/lib/brand";
import { urlSitus } from "@/lib/seo/situs";

/**
 * Data terstruktur (schema.org) untuk Google: nama situs, logo, kontak dan
 * alamat. Membantu Google menampilkan nama "Ruang Konsul Solo" dan logo di
 * hasil pencarian. Sitelinks (tautan layanan di bawah hasil) dipilih Google
 * sendiri dari struktur navigasi dan halaman layanan yang terindeks.
 */
export function DataTerstrukturBeranda() {
  const url = urlSitus();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        url,
        // Nama situs di hasil Google sengaja "ruangkonsul.id" (permintaan pemilik).
        name: "ruangkonsul.id",
        alternateName: [BRAND.name, "Ruang Konsul", "RuangKonsul"],
        inLanguage: "id-ID",
        publisher: { "@id": `${url}/#organisasi` },
      },
      {
        "@type": "LocalBusiness",
        "@id": `${url}/#organisasi`,
        name: BRAND.name,
        url,
        logo: `${url}/pwa/icon-512.png`,
        image: `${url}/pwa/icon-512.png`,
        email: BRAND.email,
        telephone: `+${BRAND.whatsapp}`,
        address: {
          "@type": "PostalAddress",
          streetAddress: "Jl. Sibela Barat No 21, Mojosongo",
          addressLocality: "Surakarta",
          addressRegion: "Jawa Tengah",
          postalCode: "57127",
          addressCountry: "ID",
        },
        sameAs: [BRAND.instagramUrl, BRAND.tiktokUrl],
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
