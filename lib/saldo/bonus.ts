/** Bonus isi saldo pertama untuk akun terdaftar (lihat migration 058). */
export const BONUS_PERSEN = 20;
export const BONUS_MAKS = 100_000;

export function hitungBonus(nominal: number): number {
  if (!(nominal > 0)) return 0;
  return Math.min(Math.floor((nominal * BONUS_PERSEN) / 100), BONUS_MAKS);
}
