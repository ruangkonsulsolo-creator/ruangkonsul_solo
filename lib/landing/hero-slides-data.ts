export type HeroSlide = {
  id: string;
  image_url: string;
  alt: string | null;
  badge: string | null;
  hook: string | null;
  cta_label: string | null;
  cta_href: string | null;
};

/** Dipakai bila tabel hero_slides belum ada (migration 040) atau kosong. */
export const SLIDE_BAWAAN: HeroSlide[] = [
  { id: "bawaan-1", image_url: "/banner-bimbingan-private.jpg", alt: "Kelas Bimbingan Private Judul + Bab 1-5", badge: null, hook: null, cta_label: null, cta_href: "/bimbingan" },
  { id: "bawaan-2", image_url: "/banner-revisi-parafrase.jpg", alt: "Paket Revisi, Formatting & Parafrase", badge: null, hook: null, cta_label: null, cta_href: "/parafrase" },
  { id: "bawaan-3", image_url: "/banner-paket-bulanan.jpg", alt: "Pricelist Bimbingan Paket Bulanan", badge: null, hook: null, cta_label: null, cta_href: "/produk/bulanan-private-1-on-1" },
  { id: "bawaan-4", image_url: "/banner-natal.jpg", alt: "Selamat Natal dari Ruang Konsul Solo", badge: null, hook: null, cta_label: null, cta_href: null },
  { id: "bawaan-5", image_url: "/banner-pricelist-konsultasi.jpg", alt: "Pricelist Konsultasi Skripsi & Tesis per Jam", badge: null, hook: null, cta_label: null, cta_href: "/jadwal" },
  { id: "bawaan-6", image_url: "/banner-stop-bullying.jpg", alt: "Stop Bullying: konsultasi gratis", badge: null, hook: null, cta_label: null, cta_href: "/kontak" },
];
