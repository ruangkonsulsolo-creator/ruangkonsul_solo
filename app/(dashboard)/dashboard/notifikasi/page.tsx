import type { Metadata } from "next";
import { DaftarNotifikasi } from "@/components/notifikasi/DaftarNotifikasi";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `Notifikasi` };

export default function NotifikasiPage() {
  return <DaftarNotifikasi asal="/dashboard/notifikasi" />;
}
