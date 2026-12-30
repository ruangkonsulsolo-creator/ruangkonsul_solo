-- 067: Bonus isi saldo pertama hanya untuk akun yang benar-benar terdaftar:
-- bukan sesi anonim, bukan tamu, dan registrasi (nama/WA/password) sudah selesai.
CREATE OR REPLACE FUNCTION public.kredit_bonus_isi_saldo(
  p_user_id    uuid,
  p_payment_id uuid,
  p_nominal    integer,
  p_persen     integer DEFAULT 20,
  p_maks       integer DEFAULT 100000
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tamu    boolean;
  v_selesai boolean;
  v_anon    boolean;
  v_bonus   integer;
  v_saldo   integer;
BEGIN
  IF p_nominal IS NULL OR p_nominal <= 0 THEN RETURN 0; END IF;

  SELECT is_tamu, registrasi_selesai INTO v_tamu, v_selesai
    FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND OR coalesce(v_tamu, false) OR NOT coalesce(v_selesai, false) THEN RETURN 0; END IF;

  SELECT is_anonymous INTO v_anon FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND OR coalesce(v_anon, false) THEN RETURN 0; END IF;

  IF EXISTS (SELECT 1 FROM public.bonus_saldo WHERE user_id = p_user_id) THEN RETURN 0; END IF;

  v_bonus := least(floor(p_nominal * p_persen / 100.0)::integer, p_maks);
  IF v_bonus <= 0 THEN RETURN 0; END IF;

  INSERT INTO public.bonus_saldo (user_id, payment_id, nominal_idr, bonus_idr)
  VALUES (p_user_id, p_payment_id, p_nominal, v_bonus)
  ON CONFLICT (user_id) DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;

  PERFORM set_config('rks.lewati_guard_saldo', 'on', true);
  UPDATE public.profiles SET credit_balance = coalesce(credit_balance, 0) + v_bonus
   WHERE id = p_user_id RETURNING credit_balance INTO v_saldo;
  PERFORM set_config('rks.lewati_guard_saldo', 'off', true);

  INSERT INTO public.mutasi_kredit (user_id, jumlah, saldo_akhir, keterangan, ref_id)
  VALUES (p_user_id, v_bonus, v_saldo, format('Bonus %s%% isi saldo pertama', p_persen), gen_random_uuid());

  RETURN v_bonus;
END $$;
REVOKE ALL ON FUNCTION public.kredit_bonus_isi_saldo(uuid, uuid, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kredit_bonus_isi_saldo(uuid, uuid, integer, integer, integer) TO service_role;
