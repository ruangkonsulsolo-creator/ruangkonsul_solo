"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const KUNCI = "rk_popup_bonus_saldo_v1";

/**
 * Poster promo bonus saldo — tampil SEKALI saja, saat pengunjung pertama kali
 * membuka website (ditandai di localStorage). Klik poster → halaman Isi Saldo;
 * membeli saldo di sana wajib punya akun terdaftar.
 */
export function PopupPromo() {
  const pathname = usePathname();
  const [buka, setBukaState] = useState(false);
  // Ditandai "sudah dilihat" saat ditutup / diklik, bukan saat muncul —
  // supaya popup yang tidak sempat dilihat (mis. di tab lain) tetap tampil.
  const setBuka = (v: boolean) => {
    if (!v) { try { window.localStorage.setItem(KUNCI, new Date().toISOString()); } catch { /* abaikan */ } }
    setBukaState(v);
  };

  useEffect(() => {
    if (pathname?.startsWith("/isi-saldo")) return;
    let sudah = true;
    try { sudah = !!window.localStorage.getItem(KUNCI); } catch { sudah = true; }
    if (sudah) return;
    const t = window.setTimeout(() => setBuka(true), 700);
    return () => window.clearTimeout(t);
  }, [pathname]);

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
