import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeWhatsApp } from "@/lib/validators/whatsapp";
import {
  createSnapTransaction,
  makeMidtransOrderId,
  type SnapItem,
} from "./midtrans";
import { pakaiManual, pilihKodeUnik, TOKEN_MANUAL } from "./manual";

export type PaymentPurpose = "order" | "produk" | "booking" | "saldo";

const PREFIX: Record<PaymentPurpose, "ORD" | "PRD" | "BKG" | "TOP"> = {
  order: "ORD",
  produk: "PRD",
  booking: "BKG",
  saldo: "TOP",
};

export interface StartPaymentParams {
  purpose: PaymentPurpose;
  referenceId: string;
  /** Kode yang mudah dibaca (order_number / booking_number / nama paket) */
  displayRef: string;
  userId: string;
  amountIdr: number;
  items: SnapItem[];
  customer: { firstName: string; email?: string | null; phone?: string | null };
  finishPath: string;
  /** Batas waktu bayar (menit). Default 24 jam. */
  expiryMinutes?: number;
  /** Snapshot item yang disimpan di DB (default = items). Boleh berisi field tambahan. */
  itemSnapshot?: Array<SnapItem & Record<string, unknown>>;
}

export interface StartedPayment {
  paymentId: string;
  midtransOrderId: string;
  snapToken: string;
  redirectUrl: string;
}

/**
 * Buat baris `payments` + transaksi Snap Midtrans.
 * Jika Midtrans gagal, baris payment ditandai 'failed' dan error dilempar ulang.
 */
export async function startPayment(p: StartPaymentParams): Promise<StartedPayment> {
  const admin = createAdminClient();
  const midtransOrderId = makeMidtransOrderId(
    PREFIX[p.purpose],
    p.displayRef.replace(/[^A-Za-z0-9]/g, "").slice(-16)
  );

  const { data: payment, error } = await admin
    .from("payments")
    .insert({
      midtrans_order_id: midtransOrderId,
      user_id: p.userId,
      purpose: p.purpose,
      reference_id: p.referenceId,
      amount_idr: p.amountIdr,
      status: "pending",
      // Snapshot untuk receipt — tidak berubah walau profil/harga diubah kemudian
      customer_snapshot: {
        name: p.customer.firstName,
        email: p.customer.email || null,
        whatsapp: p.customer.phone || null,
      },
      item_snapshot: p.itemSnapshot ?? p.items,
    })
    .select("id")
    .single();

  if (error || !payment) {
    throw new Error(`Gagal mencatat pembayaran: ${error?.message ?? "unknown"}`);
  }

  if (pakaiManual) {
    const kode = await pilihKodeUnik(p.amountIdr);
    const token = `${TOKEN_MANUAL}${midtransOrderId}`;
    const { error: eKode } = await admin.from("payments").update({ kode_unik: kode, snap_token: token, snap_redirect_url: null }).eq("id", payment.id);
    if (eKode) {
      await admin.from("payments").update({ status: "failed" }).eq("id", payment.id);
      throw new Error(`Gagal menyiapkan pembayaran manual: ${eKode.message}`);
    }
    return { paymentId: payment.id, midtransOrderId, snapToken: token, redirectUrl: "" };
  }

  try {
    const snap = await createSnapTransaction({
      orderId: midtransOrderId,
      grossAmount: p.amountIdr,
      customer: p.customer,
      items: p.items,
      finishPath: p.finishPath,
      expiryMinutes: p.expiryMinutes,
    });

    await admin
      .from("payments")
      .update({ snap_token: snap.token, snap_redirect_url: snap.redirectUrl })
      .eq("id", payment.id);

    return {
      paymentId: payment.id,
      midtransOrderId,
      snapToken: snap.token,
      redirectUrl: snap.redirectUrl,
    };
  } catch (err) {
    await admin.from("payments").update({ status: "failed" }).eq("id", payment.id);
    throw err;
  }
}

/** Data customer untuk Midtrans dari profil + email auth. */
export async function getCustomerDetails(userId: string, email?: string | null) {
  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, whatsapp")
    .eq("id", userId)
    .single();

  return {
    firstName: profile?.full_name || email?.split("@")[0] || "Customer",
    email: email || null,
    phone: profile?.whatsapp || null,
  };
}

/**
 * Kembalikan pembayaran pending yang masih valid untuk referensi tertentu
 * (supaya user yang klik "Bayar" dua kali tidak membuat 2 transaksi).
 */
export async function findReusablePayment(
  purpose: PaymentPurpose,
  referenceId: string,
  userId: string
) {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("payments")
    .select("id, midtrans_order_id, snap_token, created_at")
    .eq("purpose", purpose)
    .eq("reference_id", referenceId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .not("snap_token", "is", null)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export type WhatsAppCheck = { ok: true; whatsapp: string } | { ok: false; error: string };

/**
 * Wajib WA sebelum bayar (layanan, bimbingan, merch).
 * - Jika `provided` valid → disimpan ke profil lalu dipakai.
 * - Jika kosong → pakai WA di profil (harus valid).
 */
export async function requireWhatsApp(userId: string, provided?: string | null): Promise<WhatsAppCheck> {
  const admin = createAdminClient();

  if (provided && provided.trim()) {
    const n = normalizeWhatsApp(provided);
    if (!n) return { ok: false, error: "Nomor WhatsApp tidak valid (contoh: 0812xxxxxxxx)." };
    await admin.from("profiles").update({ whatsapp: n }).eq("id", userId);
    return { ok: true, whatsapp: n };
  }

  const { data } = await admin.from("profiles").select("whatsapp").eq("id", userId).single();
  const n = normalizeWhatsApp(data?.whatsapp);
  if (!n) {
    return { ok: false, error: "Nomor WhatsApp wajib diisi sebelum melakukan pembayaran." };
  }
  return { ok: true, whatsapp: n };
}
