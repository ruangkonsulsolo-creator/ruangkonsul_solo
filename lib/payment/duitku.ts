import "server-only";
import { createHash, timingSafeEqual } from "crypto";

/**
 * Duitku POP wrapper (createInvoice + transactionStatus) berbasis fetch.
 *
 * Env yang dibutuhkan:
 *   PAYMENT_PROVIDER / NEXT_PUBLIC_PAYMENT_PROVIDER = "duitku"
 *   DUITKU_MERCHANT_CODE            — kode merchant (Dashboard Duitku → Project)
 *   DUITKU_API_KEY                  — API key / merchant key project
 *   DUITKU_IS_PRODUCTION            — "true" untuk production, selain itu sandbox
 *   NEXT_PUBLIC_DUITKU_IS_PRODUCTION — sama, untuk memuat duitku.js di browser
 *   DUITKU_PAYMENT_METHOD           — opsional, mis. "SP" (QRIS ShopeePay). Kosong = semua metode aktif.
 *
 * Signature (dari SDK resmi duitkupg/duitku-php):
 *   createInvoice  header x-duitku-signature = SHA256(merchantCode + timestamp + apiKey)
 *   transactionStatus body signature        = MD5(merchantCode + merchantOrderId + apiKey)
 *   callback                                 = MD5(merchantCode + amount + merchantOrderId + apiKey)
 */

export const duitkuProduction = process.env.DUITKU_IS_PRODUCTION === "true";

const BASE = duitkuProduction ? "https://api-prod.duitku.com" : "https://api-sandbox.duitku.com";

export class DuitkuError extends Error {
  constructor(message: string, public readonly httpStatus?: number, public readonly body?: unknown) {
    super(message);
    this.name = "DuitkuError";
  }
}

function kredensial(): { merchantCode: string; apiKey: string } {
  const merchantCode = process.env.DUITKU_MERCHANT_CODE?.trim();
  const apiKey = process.env.DUITKU_API_KEY?.trim();
  if (!merchantCode || !apiKey) throw new Error("DUITKU_MERCHANT_CODE / DUITKU_API_KEY belum di-set.");
  return { merchantCode, apiKey };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

function emailSah(e: string | null | undefined): string | undefined {
  const v = (e ?? "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : undefined;
}

export interface DuitkuInvoiceParams {
  orderId: string;
  amount: number;
  productDetails: string;
  customer: { firstName: string; email?: string | null; phone?: string | null };
  items: Array<{ name: string; price: number; quantity: number }>;
  callbackUrl: string;
  returnUrl: string;
  expiryMinutes: number;
}

/** Buat invoice Duitku POP. `reference` dipakai checkout.process() di browser. */
export async function createDuitkuInvoice(
  p: DuitkuInvoiceParams
): Promise<{ reference: string; paymentUrl: string }> {
  const { merchantCode, apiKey } = kredensial();
  const timestamp = Date.now().toString();
  const nama = (p.customer.firstName || "Pelanggan").trim();
  // Email wajib di Duitku; akun tamu tidak punya email → alamat penampung toko.
  const email = emailSah(p.customer.email) ?? "pembeli@ruangkonsul.id";

  const payload = {
    paymentAmount: p.amount,
    merchantOrderId: p.orderId,
    productDetails: p.productDetails.slice(0, 255),
    email,
    phoneNumber: p.customer.phone?.trim() || undefined,
    customerVaName: nama.slice(0, 20),
    // Tiap baris dikirim dengan quantity 1 dan harga total baris supaya jumlahnya
    // pasti sama dengan paymentAmount.
    itemDetails: p.items.map((i) => ({
      name: (i.quantity > 1 ? `${i.name} x${i.quantity}` : i.name).slice(0, 255),
      price: i.price * i.quantity,
      quantity: 1,
    })),
    customerDetail: { firstName: nama.slice(0, 50), email, phoneNumber: p.customer.phone?.trim() || undefined },
    callbackUrl: p.callbackUrl,
    returnUrl: p.returnUrl,
    expiryPeriod: p.expiryMinutes,
    ...(process.env.DUITKU_PAYMENT_METHOD?.trim() ? { paymentMethod: process.env.DUITKU_PAYMENT_METHOD.trim() } : {}),
  };

  const total = payload.itemDetails.reduce((s, i) => s + i.price, 0);
  if (total !== p.amount) throw new DuitkuError(`Total item (${total}) tidak sama dengan jumlah bayar (${p.amount}).`);

  const res = await fetch(`${BASE}/api/merchant/createInvoice`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-duitku-signature": sha256(merchantCode + timestamp + apiKey),
      "x-duitku-timestamp": timestamp,
      "x-duitku-merchantcode": merchantCode,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const teks = await res.text();
  let data: { reference?: string; paymentUrl?: string; statusCode?: string; statusMessage?: string; Message?: string } = {};
  try { data = JSON.parse(teks); } catch { /* bukan JSON */ }

  if (!res.ok || !data.reference) {
    throw new DuitkuError(
      data.statusMessage || data.Message || teks.slice(0, 160) || `Duitku error (HTTP ${res.status})`,
      res.status,
      data
    );
  }
  return { reference: data.reference, paymentUrl: data.paymentUrl ?? "" };
}

export interface DuitkuStatus {
  merchantOrderId: string;
  reference?: string;
  amount: string;
  statusCode: string; // "00" sukses, "01" proses/pending, "02" gagal/kedaluwarsa
  statusMessage?: string;
}

/** Status resmi dari Duitku (sumber kebenaran). null bila transaksi tidak dikenal. */
export async function duitkuTransactionStatus(orderId: string): Promise<DuitkuStatus | null> {
  const { merchantCode, apiKey } = kredensial();
  const res = await fetch(`${BASE}/api/merchant/transactionStatus`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ merchantCode, merchantOrderId: orderId, signature: md5(merchantCode + orderId + apiKey) }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as DuitkuStatus | null;
  if (!res.ok || !data?.statusCode || !data.merchantOrderId) return null;
  return data;
}

/** Validasi signature callback: MD5(merchantCode + amount + merchantOrderId + apiKey). */
export function verifyDuitkuCallback(c: { merchantCode?: string; amount?: string; merchantOrderId?: string; signature?: string }): boolean {
  if (!c.signature || !c.merchantCode || !c.amount || !c.merchantOrderId) return false;
  let apiKey: string, merchantCode: string;
  try { ({ apiKey, merchantCode } = kredensial()); } catch { return false; }
  if (c.merchantCode !== merchantCode) return false;
  const a = Buffer.from(md5(c.merchantCode + c.amount + c.merchantOrderId + apiKey));
  const b = Buffer.from(String(c.signature).toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
