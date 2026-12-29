/** Layanan 24 jam yang bisa ditutup admin saat stok habis (dipakai klien & server). */
export type TabLayanan = "plagiasi" | "ai" | "drillbit" | "parafrase";

export const LAYANAN_24JAM: { tab: TabLayanan; label: string; slugs: string[] }[] = [
  { tab: "plagiasi", label: "Cek Turnitin", slugs: ["plagiasi-manual", "plagiasi-manual-lama"] },
  { tab: "ai", label: "Cek AI (ZeroGPT)", slugs: ["cek-ai"] },
  { tab: "drillbit", label: "Cek DrillBit", slugs: ["drillbit-manual"] },
  { tab: "parafrase", label: "Jasa Parafrase", slugs: ["parafrase", "parafrase-manual", "parafrase-manual-express", "parafrase-manual-mepet"] },
];

export const TANPA_HABIS: Record<TabLayanan, boolean> = { plagiasi: false, ai: false, drillbit: false, parafrase: false };

/** Tab mana yang memakai slug ini. */
export function tabUntukSlug(slug: string): TabLayanan | null {
  return LAYANAN_24JAM.find((l) => l.slugs.includes(slug))?.tab ?? null;
}

export const PESAN_HABIS = "Layanan ini sedang habis/ditutup sementara. Silakan coba lagi nanti atau pilih layanan lain.";
