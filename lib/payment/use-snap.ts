"use client";

import { useCallback, useState } from "react";

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        options: {
          onSuccess?: (result: unknown) => void;
          onPending?: (result: unknown) => void;
          onError?: (result: unknown) => void;
          onClose?: () => void;
        }
      ) => void;
      hide: () => void;
    };
    checkout?: {
      process: (
        reference: string,
        options: {
          defaultLanguage?: string;
          successEvent?: (result: unknown) => void;
          pendingEvent?: (result: unknown) => void;
          errorEvent?: (result: unknown) => void;
          closeEvent?: (result: unknown) => void;
        }
      ) => void;
    };
  }
}

/** Gateway aktif di browser (lihat lib/payment/midtrans.ts → pakaiDuitku). */
const PAKAI_DUITKU = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === "duitku";
let duitkuPromise: Promise<void> | null = null;

/** Muat duitku.js (Duitku POP) sekali saja. */
function loadDuitku(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.checkout?.process) return Promise.resolve();
  if (duitkuPromise) return duitkuPromise;
  duitkuPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.id = "duitku-pop";
    script.src =
      process.env.NEXT_PUBLIC_DUITKU_IS_PRODUCTION === "true"
        ? "https://app-prod.duitku.com/lib/js/duitku.js"
        : "https://app-sandbox.duitku.com/lib/js/duitku.js";
    script.onload = () => resolve();
    script.onerror = () => {
      duitkuPromise = null;
      reject(new Error("Gagal memuat halaman pembayaran Duitku. Periksa koneksi internet."));
    };
    document.body.appendChild(script);
  });
  return duitkuPromise;
}

/** Buka popup Duitku POP; resolve saat user selesai / menutup popup. */
async function openDuitku(reference: string): Promise<SnapOutcome> {
  await loadDuitku();
  return new Promise<SnapOutcome>((resolve) => {
    let selesai = false;
    const akhiri = (h: SnapOutcome) => { if (!selesai) { selesai = true; resolve(h); } };
    try {
      window.checkout!.process(reference, {
        defaultLanguage: "id",
        successEvent: () => akhiri("success"),
        pendingEvent: () => akhiri("pending"),
        errorEvent: () => akhiri("error"),
        closeEvent: () => akhiri("closed"),
      });
    } catch {
      akhiri("error");
    }
  });
}

export type SnapOutcome = "success" | "pending" | "error" | "closed";

let snapPromise: Promise<void> | null = null;

/** Muat snap.js sekali saja. */
export function loadSnap(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.snap) return Promise.resolve();
  if (snapPromise) return snapPromise;

  snapPromise = new Promise<void>((resolve, reject) => {
    const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
    if (!clientKey) {
      reject(new Error("NEXT_PUBLIC_MIDTRANS_CLIENT_KEY belum di-set."));
      return;
    }
    const script = document.createElement("script");
    script.id = "midtrans-snap";
    script.src =
      process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true"
        ? "https://app.midtrans.com/snap/snap.js"
        : "https://app.sandbox.midtrans.com/snap/snap.js";
    script.setAttribute("data-client-key", clientKey);
    script.onload = () => resolve();
    script.onerror = () => {
      snapPromise = null;
      reject(new Error("Gagal memuat Midtrans Snap. Periksa koneksi internet."));
    };
    document.body.appendChild(script);
  });
  return snapPromise;
}

/** Buka popup Snap; resolve saat user selesai / menutup popup. */
export async function openSnap(token: string): Promise<SnapOutcome> {
  if (PAKAI_DUITKU) return openDuitku(token);
  await loadSnap();
  return new Promise<SnapOutcome>((resolve) => {
    let selesai = false;
    let pernahTampil = false;
    let jagaan: ReturnType<typeof setInterval> | null = null;
    const akhiri = (hasil: SnapOutcome) => {
      if (selesai) return;
      selesai = true;
      if (jagaan) clearInterval(jagaan);
      resolve(hasil);
    };

    // Penjaga: di layar QRIS, tombol "x" Snap kadang menutup popup tanpa
    // memanggil callback apa pun → tombol bayar berputar selamanya. Bila
    // iframe Snap sudah pernah tampil lalu hilang, anggap ditutup.
    const snapTerlihat = () => {
      const el = document.getElementById("snap-midtrans") as HTMLElement | null;
      if (!el) return false;
      const gaya = window.getComputedStyle(el);
      return gaya.display !== "none" && gaya.visibility !== "hidden" && el.offsetWidth > 0;
    };
    let hilangSejak = 0;
    jagaan = setInterval(() => {
      if (snapTerlihat()) {
        pernahTampil = true;
        hilangSejak = 0;
      } else if (pernahTampil) {
        // Beri jeda singkat agar callback resmi (success/pending) menang lebih dulu.
        hilangSejak ||= Date.now();
        if (Date.now() - hilangSejak > 1200) akhiri("closed");
      }
    }, 400);

    try {
      window.snap!.pay(token, {
        onSuccess: () => akhiri("success"),
        onPending: () => akhiri("pending"),
        onError: () => akhiri("error"),
        onClose: () => akhiri("closed"),
      });
    } catch {
      // Snap menolak membuka (mis. popup sebelumnya masih terbuka).
      try { window.snap?.hide(); } catch { /* abaikan */ }
      akhiri("error");
    }
  });
}

/**
 * Minta server mengecek status langsung ke Midtrans (cadangan jika webhook
 * belum sampai). Mengembalikan status internal: paid | pending | failed | ...
 */
export async function syncPaymentStatus(
  args: { paymentId: string } | { purpose: "order" | "produk" | "booking" | "saldo"; referenceId: string }
): Promise<string | null> {
  const body =
    "paymentId" in args
      ? { payment_id: args.paymentId }
      : { purpose: args.purpose, reference_id: args.referenceId };
  try {
    const res = await fetch("/api/payment/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return json?.data?.status ?? null;
  } catch {
    return null;
  }
}

/**
 * Alur lengkap: buka Snap → sinkron status (retry singkat) → kembalikan status akhir.
 */
export function useSnapCheckout() {
  const [busy, setBusy] = useState(false);

  const pay = useCallback(async (token: string, paymentId?: string) => {
    setBusy(true);
    try {
      const outcome = await openSnap(token);
      let status: string | null = outcome === "success" ? "paid" : outcome === "pending" ? "pending" : null;

      if (paymentId && outcome !== "closed") {
        // Settlement e-wallet/QRIS biasanya instan; beri beberapa detik untuk Midtrans
        for (let i = 0; i < 3; i++) {
          const s = await syncPaymentStatus({ paymentId });
          if (s && s !== "pending") {
            status = s;
            break;
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      return { outcome, status };
    } finally {
      setBusy(false);
    }
  }, []);

  /** Lepas status sibuk secara manual (tombol "Batalkan" bila popup macet). */
  const reset = useCallback(() => {
    try { if (!PAKAI_DUITKU) window.snap?.hide(); } catch { /* abaikan */ }
    setBusy(false);
  }, []);

  return { pay, busy, reset };
}
