"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** Ditandai setelah top up lunas di sesi ini (lihat BeliSaldo). */
export const KUNCI_TOPUP = "rk_sudah_topup";

/**
 * Poster promo bonus saldo — tampil setiap kali halaman publik dibuka
 * (refresh maupun pindah menu). Klik poster → halaman Isi Saldo; membeli
 * saldo di sana wajib punya akun terdaftar. Tidak tampil di Isi Saldo, dan
 * berhenti tampil begitu pengunjung sudah punya akun (login) atau top up.
 */
export function PopupPromo() {
  const pathname = usePathname();
  const [buka, setBuka] = useState(false);
  // null = belum dicek; false = akun sudah pernah top up → popup berhenti.
  const [boleh, setBoleh] = useState<boolean | null>(null);

  useEffect(() => {
    let batal = false;
    try {
      if (window.sessionStorage.getItem(KUNCI_TOPUP)) { setBoleh(false); return; }
    } catch { /* abaikan */ }
    fetch("/api/promo/popup", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (!batal) setBoleh(j?.tampil !== false); })
      .catch(() => { if (!batal) setBoleh(true); });
    return () => { batal = true; };
  }, []);

  useEffect(() => {
    setBuka(false);
    if (!boleh) return;
    if (pathname?.startsWith("/isi-saldo")) return;
    const t = window.setTimeout(() => setBuka(true), 700);
    return () => window.clearTimeout(t);
  }, [pathname, boleh]);

  useEffect(() => {
    if (!buka) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setBuka(false); };
    document.addEventListener("keydown", esc);
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = lama; };
  }, [buka]);

  if (!buka) return null;

  // Portal ke <body>: pembungkus halaman yang memakai transform/animasi
  // membuat "fixed" ikut tergulung, sehingga popup tidak di tengah layar.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Promo bonus saldo 20% untuk top up pertama"
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/70 p-4"
      onClick={() => setBuka(false)}
    >
      <div className="relative w-full max-w-[400px] sm:max-w-[440px]" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => setBuka(false)}
          aria-label="Tutup promo"
          className="absolute -right-2 -top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-lg transition-transform hover:scale-105 sm:-right-4 sm:-top-4"
        >
          <X className="h-6 w-6" strokeWidth={3} aria-hidden="true" />
        </button>
        <Link href="/isi-saldo" onClick={() => setBuka(false)} className="block overflow-hidden rounded-2xl shadow-2xl">
          <Image
            src="/promo/popup-bonus-saldo.jpg"
            alt="Bonus saldo 20% untuk top up pertama di Ruangkonsul.id"
            width={864}
            height={1152}
            priority
            sizes="(max-width: 640px) 90vw, 440px"
            className="h-auto max-h-[78vh] w-full object-contain"
          />
        </Link>
        <div className="mt-3 flex gap-2">
          <Link
            href="/isi-saldo"
            onClick={() => setBuka(false)}
            className="flex-1 rounded-xl bg-amber-400 px-4 py-3 text-center text-sm font-extrabold text-red-900 shadow hover:bg-amber-300"
          >
            Top Up Sekarang
          </Link>
          <button
            type="button"
            onClick={() => setBuka(false)}
            className="rounded-xl bg-white/95 px-4 py-3 text-sm font-bold text-slate-700 shadow hover:bg-white"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
