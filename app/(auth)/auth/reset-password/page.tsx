"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Toast, useToast } from "@/components/ui/toast";

/**
 * Atur password baru — tujuan link "Lupa password" (lihat /lupa-password).
 *
 * Link dari email Supabase bisa datang dalam tiga bentuk, tergantung
 * pengaturan proyek & template email:
 *   - ?code=...                 (PKCE, bawaan @supabase/ssr)
 *   - ?token_hash=...&type=recovery (template email kustom)
 *   - #access_token=...         (alur implicit lama; ditangani otomatis klien)
 * Ketiganya ditukar menjadi sesi di sini, lalu password disimpan lewat updateUser().
 */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-slate-400" />}>
      <FormResetPassword />
    </Suspense>
  );
}

function FormResetPassword() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = createClient();
  const { toast, showToast, hideToast } = useToast();

  const [siap, setSiap] = useState<"memeriksa" | "ok" | "tidak_valid">("memeriksa");
  const [password, setPassword] = useState("");
  const [ulang, setUlang] = useState("");
  const [lihat, setLihat] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selesai, setSelesai] = useState(false);
  const sudahCek = useRef(false);

  useEffect(() => {
    // StrictMode menjalankan efek dua kali; kode PKCE hanya bisa ditukar sekali.
    if (sudahCek.current) return;
    sudahCek.current = true;

    (async () => {
      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const type = params.get("type") as EmailOtpType | null;
      const galat = params.get("error_description") ?? params.get("error");

      if (galat) return setSiap("tidak_valid");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) console.warn("[reset-password] exchange gagal:", error.message);
      } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) console.warn("[reset-password] verifyOtp gagal:", error.message);
      }
      // Bersihkan token dari address bar supaya tidak ikut tersalin/terbagikan.
      if (code || tokenHash) window.history.replaceState(null, "", window.location.pathname);

      const { data } = await supabase.auth.getUser();
      setSiap(data.user ? "ok" : "tidak_valid");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return showToast("Password minimal 8 karakter.", "error");
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return showToast("Password harus berisi huruf dan angka.", "error");
    if (password !== ulang) return showToast("Konfirmasi password tidak sama.", "error");

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      const msg = /different|same/i.test(error.message)
        ? "Password baru harus berbeda dari password lama."
        : /session|expired|jwt/i.test(error.message)
          ? "Sesi reset sudah kedaluwarsa. Minta link baru."
          : "Gagal menyimpan password. Coba lagi.";
      return showToast(msg, "error");
    }
    setSelesai(true);
    setTimeout(() => {
      router.replace("/dashboard");
      router.refresh();
    }, 1500);
  }

  if (siap === "memeriksa") {
    return (
      <Card className="w-full max-w-md text-center">
        <CardContent className="py-10">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" aria-label="Memeriksa link" />
          <p className="mt-3 text-sm text-muted-foreground">Memeriksa link reset…</p>
        </CardContent>
      </Card>
    );
  }

  if (siap === "tidak_valid") {
    return (
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle>Link tidak valid</CardTitle>
          <CardDescription>
            Link reset password tidak valid atau sudah kedaluwarsa. Link hanya bisa dipakai sekali
            dan harus dibuka di browser yang sama dengan tempat kamu memintanya.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild className="w-full">
            <Link href="/lupa-password">Minta link baru</Link>
          </Button>
          <Link href="/login" className="block text-sm text-muted-foreground hover:underline">
            Kembali ke login
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (selesai) {
    return (
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 text-2xl">✅</div>
          <CardTitle>Password berhasil diubah</CardTitle>
          <CardDescription>Mengalihkan ke dashboard…</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Atur password baru</CardTitle>
          <CardDescription>Minimal 8 karakter. Setelah disimpan, kamu langsung masuk.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Password baru</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={lihat ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setLihat((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={lihat ? "Sembunyikan password" : "Tampilkan password"}
                >
                  {lihat ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ulang">Ulangi password baru</Label>
              <Input
                id="ulang"
                type={lihat ? "text" : "password"}
                autoComplete="new-password"
                value={ulang}
                onChange={(e) => setUlang(e.target.value)}
                required
                disabled={loading}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Menyimpan..." : "Simpan Password"}
            </Button>
          </form>
        </CardContent>
      </Card>
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
    </>
  );
}
