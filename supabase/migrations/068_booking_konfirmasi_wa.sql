-- 068: catat kapan customer menekan tombol konfirmasi WhatsApp setelah booking lunas.
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS konfirmasi_wa_at timestamptz;
