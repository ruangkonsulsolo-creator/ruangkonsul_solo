import { halamanTim } from "@/lib/tim/akses";
import { BroadcastArel } from "@/components/tim/BroadcastArel";

export const dynamic = "force-dynamic";

export default async function Halaman() {
  await halamanTim();
  return <BroadcastArel />;
}
