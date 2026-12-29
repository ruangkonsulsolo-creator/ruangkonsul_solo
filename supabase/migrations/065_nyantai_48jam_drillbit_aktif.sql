-- Paket Nyantai jadi maks. 2 hari; DrillBit diaktifkan (buka/tutup lewat stok_habis di admin).
update public.services set sla_hours = 48, updated_at = now() where slug = 'parafrase-manual';
update public.services set is_active = true, updated_at = now() where slug = 'drillbit-manual';
