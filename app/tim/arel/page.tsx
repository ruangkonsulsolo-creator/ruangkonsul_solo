import { halamanTim } from "@/lib/tim/akses";
import { ambilDataArel } from "@/lib/arel/data";
import { InboxArel } from "@/components/tim/InboxArel";

export const dynamic = "force-dynamic";

export default async function HalamanInbox() {
  await halamanTim();
  const data = await ambilDataArel();
  return <InboxArel situs={data.situs} grup={data.grup} />;
}
