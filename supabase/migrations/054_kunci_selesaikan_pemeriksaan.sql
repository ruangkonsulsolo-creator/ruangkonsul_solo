-- 054: selesaikan_pemeriksaan hanya boleh dipanggil server (service_role).
-- Sebelumnya role anon/authenticated masih punya EXECUTE (hak bawaan Supabase
-- untuk fungsi baru di schema public). Customer bisa memanggilnya sendiri
-- dengan p_galat saat pemeriksaannya berjalan → saldo kembali padahal hasil
-- tetap diterima, lalu bisa mengajukan refund ke rekening.
REVOKE EXECUTE ON FUNCTION public.selesaikan_pemeriksaan(UUID, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.selesaikan_pemeriksaan(UUID, JSONB, TEXT, TEXT) TO service_role;
