"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Garis progres tipis di atas layar saat pindah halaman.
 *
 * Next.js menunggu respons server sebelum mengganti halaman, jadi tanpa
 * penanda ini klik terasa "tidak terjadi apa-apa". Garis muncul seketika saat
 * tautan internal diklik dan hilang begitu URL berganti.
 */
export function ProgresNavigasi() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [aktif, setAktif] = useState(false);
  const [lebar, setLebar] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // URL berganti → selesai.
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    setLebar(100);
    const t = setTimeout(() => { setAktif(false); setLebar(0); }, 250);
    return () => clearTimeout(t);
  }, [pathname, searchParams]);

  useEffect(() => {
    function mulai() {
      if (timer.current) clearInterval(timer.current);
      setAktif(true);
      setLebar(12);
      timer.current = setInterval(() => setLebar((l) => (l < 85 ? l + (90 - l) * 0.08 : l)), 200);
    }
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      let url: URL;
      try { url = new URL(href, location.href); } catch { return; }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      mulai();
    }
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{ opacity: aktif ? 1 : 0, transition: "opacity 200ms" }}
    >
      <div
        className="h-full bg-brand shadow-[0_0_8px_rgba(139,0,0,0.5)]"
        style={{ width: `${lebar}%`, transition: "width 200ms ease-out" }}
      />
    </div>
  );
}
