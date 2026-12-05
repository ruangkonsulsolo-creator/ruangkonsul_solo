-- Migration: 051_refund_dan_kode_admin
--
-- 1. Permintaan refund ke rekening/e-wallet untuk pemeriksaan instan yang
--    gagal (biayanya sudah kembali ke saldo, lalu customer minta dicairkan).
-- 2. Catatan percobaan kode akses admin (pembatasan percobaan / lockout).
--
-- Aman dijalankan ulang.

-- ── 1. Permintaan refund ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.permintaan_refund (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pemeriksaan_id  UUID REFERENCES public.pemeriksaan(id) ON DELETE SET NULL,
  jumlah          INTEGER NOT NULL CHECK (jumlah > 0),
  nama_customer   TEXT NOT NULL,
  no_whatsapp     TEXT NOT NULL,
  bank            TEXT NOT NULL,
  no_rekening     TEXT NOT NULL,
  atas_nama       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'menunggu'
                  CHECK (status IN ('menunggu', 'selesai', 'ditolak')),
  catatan_admin   TEXT,
  diproses_oleh   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  diproses_pada   TIMESTAMPTZ,
  dibuat_pada     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Satu pemeriksaan gagal hanya bisa diajukan refund sekali.
CREATE UNIQUE INDEX IF NOT EXISTS uq_refund_pemeriksaan
  ON public.permintaan_refund (pemeriksaan_id) WHERE pemeriksaan_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_refund_status
  ON public.permintaan_refund (status, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS idx_refund_user
  ON public.permintaan_refund (user_id, dibuat_pada DESC);

ALTER TABLE public.permintaan_refund ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "refund_select_own" ON public.permintaan_refund;
DROP POLICY IF EXISTS "refund_staff_all" ON public.permintaan_refund;
CREATE POLICY "refund_select_own" ON public.permintaan_refund
  FOR SELECT USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "refund_staff_all" ON public.permintaan_refund
  FOR ALL USING (public.is_staff()) WITH CHECK (public.is_staff());
-- Tidak ada INSERT untuk pengguna: hanya lewat ajukan_refund() di server.

-- Ajukan refund: potong saldo sebesar biaya pemeriksaan yang gagal, dalam satu
-- transaksi, supaya saldo yang sama tidak bisa dipakai cek ulang SEKALIGUS
-- dicairkan.
CREATE OR REPLACE FUNCTION public.ajukan_refund(
  p_user          UUID,
  p_pemeriksaan   UUID,
  p_nama          TEXT,
  p_wa            TEXT,
  p_bank          TEXT,
  p_rekening      TEXT,
  p_atas_nama     TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_periksa public.pemeriksaan%ROWTYPE;
  v_saldo   INTEGER;
  v_id      UUID;
BEGIN
  SELECT * INTO v_periksa FROM public.pemeriksaan
  WHERE id = p_pemeriksaan AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pemeriksaan tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;
  IF v_periksa.status <> 'gagal' THEN
    RAISE EXCEPTION 'Refund hanya untuk pemeriksaan yang gagal.' USING ERRCODE = 'P0001';
  END IF;
  IF v_periksa.biaya_idr <= 0 THEN
    RAISE EXCEPTION 'Pemeriksaan ini tidak berbiaya.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.permintaan_refund WHERE pemeriksaan_id = p_pemeriksaan) THEN
    RAISE EXCEPTION 'Refund untuk pemeriksaan ini sudah diajukan.' USING ERRCODE = '23505';
  END IF;

  SELECT credit_balance INTO v_saldo FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF COALESCE(v_saldo, 0) < v_periksa.biaya_idr THEN
    RAISE EXCEPTION 'Saldo sudah terpakai, jadi tidak bisa dicairkan.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('rks.lewati_guard_saldo', 'on', true);
  UPDATE public.profiles SET credit_balance = credit_balance - v_periksa.biaya_idr WHERE id = p_user;
  PERFORM set_config('rks.lewati_guard_saldo', 'off', true);

  INSERT INTO public.permintaan_refund
    (user_id, pemeriksaan_id, jumlah, nama_customer, no_whatsapp, bank, no_rekening, atas_nama)
  VALUES
    (p_user, p_pemeriksaan, v_periksa.biaya_idr, p_nama, p_wa, p_bank, p_rekening, p_atas_nama)
  RETURNING id INTO v_id;

  INSERT INTO public.mutasi_kredit (user_id, jumlah, saldo_akhir, keterangan, ref_id)
  SELECT p_user, -v_periksa.biaya_idr, credit_balance, 'Refund ke rekening diajukan', v_id
  FROM public.profiles WHERE id = p_user;

  RETURN v_id;
END;
$$;

-- Admin memproses: 'selesai' = sudah ditransfer; 'ditolak' = saldo dikembalikan.
CREATE OR REPLACE FUNCTION public.proses_refund(
  p_id       UUID,
  p_status   TEXT,
  p_catatan  TEXT,
  p_admin    UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.permintaan_refund%ROWTYPE;
BEGIN
  IF p_status NOT IN ('selesai', 'ditolak') THEN
    RAISE EXCEPTION 'Status tidak dikenal.' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_row FROM public.permintaan_refund WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Permintaan refund tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;
  IF v_row.status <> 'menunggu' THEN
    RAISE EXCEPTION 'Permintaan ini sudah diproses.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.permintaan_refund
  SET status = p_status, catatan_admin = NULLIF(p_catatan, ''),
      diproses_oleh = p_admin, diproses_pada = now()
  WHERE id = p_id;

  IF p_status = 'ditolak' THEN
    PERFORM set_config('rks.lewati_guard_saldo', 'on', true);
    UPDATE public.profiles SET credit_balance = credit_balance + v_row.jumlah WHERE id = v_row.user_id;
    PERFORM set_config('rks.lewati_guard_saldo', 'off', true);
    INSERT INTO public.mutasi_kredit (user_id, jumlah, saldo_akhir, keterangan, ref_id)
    SELECT v_row.user_id, v_row.jumlah, credit_balance, 'Refund ditolak: saldo dikembalikan', p_id
    FROM public.profiles WHERE id = v_row.user_id;
  END IF;
END;
$$;

-- Hanya server (service role) yang boleh memanggil.
REVOKE EXECUTE ON FUNCTION public.ajukan_refund(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.proses_refund(UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ajukan_refund(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.proses_refund(UUID, TEXT, TEXT, UUID) TO service_role;

-- ── 2. Percobaan kode akses admin ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.percobaan_kode_admin (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip          TEXT,
  berhasil    BOOLEAN NOT NULL,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kode_admin_user ON public.percobaan_kode_admin (user_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS idx_kode_admin_ip ON public.percobaan_kode_admin (ip, dibuat_pada DESC);

ALTER TABLE public.percobaan_kode_admin ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "kode_admin_staff_select" ON public.percobaan_kode_admin;
CREATE POLICY "kode_admin_staff_select" ON public.percobaan_kode_admin
  FOR SELECT USING (public.is_staff());
-- Penulisan hanya lewat service role.

DO $$ BEGIN
  RAISE NOTICE '051_refund_dan_kode_admin: selesai.';
END $$;
