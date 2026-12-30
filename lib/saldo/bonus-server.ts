import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type StatusBonus = "layak" | "sudah" | "tamu" | "belum_masuk";

/** Apakah pengguna masih berhak atas bonus isi saldo pertama. */
export async function statusBonus(user: { id: string; is_anonymous?: boolean } | null): Promise<StatusBonus> {
  if (!user) return "belum_masuk";
  const admin = createAdminClient();
  const [{ data: profil }, { data: bonus }] = await Promise.all([
    admin.from("profiles").select("is_tamu, registrasi_selesai").eq("id", user.id).maybeSingle(),
    admin.from("bonus_saldo").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  // Bonus hanya untuk akun yang sudah sign up lengkap (bukan tamu/anonim).
  if (user.is_anonymous || profil?.is_tamu || profil?.registrasi_selesai === false) return "tamu";
  return bonus ? "sudah" : "layak";
}
