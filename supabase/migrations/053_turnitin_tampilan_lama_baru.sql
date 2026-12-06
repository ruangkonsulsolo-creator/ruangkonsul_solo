-- 053: Harga Cek Turnitin per tampilan laporan.
--   Tampilan Baru  = plagiasi-manual       (Rp15.000 / file)
--   Tampilan Lama  = plagiasi-manual-lama  (Rp8.000 / file)  ← baris baru
-- Tarif per ukuran (plagiasi-manual-besar, >100 halaman) tidak dipakai lagi:
-- dinonaktifkan, tidak dihapus (pesanan lama tetap merujuk ke baris itu).

INSERT INTO public.services (slug, name, description, price_idr, is_active, max_file_size_mb, allowed_formats, sla_hours)
SELECT 'plagiasi-manual-lama', 'Cek Turnitin (Tampilan Lama)',
       'Laporan similarity Turnitin tampilan lama, PDF asli, maks. 1x24 jam.',
       8000, true, s.max_file_size_mb, s.allowed_formats, s.sla_hours
FROM public.services s
WHERE s.slug = 'plagiasi-manual'
  AND NOT EXISTS (SELECT 1 FROM public.services WHERE slug = 'plagiasi-manual-lama');

UPDATE public.services
   SET price_idr = 15000, name = 'Cek Turnitin (Tampilan Baru)', updated_at = now()
 WHERE slug = 'plagiasi-manual';

UPDATE public.services
   SET is_active = false, updated_at = now()
 WHERE slug = 'plagiasi-manual-besar';
