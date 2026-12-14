/** Nama gateway pembayaran aktif untuk ditampilkan ke pengguna (aman dipakai di server & browser). */
export const NAMA_GATEWAY = process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === "duitku" ? "Duitku" : "Midtrans";
