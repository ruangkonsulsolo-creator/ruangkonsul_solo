"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";

/**
 * Tombol unduh berkas laporan.
 *
 * Laporan dibuat saat diminta (mis. PDF ZeroGPT diambil lalu digabung), jadi
 * butuh beberapa detik. Tautan <a download> biasa tidak memberi tanda apa pun
 * selama itu dan di Safari kerap terasa "tidak bisa diklik". Tombol ini
 * menampilkan status, mengunduh berkas sebagai blob, lalu menyimpannya dengan
 * nama dari server. Kalau gagal, pesan galat dari server ditampilkan.
 */
export function TombolUnduh({
  href,
  label,
  className,
  ikonKecil = false,
}: {
  href: string;
  label: string;
  className: string;
  ikonKecil?: boolean;
}) {
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const ukuran = ikonKecil ? "h-3.5 w-3.5" : "h-5 w-5";

  async function unduh(e: React.MouseEvent<HTMLAnchorElement>) {
    // Biarkan klik tengah / Cmd+klik berjalan seperti tautan biasa.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (memuat) return;
    setMemuat(true);
    setGalat(null);
    try {
      const res = await fetch(href, { cache: "no-store", credentials: "same-origin" });
      const jenis = res.headers.get("content-type") || "";
      if (!res.ok || jenis.includes("text/html") || jenis.includes("application/json")) {
        if (res.status === 410) {
          setGalat("Batas unduh 1×24 jam untuk pesanan tanpa akun sudah berakhir.");
          return;
        }
        let pesan = `Gagal mengunduh (kode ${res.status}).`;
        try {
          const j = await res.json();
          if (j?.error) pesan = String(j.error);
        } catch { /* bukan JSON */ }
        setGalat(pesan);
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const nama = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)?.[1] || "laporan.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = decodeURIComponent(nama);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      // Jaringan bermasalah: coba lewat navigasi biasa sebagai cadangan.
      window.location.href = href;
    } finally {
      setMemuat(false);
    }
  }

  return (
    <div className="w-full">
      <a href={href} onClick={unduh} aria-busy={memuat} className={className}>
        {memuat ? <Loader2 className={`${ukuran} animate-spin`} aria-hidden="true" /> : <Download className={ukuran} aria-hidden="true" />}
        {memuat ? "Menyiapkan laporan…" : label}
      </a>
      {galat && <p className="mt-2 text-center text-sm font-semibold text-red-600">{galat}</p>}
    </div>
  );
}
