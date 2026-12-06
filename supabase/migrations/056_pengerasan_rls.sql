-- 056: Pengerasan RLS (audit keamanan 6 Des 2026).
--
-- 1) Customer tidak boleh menulis langsung ke tabel transaksi. Semua dibuat
--    server (service role) setelah validasi harga & kepemilikan.
--    Sebelumnya: customer terdaftar bisa INSERT pesanan sendiri (mis. status
--    "diproses", harga 0) lewat REST API → tampil di antrean admin seolah lunas.
DROP POLICY IF EXISTS orders_insert_own ON public.orders;
DROP POLICY IF EXISTS merch_orders_insert_own ON public.merchandise_orders;
DROP POLICY IF EXISTS "User dapat mengupload file" ON public.uploaded_files;
DROP POLICY IF EXISTS bookings_insert_own ON public.bookings;
-- Form lead booking kini lewat /api/booking (validasi + rate limit, service role).
DROP POLICY IF EXISTS booking_leads_insert_anon ON public.booking_leads;

-- 2) Kolom yang tidak boleh diubah klien. Trigger ini hanya membatasi
--    perubahan yang datang langsung dari klien (role anon/authenticated);
--    fungsi SECURITY DEFINER (current_user = pemilik) dan service role lolos.
CREATE OR REPLACE FUNCTION public.dari_klien()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT current_user IN ('anon', 'authenticated') AND NOT coalesce(public.is_staff(), false);
$$;

-- Mentor tidak bisa menaikkan rating / jumlah sesi sendiri.
CREATE OR REPLACE FUNCTION public.kunci_kolom_mentor_profiles()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.dari_klien() THEN
    NEW.user_id       := OLD.user_id;
    NEW.rating_avg    := OLD.rating_avg;
    NEW.session_count := OLD.session_count;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mentor_profiles_kunci_kolom ON public.mentor_profiles;
CREATE TRIGGER mentor_profiles_kunci_kolom BEFORE UPDATE ON public.mentor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.kunci_kolom_mentor_profiles();

-- Ulasan: penulis hanya boleh ubah rating & komentar; mentor hanya balasan.
CREATE OR REPLACE FUNCTION public.kunci_kolom_ulasan()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.dari_klien() THEN
    NEW.id := OLD.id; NEW.mentor_id := OLD.mentor_id; NEW.customer_id := OLD.customer_id;
    NEW.booking_id := OLD.booking_id; NEW.dibuat_pada := OLD.dibuat_pada;
    IF (SELECT auth.uid()) = OLD.customer_id THEN
      NEW.balasan := OLD.balasan;
    ELSE
      NEW.rating := OLD.rating; NEW.komentar := OLD.komentar;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ulasan_kunci_kolom ON public.ulasan;
CREATE TRIGGER ulasan_kunci_kolom BEFORE UPDATE ON public.ulasan
  FOR EACH ROW EXECUTE FUNCTION public.kunci_kolom_ulasan();

-- Percakapan tidak bisa dipindah ke customer/mentor lain.
CREATE OR REPLACE FUNCTION public.kunci_kolom_percakapan()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.dari_klien() THEN
    NEW.customer_id := OLD.customer_id; NEW.mentor_id := OLD.mentor_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS percakapan_kunci_kolom ON public.percakapan;
CREATE TRIGGER percakapan_kunci_kolom BEFORE UPDATE ON public.percakapan
  FOR EACH ROW EXECUTE FUNCTION public.kunci_kolom_percakapan();

-- Profil: kode/pemberi referral & status aktif hanya lewat server.
CREATE OR REPLACE FUNCTION public.kunci_kolom_profiles()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.dari_klien() THEN
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by   := OLD.referred_by;
    NEW.is_active     := OLD.is_active;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_kunci_kolom ON public.profiles;
CREATE TRIGGER profiles_kunci_kolom BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.kunci_kolom_profiles();

-- Notifikasi: pengguna hanya boleh menandai sudah dibaca.
CREATE OR REPLACE FUNCTION public.kunci_kolom_notifikasi()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE dibaca boolean := NEW.is_read;
BEGIN
  IF public.dari_klien() THEN
    NEW := OLD;
    NEW.is_read := dibaca;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS notifications_kunci_kolom ON public.notifications;
CREATE TRIGGER notifications_kunci_kolom BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.kunci_kolom_notifikasi();

REVOKE EXECUTE ON FUNCTION public.kunci_kolom_mentor_profiles(), public.kunci_kolom_ulasan(),
  public.kunci_kolom_percakapan(), public.kunci_kolom_profiles(), public.kunci_kolom_notifikasi()
  FROM PUBLIC, anon, authenticated;

-- 3) Bucket publik: file tetap bisa dibuka lewat URL publik, tetapi daftar
--    seluruh isi bucket tidak bisa ditarik lewat API (hanya staf / pemilik folder).
DROP POLICY IF EXISTS public_assets_baca ON storage.objects;
CREATE POLICY public_assets_baca ON storage.objects FOR SELECT
  USING (bucket_id = 'public-assets' AND (
    public.is_staff() OR name LIKE ('mentor/' || (SELECT auth.uid())::text || '/%')
  ));
