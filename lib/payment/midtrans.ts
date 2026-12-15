import "server-only";
import { createHash, timingSafeEqual } from "crypto";
import { createDuitkuInvoice, duitkuTransactionStatus, DuitkuError } from "./duitku";
import { pakaiManual, statusManual } from "./manual";
import { createIpaymuPayment, ipaymuCekTransaksi, statusIpaymuKeMidtrans, IpaymuError } from "./ipaymu";
import { createAdminClient } from "@/lib/supabase/admin";

/** PAYMENT_PROVIDER="ipaymu" → Redirect Payment iPaymu; snap_token menyimpan URL halaman bayar. */
export const pakaiIpaymu = process.env.PAYMENT_PROVIDER === "ipaymu";

/**
 * Gateway aktif. PAYMENT_PROVIDER="duitku" → semua fungsi di file ini diteruskan
 * ke Duitku POP dan hasilnya dinormalkan ke bentuk Midtrans, sehingga rute,
 * fulfilment, dan tabel `payments` tidak perlu tahu gateway mana yang dipakai.
 * Kolom snap_token menyimpan "reference" Duitku.
 */
export const pakaiDuitku = process.env.PAYMENT_PROVIDER === "duitku";

/**
 * Midtrans wrapper (Snap + Core status API) berbasis fetch.
 *
 * Env yang dibutuhkan:
 *   MIDTRANS_SERVER_KEY                 — server key (SB-Mid-server-xxx untuk sandbox)
 *   NEXT_PUBLIC_MIDTRANS_CLIENT_KEY     — client key (dipakai snap.js di browser)
 *   MIDTRANS_IS_PRODUCTION              — "true" untuk production, selain itu sandbox
 *   NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION  — sama seperti di atas, untuk browser
 *   NEXT_PUBLIC_APP_URL                 — base URL aplikasi (untuk callback finish)
 */

export const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";

const SNAP_BASE = isProduction
  ? "https://app.midtrans.com/snap/v1"
  : "https://app.sandbox.midtrans.com/snap/v1";

const CORE_BASE = isProduction
  ? "https://api.midtrans.com/v2"
  : "https://api.sandbox.midtrans.com/v2";

/** Lama token Snap berlaku sebelum transaksi otomatis expire. */
export const PAYMENT_EXPIRY_HOURS = 24;

function serverKey(): string {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key) throw new Error("MIDTRANS_SERVER_KEY belum di-set.");
  return key;
}

function authHeader(): string {
  return `Basic ${Buffer.from(`${serverKey()}:`).toString("base64")}`;
}

/** Alasan singkat untuk ditampilkan ke pengguna (hanya galat validasi Midtrans). */
export function alasanMidtrans(e: unknown): string {
  return e instanceof MidtransError || e instanceof DuitkuError || e instanceof IpaymuError ? ` (${e.message.slice(0, 160)})` : "";
}

export class MidtransError extends Error {
  constructor(message: string, public readonly httpStatus?: number, public readonly body?: unknown) {
    super(message);
    this.name = "MidtransError";
  }
}

// ─── Snap ────────────────────────────────────────────────────────────────────

export interface SnapItem {
  id: string;
  price: number;
  quantity: number;
  name: string; // Midtrans membatasi 50 karakter
}

export interface CreateSnapParams {
  orderId: string;
  grossAmount: number;
  customer: { firstName: string; email?: string | null; phone?: string | null };
  items: SnapItem[];
  /** Path relatif tujuan setelah bayar, mis. "/dashboard/riwayat-pesanan" */
  finishPath: string;
  /** Batas waktu bayar dalam menit (default PAYMENT_EXPIRY_HOURS jam). */
  expiryMinutes?: number;
}

/**
 * Metode pembayaran yang ditampilkan di Snap.
 * MIDTRANS_ENABLED_PAYMENTS = daftar dipisah koma, mis. "other_qris" (default: hanya QRIS).
 * Isi "all" untuk menampilkan semua metode yang aktif di dashboard Midtrans.
 */
