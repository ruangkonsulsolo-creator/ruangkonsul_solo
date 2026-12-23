import type { Metadata } from "next";
import type { ReactNode } from "react";
import { halamanTim } from "@/lib/tim/akses";
import { NavTim } from "@/components/tim/NavTim";
import { MenuAkun } from "@/components/ui/MenuAkun";

export const metadata: Metadata = { title: "Tim AI · Ruang Konsul", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LayoutTim({ children }: { children: ReactNode }) {
  const a = await halamanTim();
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="hidden px-5 pb-2 pt-5 md:block">
          <p className="text-sm font-bold text-brand">Ruang Konsul</p>
          <p className="text-xs text-slate-500">Tim AI · Arel · Callista · Calva</p>
        </div>
        <NavTim owner={a.owner} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
          <p className="text-sm text-slate-600">Halo, <span className="font-semibold text-slate-900">{a.nama}</span></p>
          <div className="flex items-center gap-3">
            <span className={a.owner
              ? "rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700"
              : "rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600"}>
              {a.owner ? "Owner" : "Admin"}
            </span>
            <MenuAkun />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
