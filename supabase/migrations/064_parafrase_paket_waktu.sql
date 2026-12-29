-- 064: Paket waktu Jasa Parafrase (Nyantai / Express / Mepet) + detail permintaan pesanan.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS permintaan jsonb;

UPDATE public.services
SET name = 'Jasa Parafrase · Nyantai (maks. 3 hari)', price_idr = 5000, sla_hours = 72
WHERE slug = 'parafrase-manual';

INSERT INTO public.services (slug, name, description, price_idr, is_active, sla_hours, harga_minimum_idr)
SELECT v.slug, v.name, v.description, v.price, true, v.sla, 0
FROM (VALUES
  ('parafrase-manual-express', 'Jasa Parafrase · Express (maks. 1x24 jam)', 'Parafrase manual oleh tim, hasil Word via WhatsApp maks. 1x24 jam. Tarif per 1.000 kata.', 6500, 24),
  ('parafrase-manual-mepet',   'Jasa Parafrase · Mepet (maks. 12 jam)',     'Parafrase manual oleh tim, hasil Word via WhatsApp maks. 12 jam. Tarif per 1.000 kata.',   8000, 12)
) AS v(slug, name, description, price, sla)
WHERE NOT EXISTS (SELECT 1 FROM public.services s WHERE s.slug = v.slug);
