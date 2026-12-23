import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { wajibStaf } from "@/lib/auth/wajib-staf";
import { mintaSaran } from "@/lib/arel/saran";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const skema = z.object({
  chat: z.string().trim().min(2).max(4000),
  nama: z.string().trim().max(80).optional().default(""),
});

/**
 * Arel: tiga saran balasan WhatsApp untuk chat klien. Khusus staf.
 * Tidak mengirim apa pun ke klien; admin memilih, menyunting, lalu mengirim sendiri.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Masuk dulu." }, { status: 401 });
  const ditolak = await wajibStaf(supabase, user.id);
  if (ditolak) return ditolak;

  const parsed = skema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tempel isi chat klien dulu." }, { status: 400 });

  const hasil = await mintaSaran(parsed.data.chat, parsed.data.nama);
  if ("error" in hasil) return NextResponse.json({ error: hasil.error }, { status: hasil.status });
  return NextResponse.json({ saran: hasil.saran });
}
