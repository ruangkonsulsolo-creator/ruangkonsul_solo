"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toast, useToast } from "@/components/ui/toast";
import { Eye, EyeOff, Mail, Lock, KeyRound, ShieldCheck } from "lucide-react";
import { safeRedirectPath } from "@/lib/utils/safe-redirect";
import { BRAND } from "@/lib/brand";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const { toast, showToast, hideToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // Satu form untuk semua: role ditentukan database. Kolom "Kode khusus"
  // (opsional) dipakai admin (kode akses panel) dan mentor baru (kode MTR-…).
  const [kode, setKode] = useState("");
  /** Sudah login sebagai admin tapi belum lolos kode akses (mis. dialihkan dari /admin). */
  const [adminMasuk, setAdminMasuk] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const next = q.get("next") ?? "";
    if (q.get("sebagai") !== "admin" && !next.startsWith("/admin")) return;
    let batal = false;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!batal && j && ["admin", "superadmin"].includes(j.role)) setAdminMasuk(j.email ?? j.full_name ?? "admin"); })
      .catch(() => {});
    return () => { batal = true; };
  }, []);

  /** Verifikasi kode akses admin di server, lalu buka panel. */
  async function verifikasiAdmin(): Promise<boolean> {
    const res = await fetch("/api/auth/admin-verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kode }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(json.error ?? "Verifikasi kode akses gagal.", "error");
      if (res.status === 403 || res.status === 429) setAdminMasuk(null);
      setKode("");
      return false;
    }
    const next = safeRedirectPath(new URLSearchParams(window.location.search).get("next"));
    router.push(next.startsWith("/admin") ? next : json.role === "superadmin" ? "/admin/superadmin" : "/admin");
    router.refresh();
    return true;
  }

  async function keluarDulu() {
    await supabase.auth.signOut();
    setAdminMasuk(null);
    setKode("");
  }

  // Pesan dari /auth/callback (mis. Login Google dibatalkan / belum aktif).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const kode = q.get("error");
    if (!kode) return;
    const alasan = (q.get("alasan") ?? "").slice(0, 160);
    const pesan: Record<string, string> = {
      dibatalkan: "Masuk dengan Google dibatalkan.",
      provider: "Masuk dengan Google sedang tidak tersedia. Coba lagi atau gunakan email.",
      auth_callback_failed: "Sesi masuk kedaluwarsa. Silakan coba masuk lagi.",
      link_kedaluwarsa: "Link dari email sudah kedaluwarsa atau sudah dipakai. Silakan masuk atau minta link baru.",
    };
    showToast(`${pesan[kode] ?? "Gagal masuk. Silakan coba lagi."}${alasan ? ` (${alasan})` : ""}`, "error");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    if (adminMasuk) {
      if (!(await verifikasiAdmin())) setLoading(false);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      showToast(error.message === "Invalid login credentials" ? "Email atau password salah." : error.message, "error");
      setLoading(false);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const next = safeRedirectPath(params.get("next"));
    const me = await fetch("/api/me").then((r) => r.json()).catch(() => ({}));
    let role: string = me.role ?? "user";
    const k = kode.trim();

    // Admin: wajib kode akses. Kalau kolom kode kosong, minta diisi tanpa keluar.
    if (role === "admin" || role === "superadmin") {
      if (!k) {
        setAdminMasuk(me.email ?? email);
        showToast("Akun admin: isi kode akses admin untuk membuka panel.", "error");
        setLoading(false);
        return;
      }
      if (!(await verifikasiAdmin())) {
        setAdminMasuk(me.email ?? email);
        setLoading(false);
      }
      return;
    }

    // Customer yang mengisi kode mentor → jadi mentor.
    if (k && role === "user") {
      if (/^mtr-/i.test(k)) {
        const res = await fetch("/api/auth/pakai-kode-mentor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kode: k }),
        });
        const j = await res.json().catch(() => ({}));
        if (res.ok) {
          role = "mentor";
          showToast("Kode mentor diterima. Selamat bergabung! 🎉", "success");
        } else {
          showToast(`${j.error ?? "Kode mentor gagal dipakai."} Kamu masuk sebagai customer.`, "error");
        }
      } else {
        showToast("Kode khusus tidak berlaku untuk akun ini. Kamu masuk sebagai customer.", "error");
      }
    }

    // "/dashboard" adalah tujuan bawaan (middleware / tombol Masuk), bukan
    // tujuan khusus — jadi tetap arahkan sesuai role.
    const home = role === "superadmin" ? "/admin/superadmin" : role === "admin" ? "/admin" : role === "mentor" ? "/mentor" : "/dashboard";
    const tujuanKhusus = params.get("next") && next !== "/dashboard" && !next.startsWith("/admin");
    router.push(tujuanKhusus && !(role === "mentor" && next === "/dashboard") ? next : home);
    router.refresh();
  }

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    const params = new URLSearchParams(window.location.search);
    const next = safeRedirectPath(params.get("next"));
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      showToast("Gagal login dengan Google.", "error");
      setGoogleLoading(false);
    }
  }

  return (
    <>
      <div>
        <div className="mb-8">
          <h2 className="text-2xl font-extrabold text-slate-900">Selamat datang kembali! 👋</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Belum punya akun?{" "}
            <Link href="/daftar" className="font-semibold text-[#8B0000] hover:text-brand-light">
              Daftar gratis
            </Link>
          </p>
        </div>

        {!adminMasuk && (<>
        {/* Google */}
        <button type="button" onClick={handleGoogleLogin} disabled={googleLoading}
          className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-[#8B0000] hover:bg-brand-50 transition-all disabled:opacity-60">
          {googleLoading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
          )}
          {googleLoading ? "Mengarahkan..." : "Masuk dengan Google"}
        </button>

        <div className="my-5 flex items-center gap-3">
          <span className="flex-1 h-px bg-slate-200" />
          <span className="text-xs text-muted-foreground font-medium">atau masuk dengan email</span>
          <span className="flex-1 h-px bg-slate-200" />
        </div>
        </>)}

        <form onSubmit={handleEmailLogin} className="space-y-4">
          {adminMasuk ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
              <ShieldCheck className="mr-1 inline h-4 w-4 text-[#8B0000]" aria-hidden="true" />
              Masuk sebagai <b>{adminMasuk}</b>. Isi kode akses admin untuk membuka panel.{" "}
              <button type="button" onClick={keluarDulu} className="text-xs text-[#8B0000] hover:underline">Bukan Anda?</button>
            </p>
          ) : (<>
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-sm font-semibold text-slate-700">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <Input id="email" type="email" placeholder="nama@email.com" value={email}
                onChange={(e) => setEmail(e.target.value)} className="pl-9" required autoComplete="email" disabled={loading} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-sm font-semibold text-slate-700">Password</Label>
              <Link href="/lupa-password" className="text-xs text-[#8B0000] hover:underline">Lupa password?</Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <Input id="password" type={showPassword ? "text" : "password"} placeholder="••••••••"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="pl-9 pr-10" required autoComplete="current-password" disabled={loading} />
              <button type="button" onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          </>)}

          <div className="space-y-1.5">
            <Label htmlFor="kode" className="text-sm font-semibold text-slate-700">
              {adminMasuk ? "Kode akses admin" : <>Kode khusus <span className="font-normal text-slate-400">(opsional)</span></>}
            </Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <Input id="kode" type="password" placeholder={adminMasuk ? "Kode dari superadmin" : "Khusus admin & mentor"} value={kode}
                onChange={(e) => setKode(e.target.value)} className="pl-9" required={Boolean(adminMasuk)} autoComplete="one-time-code"
                maxLength={100} disabled={loading} />
            </div>
            {!adminMasuk && (
              <p className="text-xs text-muted-foreground">
                Customer cukup dikosongkan. Admin: kode akses panel. Mentor baru: kode MTR-… dari admin.
              </p>
            )}
          </div>

          <Button type="submit" className="w-full mt-2" size="lg" disabled={loading}>
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Memproses...
              </span>
            ) : adminMasuk ? "Verifikasi & Masuk" : "Masuk"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Dengan masuk, kamu setuju dengan{" "}
          <Link href="/syarat" className="text-[#8B0000] hover:underline">Syarat &amp; Ketentuan</Link>{" "}
          {BRAND.name}.
        </p>
      </div>

      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
    </>
  );
}
