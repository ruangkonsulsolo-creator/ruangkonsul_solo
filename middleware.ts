import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { guardFor, homeForRole, type DbRole } from "@/lib/auth/roles";
import { ambilStatusProfil, HALAMAN_LENGKAPI } from "@/lib/auth/status-profil";
import { COOKIE_ADMIN, gerbangAktif, tokenAdminSah } from "@/lib/auth/gerbang-admin";

/**
 * Guard route berbasis role.
 *
 * Versi sebelumnya punya `const PREVIEW_MODE = true` yang mengembalikan
 * NextResponse.next() untuk SEMUA route terproteksi — termasuk
 * /admin/superadmin. Itu membuka laporan keuangan ke siapa pun yang tahu URL-
 * nya. Flag itu dihapus; tidak ada lagi jalan pintas yang bisa tertinggal
 * menyala saat deploy.
 *
 * Middleware hanya lapis pertama. Otorisasi sebenarnya ditegakkan RLS di
 * database (migration 018), sehingga bug routing di sini tidak bisa berubah
 * menjadi kebocoran data.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // tim.ruangkonsul.id → web Tim AI di /tim (login & API tetap di jalur aslinya).
  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (host.startsWith("tim.") && !pathname.startsWith("/tim") && !BEBAS_DI_TIM.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/tim" : `/tim${pathname}`;
    return NextResponse.redirect(url);
  }

  // Supabase kembali ke Site URL (beranda) dengan ?code=... bila redirectTo
  // tidak ada di daftar Redirect URLs. Teruskan ke /auth/callback agar kode
  // tetap ditukar menjadi sesi, alih-alih diabaikan diam-diam.
  if (pathname === "/") {
    const code = request.nextUrl.searchParams.get("code");
    const err = request.nextUrl.searchParams.get("error");
    if (!code && !err) return NextResponse.next();
    const tujuan = request.nextUrl.clone();
    tujuan.pathname = "/auth/callback";
    return NextResponse.redirect(tujuan);
  }

  if (pathname === "/dashboard/dashboard") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Pertahanan CSRF lapis kedua (cookie sesi sudah SameSite=Lax): permintaan
  // yang mengubah data dari situs lain ditolak. Webhook/cron dipanggil
  // server tanpa header Origin, jadi tidak terpengaruh.
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const asal = request.headers.get("origin");
    if (asal) {
      let host = "";
      try { host = new URL(asal).host; } catch { /* Origin rusak → tolak */ }
      if (host !== request.nextUrl.host && host !== request.headers.get("host")) {
        return NextResponse.json({ error: "Permintaan lintas situs ditolak." }, { status: 403 });
      }
    }
  }

  // API admin: role tetap dicek di tiap rute + RLS; di sini wajib kode akses admin.
  if (pathname.startsWith("/api/admin")) {
    if (!gerbangAktif()) return NextResponse.next();
    const uid = await uidDariCookie(request);
    if (!uid || !(await tokenAdminSah(request.cookies.get(COOKIE_ADMIN)?.value, uid))) {
      return NextResponse.json({ error: "Verifikasi kode akses admin diperlukan." }, { status: 401 });
    }
    return NextResponse.next();
  }

  const guard = guardFor(pathname);
  if (!guard) return NextResponse.next();

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getUser() memverifikasi JWT ke server Auth. Jangan ganti dengan
  // getSession(), yang hanya membaca cookie dan bisa dipalsukan.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Sesi tamu (anonymous, khusus pemeriksa naskah) tidak boleh masuk area login.
  if (!user || user.is_anonymous) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const profile = await ambilStatusProfil(supabase, user.id);

  // Profil belum terbentuk atau akun dinonaktifkan admin.
  if (!profile || profile.is_active === false) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", "akun-nonaktif");
    return NextResponse.redirect(loginUrl);
  }

  // Daftar via Google tapi belum mengisi nama/password/WhatsApp.
  if (!profile.registrasi_selesai) {
    const url = new URL(HALAMAN_LENGKAPI, request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const role = (profile.role ?? "user") as DbRole;

  if (!guard.allow.includes(role)) {
    // Diarahkan ke beranda miliknya sendiri, bukan ke halaman error, supaya
    // tidak membocorkan route mana yang ada.
    return NextResponse.redirect(new URL(homeForRole(role), request.url));
  }

  // Panel admin: selain role, wajib lolos kode akses admin (cookie bertanda tangan).
  if ((pathname.startsWith("/admin") || pathname === "/tim" || pathname.startsWith("/tim/")) && gerbangAktif()) {
    const sah = await tokenAdminSah(request.cookies.get(COOKIE_ADMIN)?.value, user.id);
    if (!sah) {
      const url = new URL("/login", request.url);
      url.searchParams.set("sebagai", "admin");
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}

/** User id dari sesi Supabase (diverifikasi ke server Auth), untuk rute API. */
async function uidDariCookie(request: NextRequest): Promise<string | null> {
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => request.cookies.getAll(), setAll: () => {} } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  return user && !user.is_anonymous ? user.id : null;
}

/** Jalur yang tidak dialihkan ke /tim saat dibuka dari tim.ruangkonsul.id. */
const BEBAS_DI_TIM = ["/login", "/auth", "/api", "/lengkapi-profil", "/admin", "/dashboard", "/mentor", "/_next", "/favicon.ico", "/manifest.webmanifest", "/robots.txt"];

export const config = {
  // Semua halaman (kecuali aset statis) supaya subdomain tim bisa dialihkan;
  // jalur publik lain langsung lolos karena tidak punya guard.
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|txt|xml|woff2?)$).*)"],
};
