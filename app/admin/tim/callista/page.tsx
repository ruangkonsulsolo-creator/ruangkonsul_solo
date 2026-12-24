import { halamanTim } from "@/lib/tim/akses";
import { CallistaPanel } from "@/components/tim/CallistaPanel";

export const dynamic = "force-dynamic";

export default async function Halaman() {
  const a = await halamanTim();
  return <CallistaPanel owner={a.owner} />;
}
