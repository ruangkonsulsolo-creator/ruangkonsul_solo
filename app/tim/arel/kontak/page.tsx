import { halamanTim } from "@/lib/tim/akses";
import { KontakArel } from "@/components/tim/KontakArel";

export const dynamic = "force-dynamic";

export default async function Halaman() {
  await halamanTim();
  return <KontakArel />;
}
