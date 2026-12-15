/** Nama gateway pembayaran aktif untuk ditampilkan ke pengguna (aman dipakai di server & browser). */
const P = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER;
export const NAMA_GATEWAY = P === "duitku" ? "Duitku" : P === "ipaymu" ? "iPaymu" : "Midtrans";
