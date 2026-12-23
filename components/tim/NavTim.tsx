"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Home, MessagesSquare, Megaphone, Contact, Sparkles, Users } from "lucide-react";

const MENU = [
  { href: "/tim", label: "Beranda", icon: Home, exact: true, agen: null },
  { href: "/tim/arel", label: "Inbox WhatsApp", icon: MessagesSquare, exact: true, agen: "Arel" },
  { href: "/tim/arel/broadcast", label: "Broadcast", icon: Megaphone, agen: "Arel" },
  { href: "/tim/arel/kontak", label: "Kontak & Leads", icon: Contact, agen: "Arel" },
  { href: "/tim/callista", label: "Callista", icon: Sparkles, agen: "Orkestrator" },
  { href: "/tim/calva", label: "Calva", icon: Users, agen: "HR" },
];

export function NavTim({ owner }: { owner: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 py-2 md:flex-col md:overflow-visible md:p-3">
      {MENU.map((m) => {
        const aktif = m.exact ? path === m.href : path === m.href || path.startsWith(m.href + "/");
        const Ikon = m.icon;
        return (
          <Link key={m.href} href={m.href}
            className={cn("flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              aktif ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100")}>
            <Ikon className="h-4 w-4" />
            <span className="font-medium">{m.label === "Callista" && !owner ? "Ajukan ke Callista" : m.label}</span>
            {m.agen && <span className={cn("ml-auto hidden text-[10px] uppercase tracking-wide md:inline", aktif ? "text-white/70" : "text-slate-400")}>{m.agen}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
