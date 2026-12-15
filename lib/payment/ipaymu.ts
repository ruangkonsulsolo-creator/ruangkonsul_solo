import "server-only";
import { createHash, createHmac } from "crypto";

/**
 * iPaymu API v2 (Redirect Payment + cek transaksi) berbasis fetch.
 *
 * Env:
 *   PAYMENT_PROVIDER / NEXT_PUBLIC_PAYMENT_PROVIDER = "ipaymu"
 *   IPAYMU_VA            — nomor VA dari menu Integrasi (sandbox & production berbeda)
 *   IPAYMU_API_KEY       — API key dari menu Integrasi
 *   IPAYMU_IS_PRODUCTION — "true" untuk production, selain itu sandbox
 *
 * Signature (SDK resmi ipaymu-nodejs-api):
 *   bodyHash = lowercase(SHA256(JSON body))
 *   stringToSign = "POST:" + VA + ":" + bodyHash + ":" + API_KEY
 *   signature = HMAC-SHA256(stringToSign, API_KEY) hex
 */

export const ipaymuProduction = process.env.IPAYMU_IS_PRODUCTION === "true";
const BASE = ipaymuProduction ? "https://my.ipaymu.com/api/v2" : "https://sandbox.ipaymu.com/api/v2";

export class IpaymuError extends Error {
  constructor(message: string, public readonly httpStatus?: number, public readonly body?: unknown) {
    super(message);
    this.name = "IpaymuError";
  }
}

function kredensial() {
  const va = process.env.IPAYMU_VA?.trim();
  const apiKey = process.env.IPAYMU_API_KEY?.trim();
  if (!va || !apiKey) throw new Error("IPAYMU_VA / IPAYMU_API_KEY belum di-set.");
  return { va, apiKey };
}

/** YYYYMMDDHHmmss dalam WIB. */
function stempelWaktu(): string {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}${g("month")}${g("day")}${g("hour") === "24" ? "00" : g("hour")}${g("minute")}${g("second")}`;
}

async function panggil<T>(path: string, body: Record<string, unknown>): Promise<{ res: Response; data: T | null; teks: string }> {
  const { va, apiKey } = kredensial();
  const json = JSON.stringify(body);
  const hash = createHash("sha256").update(json).digest("hex").toLowerCase();
  const signature = createHmac("sha256", apiKey).update(`POST:${va}:${hash}:${apiKey}`, "utf8").digest("hex");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", va, signature, timestamp: stempelWaktu() },
    body: json,
    cache: "no-store",
  });
  const teks = await res.text();
  let data: T | null = null;
  try { data = JSON.parse(teks) as T; } catch { /* bukan JSON */ }
  return { res, data, teks };
}

export interface IpaymuPaymentParams {
  orderId: string;
  amount: number;
  customer: { firstName: string; email?: string | null; phone?: string | null };
  items: Array<{ name: string; price: number; quantity: number }>;
  notifyUrl: string;
  returnUrl: string;
  cancelUrl: string;
  expiryHours: number;
}

/** Redirect Payment → URL halaman bayar iPaymu. */
export async function createIpaymuPayment(p: IpaymuPaymentParams): Promise<{ sessionId: string; url: string }> {
  const { va } = kredensial();
  const total = p.items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (total !== p.amount) throw new IpaymuError(`Total item (${total}) tidak sama dengan jumlah bayar (${p.amount}).`);

  const body: Record<string, unknown> = {
    account: va,
    product: p.items.map((i) => i.name.slice(0, 100)),
    qty: p.items.map((i) => String(i.quantity)),
    price: p.items.map((i) => String(i.price)),
    description: p.items.map((i) => i.name.slice(0, 100)),
    returnUrl: p.returnUrl,
    cancelUrl: p.cancelUrl,
    notifyUrl: p.notifyUrl,
    referenceId: p.orderId,
    buyerName: (p.customer.firstName || "Pelanggan").slice(0, 60),
    expired: String(Math.max(1, Math.round(p.expiryHours))),
  };
  const email = (p.customer.email ?? "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) body.buyerEmail = email;
  if (p.customer.phone?.trim()) body.buyerPhone = p.customer.phone.trim();
  if (process.env.IPAYMU_PAYMENT_METHOD?.trim()) body.paymentMethod = process.env.IPAYMU_PAYMENT_METHOD.trim();

  const { res, data, teks } = await panggil<{ Status?: number; Message?: string; Data?: { SessionID?: string; Url?: string } }>("/payment", body);
  if (!res.ok || data?.Status !== 200 || !data.Data?.Url) {
    throw new IpaymuError(data?.Message || teks.slice(0, 160) || `iPaymu error (HTTP ${res.status})`, res.status, data);
  }
  return { sessionId: data.Data.SessionID ?? "", url: data.Data.Url };
}

export interface IpaymuTransaksi {
  transactionId: string;
  referenceId: string;
  amount: number;
  /** 1 = berhasil, 6 = berhasil (settlement terpisah), 0 = pending, -2 = kedaluwarsa, 3 = refund, lainnya = gagal/batal */
  status: number;
  statusDesc?: string;
}

/** Status resmi transaksi dari iPaymu berdasarkan trx_id. */
export async function ipaymuCekTransaksi(trxId: string): Promise<IpaymuTransaksi | null> {
  type D = { Status?: number; Data?: Record<string, unknown> };
  const { res, data } = await panggil<D>("/transaction", { transactionId: Number(trxId) || trxId });
  const d = data?.Data;
  if (!res.ok || data?.Status !== 200 || !d) return null;
  const ambil = (...k: string[]) => { for (const x of k) if (d[x] != null) return d[x]; return undefined; };
  return {
    transactionId: String(ambil("TransactionId", "transactionId") ?? trxId),
    referenceId: String(ambil("ReferenceId", "referenceId") ?? ""),
    amount: Math.round(Number(ambil("Amount", "amount", "Total") ?? NaN)),
    status: Number(ambil("Status", "status") ?? NaN),
    statusDesc: ambil("StatusDesc", "statusDesc") as string | undefined,
  };
}

/** Peta status iPaymu → status Midtrans yang dipahami fulfilment. */
export function statusIpaymuKeMidtrans(s: number): string {
  if (s === 1 || s === 6) return "settlement";
  if (s === 0) return "pending";
  if (s === -2) return "expire";
  if (s === 3) return "refund";
  if (Number.isNaN(s)) return "pending";
  return "failure";
}