function enabledPayments(): string[] | undefined {
  const raw = (process.env.MIDTRANS_ENABLED_PAYMENTS ?? "other_qris").trim();
  if (!raw || raw.toLowerCase() === "all") return undefined;
  const list = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return list.length ? list : undefined;
}

function emailSah(e: string | null | undefined): string | undefined {
  const v = (e ?? "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : undefined;
}

export async function createSnapTransaction(
  params: CreateSnapParams
): Promise<{ token: string; redirectUrl: string }> {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");

  if (pakaiIpaymu) {
    const kembali = `${appUrl}${params.finishPath}`;
    const r = await createIpaymuPayment({
      orderId: params.orderId,
      amount: params.grossAmount,
      customer: params.customer,
      items: params.items,
      notifyUrl: `${appUrl}/api/payment/ipaymu`,
      returnUrl: kembali,
      cancelUrl: kembali,
      expiryHours: (params.expiryMinutes ?? PAYMENT_EXPIRY_HOURS * 60) / 60,
    });
    return { token: r.url, redirectUrl: r.url };
  }

  if (pakaiDuitku) {
    const inv = await createDuitkuInvoice({
      orderId: params.orderId,
      amount: params.grossAmount,
      productDetails: params.items.map((i) => i.name).join(", ") || "Pembayaran Ruang Konsul Solo",
      customer: params.customer,
      items: params.items,
      callbackUrl: `${appUrl}/api/payment/duitku`,
      returnUrl: `${appUrl}${params.finishPath}`,
      expiryMinutes: params.expiryMinutes ?? PAYMENT_EXPIRY_HOURS * 60,
    });
    return { token: inv.reference, redirectUrl: inv.paymentUrl };
  }

  const itemsTotal = params.items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (itemsTotal !== params.grossAmount) {
    // Midtrans menolak jika jumlah item ≠ gross_amount
    throw new MidtransError(
      `Total item (${itemsTotal}) tidak sama dengan gross_amount (${params.grossAmount}).`
    );
  }

  const payload = {
    transaction_details: {
      order_id: params.orderId,
      gross_amount: params.grossAmount,
    },
    item_details: params.items.map((i) => ({ ...i, name: i.name.slice(0, 50) })),
    customer_details: {
      first_name: params.customer.firstName.slice(0, 255) || "Customer",
      // Tamu (anonymous sign-in) punya email "" — Midtrans menolak format email
      // kosong/tidak valid, jadi kirim hanya bila formatnya benar.
      email: emailSah(params.customer.email),
      phone: params.customer.phone?.trim() || undefined,
    },
    expiry: params.expiryMinutes
      ? { unit: "minutes", duration: params.expiryMinutes }
      : { unit: "hours", duration: PAYMENT_EXPIRY_HOURS },
    ...(enabledPayments() ? { enabled_payments: enabledPayments() } : {}),
    ...(appUrl
      ? {
          callbacks: {
            finish: `${appUrl}${params.finishPath}`,
          },
        }
      : {}),
  };

  const res = await fetch(`${SNAP_BASE}/transactions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader(),
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!res.ok || !data.token) {
    throw new MidtransError(
      data.error_messages?.join(", ") ?? `Midtrans Snap error (HTTP ${res.status})`,
      res.status,
      data
    );
  }

  return { token: data.token, redirectUrl: data.redirect_url ?? "" };
}

// ─── Core API: status & cancel ───────────────────────────────────────────────

export interface MidtransNotification {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key?: string;
  transaction_status: string;
  fraud_status?: string;
  payment_type?: string;
  transaction_id?: string;
  [key: string]: unknown;
}

/** Ambil status transaksi langsung dari Midtrans (sumber kebenaran). */
export async function getTransactionStatus(orderId: string): Promise<MidtransNotification | null> {
  if (pakaiManual) return statusManual(orderId);
  if (pakaiIpaymu) return statusIpaymu(orderId);
  if (pakaiDuitku) {
    const d = await duitkuTransactionStatus(orderId);
    if (!d) return null;
    return {
      order_id: d.merchantOrderId,
      status_code: "200",
      gross_amount: String(d.amount),
      transaction_status: d.statusCode === "00" ? "settlement" : d.statusCode === "01" ? "pending" : "expire",
      payment_type: "duitku",
      transaction_id: d.reference,
    };
  }
  const res = await fetch(`${CORE_BASE}/${encodeURIComponent(orderId)}/status`, {
    headers: { Accept: "application/json", Authorization: authHeader() },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as MidtransNotification | null;

  // Midtrans mengembalikan HTTP 200 dengan status_code "404" jika transaksi belum dibuat
  if (!data || data.status_code === "404" || !data.transaction_status) return null;
  return data;
}

export async function cancelTransaction(orderId: string): Promise<void> {
  if (pakaiDuitku || pakaiManual || pakaiIpaymu) return; // Duitku POP tidak punya API batal; invoice kedaluwarsa sendiri.
  await fetch(`${CORE_BASE}/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
    headers: { Accept: "application/json", Authorization: authHeader() },
    cache: "no-store",
  }).catch(() => undefined);
}

