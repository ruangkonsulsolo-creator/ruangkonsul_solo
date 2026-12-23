import { Suspense } from "react";
import { halamanTim } from "@/lib/tim/akses";
import { CalvaPanel } from "@/components/tim/CalvaPanel";

export const dynamic = "force-dynamic";

export default async function Halaman() {
  await halamanTim();
  return <Suspense><CalvaPanel /></Suspense>;
}
