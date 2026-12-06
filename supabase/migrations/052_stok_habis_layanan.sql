-- 052: Tombol "Stok Habis" per layanan 24 jam (Cek Turnitin, Cek AI, Cek DrillBit, Parafrase).
-- Berbeda dari is_active (menyembunyikan tab): stok_habis membuat tab tetap tampil
-- tetapi abu-abu, bertuliskan "Habis", dan tidak bisa diklik/dipesan.
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS stok_habis boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.services.stok_habis IS
  'true = layanan ditutup sementara (stok habis): tab tampil abu-abu "Habis", order ditolak server.';
