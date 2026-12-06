-- 055: Pengerasan fungsi (temuan Supabase Security Advisor).
-- 1) Fungsi trigger SECURITY DEFINER tidak perlu bisa dipanggil lewat API:
--    Postgres hanya memeriksa hak EXECUTE saat CREATE TRIGGER, bukan saat trigger jalan.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND p.prorettype = 'trigger'::regtype
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
  END LOOP;
END $$;

-- 2) search_path tetap untuk fungsi yang belum menyetelnya.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('set_updated_at', 'generate_receipt_number', 'assign_receipt_number')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', r.sig);
  END LOOP;
END $$;

-- 3) generate_slots_for_range hanya untuk pengguna masuk (fungsi sudah memeriksa mentor/admin).
REVOKE EXECUTE ON FUNCTION public.generate_slots_for_range(uuid, date, date) FROM PUBLIC, anon;
