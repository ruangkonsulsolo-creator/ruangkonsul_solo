"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { syncPaymentStatus } from "@/lib/payment/use-snap";
import { NAMA_GATEWAY } from "@/lib/payment/nama-gateway";

const LABEL: Record<string, string> = {
  pending: "Masih menunggu",
  paid: "Lunas ✓",
  expired: "Kedaluwarsa",
  cancelled: "Dibatalkan",
  failed: "Gagal",
};

/**
 * Admin: tarik status terbaru transaksi langsung dari Midtrans (jika webhook terlewat).
 * Memakai /api/payment/status yang sudah mengizinkan staf menyinkronkan pembayaran siapa pun.
 */
export function PaymentSyncButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<string | null>(null);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const s = await syncPaymentStatus({ paymentId });
        setHasil(s ?? "galat");
        setBusy(false);
        if (s && s !== "pending") router.refresh();
      }}
      className="inline-flex items-center gap-1 rounded-md border bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-60"
      title={`Cek status di ${NAMA_GATEWAY}`}
    >
      <RefreshCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
      {hasil ? (hasil === "galat" ? "Gagal cek" : LABEL[hasil] ?? hasil) : "Cek"}
    </button>
  );
}
