/**
 * Konstanta brand Ruang Konsul Solo.
 * Import dari sini — jangan hardcode string brand di halaman individual.
 */
export const BRAND = {
  name:             "Ruang Konsul Solo",
  shortName:        "Ruang Konsul Solo",
  tagline:          "Konsultasi & Bimbingan Skripsi/Tesis (S1 & S2)",
  taglineShort:     "Bimbingan Akademik Terpercaya",
  domain:           "ruangkonsul.id",

  // ── Kontak ─────────────────────────────────────────────────────────
  email:            "ruangkonsulsolo@gmail.com",
  whatsapp:         "6289531069965",           // format internasional tanpa +
  whatsappDisplay:  "089531069965",
  // Nomor pengirim notifikasi otomatis (Fonnte). Sejak Des 2026 sama dengan nomor admin
  // (0882-0074-83223 tidak dipakai lagi karena kartunya hilang).
  whatsappNotif:        "6289531069965",
  whatsappNotifDisplay: "0895-3106-9965",
  instagram:        "@ruangkonsull_solo",
  instagramUrl:     "https://instagram.com/ruangkonsull_solo",
  tiktok:           "@ruangkonsull_solo",
  tiktokUrl:        "https://tiktok.com/@ruangkonsull_solo",
  address:          "Jl. Sibela Barat No 21, Mojosongo, Jebres, Surakarta",
  mapsUrl:          "https://share.google/Y1tiLRZXC9vGQ1vfK",

  // ── Aset ───────────────────────────────────────────────────────────
  logoPng:          "/logo-rks.png",            // logo utama (PNG dari aset)
  logoSvg:          "/logo-rks.svg",            // fallback SVG
  iconInstagram:    "/icon-instagram.webp",
  iconWhatsapp:     "/icon-whatsapp.webp",
  iconTiktok:       "/icon-tiktok.avif",

  // ── Misc ───────────────────────────────────────────────────────────
  primaryColor:     "#8B0000",
  year:             "2026",
} as const;

/** Link WA dengan pesan pre-filled */
export function waLink(message = "") {
  const encoded = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${BRAND.whatsapp}${encoded}`;
}
