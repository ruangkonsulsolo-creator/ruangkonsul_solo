import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type StatusBonus = "layak" | "sudah" | "tamu" | "belum_masuk";

/** Apakah pengguna masih berhak atas bonus isi saldo pertama. */
export async function statusBonus(user: { id: string; is_anonymous?: boolean } | null): Promise<StatusBonus> {
  if (!user) return "belum_masuk";
  const admin = createAdminClient();
  const [{ data: profil }, { data: bonus }] = await Promise.all([
    admin.from("profiles").select("is_tamu").eq("id", user.id).maybeSingle(),
    admin.from("bonus_saldo").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (user.is_anonymous || profil?.is_tamu) return "tamu";
  return bonus ? "sudah" : "layak";
}
