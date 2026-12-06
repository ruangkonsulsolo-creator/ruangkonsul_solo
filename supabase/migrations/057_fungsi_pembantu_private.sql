-- 057: Fungsi pembantu RLS (SECURITY DEFINER) dipindah ke schema "private"
-- yang tidak diekspos REST API. Di "public" tersisa pembungkus SECURITY INVOKER
-- dengan nama & tanda tangan yang sama, jadi fungsi/kode lain yang memanggil
-- public.is_staff() dkk. tetap jalan. Kebijakan RLS merujuk fungsi lewat OID,
-- jadi otomatis ikut memakai versi di "private".
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

DO $$
DECLARE
  f record; posisi text; i int;
BEGIN
  FOR f IN
    SELECT p.oid, p.proname, p.oid::regprocedure AS sig, p.pronargs,
           pg_get_function_arguments(p.oid) AS args,
           pg_get_function_result(p.oid) AS hasil
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND p.proname IN ('current_mentor_id', 'current_user_role', 'is_mentor', 'is_staff',
                        'is_superadmin', 'peserta_percakapan', 'tarif_periksa_per_seribu')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET SCHEMA private', f.sig);
    posisi := '';
    FOR i IN 1..f.pronargs LOOP
      posisi := posisi || CASE WHEN i > 1 THEN ', ' ELSE '' END || '$' || i;
    END LOOP;
    EXECUTE format(
      'CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '''' AS %L',
      f.proname, f.args, f.hasil, format('SELECT private.%I(%s)', f.proname, posisi));
    EXECUTE format('GRANT EXECUTE ON FUNCTION private.%I(%s) TO anon, authenticated, service_role',
      f.proname, pg_get_function_identity_arguments(f.oid));
  END LOOP;
END $$;

-- RPC yang memang untuk pengguna masuk saja (fungsi memeriksa auth.uid()).
REVOKE EXECUTE ON FUNCTION public.mulai_pemeriksaan(public.jenis_periksa, integer, integer, text, text) FROM PUBLIC, anon;