// ─── Signature & klasifikasi status ──────────────────────────────────────────

/**
 * SHA512(order_id + status_code + gross_amount + key).
 *
 * Dashboard Midtrans versi baru punya "Signature Secret Key" terpisah dari
 * server key, jadi keduanya dicoba: MIDTRANS_SIGNATURE_KEY (jika di-set) lalu
 * MIDTRANS_SERVER_KEY.
 */
export function verifySignature(n: MidtransNotification): boolean {
  if (!n.signature_key) return false;
  const keys = [process.env.MIDTRANS_SIGNATURE_KEY, process.env.MIDTRANS_SERVER_KEY].filter(
    (k): k is string => !!k
  );
  const b = Buffer.from(String(n.signature_key));
  return keys.some((key) => {
    const a = Buffer.from(
      createHash("sha512").update(`${n.order_id}${n.status_code}${n.gross_amount}${key}`).digest("hex")
    );
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

export type PaymentOutcome = "paid" | "pending" | "failed" | "expired" | "cancelled" | "refunded";

/**
 * Terjemahkan transaction_status Midtrans → status internal.
 * https://docs.midtrans.com/docs/https-notification-webhooks#status-definition
 */
export function classifyStatus(transactionStatus: string, fraudStatus?: string): PaymentOutcome {
  switch (transactionStatus) {
    case "capture":
      // kartu kredit: 'challenge' perlu review manual → tetap pending
      return fraudStatus === "accept" || !fraudStatus ? "paid" : fraudStatus === "deny" ? "failed" : "pending";
    case "settlement":
      return "paid";
    case "pending":
    case "authorize":
      return "pending";
    case "deny":
    case "failure":
      return "failed";
    case "cancel":
      return "cancelled";
    case "expire":
      return "expired";
    case "refund":
    case "partial_refund":
    case "chargeback":
    case "partial_chargeback":
      return "refunded";
    default:
      return "pending";
  }
}

/** Buat midtrans order_id unik. Midtrans menolak order_id yang pernah dipakai. */
export function makeMidtransOrderId(prefix: "ORD" | "PRD" | "BKG" | "TOP", base: string): string {
  const suffix = Date.now().toString(36).toUpperCase();
  return `RKS-${prefix}-${base}-${suffix}`.slice(0, 50);
}

/**
 * Status iPaymu untuk satu order. iPaymu dicek lewat trx_id, yang baru diketahui
 * dari callback (disimpan di payments.transaction_id). Sebelum itu → null (pending).
 */
export async function statusIpaymu(orderId: string, trxId?: string): Promise<MidtransNotification | null> {
  let id = trxId;
  if (!id) {
    const { data } = await createAdminClient()
      .from("payments")
      .select("transaction_id")
      .eq("midtrans_order_id", orderId)
      .maybeSingle();
    id = data?.transaction_id ?? undefined;
  }
  if (!id) return null;
  const t = await ipaymuCekTransaksi(id);
  if (!t || t.referenceId !== orderId || !Number.isFinite(t.amount)) return null;
  return {
    order_id: orderId,
    status_code: "200",
    gross_amount: String(t.amount),
    transaction_status: statusIpaymuKeMidtrans(t.status),
    payment_type: "ipaymu",
    transaction_id: t.transactionId,
  };
}
