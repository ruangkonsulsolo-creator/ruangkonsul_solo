/**
 * Gerbang kode akses admin.
 *
 * Login admin/superadmin butuh DUA hal: password akun + kode akses admin
 * (ADMIN_ACCESS_CODE di server). Setelah kode benar, server memasang cookie
 * httpOnly bertanda tangan HMAC yang terikat ke user id dan kedaluwarsa
 * 12 jam. Middleware menolak /admin dan /api/admin tanpa cookie itu.
 *
 * Memakai Web Crypto supaya jalan di Edge (middleware) maupun Node (API).
 * Mengganti ADMIN_ACCESS_CODE otomatis mengeluarkan semua sesi admin.
 */

export const COOKIE_ADMIN = "rk_admin_ok";
export const MASA_BERLAKU_DETIK = 12 * 60 * 60;

/** Gerbang aktif hanya bila kode akses sudah disetel di server. */
export function gerbangAktif(): boolean {
  return (process.env.ADMIN_ACCESS_CODE ?? "").trim().length >= 6;
}

function kunciRahasia(): string {
  return `${(process.env.ADMIN_ACCESS_CODE ?? "").trim()}::${process.env.LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ""}`;
}

async function hmacHex(kunci: string, pesan: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(kunci), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(pesan));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function samaPanjangTetap(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

/** Bandingkan kode yang diketik dengan ADMIN_ACCESS_CODE tanpa bocor lewat waktu. */
export async function kodeCocok(kode: string): Promise<boolean> {
  const benar = (process.env.ADMIN_ACCESS_CODE ?? "").trim();
  if (!benar) return false;
  const garam = "rk-kode-admin";
  const [a, b] = await Promise.all([hmacHex(garam, kode.trim()), hmacHex(garam, benar)]);
  return samaPanjangTetap(a, b);
}

export async function buatTokenAdmin(userId: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + MASA_BERLAKU_DETIK;
  const isi = `${userId}.${exp}`;
  return `${isi}.${await hmacHex(kunciRahasia(), isi)}`;
}

export async function tokenAdminSah(token: string | undefined, userId: string): Promise<boolean> {
  if (!token) return false;
  const [uid, exp, sig] = token.split(".");
  if (!uid || !exp || !sig || uid !== userId) return false;
  if (!(Number(exp) > Math.floor(Date.now() / 1000))) return false;
  return samaPanjangTetap(sig, await hmacHex(kunciRahasia(), `${uid}.${exp}`));
}
