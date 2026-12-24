import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** Cek header Authorization: Bearer <CALLISTA_JEMBATAN_KEY> dari skrip VPS. */
export function jembatanSah(request: Request): boolean {
  const kunci = process.env.CALLISTA_JEMBATAN_KEY ?? "";
  if (kunci.length < 32) return false;
  const kiriman = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(kiriman), h(kunci));
}
