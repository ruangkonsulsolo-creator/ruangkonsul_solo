-- 063: Jasa Parafrase dikerjakan manual oleh tim (tanpa Gemini/LLM).
-- Alur: customer unggah hingga 5 file .docx -> biaya dihitung per 1.000 kata ->
-- bayar QRIS -> tim mengerjakan maks. 1x24 jam -> unggah file Word hasil ->
-- customer dikabari via WhatsApp + Riwayat Pesanan.

-- Layanan baru, tarif & biaya minimum disalin dari layanan parafrase instan.
INSERT INTO public.services (slug, name, description, price_idr, is_active, sla_hours, harga_minimum_idr)
SELECT 'parafrase-manual', 'Jasa Parafrase (Manual 1x24 Jam)',
       'Parafrase manual oleh tim, hasil file Word dikirim via WhatsApp maks. 1x24 jam. Tarif per 1.000 kata.',
       COALESCE(NULLIF(s.price_idr, 0), 1500), true, 24, COALESCE(s.harga_minimum_idr, 0)
FROM (SELECT 1) x
LEFT JOIN public.services s ON s.slug = 'parafrase'
WHERE NOT EXISTS (SELECT 1 FROM public.services WHERE slug = 'parafrase-manual');

-- Bucket hasil: selain PDF laporan, kini juga file Word hasil parafrase.
UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = ARRAY['application/pdf',
                               'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
WHERE id = 'reports';
