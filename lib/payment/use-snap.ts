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

const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");

/**
 * Popup "Bayar Manual" (QRIS statis toko). Dipakai bila token berawalan "manual:".
 * Resolve "pending" setelah pembeli menekan "Saya sudah bayar", "closed" bila ditutup.
 */
async function openManual(orderId: string): Promise<SnapOutcome> {
  const res = await fetch(`/api/payment/manual?order=${encodeURIComponent(orderId)}`, { cache: "no-store" });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.data) throw new Error(j.error ?? "Gagal memuat tagihan.");
  const d = j.data as {
    jenis: string; nominal: number; kode_unik: number; total: number; status: string; sudah_klaim: boolean;
    batas: string; qris_url: string | null; nama_penerima: string | null; jam_konfirmasi: string | null;
  };
  if (d.status !== "pending") return d.status === "paid" ? "success" : "error";

  return new Promise<SnapOutcome>((resolve) => {
    const el = (tag: string, cls = "", teks?: string) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (teks != null) e.textContent = teks;
      return e;
    };
    const latar = el("div", "fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4");
    latar.setAttribute("role", "dialog");
    latar.setAttribute("aria-modal", "true");
    latar.setAttribute("aria-label", "Bayar dengan QRIS");
    const kotak = el("div", "max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl");
    latar.appendChild(kotak);

    const selesai = (h: SnapOutcome) => {
      document.removeEventListener("keydown", esc);
      latar.remove();
      resolve(h);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") selesai("closed"); };
    document.addEventListener("keydown", esc);

    kotak.appendChild(el("p", "text-xs font-semibold uppercase tracking-wide text-slate-500", `Bayar ${d.jenis}`));
    kotak.appendChild(el("h2", "mt-1 text-lg font-extrabold text-slate-900", "Scan QRIS & bayar tepat"));

    const totalBox = el("div", "mt-3 rounded-xl border-2 border-red-700 bg-red-50 p-3 text-center");
    totalBox.appendChild(el("div", "text-xs text-slate-600", "Total yang harus dibayar"));
    const angka = el("div", "text-3xl font-extrabold text-red-800", rupiah(d.total));
    totalBox.appendChild(angka);
    totalBox.appendChild(el("div", "mt-1 text-xs text-slate-600",
      `${rupiah(d.nominal)} + kode unik ${d.kode_unik}. Bayar persis sampai 3 digit terakhir agar cepat dikenali.`));
    const salin = el("button", "mt-2 rounded-md border bg-white px-3 py-1 text-xs font-semibold hover:bg-slate-50", "Salin nominal") as HTMLButtonElement;
    salin.type = "button";
    salin.onclick = () => {
      void navigator.clipboard?.writeText(String(d.total)).then(() => { salin.textContent = "Tersalin ✓"; }).catch(() => undefined);
    };
    totalBox.appendChild(salin);
    kotak.appendChild(totalBox);

    if (d.qris_url) {
      const img = document.createElement("img");
      img.src = d.qris_url;
      img.alt = "QRIS Ruang Konsul Solo";
      img.className = "mx-auto mt-4 w-64 max-w-full rounded-lg border";
      kotak.appendChild(img);
      const unduh = el("a", "mt-2 block text-center text-xs font-semibold text-red-700 underline", "Unduh gambar QRIS") as HTMLAnchorElement;
      unduh.href = d.qris_url;
      unduh.target = "_blank";
      unduh.rel = "noopener";
      kotak.appendChild(unduh);
    } else {
      kotak.appendChild(el("p", "mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800", "QRIS belum tersedia. Hubungi admin lewat WhatsApp untuk membayar."));
    }
    if (d.nama_penerima) kotak.appendChild(el("p", "mt-2 text-center text-sm text-slate-700", `Penerima: ${d.nama_penerima}`));

    const ol = el("ol", "mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-700");
    [
      "Buka m-banking / e-wallet (semua bank & e-wallet bisa), pilih Scan QRIS.",
      `Masukkan nominal ${rupiah(d.total)} persis.`,
      "Setelah berhasil, tekan tombol \"Saya sudah bayar\" di bawah.",
      `Admin mengonfirmasi${d.jam_konfirmasi ? ` (${d.jam_konfirmasi})` : ""}, lalu pesanan/saldo aktif otomatis.`,
    ].forEach((t) => ol.appendChild(el("li", "", t)));
    kotak.appendChild(ol);
    const batas = new Date(d.batas).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
    kotak.appendChild(el("p", "mt-2 text-xs text-slate-500", `Bayar sebelum ${batas} WIB.`));

    const status = el("p", "mt-3 hidden text-sm");
    kotak.appendChild(status);

    const aksi = el("div", "mt-4 flex flex-col gap-2 sm:flex-row-reverse");
    const sudah = el("button", "flex-1 rounded-lg bg-red-800 px-4 py-3 text-sm font-bold text-white hover:bg-red-900 disabled:opacity-60",
      d.sudah_klaim ? "Sudah ditandai dibayar ✓" : "Saya sudah bayar") as HTMLButtonElement;
    sudah.type = "button";
    sudah.onclick = async () => {
      if (d.sudah_klaim) return selesai("pending");
      sudah.disabled = true;
      sudah.textContent = "Mengirim…";
      const r = await fetch("/api/payment/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: orderId }),
      }).catch(() => null);
      if (r?.ok) return selesai("pending");
      const jj = r ? await r.json().catch(() => ({})) : {};
      status.textContent = jj.error ?? "Gagal mengirim. Coba lagi.";
      status.className = "mt-3 text-sm text-red-700";
      sudah.disabled = false;
      sudah.textContent = "Saya sudah bayar";
    };
    const nanti = el("button", "flex-1 rounded-lg border px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50", "Nanti saja") as HTMLButtonElement;
    nanti.type = "button";
    nanti.onclick = () => selesai("closed");
    aksi.appendChild(sudah);
    aksi.appendChild(nanti);
    kotak.appendChild(aksi);

    document.body.appendChild(latar);
    sudah.focus();
  });
}

