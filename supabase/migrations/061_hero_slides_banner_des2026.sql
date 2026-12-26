-- Ganti slider beranda dengan 6 banner Desember 2026.
-- Slide lama dinonaktifkan (tidak dihapus) agar bisa diaktifkan lagi dari Admin → Banner.
UPDATE public.hero_slides SET is_active = false WHERE is_active = true;

INSERT INTO public.hero_slides (image_url, alt, badge, hook, cta_label, cta_href, sort_order, is_active)
SELECT v.image_url, v.alt, NULL, NULL, NULL, v.cta_href, v.sort_order, true
FROM (VALUES
  ('/banner-bimbingan-private.jpg',    'Kelas Bimbingan Private Judul + Bab 1-5',      '/bimbingan',                    1),
  ('/banner-revisi-parafrase.jpg',     'Paket Revisi, Formatting & Parafrase',         '/parafrase',                    2),
  ('/banner-paket-bulanan.jpg',        'Pricelist Bimbingan Paket Bulanan',            '/produk/bulanan-private-1-on-1', 3),
  ('/banner-natal.jpg',                'Selamat Natal dari Ruang Konsul Solo',         NULL,                            4),
  ('/banner-pricelist-konsultasi.jpg', 'Pricelist Konsultasi Skripsi & Tesis per Jam', '/jadwal',                       5),
  ('/banner-stop-bullying.jpg',        'Stop Bullying: konsultasi gratis',             '/kontak',                       6)
) AS v(image_url, alt, cta_href, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.hero_slides h WHERE h.image_url = v.image_url);
