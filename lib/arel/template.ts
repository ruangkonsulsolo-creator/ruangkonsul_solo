/**
 * Template balasan Arel. Fungsi murni (tanpa akses server) supaya bisa
 * dipakai di panel admin dan di saran AI. Teks hanya draf: admin selalu
 * bisa menyunting sebelum menekan kirim.
 */
import type { GrupHarga, ItemHarga } from "./data";

export type JenisBalasan = "sapaan" | "pricelist" | "offering" | "bayar" | "kwitansi" | "terimakasih" | "followup";

export const LABEL_BALASAN: Record<JenisBalasan, string> = {
  sapaan: "Sapaan",
  pricelist: "Pricelist",
  offering: "Offering",
  bayar: "Link bayar",
  kwitansi: "Kwitansi",
  terimakasih: "Terima kasih",
  followup: "Follow-up",
};

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

export function barisHarga(i: ItemHarga): string {
  const awal = i.mulai ? "mulai " : "";
  const akhir = i.satuan ? ` ${i.satuan.startsWith("per") ? i.satuan : `/ ${i.satuan}`}` : "";
  return `• ${i.nama}: ${awal}${rp(i.harga)}${akhir}`;
}

/** Sapaan menurut jam WIB. */
export function salamWaktu(d = new Date()): string {
  const jam = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).format(d));
  if (jam < 11) return "Selamat pagi";
  if (jam < 15) return "Selamat siang";
  if (jam < 18) return "Selamat sore";
  return "Selamat malam";
}

const panggil = (nama: string) => (nama.trim() ? `Kak ${nama.trim().split(/\s+/)[0]}` : "Kak");

export type Konteks = {
  nama: string;
  situs: string;
  grupDipilih: GrupHarga[];
  itemDipilih: ItemHarga[];
  jumlah?: number;
  paymentId?: string;
  receiptNumber?: string | null;
};

export function buatBalasan(jenis: JenisBalasan, k: Konteks): string {
  const p = panggil(k.nama);
  switch (jenis) {
    case "sapaan":
      return [
        `${salamWaktu()}, ${p}! 👋 Terima kasih sudah menghubungi *Ruang Konsul Solo*.`,
        "",
        "Boleh dibantu ceritakan kebutuhannya? Misalnya:",
        "1. Cek plagiarisme / AI / DrillBit",
        "2. Bimbingan skripsi, tesis, atau jurnal (1-on-1 dengan mentor)",
        "3. Olah data & interpretasi",
        "4. Merchandise mahasiswa",
        "",
        "Kalau berkenan, sebutkan juga jenjang (S1/S2) dan kampusnya ya, supaya kami bisa kasih rekomendasi yang pas 🙏",
      ].join("\n");

    case "pricelist": {
      const grup = k.grupDipilih;
      if (!grup.length) return "(Pilih minimal satu kategori pricelist.)";
      const isi = grup.flatMap((g) => [`*${g.nama}*`, ...g.item.map(barisHarga), ""]);
      return [`Berikut pricelist Ruang Konsul Solo, ${p} 😊`, "", ...isi, `Detail lengkap & pemesanan: ${k.situs}`, "Ada yang mau ditanyakan dulu sebelum pesan?"].join("\n");
    }

    case "offering": {
      const item = k.itemDipilih;
      if (!item.length) return "(Pilih layanan/produk yang mau ditawarkan.)";
      return [
        `${p}, dari kebutuhan yang Kakak ceritakan, kami rekomendasikan:`,
        "",
        ...item.map((i) => `${barisHarga(i)}\n  ${i.url}`),
        "",
        "Kalau cocok, bisa langsung pesan lewat link di atas, atau balas chat ini nanti kami bantu prosesnya ✨",
      ].join("\n");
    }

    case "bayar": {
      const item = k.itemDipilih;
      if (!item.length) return "(Pilih layanan/produk untuk link pembayarannya.)";
      return [
        `Siap ${p}! Untuk pemesanan & pembayaran bisa lewat link berikut:`,
        "",
        ...item.map((i) => `• ${i.nama}: ${i.url}`),
        "",
        "Pembayaran via QRIS / Virtual Account / e-wallet dan terkonfirmasi otomatis. Kalau ada kendala saat bayar, kabari kami ya 🙏",
      ].join("\n");
    }

    case "kwitansi":
      if (!k.paymentId) return "(Pilih pembayaran yang sudah lunas dari daftar klien.)";
      return [
        `Terima kasih ${p}, pembayaran${k.jumlah ? ` sebesar ${rp(k.jumlah)}` : ""} sudah kami terima ✅`,
        "",
        `Kwitansi resmi bisa diunduh di: ${k.situs}/receipt/${k.paymentId}`,
        "(masuk dengan akun yang dipakai saat memesan)",
        ...(k.receiptNumber ? ["", `Keaslian kwitansi bisa dicek di: ${k.situs}/verify/${encodeURIComponent(k.receiptNumber)}`] : []),
      ].join("\n");

    case "terimakasih":
      return [
        `Terima kasih banyak ${p} sudah mempercayakan ke Ruang Konsul Solo 🙏`,
        "",
        "Semoga lancar sampai sidang & wisuda! Kalau berkenan, boleh bantu kami dengan ulasan singkat ya.",
        `Ajak teman juga lewat program referral: ${k.situs}/referral 🎁`,
      ].join("\n");

    case "followup":
      return [
        `Halo ${p}, mau follow-up sebentar ya 😊`,
        k.jumlah ? `Pesanan Kakak sebesar ${rp(k.jumlah)} masih menunggu pembayaran.` : "Apakah masih ada yang bisa kami bantu terkait kebutuhan kemarin?",
        "Kalau ada kendala atau pertanyaan, langsung balas chat ini saja. Kami siap bantu 🙏",
      ].join("\n");
  }
}

/** Link wa.me ke nomor klien (format 62…), atau share picker bila nomor kosong. */
export function linkWa(nomor: string | null, teks: string): string {
  const t = encodeURIComponent(teks);
  return nomor ? `https://wa.me/${nomor}?text=${t}` : `https://wa.me/?text=${t}`;
}