export type PantauBayar = { paymentId: string } | { purpose: "order" | "produk" | "booking" | "saldo"; referenceId: string };

export const isIpaymuUrl = (t: string) => /^https:\/\/([a-z0-9-]+\.)*ipaymu\.com\//.test(t);

/**
 * iPaymu (Redirect Payment): halaman bayar dibuka di TAB BARU, sementara tab
 * website menampilkan panel tunggu yang mengecek status tiap 3 detik.
 * Halaman sukses iPaymu sering tidak mengarahkan balik ke website, jadi
 * website yang melanjutkan sendiri begitu pembayaran tercatat lunas.
 */
function openIpaymu(url: string, pantau?: PantauBayar): Promise<SnapOutcome> {
  return new Promise<SnapOutcome>((resolve) => {
    const el = (tag: string, cls = "", teks?: string) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (teks != null) e.textContent = teks;
      return e;
    };
    let tab: Window | null = null;
    try { tab = window.open(url, "_blank"); } catch { tab = null; }

    const latar = el("div", "fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4");
    latar.setAttribute("role", "dialog");
    latar.setAttribute("aria-modal", "true");
    latar.setAttribute("aria-label", "Menunggu pembayaran");
    const kotak = el("div", "w-full max-w-md rounded-t-2xl bg-white p-5 text-center shadow-xl sm:rounded-2xl");
    latar.appendChild(kotak);

    let timer: ReturnType<typeof setInterval> | null = null;
    let beres = false;
    const selesai = (h: SnapOutcome) => {
      if (beres) return;
      beres = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", cekSaatKembali);
      window.removeEventListener("focus", cekSaatKembali);
      latar.remove();
      resolve(h);
    };

    kotak.appendChild(el("div", "mx-auto h-10 w-10 animate-spin rounded-full border-4 border-red-200 border-t-red-700"));
    kotak.appendChild(el("h2", "mt-3 text-lg font-extrabold text-slate-900", "Selesaikan pembayaran"));
    const info = el("p", "mt-1 text-sm text-slate-600", tab
      ? "Halaman pembayaran iPaymu terbuka di tab baru. Setelah bayar, kembali ke tab ini — kamu akan diarahkan otomatis."
      : "Klik tombol di bawah untuk membuka halaman pembayaran iPaymu. Setelah bayar, kembali ke tab ini.");
    kotak.appendChild(info);
    const status = el("p", "mt-3 text-xs font-semibold text-slate-500", pantau ? "Status pembayaran dicek otomatis…" : "");
    kotak.appendChild(status);

    const aksi = el("div", "mt-4 flex flex-col gap-2");
    const buka = el("button", "rounded-lg bg-red-800 px-4 py-3 text-sm font-bold text-white hover:bg-red-900",
      tab ? "Buka halaman pembayaran lagi" : "Buka halaman pembayaran") as HTMLButtonElement;
    buka.type = "button";
    buka.onclick = () => {
      const w = window.open(url, "_blank");
      if (!w) { window.location.assign(url); return; }
      tab = w;
      buka.textContent = "Buka halaman pembayaran lagi";
    };
    const sudah = el("button", "rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50",
      "Saya sudah bayar") as HTMLButtonElement;
    sudah.type = "button";
    sudah.onclick = async () => {
      if (!pantau) return selesai("pending");
      sudah.disabled = true;
      sudah.textContent = "Mengecek…";
      const st = await syncPaymentStatus(pantau);
      if (st === "paid") return selesai("success");
      sudah.disabled = false;
      sudah.textContent = "Saya sudah bayar";
      status.textContent = "Pembayaran belum tercatat. Kalau sudah bayar, tunggu sebentar — dicek otomatis tiap 3 detik.";
      status.className = "mt-3 text-xs font-semibold text-amber-700";
    };
    const nanti = el("button", "rounded-lg px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800", "Tutup, bayar nanti") as HTMLButtonElement;
    nanti.type = "button";
    nanti.onclick = () => selesai("closed");
    aksi.appendChild(buka);
    aksi.appendChild(sudah);
    aksi.appendChild(nanti);
    kotak.appendChild(aksi);
    document.body.appendChild(latar);

    const cek = async () => {
      if (beres || !pantau) return;
      const st = await syncPaymentStatus(pantau);
      if (st === "paid") selesai("success");
      else if (st && !["pending"].includes(st)) selesai("error");
    };
    function cekSaatKembali() { if (document.visibilityState === "visible") void cek(); }
    if (pantau) {
      timer = setInterval(() => { if (document.visibilityState === "visible") void cek(); }, 3000);
      document.addEventListener("visibilitychange", cekSaatKembali);
      window.addEventListener("focus", cekSaatKembali);
    }
  });
}

export async function openSnap(token: string, pantau?: PantauBayar): Promise<SnapOutcome> {
  if (token.startsWith("manual:")) return openManual(token.slice("manual:".length));
  if (isIpaymuUrl(token)) return openIpaymu(token, pantau);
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
      const outcome = await openSnap(token, paymentId ? { paymentId } : undefined);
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
